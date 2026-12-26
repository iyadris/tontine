import { fail } from "../../domain/errors";
import type { AssociationSettings, InsuranceMovement, OpeningWaiver } from "../../domain/model";
import { assurableValueAt, canValidateOn, ceilingAt, insuranceBalance } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { AssociationApi, ReadinessCheck } from "../api";
import type { Repositories } from "../spi";
import { currentMonth, loadSettings, nowIso, today, type WorkflowContext } from "./context";
import { openingWaiver } from "./members";
import { loadPeriods, openPeriod } from "./periods";

/** R47, points 1 à 5 : ce qui doit exister avant de saisir les montants d'ouverture. */
async function readiness(ctx: WorkflowContext, r: Repositories): Promise<ReadinessCheck[]> {
  const [members, events, fund, ceilings, assignments, positions] = await Promise.all([
    r.members.list(),
    r.events.list(),
    r.fund.get(),
    r.ceilings.list(),
    r.assignments.list(),
    r.positions.list(),
  ]);
  const active = members.filter((m) => m.status === "ACTIVE");
  const validators = active.filter((m) => canValidateOn(m.id, assignments, positions, today(ctx)));
  return [
    { key: "MEMBERS", ok: active.length >= 2, current: active.length, required: 2 },
    { key: "EVENT", ok: events.some((e) => e.status === "ACTIVE"), current: events.filter((e) => e.status === "ACTIVE").length, required: 1 },
    { key: "FUND", ok: fund !== null, current: fund ? 1 : 0, required: 1 },
    { key: "CEILING", ok: ceilings.length > 0, current: ceilings.length, required: 1 },
    { key: "VALIDATORS", ok: validators.length >= 2, current: validators.length, required: 2 },
  ];
}

export function associationWorkflow(ctx: WorkflowContext): AssociationApi {
  return {
    get: () => ctx.uow.read(loadSettings),

    rename: (name) =>
      ctx.uow.write(async (r) => {
        const settings = { ...(await loadSettings(r)), name: InsuranceValidator.required(name, "associationName") };
        await r.settings.save(settings);
        return settings;
      }),

    insuranceModule: () =>
      ctx.uow.read(async (r) => {
        const [settings, checks, members, movements] = await Promise.all([loadSettings(r), readiness(ctx, r), r.members.list(), r.insuranceMovements.list()]);
        return {
          settings,
          checks,
          ready: checks.every((c) => c.ok),
          currentMonth: currentMonth(ctx),
          candidates: members
            .filter((m) => m.status === "ACTIVE")
            .map((m) => ({ memberId: m.id, name: m.name, joinedMonth: m.joinedMonth, balance: insuranceBalance(movements.filter((x) => x.memberId === m.id)) }))
            .sort((a, b) => a.name.localeCompare(b.name)),
        };
      }),

    // R47, R48 : tout ou rien, une seule fois.
    activateInsurance: ({ startMonth, openings }) =>
      ctx.uow.write(async (r) => {
        const settings = await loadSettings(r);
        if (settings.insuranceActive) fail("INSURANCE_ALREADY_ACTIVE");
        InsuranceValidator.month(startMonth, "startMonth");
        InsuranceValidator.notFuture(startMonth, currentMonth(ctx));
        const missing = (await readiness(ctx, r)).find((c) => !c.ok);
        if (missing) fail("INSURANCE_NOT_READY", { key: missing.key });
        const [ceilings, aids, members, movements] = await Promise.all([r.ceilings.list(), r.aids.list(), r.members.list(), r.insuranceMovements.list()]);
        if (ceilingAt(ceilings, startMonth) === 0) fail("INSURANCE_NOT_READY", { key: "CEILING" });
        // R61 : le mois de démarrage est le mois ouvert ; sans mois ouvert, l'activation l'ouvre.
        const periods = await loadPeriods(r);
        if (periods.open && periods.open !== startMonth) fail("INSURANCE_START_NOT_OPEN", { month: periods.open });
        if (!periods.open) await openPeriod(ctx, r, startMonth);
        const active = members.filter((m) => m.status === "ACTIVE");
        for (const o of openings) if (!active.some((m) => m.id === o.memberId)) fail("NOT_FOUND", { entity: "member", id: o.memberId });

        const at = nowIso(ctx);
        const required = assurableValueAt(ceilings, aids, startMonth);
        const added: InsuranceMovement[] = [];
        const waivers: OpeningWaiver[] = [];
        for (const m of active) {
          const o = openings.find((x) => x.memberId === m.id);
          const amount = o?.amount ?? 0;
          InsuranceValidator.amount(amount, "openingInsurance", { allowZero: true });
          const opened = insuranceBalance(movements.filter((x) => x.memberId === m.id)) + amount;
          const waiver = await openingWaiver(ctx, r, { memberId: m.id, memberName: m.name, required, opened, waiver: o?.waiver });
          if (waiver) waivers.push(waiver);
          if (amount > 0) {
            const month = m.joinedMonth > startMonth ? m.joinedMonth : startMonth;
            added.push({ id: ctx.ids.next(), memberId: m.id, month, at, type: "OPENING", amount, aidId: null, fundMovementId: null, reversesId: null, note: null });
          }
        }
        await r.insuranceMovements.add(added);
        for (const w of waivers) await r.waivers.add(w);
        const activated: AssociationSettings = { ...settings, insuranceActive: true, insuranceStartMonth: startMonth, insuranceActivatedAt: at };
        await r.settings.save(activated);
        return activated;
      }),
  };
}
