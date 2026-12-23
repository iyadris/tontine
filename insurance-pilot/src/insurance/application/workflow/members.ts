import { fail } from "../../domain/errors";
import type { Correction, FundMovement, InsuranceMovement, Member, PositionAssignment } from "../../domain/model";
import type { Month } from "../../domain/month";
import { fundBalance, fundNeverNegative, periodsOverlap } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { ContributionApi, CorrectableLine, HistoryRow, ImportRow, MemberApi, MonthEntry } from "../api";
import type { Repositories } from "../spi";
import { activeMember, currentMonth, mustGet, nowIso, today, type WorkflowContext } from "./context";
import { loadMemberViews } from "./views";

function checkMonth(ctx: WorkflowContext, month: Month): void {
  InsuranceValidator.month(month);
  InsuranceValidator.notFuture(month, currentMonth(ctx));
}

/**
 * R16, R39 : un membre (jamais de poste à l'ajout) et ses soldes d'ouverture,
 * en mouvements OPENING datés de son mois d'entrée.
 */
async function createMember(
  ctx: WorkflowContext,
  r: Repositories,
  input: { name: string; phone: string | null; joinedMonth: Month; openingInsurance: number; openingFund?: number },
  field = "openingInsurance",
): Promise<Member> {
  InsuranceValidator.amount(input.openingInsurance, field, { allowZero: true });
  InsuranceValidator.amount(input.openingFund ?? 0, "openingFund", { allowZero: true });
  if ((input.openingFund ?? 0) > 0 && !(await r.fund.get())) fail("FUND_NOT_CREATED");
  const at = nowIso(ctx);
  const member: Member = {
    id: ctx.ids.next(),
    name: InsuranceValidator.required(input.name, "name"),
    phone: input.phone?.trim() || null,
    status: "ACTIVE",
    joinedMonth: input.joinedMonth,
    createdAt: at,
  };
  await r.members.save(member);
  if (input.openingInsurance > 0)
    await r.insuranceMovements.add([
      { id: ctx.ids.next(), memberId: member.id, month: member.joinedMonth, at, type: "OPENING", amount: input.openingInsurance, aidId: null, fundMovementId: null, note: null },
    ]);
  if ((input.openingFund ?? 0) > 0)
    await r.fundMovements.add([{ id: ctx.ids.next(), memberId: member.id, month: member.joinedMonth, at, type: "OPENING", amount: input.openingFund!, note: null }]);
  return member;
}

/** R25 : pas de chevauchement pour le même membre sur le même poste. */
export async function assignPosition(ctx: WorkflowContext, r: Repositories, input: { positionId: string; memberId: string; startDate: string }) {
  InsuranceValidator.period(input.startDate, null);
  await mustGet(r.positions.get(input.positionId), "position", input.positionId);
  await activeMember(r, input.memberId);
  const others = (await r.assignments.list()).filter((a) => a.memberId === input.memberId && a.positionId === input.positionId);
  if (others.some((a) => periodsOverlap(a, { startDate: input.startDate, endDate: null }))) fail("ASSIGNMENT_OVERLAP");
  const assignment: PositionAssignment = { id: ctx.ids.next(), ...input, endDate: null, createdAt: nowIso(ctx) };
  await r.assignments.save(assignment);
  return assignment;
}

export function memberWorkflow(ctx: WorkflowContext): MemberApi {
  return {
    list: () => ctx.uow.read((r) => loadMemberViews(r, currentMonth(ctx), today(ctx))),

    add: (input) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, input.joinedMonth);
        return createMember(ctx, r, input);
      }),

    // R39 : reprise d'une association existante, tout ou rien.
    importMembers: ({ month, rows }) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, month);
        if (rows.length === 0) fail("NOTHING_TO_RECORD");
        const created: Member[] = [];
        for (const [i, row] of rows.entries()) {
          const member = await createMember(ctx, r, { ...row, joinedMonth: month } as ImportRow & { joinedMonth: Month }, `row ${i + 1}`);
          if (row.position) await assignPosition(ctx, r, { ...row.position, memberId: member.id });
          created.push(member);
        }
        return created;
      }),

    update: (id, input) =>
      ctx.uow.write(async (r) => {
        const m = await mustGet(r.members.get(id), "member", id);
        const updated = { ...m, name: InsuranceValidator.required(input.name, "name"), phone: input.phone?.trim() || null };
        await r.members.save(updated);
        return updated;
      }),

    // Pas de suppression : désactivation / réactivation.
    setStatus: (id, status) =>
      ctx.uow.write(async (r) => {
        const m = await mustGet(r.members.get(id), "member", id);
        const updated = { ...m, status };
        await r.members.save(updated);
        return updated;
      }),
  };
}

