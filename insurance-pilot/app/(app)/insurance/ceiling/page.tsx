import { HandCoins, Plus, ShieldCheck, TrendingUp } from "lucide-react";
import { addMonths } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, ButtonLink, Card, CardTitle, PageHeader, SlideOver, Stat } from "@/ui";
import { setCeiling } from "@app/actions";
import { CeilingForm } from "./ceiling-form";
import { Guide } from "@/ui/guide";
import { safeFrom, withParams } from "@/ui/return-to";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

/** R1, R5, R6 : le plafond d'assurance, ses réévaluations datées, et la valeur assurable qui en découle. */
export default async function CeilingPage({ searchParams }: { searchParams: Promise<{ new?: string; from?: string }> }) {
  const sp = await searchParams;
  const from = safeFrom(sp.from);
  const d = await getDict();
  const api = await insurance();
  const setup = await api.association.setup();
  const [config, dash] = await Promise.all([api.config.get(), api.reports.dashboard()]);
  const currentVersion = config.ceilings.find((v) => v.effectiveMonth <= config.currentMonth);
  const next = dash.timeline.find((p) => p.value !== dash.assurableValue);
  const reduction = dash.ceiling - dash.assurableValue;

  return (
    <>
      <PageHeader
        title={d.ceiling.title}
        subtitle={d.ceiling.subtitle}
        actions={
          <ButtonLink href="/insurance/ceiling?new=1" scroll={false}>
            <Plus className="h-4 w-4" />
            {config.ceilings.length === 0 ? d.guide.ceilingCta : d.ceiling.reevaluate}
          </ButtonLink>
        }
      />
      <Guide d={d} tips={setupTips(d, setup, ["ceiling"], "/insurance/ceiling")} className="mb-5" />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Stat icon={<ShieldCheck className="h-4 w-4" />} label={d.ceiling.current} value={money(d, dash.ceiling)} detail={currentVersion ? fmt(d.ceiling.since, { m: monthLabel(d, currentVersion.effectiveMonth) }) : d.settings.noCeiling} />
        <Stat icon={<HandCoins className="h-4 w-4" />} label={d.ceiling.reduction} value={money(d, reduction)} detail={fmt(d.ceiling.aidsCount, { n: dash.inProgress.length })} />
        <Stat
          tone="hero"
          icon={<TrendingUp className="h-4 w-4" />}
          label={d.ceiling.value}
          value={money(d, dash.assurableValue)}
          detail={next ? fmt(d.ceiling.next, { v: money(d, next.value), m: monthLabel(d, next.month) }) : d.ceiling.stable}
        />
      </div>

      {config.ceilings.length > 0 && (
        <Card className="mb-4">
          <CardTitle
            hint={d.extras.hint}
            right={
              <ButtonLink href="/insurance/ceiling?new=1" variant="ghost" scroll={false} className="-mr-2 min-h-9 px-2 text-sm">
                {d.common.edit}
              </ButtonLink>
            }
          >
            {d.extras.title}
          </CardTitle>
          <dl className="grid gap-4 sm:grid-cols-2">
            {(
              [
                [d.extras.transport, config.currentTransport, d.extras.transportHint],
                [d.extras.penalty, config.currentPenalty, d.extras.penaltyHint],
              ] as const
            ).map(([label, amount, hint]) => (
              <div key={label}>
                <dt className="text-sm font-semibold text-mute">{label}</dt>
                <dd className="tabular text-lg font-bold">{money(d, amount)}</dd>
                <dd className="text-xs text-mute">{hint}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle hint={d.ceiling.inProgressHint}>{d.ceiling.inProgress}</CardTitle>
          {dash.inProgress.length === 0 ? (
            <p className="text-sm text-mute">{d.ceiling.noAid}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {dash.inProgress.map((a) => (
                <li key={a.aidId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2.5">
                  <div>
                    <div className="font-semibold">{a.eventLabel}</div>
                    <div className="text-xs text-mute">
                      {a.memberName} · {fmt(d.ceiling.paidIn, { m: monthLabel(d, a.paidMonth) })}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="tabular font-bold">−{money(d, a.sharePerMember)}</div>
                    <div className="text-xs text-mute">{fmt(d.ceiling.until, { m: monthLabel(d, addMonths(a.endMonth, -1)) })}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle hint={d.settings.ceilingHint}>{d.settings.history}</CardTitle>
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
                    <div className="tabular text-xs text-mute">{fmt(d.extras.line, { t: money(d, v.transport), p: money(d, v.penalty) })}</div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>

      {sp.new === "1" && (
        <SlideOver title={d.ceiling.reevaluate} subtitle={d.settings.ceilingHint} closeHref={from ?? "/insurance/ceiling"} closeLabel={d.lists.close}>
          <CeilingForm
            d={d}
            action={setCeiling}
            successHref={withParams(from ?? "/insurance/ceiling", { flash: "ceiling" })}
            currentMonth={config.currentMonth}
            currentCeiling={config.currentCeiling}
            versions={config.ceilings}
            timeline={dash.timeline}
            inProgress={dash.inProgress}
          />
        </SlideOver>
      )}
    </>
  );
}
