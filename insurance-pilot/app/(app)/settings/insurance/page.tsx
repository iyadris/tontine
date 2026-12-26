import { CheckCircle2, Circle, Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { addMonths } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, ButtonLink, Card, CardTitle, PageHeader, SlideOver, cn } from "@/ui";
import { validatorsFrom } from "@/ui/validators";
import { createEvent, setCeiling } from "@app/actions";
import { CreateEventForm } from "@app/(app)/insurance/events/event-form";
import { ActivationForm } from "./activation-form";
import { CeilingForm } from "@app/(app)/insurance/ceiling/ceiling-form";

export const dynamic = "force-dynamic";

/** R47, R48 : liste de contrôle, montants d'ouverture, activation ; plafond (R5). */
export default async function InsuranceSettingsPage({ searchParams }: { searchParams: Promise<{ ceiling?: string; activated?: string; event?: string }> }) {
  const sp = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const [module, config, members, periods, dash] = await Promise.all([api.association.insuranceModule(), api.config.get(), api.members.list(), api.periods.state(), api.reports.dashboard()]);
  const { settings } = module;
  const done = module.checks.filter((c) => c.ok).length;

  // Mois de démarrage possibles : du premier plafond au mois courant (R47 point 4 et 6).
  const firstCeiling = [...config.ceilings].sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth))[0]?.effectiveMonth;
  const months: string[] = [];
  // R61 : avec un mois ouvert, c'est lui ; sans mois ouvert après des clôtures, le suivant.
  const only = periods.open ?? periods.next;
  if (firstCeiling)
    for (let m = firstCeiling; m <= module.currentMonth && months.length < 36; m = addMonths(m, 1)) if (!only || m === only) months.push(m);
  const values = months.length ? (await api.reports.grid({ from: months[0]!, to: months.at(-1)! })).values : [];
  const required = Object.fromEntries(values.map((v) => [v.month, v.value]));
  const currentVersion = config.ceilings.find((v) => v.effectiveMonth <= config.currentMonth);

  return (
    <>
      <PageHeader
        title={d.activation.title}
        subtitle={d.activation.subtitle}
        actions={
          settings.insuranceActive ? (
            <Badge tone="ok" className="px-3 py-1 text-sm">
              <CheckCircle2 className="h-4 w-4" />
              {fmt(d.activation.active, { m: monthLabel(d, settings.insuranceStartMonth!) })}
            </Badge>
          ) : (
            <Badge tone="warn" className="px-3 py-1 text-sm">
              {d.activation.inactive}
            </Badge>
          )
        }
      />

      {sp.activated && settings.insuranceActive && (
        <p role="status" className="mb-5 flex items-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--ok)_12%,transparent)] px-4 py-3 text-sm font-semibold text-ok">
          <CheckCircle2 className="h-4 w-4" />
          {d.activation.done}
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6">
          {settings.insuranceActive ? (
            <Card>
              <div className="flex items-center gap-4">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--ok)_14%,transparent)] text-ok">
                  <ShieldCheck className="h-6 w-6" />
                </span>
                <div>
                  <div className="text-lg font-bold">{fmt(d.activation.active, { m: monthLabel(d, settings.insuranceStartMonth!) })}</div>
                  {settings.insuranceActivatedAt && <div className="text-sm text-mute">{fmt(d.activation.activatedOn, { d: dateLabel(d, settings.insuranceActivatedAt) })}</div>}
                </div>
                <ButtonLink href="/insurance" variant="soft" className="ml-auto">
                  {d.modules.insurance.title}
                </ButtonLink>
              </div>
            </Card>
          ) : (
            <>
              <Card>
                <CardTitle right={<Badge tone={module.ready ? "ok" : "warn"}>{fmt(d.activation.progress, { n: done, t: module.checks.length })}</Badge>}>
                  {d.activation.checklist}
                </CardTitle>
                <div className="mb-4 h-2 overflow-hidden rounded-full bg-primary-soft">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(done / module.checks.length) * 100}%` }} />
                </div>
                <ol className="flex flex-col gap-2">
                  {module.checks.map((c, i) => {
                    const text = d.activation.checks[c.key];
                    return (
                      <li key={c.key} className={cn("flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3", c.ok ? "border-line" : "border-warn/30 bg-[color-mix(in_srgb,var(--warn)_5%,transparent)]")}>
                        {c.ok ? <CheckCircle2 className="h-5 w-5 flex-none text-ok" /> : <Circle className="h-5 w-5 flex-none text-warn" />}
                        <span className="flex-1 font-semibold">
                          <span className="mr-2 text-mute">{i + 1}.</span>
                          {text.label}
                        </span>
                        <span className="tabular text-sm text-mute">{fmt(d.activation.count, { c: c.current, r: c.required })}</span>
                        {!c.ok && (
                          <Link href={text.href} scroll={false} className="text-sm font-bold text-primary hover:underline">
                            {text.fix} →
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </Card>

              <Card>
                <CardTitle hint={d.activation.openingsHint}>
                  <span className="mr-2 text-mute">6–7.</span>
                  {d.activation.stepOpenings}
                </CardTitle>
                {module.ready && months.length > 0 ? (
                  <ActivationForm
                    d={d}
                    candidates={module.candidates}
                    months={months.map((m) => ({ value: m, label: monthLabel(d, m) }))}
                    required={required}
                    validators={validatorsFrom(members.filter((m) => m.status === "ACTIVE"))}
                  />
                ) : (
                  <p className="rounded-xl bg-primary-soft/60 px-4 py-3 text-sm text-mute">{d.activation.notReady}</p>
                )}
              </Card>
            </>
          )}
        </div>

        <Card className="h-fit">
          <CardTitle
            hint={d.settings.ceilingHint}
            right={
              settings.insuranceActive ? (
                <ButtonLink href="/insurance/ceiling" variant="soft" className="min-h-9 px-3 text-sm">
                  {d.ceiling.title} →
                </ButtonLink>
              ) : (
                <ButtonLink href="/settings/insurance?ceiling=1" variant="soft" scroll={false} className="min-h-9 px-3 text-sm">
                  <Plus className="h-4 w-4" />
                  {d.lists.newCeiling}
                </ButtonLink>
              )
            }
          >
            {d.activation.ceiling}
          </CardTitle>
          <div className="tabular text-[28px] font-extrabold">{money(d, config.currentCeiling)}</div>
          <h3 className="mb-3 mt-6 text-sm font-bold text-mute">{d.settings.history}</h3>
          {config.ceilings.length === 0 ? (
            <p className="text-sm text-mute">{d.settings.noCeiling}</p>
          ) : (
            <ol className="relative flex flex-col gap-3 border-l-2 border-primary-soft pl-5">
              {config.ceilings.map((v) => {
                const state = v.effectiveMonth > config.currentMonth ? "upcoming" : v.id === currentVersion?.id ? "current" : "past";
                return (
                  <li key={v.id} className="relative">
                    <span className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-card ${state === "current" ? "bg-primary" : state === "upcoming" ? "bg-accent" : "bg-line"}`} />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular font-bold">{money(d, v.amount)}</span>
                      <span className="text-sm text-mute">{monthLabel(d, v.effectiveMonth)}</span>
                      <Badge tone={state === "current" ? "primary" : state === "upcoming" ? "warn" : "neutral"}>{d.settings[state]}</Badge>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>

      {sp.ceiling === "1" && (
        <SlideOver title={d.lists.newCeiling} subtitle={d.settings.ceilingHint} closeHref="/settings/insurance" closeLabel={d.lists.close}>
          <CeilingForm
            d={d}
            action={setCeiling}
            successHref="/settings/insurance"
            currentMonth={config.currentMonth}
            currentCeiling={config.currentCeiling}
            versions={config.ceilings.map((v) => ({ effectiveMonth: v.effectiveMonth, amount: v.amount }))}
            timeline={dash.timeline}
            inProgress={dash.inProgress}
          />
        </SlideOver>
      )}

      {/* R47 point 2 : avant l'activation, on crée l'événement sans quitter la liste de contrôle. */}
      {sp.event === "1" && (
        <SlideOver title={d.events.create} subtitle={d.events.termsHint} closeHref="/settings/insurance" closeLabel={d.lists.close}>
          <CreateEventForm d={d} action={createEvent} activeMembers={members.filter((m) => m.status === "ACTIVE").length} successHref="/settings/insurance" />
        </SlideOver>
      )}
    </>
  );
}