/** R17, R19, R30 : montants libres, jamais avant le mois d'entrée. */
async function recordEntries(ctx: WorkflowContext, r: Repositories, rows: (MonthEntry & { month: Month })[]) {
  const lines = rows.filter((e) => e.insurance > 0 || e.fund > 0);
  if (lines.length === 0) fail("NOTHING_TO_RECORD");
  if (lines.some((e) => e.fund > 0) && !(await r.fund.get())) fail("FUND_NOT_CREATED");
  const at = nowIso(ctx);
  const ins: InsuranceMovement[] = [];
  const fm: FundMovement[] = [];
  for (const e of lines) {
    checkMonth(ctx, e.month);
    const member = await activeMember(r, e.memberId);
    if (e.month < member.joinedMonth) fail("CONTRIBUTION_BEFORE_JOIN", { name: member.name, month: member.joinedMonth });
    InsuranceValidator.amount(e.insurance, "insurance", { allowZero: true });
    InsuranceValidator.amount(e.fund, "fund", { allowZero: true });
    if (e.insurance > 0)
      ins.push({ id: ctx.ids.next(), memberId: e.memberId, month: e.month, at, type: "CONTRIBUTION", amount: e.insurance, aidId: null, fundMovementId: null, note: null });
    if (e.fund > 0) fm.push({ id: ctx.ids.next(), memberId: e.memberId, month: e.month, at, type: "CONTRIBUTION", amount: e.fund, note: null });
  }
  await r.insuranceMovements.add(ins);
  await r.fundMovements.add(fm);
  return { insurance: ins.length, fund: fm.length };
}

const correctable = (type: string): type is CorrectableLine["type"] => type === "OPENING" || type === "CONTRIBUTION";

export function contributionWorkflow(ctx: WorkflowContext): ContributionApi {
  return {
    recordMonth: ({ month, entries }) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, month);
        return recordEntries(ctx, r, entries.map((e) => ({ ...e, month })));
      }),

    // R40
    importHistory: ({ rows }) => ctx.uow.write((r) => recordEntries(ctx, r, rows as HistoryRow[])),

    // R21 : force majeure, simple trace ; le fonds ne passe jamais en négatif.
    transferFundToInsurance: ({ memberId, amount, note }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.amount(amount, "amount");
        const member = await mustGet(r.members.get(memberId), "member", memberId);
        const available = fundBalance(await r.fundMovements.list({ memberId }));
        if (amount > available) fail("FUND_INSUFFICIENT", { available, name: member.name });
        const month = currentMonth(ctx);
        const at = nowIso(ctx);
        const fundMovementId = ctx.ids.next();
        await r.fundMovements.add([{ id: fundMovementId, memberId, month, at, type: "TO_INSURANCE", amount, note: note?.trim() || null }]);
        await r.insuranceMovements.add([
          { id: ctx.ids.next(), memberId, month, at, type: "FROM_FUND", amount, aidId: null, fundMovementId, note: note?.trim() || null },
        ]);
      }),

    // R28 : ce qui a été saisi à la main ce mois-là.
    lines: (month) =>
      ctx.uow.read(async (r) => {
        const [ins, fund, members] = await Promise.all([r.insuranceMovements.list({ month }), r.fundMovements.list({ month }), r.members.list()]);
        const name = new Map(members.map((m) => [m.id, m.name]));
        const lines: CorrectableLine[] = [
          ...ins.filter((m) => correctable(m.type)).map((m) => ({ ledger: "INSURANCE" as const, movementId: m.id, memberId: m.memberId, month: m.month, type: m.type as CorrectableLine["type"], amount: m.amount, at: m.at })),
          ...fund.filter((m) => correctable(m.type)).map((m) => ({ ledger: "FUND" as const, movementId: m.id, memberId: m.memberId, month: m.month, type: m.type as CorrectableLine["type"], amount: m.amount, at: m.at })),
        ].map((l) => ({ ...l, memberName: name.get(l.memberId) ?? "?" }));
        return lines.sort((a, b) => a.memberName.localeCompare(b.memberName) || a.ledger.localeCompare(b.ledger) || a.at.localeCompare(b.at));
      }),

    // R28 à R30
    correct: ({ ledger, movementId, newAmount, reason }) =>
      ctx.uow.write(async (r) => {
        const why = InsuranceValidator.required(reason, "reason");
        InsuranceValidator.amount(newAmount, "newAmount", { allowZero: true });
        const repo = ledger === "INSURANCE" ? r.insuranceMovements : r.fundMovements;
        const movement = await mustGet<InsuranceMovement | FundMovement>(repo.get(movementId), "movement", movementId);
        if (!correctable(movement.type)) fail("MOVEMENT_NOT_CORRECTABLE");
        if (movement.amount === newAmount) fail("CORRECTION_UNCHANGED");
        if (newAmount === 0) await repo.remove(movementId);
        else await repo.setAmount(movementId, newAmount);
        if (ledger === "FUND" && !fundNeverNegative(await r.fundMovements.list({ memberId: movement.memberId }))) {
          const member = await mustGet(r.members.get(movement.memberId), "member", movement.memberId);
          fail("CORRECTION_FUND_NEGATIVE", { name: member.name });
        }
        const correction: Correction = {
          id: ctx.ids.next(),
          ledger,
          movementId,
          memberId: movement.memberId,
          month: movement.month,
          movementType: movement.type,
          oldAmount: movement.amount,
          newAmount,
          reason: why,
          at: nowIso(ctx),
        };
        await r.corrections.add(correction);
        return correction;
      }),

    corrections: (month) =>
      ctx.uow.read(async (r) => {
        const [list, members] = await Promise.all([r.corrections.list(month ? { month } : undefined), r.members.list()]);
        const name = new Map(members.map((m) => [m.id, m.name]));
        return list.map((c) => ({ ...c, memberName: name.get(c.memberId) ?? "?" })).sort((a, b) => b.at.localeCompare(a.at));
      }),
  };
}
