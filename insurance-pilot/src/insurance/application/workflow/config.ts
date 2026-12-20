import { fail } from "../../domain/errors";
import { assurableValueAt, ceilingAt } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { InsuranceConfigApi } from "../api";
import { currentMonth, nowIso, type WorkflowContext } from "./context";

export function insuranceConfigWorkflow(ctx: WorkflowContext): InsuranceConfigApi {
  return {
    get: () =>
      ctx.uow.read(async (r) => {
        const month = currentMonth(ctx);
        const [ceilings, aids, fund] = await Promise.all([r.ceilings.list(), r.aids.list(), r.fund.get()]);
        return {
          currentMonth: month,
          ceilings: [...ceilings].sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth)),
          currentCeiling: ceilingAt(ceilings, month),
          assurableValue: assurableValueAt(ceilings, aids, month),
          fund,
        };
      }),

    // R5 : à partir d'un mois choisi, jamais antidaté. R6 : les parts des aides en cours sont figées.
    setCeiling: ({ effectiveMonth, amount }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.month(effectiveMonth, "effectiveMonth");
        InsuranceValidator.amount(amount, "amount");
        if (effectiveMonth < currentMonth(ctx)) fail("CEILING_BACKDATED", { month: effectiveMonth });
        const existing = (await r.ceilings.list()).find((v) => v.effectiveMonth === effectiveMonth);
        const version = { id: existing?.id ?? ctx.ids.next(), effectiveMonth, amount, createdAt: nowIso(ctx) };
        await r.ceilings.save(version);
        return version;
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
