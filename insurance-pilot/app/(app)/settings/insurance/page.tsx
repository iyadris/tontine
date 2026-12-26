import { CheckCircle2, Circle, Plus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { addMonths } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, ButtonLink, Card, CardTitle, PageHeader, SlideOver, cn } from "@/ui";
import { validatorsFrom } from "@/ui/validators";
import { createEvent } from "@app/actions";
import { ImpactNotice, type ImpactParams } from "@/ui/impact";
import { CreateEventForm } from "@app/(app)/insurance/events/event-form";
import { ActivationForm } from "./activation-form";

export const dynamic = "force-dynamic";

/** R47, R48 : liste de contrôle, montants d'ouverture, activation ; plafond calculé des événements (R67). */
export default async function InsuranceSettingsPage({ searchParams }: { searchParams: Promise<ImpactParams & { activated?: string; event?: string }> }) {
  const sp = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const [module, config, members, periods] = await Promise.all([api.association.insuranceModule(), api.config.get(), api.members.list(), api.periods.state()]);
  const { settings } = module;
  const done = module.checks.filter((c) => c.ok).length;

  // Mois de démarrage possibles (R47 point 4 et 6) : les 12 derniers mois dont le plafond est positif (R67).
  // R61 : avec un mois ouvert, c'est lui ; sans mois ouvert après des clôtures, le suivant.
  const only = periods.open ?? periods.next;
  const candidates = only ? [only] : Array.from({ length: 12 }, (_, i) => addMonths(module.currentMonth, i - 11));
  const grid = (await api.reports.grid({ from: candidates[0]!, to: candidates.at(-1)! })).values;
  const months = candidates.filter((m) => (grid.find((v) => v.month === m)?.ceiling ?? 0) > 0);
  const required = Object.fromEntries(grid.map((v) => [v.month, v.value]));
  const outlook = { currentMonth: config.currentMonth, timeline: config.timeline, balances: config.balances.map((b) => b.balance), activeMembers: config.activeMembers };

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
      <ImpactNotice d={d} sp={sp} closeHref="/settings/insurance" />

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
            hint={d.impact.ceilingHint}
            right={
              settings.insuranceActive ? (
                <ButtonLink href="/insurance/events" variant="soft" className="min-h-9 px-3 text-sm">
                  {d.impact.manage}
                </ButtonLink>
              ) : (
                <ButtonLink href="/settings/insurance?event=1" variant="soft" scroll={false} className="min-h-9 px-3 text-sm">
                  <Plus className="h-4 w-4" />
                  {d.lists.newEvent}
                </ButtonLink>
              )
            }
          >
            {d.impact.ceiling}
          </CardTitle>
          <div className="tabular text-[28px] font-extrabold">{money(d, config.currentCeiling)}</div>
          <div className="text-sm text-mute">
            {d.impact.valueTitle} : <strong className="tabular text-ink">{money(d, config.assurableValue)}</strong>
          </div>
          <h3 className="mb-2 mt-6 text-sm font-bold text-mute">{d.impact.parts}</h3>
          {config.parts.length === 0 ? (
            <p className="text-sm text-mute">{d.impact.noEvents}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-xl border border-line text-sm">
              {config.parts.map((p) => (
                <li key={p.eventId} className="flex justify-between gap-3 px-3 py-2">
                  <span>{p.label}</span>
                  <span className="tabular font-semibold">{money(d, p.share)}</span>
                </li>
              ))}
              <li className="flex justify-between gap-3 bg-primary-soft/40 px-3 py-2 font-bold">
                <span>{d.common.total}</span>
                <span className="tabular">{money(d, config.currentCeiling)}</span>
              </li>
            </ul>
          )}
        </Card>
      </div>

      {/* R47 point 2 : avant l'activation, on crée l'événement sans quitter la liste de contrôle. */}
      {sp.event === "1" && (
        <SlideOver title={d.events.create} subtitle={d.events.termsHint} closeHref="/settings/insurance" closeLabel={d.lists.close}>
          <CreateEventForm d={d} action={createEvent} activeMembers={members.filter((m) => m.status === "ACTIVE").length} back="/settings/insurance" outlook={outlook} />
        </SlideOver>
      )}
    </>
  );
}
