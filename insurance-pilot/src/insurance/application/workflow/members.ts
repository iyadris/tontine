import { fail } from "../../domain/errors";
import type { InsuranceMovement, Member } from "../../domain/model";
import type { Month } from "../../domain/month";
import { fundBalance } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { ContributionApi, MemberApi } from "../api";
import type { Repositories } from "../spi";
import { currentMonth, mustGet, nowIso, type WorkflowContext } from "./context";
import { loadMemberViews } from "./views";

function newMember(
  ctx: WorkflowContext,
  input: { name: string; phone: string | null; role?: string; joinedMonth: Month },
): Member {
  return {
    id: ctx.ids.next(),
    name: InsuranceValidator.required(input.name, "name"),
    phone: input.phone?.trim() || null,
    status: "ACTIVE",
    role: InsuranceValidator.role(input.role ?? "MEMBER"),
    joinedMonth: input.joinedMonth,
    createdAt: nowIso(ctx),
  };
}

/** R16 : le montant d'ouverture devient un mouvement OPENING daté du mois choisi. */
function opening(ctx: WorkflowContext, member: Member, amount: number): InsuranceMovement[] {
  return amount > 0
    ? [{ id: ctx.ids.next(), memberId: member.id, month: member.joinedMonth, at: nowIso(ctx), type: "OPENING", amount, aidId: null, fundMovementId: null, note: null }]
    : [];
}

function checkMonth(ctx: WorkflowContext, month: Month): void {
  InsuranceValidator.month(month);
  InsuranceValidator.notFuture(month, currentMonth(ctx));
}

async function activeMember(r: Repositories, id: string): Promise<Member> {
  const m = await mustGet(r.members.get(id), "member", id);
  if (m.status !== "ACTIVE") fail("MEMBER_INACTIVE", { name: m.name });
  return m;
}

export function memberWorkflow(ctx: WorkflowContext): MemberApi {
  return {
    list: () => ctx.uow.read((r) => loadMemberViews(r, currentMonth(ctx))),

    add: (input) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, input.joinedMonth);
        InsuranceValidator.amount(input.openingInsurance, "openingInsurance", { allowZero: true });
        const member = newMember(ctx, input);
        await r.members.save(member);
        await r.insuranceMovements.add(opening(ctx, member, input.openingInsurance));
        return member;
      }),

    importMembers: ({ month, rows }) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, month);
        if (rows.length === 0) fail("NOTHING_TO_RECORD");
        const created: Member[] = [];
        for (const [i, row] of rows.entries()) {
          InsuranceValidator.amount(row.openingInsurance, `row ${i + 1}`, { allowZero: true });
          const member = newMember(ctx, { ...row, joinedMonth: month });
          await r.members.save(member);
          await r.insuranceMovements.add(opening(ctx, member, row.openingInsurance));
          created.push(member);
        }
        return created;
      }),

    update: (id, input) =>
      ctx.uow.write(async (r) => {
        const m = await mustGet(r.members.get(id), "member", id);
        const updated = {
          ...m,
          name: InsuranceValidator.required(input.name, "name"),
          phone: input.phone?.trim() || null,
          role: InsuranceValidator.role(input.role),
        };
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

export function contributionWorkflow(ctx: WorkflowContext): ContributionApi {
  return {
    // R17 / R19 : montants libres, assurance et fonds saisis ensemble pour un mois.
    recordMonth: ({ month, entries }) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, month);
        const lines = entries.filter((e) => e.insurance > 0 || e.fund > 0);
        if (lines.length === 0) fail("NOTHING_TO_RECORD");
        const fund = await r.fund.get();
        if (lines.some((e) => e.fund > 0) && !fund) fail("FUND_NOT_CREATED");
        const at = nowIso(ctx);
        const ins: InsuranceMovement[] = [];
        const fm = [];
        for (const e of lines) {
          await activeMember(r, e.memberId);
          InsuranceValidator.amount(e.insurance, "insurance", { allowZero: true });
          InsuranceValidator.amount(e.fund, "fund", { allowZero: true });
          if (e.insurance > 0)
            ins.push({ id: ctx.ids.next(), memberId: e.memberId, month, at, type: "CONTRIBUTION", amount: e.insurance, aidId: null, fundMovementId: null, note: null });
          if (e.fund > 0)
            fm.push({ id: ctx.ids.next(), memberId: e.memberId, month, at, type: "CONTRIBUTION" as const, amount: e.fund, note: null });
        }
        await r.insuranceMovements.add(ins);
        await r.fundMovements.add(fm);
        return { insurance: ins.length, fund: fm.length };
      }),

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
  };
}
