import { fail } from "../../domain/errors";
import type { AidRequest, InsuranceMovement } from "../../domain/model";
import { assurableValueAt, canValidateAids, computePayout, insuranceBalance, isAssurable, isEventUsableOn } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { AidRequestApi } from "../api";
import type { Repositories } from "../spi";
import { activeMembers, currentMonth, mustGet, nowIso, type WorkflowContext } from "./context";
import { loadAidViews } from "./views";

function assertOpen(aid: AidRequest) {
  if (aid.status === "PAID") fail("AID_ALREADY_PAID");
  if (aid.status === "REJECTED") fail("AID_ALREADY_REJECTED");
}

async function activeMember(r: Repositories, id: string) {
  const m = await mustGet(r.members.get(id), "member", id);
  if (m.status !== "ACTIVE") fail("MEMBER_INACTIVE", { name: m.name });
  return m;
}

export function aidRequestWorkflow(ctx: WorkflowContext): AidRequestApi {
  const preview = async (r: Repositories, id: string) => {
    const aid = await mustGet(r.aids.get(id), "aid", id);
    if (aid.status !== "VALIDATED") fail(aid.status === "PAID" ? "AID_ALREADY_PAID" : "AID_NOT_VALIDATED");
    const event = await mustGet(r.events.get(aid.eventId), "event", aid.eventId);
    const active = await activeMembers(r);
    return { aid, event, active, payout: computePayout(event, active, currentMonth(ctx), nowIso(ctx), aid.delayMonths) };
  };

  return {
    list: () => ctx.uow.read((r) => loadAidViews(r, currentMonth(ctx))),

    // R11
    create: ({ eventId, memberId, eventDate, delayMonths, delayChangeConfirmed }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.isoDate(eventDate, "eventDate");
        const event = await mustGet(r.events.get(eventId), "event", eventId);
        if (!isEventUsableOn(event, eventDate)) fail("EVENT_NOT_USABLE", { label: event.label });
        // R11b : le délai prévu peut être revu pour cette aide, avec confirmation.
        const delay = delayMonths ?? event.delayMonths;
        InsuranceValidator.delay(delay);
        if (delay !== event.delayMonths && !delayChangeConfirmed)
          fail("DELAY_CHANGE_NOT_CONFIRMED", { planned: `${event.delayMonths}`, chosen: `${delay}` });
        const member = await activeMember(r, memberId);
        const aid: AidRequest = {
          id: ctx.ids.next(),
          eventId,
          memberId: member.id,
          eventDate,
          delayMonths: delay,
          status: "PENDING",
          balanceAtSubmission: insuranceBalance(await r.insuranceMovements.list({ memberId })),
          validatorId: null,
          validatedAt: null,
          rejectedById: null,
          rejectionReason: null,
          rejectedAt: null,
          payout: null,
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
        if (validatorId === aid.memberId) fail("VALIDATOR_IS_BENEFICIARY");
        const validator = await activeMember(r, validatorId);
        if (!canValidateAids(validator.role)) fail("VALIDATOR_ROLE_NOT_ALLOWED", { name: validator.name });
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
        if (aid.status === "PAID") fail("AID_ALREADY_PAID");
        const rejecter = await activeMember(r, rejectedById);
        if (!canValidateAids(rejecter.role)) fail("VALIDATOR_ROLE_NOT_ALLOWED", { name: rejecter.name });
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
          note: event.label,
        }));
        await r.insuranceMovements.add(deductions);
        const updated: AidRequest = { ...aid, status: "PAID", payout };
        await r.aids.save(updated);
        return updated;
      }),
  };
}
