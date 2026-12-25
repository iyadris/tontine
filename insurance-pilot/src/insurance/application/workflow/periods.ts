import { fail } from "../../domain/errors";
import type { PeriodEvent } from "../../domain/model";
import type { Month } from "../../domain/month";
import { periodState } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { PeriodApi, PeriodSummary } from "../api";
import type { Repositories } from "../spi";
import { assertValidator, currentMonth, nowIso, type WorkflowContext } from "./context";

export const loadPeriods = async (r: Repositories) => periodState(await r.periods.list());

/**
 * R57 : la première fois, n'importe quel mois jusqu'au mois courant ; ensuite le mois
 * qui suit le dernier mois clôturé, jamais dans le futur ; jamais deux mois ouverts.
 */
export async function openPeriod(ctx: WorkflowContext, r: Repositories, month: Month): Promise<PeriodEvent> {
  InsuranceValidator.month(month);
  InsuranceValidator.notFuture(month, currentMonth(ctx));
  const state = await loadPeriods(r);
  if (state.open) fail("PERIOD_ALREADY_OPEN", { month: state.open });
  if (!state.first && month !== state.next) fail("PERIOD_NOT_NEXT", { month: state.next! });
  const event: PeriodEvent = { id: ctx.ids.next(), month, action: "OPEN", byId: null, reason: null, at: nowIso(ctx) };
  await r.periods.add(event);
  return event;
}

/** Ce qu'un mois a reçu : totaux nets (correctifs déduits) et membres sans aucune saisie. */
async function summaryOf(r: Repositories, month: Month): Promise<PeriodSummary> {
  const [ins, fund, members] = await Promise.all([r.insuranceMovements.list({ month }), r.fundMovements.list({ month }), r.members.list()]);
  const contrib = <T extends { type: string }>(list: T[]) => list.filter((m) => m.type === "CONTRIBUTION");
  const ci = contrib(ins);
  const cf = contrib(fund);
  const paid = new Set([...ci, ...cf].map((m) => m.memberId));
  const expected = members.filter((m) => m.status === "ACTIVE" && m.joinedMonth <= month);
  return {
    month,
    insurance: ci.reduce((s, m) => s + m.amount, 0),
    fund: cf.reduce((s, m) => s + m.amount, 0),
    lines: ci.length + cf.length,
    members: expected.length,
    missing: expected.filter((m) => !paid.has(m.id)).map((m) => ({ memberId: m.id, name: m.name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export function periodWorkflow(ctx: WorkflowContext): PeriodApi {
  return {
    state: () =>
      ctx.uow.read(async (r) => {
        const [events, members] = await Promise.all([r.periods.list(), r.members.list()]);
        const state = periodState(events);
        const name = new Map(members.map((m) => [m.id, m.name]));
        const months = [...new Set(events.map((e) => e.month))].sort().reverse();
        return {
          ...state,
          currentMonth: currentMonth(ctx),
          periods: months.map((month) => ({
            month,
            status: state.open === month ? ("OPEN" as const) : ("CLOSED" as const),
            events: events.filter((e) => e.month === month).map((e) => ({ ...e, byName: e.byId ? (name.get(e.byId) ?? "?") : null })),
          })),
        };
      }),

    open: (month) => ctx.uow.write((r) => openPeriod(ctx, r, month)),

    summary: (month) => ctx.uow.read((r) => summaryOf(r, month)),

    // R59 : un valideur clôture le mois ouvert, après en avoir vu le récapitulatif.
    close: ({ month, validatorId }) =>
      ctx.uow.write(async (r) => {
        const state = await loadPeriods(r);
        if (state.open !== month) fail("PERIOD_NOT_OPEN", { month: state.open ?? "" });
        await assertValidator(ctx, r, validatorId);
        const event: PeriodEvent = { id: ctx.ids.next(), month, action: "CLOSE", byId: validatorId, reason: null, at: nowIso(ctx) };
        await r.periods.add(event);
        return event;
      }),

    // R60 : rouvrir un mois clôturé, quand aucun autre n'est ouvert, avec un valideur et un motif.
    reopen: ({ month, validatorId, reason }) =>
      ctx.uow.write(async (r) => {
        const why = InsuranceValidator.required(reason, "reason");
        const state = await loadPeriods(r);
        if (state.open) fail("PERIOD_ALREADY_OPEN", { month: state.open });
        if (!state.closed.includes(month)) fail("PERIOD_NOT_CLOSED", { month });
        await assertValidator(ctx, r, validatorId);
        const event: PeriodEvent = { id: ctx.ids.next(), month, action: "REOPEN", byId: validatorId, reason: why, at: nowIso(ctx) };
        await r.periods.add(event);
        return event;
      }),
  };
}
