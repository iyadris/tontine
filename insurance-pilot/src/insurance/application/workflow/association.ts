import { canValidateOn, ceilingAt } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { AssociationApi } from "../api";
import { currentMonth, loadSettings, today, type WorkflowContext } from "./context";
import { loadPeriods } from "./periods";

export function associationWorkflow(ctx: WorkflowContext): AssociationApi {
  return {
    get: () => ctx.uow.read(loadSettings),

    rename: (name) =>
      ctx.uow.write(async (r) => {
        const settings = { ...(await loadSettings(r)), name: InsuranceValidator.required(name, "associationName") };
        await r.settings.save(settings);
        return settings;
      }),

    // R101 : un affichage, aucun montant enregistré ne change.
    setShortAmounts: (shortAmounts) =>
      ctx.uow.write(async (r) => {
        const settings = { ...(await loadSettings(r)), shortAmounts };
        await r.settings.save(settings);
        return settings;
      }),

    // R73 : un état des lieux, jamais une condition.
    setup: () =>
      ctx.uow.read(async (r) => {
        const [members, events, fund, ceilings, assignments, positions, periods] = await Promise.all([
          r.members.list(),
          r.events.list(),
          r.fund.get(),
          r.ceilings.list(),
          r.assignments.list(),
          r.positions.list(),
          loadPeriods(ctx, r),
        ]);
        const active = members.filter((m) => m.status === "ACTIVE");
        return {
          members: active.length,
          events: events.filter((e) => e.status === "ACTIVE").length,
          fund: fund !== null,
          ceiling: ceilingAt(ceilings, currentMonth(ctx)),
          validators: active.filter((m) => canValidateOn(m.id, assignments, positions, today(ctx))).length,
          openMonth: periods.open,
          currentMonth: currentMonth(ctx),
        };
      }),
  };
}
