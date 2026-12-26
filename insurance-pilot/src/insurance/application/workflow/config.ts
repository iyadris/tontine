import { activeMembersIn, assurableTimeline, ceilingAt, ceilingParts, assurableValueAt, insuranceBalance } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { InsuranceConfigApi } from "../api";
import { groupBy } from "./views";
import { ceilingSource, currentMonth, nowIso, type WorkflowContext } from "./context";

export function insuranceConfigWorkflow(ctx: WorkflowContext): InsuranceConfigApi {
  return {
    // R67 : le plafond ne se saisit plus, il découle des événements.
    get: () =>
      ctx.uow.read(async (r) => {
        const month = currentMonth(ctx);
        const [src, aids, fund, movements] = await Promise.all([ceilingSource(r), r.aids.list(), r.fund.get(), r.insuranceMovements.list()]);
        const byMember = groupBy(movements, (m) => m.memberId);
        return {
          currentMonth: month,
          currentCeiling: ceilingAt(src, month),
          assurableValue: assurableValueAt(src, aids, month),
          parts: ceilingParts(src, month),
          timeline: assurableTimeline(src, aids, month, 12),
          activeMembers: activeMembersIn(src.members, month),
          balances: src.members
            .filter((m) => m.status === "ACTIVE")
            .map((m) => ({ memberId: m.id, name: m.name, balance: insuranceBalance(byMember.get(m.id) ?? []) }))
            .sort((a, b) => a.name.localeCompare(b.name)),
          fund,
        };
      }),

    // R18 : un seul fonds ; le montant mensuel n'est qu'une suggestion.
    setupFund: ({ suggestedMonthly }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.amount(suggestedMonthly, "suggestedMonthly");
        const existing = await r.fund.get();
        const fund = { suggestedMonthly, createdAt: existing?.createdAt ?? nowIso(ctx) };
        await r.fund.save(fund);
        return fund;
      }),
  };
}
