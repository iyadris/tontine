import { fail } from "../../domain/errors";
import type { AidRequest, InsuranceMovement } from "../../domain/model";
import { addMonths } from "../../domain/month";
import { activePenalties, assurableValueAt, attendanceFrom, attendanceState, computePayout, extrasFor, insuranceBalance, isAssurable, isEventUsableOn, termsAt } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { AidRequestApi } from "../api";
import type { Repositories } from "../spi";
import { activeMember, activeMembers, assertValidator, currentMonth, mustGet, nowIso, today, type WorkflowContext } from "./context";
import { loadAidViews } from "./views";

function assertOpen(aid: AidRequest) {
  if (aid.status === "PAID") fail("AID_ALREADY_PAID");
  if (aid.status === "REJECTED") fail("AID_ALREADY_REJECTED");
}

/** R38 : conditions en vigueur au mois de la date de l'événement. */
async function termsFor(r: Repositories, eventId: string, eventDate: string) {
  const event = await mustGet(r.events.get(eventId), "event", eventId);
  return { event, terms: termsAt(event, await r.eventTerms.list(), eventDate.slice(0, 7)) };
}

export function aidRequestWorkflow(ctx: WorkflowContext): AidRequestApi {
  const preview = async (r: Repositories, id: string) => {
    const aid = await mustGet(r.aids.get(id), "aid", id);
    if (aid.status !== "VALIDATED") fail(aid.status === "PAID" ? "AID_ALREADY_PAID" : "AID_NOT_VALIDATED");
    const { event, terms } = await termsFor(r, aid.eventId, aid.eventDate);
    const active = await activeMembers(r);
    const extras = extrasFor(terms, await r.ceilings.list(), aid.eventDate.slice(0, 7), aid);
    return { aid, event, active, payout: computePayout(terms, active, currentMonth(ctx), nowIso(ctx), aid.delayMonths, extras) };
  };

  /** R92 : les membres qui ont payé leur part, sauf le bénéficiaire, et les pénalités en cours. */
  const sheet = async (r: Repositories, id: string) => {
    const aid = await mustGet(r.aids.get(id), "aid", id);
    const state = attendanceState(aid, today(ctx));
    if (state === "NONE") fail("ATTENDANCE_NOT_APPLICABLE");
    if (state === "SOON") fail("ATTENDANCE_TOO_EARLY", { date: attendanceFrom(aid) });
    const [event, members, movements] = await Promise.all([mustGet(r.events.get(aid.eventId), "event", aid.eventId), r.members.list(), r.insuranceMovements.list()]);
    const paid = new Set(movements.filter((m) => m.aidId === id && m.type === "DEDUCTION").map((m) => m.memberId));
    const concerned = members.filter((m) => paid.has(m.id) && m.id !== aid.memberId).sort((a, b) => a.name.localeCompare(b.name));
    return { aid, event, members, concerned, penalties: activePenalties(id, movements) };
  };

  return {
    list: () => ctx.uow.read((r) => loadAidViews(r, currentMonth(ctx), today(ctx))),

    // R11
    create: ({ eventId, memberId, eventDate, delayMonths, delayChangeConfirmed, transport, penalty }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.isoDate(eventDate, "eventDate");
        const { event, terms } = await termsFor(r, eventId, eventDate);
        if (!isEventUsableOn(event, eventDate)) fail("EVENT_NOT_USABLE", { label: event.label });
        // R11b : le délai prévu peut être revu pour cette aide, avec confirmation.
        const delay = delayMonths ?? terms.delayMonths;
        InsuranceValidator.delay(delay);
        if (delay !== terms.delayMonths && !delayChangeConfirmed)
          fail("DELAY_CHANGE_NOT_CONFIRMED", { planned: `${terms.delayMonths}`, chosen: `${delay}` });
        const member = await activeMember(r, memberId);
        const aid: AidRequest = {
          id: ctx.ids.next(),
          origin: "REQUEST",
          eventId,
          memberId: member.id,
          eventDate,
          delayMonths: delay,
          ...InsuranceValidator.extras({ transport, penalty }, terms.fixedShare !== null),
          status: "PENDING",
          balanceAtSubmission: insuranceBalance(await r.insuranceMovements.list({ memberId })),
          validatorId: null,
          validatedAt: null,
          rejectedById: null,
          rejectionReason: null,
          rejectedAt: null,
          payout: null,
          attendance: null,
          createdAt: nowIso(ctx),
        };
        await r.aids.save(aid);
        return aid;
      }),

    // R12
    validate: (id, validatorId) =>
      ctx.uow.write(async (r) => {
        const aid = await mustGet(r.aids.get(id), "aid", id);
        assertOpen(aid);
        await assertValidator(ctx, r, validatorId, aid.memberId);
        const [ceilings, aids, movements] = await Promise.all([
          r.ceilings.list(),
          r.aids.list(),
          r.insuranceMovements.list({ memberId: aid.memberId }),
        ]);
        const value = assurableValueAt(ceilings, aids, currentMonth(ctx));
        const balance = insuranceBalance(movements);
        if (!isAssurable(balance, value)) fail("MEMBER_NOT_ASSURABLE", { balance, value });
        const updated: AidRequest = { ...aid, status: "VALIDATED", validatorId, validatedAt: nowIso(ctx) };
        await r.aids.save(updated);
        return updated;
      }),

    // R13
    reject: (id, { rejectedById, reason }) =>
      ctx.uow.write(async (r) => {
        const aid = await mustGet(r.aids.get(id), "aid", id);
        assertOpen(aid);
        await assertValidator(ctx, r, rejectedById);
        const updated: AidRequest = {
          ...aid,
          status: "REJECTED",
          rejectedById,
          rejectionReason: InsuranceValidator.required(reason, "reason"),
          rejectedAt: nowIso(ctx),
        };
        await r.aids.save(updated);
        return updated;
      }),

    previewPayout: (id) => ctx.uow.read(async (r) => (await preview(r, id)).payout),

    // R14 : photo figée + une déduction par membre actif, bénéficiaire compris.
    pay: (id) =>
      ctx.uow.write(async (r) => {
        const { aid, event, active, payout } = await preview(r, id);
        const deductions: InsuranceMovement[] = active.map((m) => ({
          id: ctx.ids.next(),
          memberId: m.id,
          month: payout.paidMonth,
          at: payout.paidAt,
          type: "DEDUCTION",
          amount: payout.sharePerMember,
          aidId: aid.id,
          fundMovementId: null,
          reversesId: null,
          note: event.label,
        }));
        await r.insuranceMovements.add(deductions);
        const updated: AidRequest = { ...aid, status: "PAID", payout };
        await r.aids.save(updated);
        return updated;
      }),

    // R93 : avant confirmation, la diaspora est proposée absente.
    attendance: (id) =>
      ctx.uow.read(async (r) => {
        const { aid, event, members, concerned, penalties } = await sheet(r, id);
        return {
          aidId: aid.id,
          eventLabel: event.label,
          beneficiaryName: members.find((m) => m.id === aid.memberId)?.name ?? "?",
          eventDate: aid.eventDate,
          penalty: aid.payout!.penalty,
          rows: concerned.map((m) => ({
            memberId: m.id,
            name: m.name,
            diaspora: m.diaspora,
            absent: aid.attendance ? penalties.some((p) => p.memberId === m.id) : m.diaspora,
          })),
        };
      }),

    // R92 : une ligne de pénalité par absent ; une confirmation refaite annule les pénalités en trop par une ligne inverse.
    recordAttendance: (id, { absentIds, validatorId }) =>
      ctx.uow.write(async (r) => {
        const { aid, event, concerned, penalties } = await sheet(r, id);
        await assertValidator(ctx, r, validatorId, aid.memberId);
        const absent = new Set(absentIds);
        for (const a of absent) if (!concerned.some((m) => m.id === a)) fail("NOT_FOUND", { entity: "member", id: a });
        const at = nowIso(ctx);
        const line = (memberId: string, amount: number, reversesId: string | null): InsuranceMovement => ({
          id: ctx.ids.next(),
          memberId,
          month: currentMonth(ctx),
          at,
          type: "PENALTY",
          amount,
          aidId: id,
          fundMovementId: null,
          reversesId,
          note: event.label,
        });
        await r.insuranceMovements.add([
          ...penalties.filter((p) => !absent.has(p.memberId)).map((p) => line(p.memberId, -p.amount, p.id)),
          ...[...absent].filter((a) => !penalties.some((p) => p.memberId === a)).map((a) => line(a, aid.payout!.penalty, null)),
        ]);
        const updated: AidRequest = { ...aid, attendance: { validatorId, at } };
        await r.aids.save(updated);
        return updated;
      }),

    // R41 : compte dans la valeur assurable, sans déduction (les soldes d'ouverture en tiennent compte).
    importInProgress: (input) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.isoDate(input.eventDate, "eventDate");
        InsuranceValidator.month(input.paidMonth, "paidMonth");
        InsuranceValidator.notFuture(input.paidMonth, currentMonth(ctx));
        InsuranceValidator.delay(input.delayMonths);
        InsuranceValidator.amount(input.sharePerMember, "sharePerMember");
        InsuranceValidator.amount(input.paidAmount, "paidAmount");
        InsuranceValidator.amount(input.activeMembers, "activeMembers");
        await mustGet(r.events.get(input.eventId), "event", input.eventId);
        await mustGet(r.members.get(input.memberId), "member", input.memberId);
        const at = nowIso(ctx);
        const aid: AidRequest = {
          id: ctx.ids.next(),
          origin: "IMPORTED",
          eventId: input.eventId,
          memberId: input.memberId,
          eventDate: input.eventDate,
          delayMonths: input.delayMonths,
          transport: null,
          penalty: null,
          status: "PAID",
          balanceAtSubmission: 0,
          validatorId: null,
          validatedAt: null,
          rejectedById: null,
          rejectionReason: null,
          rejectedAt: null,
          payout: {
            sharePerMember: input.sharePerMember,
            activeMembers: input.activeMembers,
            paidAmount: input.paidAmount,
            paidMonth: input.paidMonth,
            endMonth: addMonths(input.paidMonth, input.delayMonths),
            paidAt: at,
            fixedShare: false,
            transport: 0,
            penalty: 0,
          },
          attendance: null,
          createdAt: at,
        };
        await r.aids.save(aid);
        return aid;
      }),
  };
}
