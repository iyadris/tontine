import { ArrowRight, CalendarCheck2, CalendarClock, CalendarPlus, History, Lock, RotateCcw, UserX } from "lucide-react";
import { addMonths, type Month } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Badge, ButtonLink, Card, CardTitle, Field, Input, PageHeader, Select, SlideOver } from "@/ui";
import { ValidatorForm } from "@/ui/validator-form";
import { validatorsFrom } from "@/ui/validators";
import { closePeriod, openPeriod, reopenPeriod } from "@app/actions";
import { Guide } from "@/ui/guide";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

const BASE = "/settings/periods";

/** R56 à R60 : un seul mois ouvert, pour tous les modules ; clôture et réouverture par un valideur. */
export default async function PeriodsPage({ searchParams }: { searchParams: Promise<{ close?: string; reopen?: string }> }) {
  const sp = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const setup = await api.association.setup();
  const [state, members] = await Promise.all([api.periods.state(), api.members.list()]);
  const validators = validatorsFrom(members.filter((m) => m.status === "ACTIVE"));
  const summary = sp.close && state.open ? await api.periods.summary(state.open) : null;
  const reopening = !state.open && sp.reopen && state.closed.includes(sp.reopen) ? sp.reopen : null;
  // Première ouverture : les douze derniers mois, jusqu'au mois en cours.
  const choices: Month[] = Array.from({ length: 12 }, (_, i) => addMonths(state.currentMonth, -i));

  return (
    <>
      <PageHeader title={d.periods.title} subtitle={d.periods.subtitle} />
      <Guide d={d} tips={setupTips(d, setup, ["validators"], "/settings/periods")} className="mb-5" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card className="h-fit">
          {state.open ? (
            <div className="flex flex-col gap-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-mute">{d.periods.current}</div>
                  <div className="mt-1 text-3xl font-bold capitalize">{monthLabel(d, state.open)}</div>
                  <p className="mt-1 text-sm text-mute">{d.periods.openHint}</p>
                </div>
                <Badge tone="ok" className="gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {d.periods.status.OPEN}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={`/insurance/entries?month=${state.open}`} variant="soft">
                  {d.periods.goEntries}
                  <ArrowRight className="h-4 w-4" />
                </ButtonLink>
                <ButtonLink href={`${BASE}?close=1`} scroll={false}>
                  <Lock className="h-4 w-4" />
                  {d.periods.close}
                </ButtonLink>
              </div>
            </div>
          ) : state.first ? (
            <ActionForm action={openPeriod} className="flex flex-col gap-4">
              <CardTitle hint={d.periods.firstHint}>{d.periods.firstTitle}</CardTitle>
              <Field label={d.periods.month}>
                <Select id="period-month" name="month" defaultValue={state.currentMonth}>
                  {choices.map((m) => (
                    <option key={m} value={m}>
                      {monthLabel(d, m)}
                    </option>
                  ))}
                </Select>
              </Field>
              <SubmitButton>
                <CalendarPlus className="h-4 w-4" />
                {fmt(d.periods.open, { month: "" }).trim()}
              </SubmitButton>
            </ActionForm>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-soft text-primary">
                  <CalendarClock className="h-5 w-5" />
                </span>
                <div>
                  <div className="font-bold">{d.periods.none}</div>
                  <div className="text-sm text-mute">{fmt(d.periods.nextHint, { month: monthLabel(d, state.next!) })}</div>
                </div>
              </div>
              {state.next! <= state.currentMonth ? (
                <ActionForm action={openPeriod}>
                  <input type="hidden" name="month" value={state.next!} />
                  <SubmitButton>
                    <CalendarPlus className="h-4 w-4" />
                    {fmt(d.periods.open, { month: monthLabel(d, state.next!) })}
                  </SubmitButton>
                </ActionForm>
              ) : (
                <p className="rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-strong">{fmt(d.periods.notYet, { month: monthLabel(d, state.next!) })}</p>
              )}
            </div>
          )}
        </Card>

        <Card className="h-fit">
          <CardTitle>
            <span className="flex items-center gap-2">
              <History className="h-4 w-4 text-mute" />
              {d.periods.history}
            </span>
          </CardTitle>
          {state.periods.length === 0 ? (
            <p className="text-sm text-mute">{d.periods.noHistory}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {state.periods.map((p) => (
                <li key={p.month} className="rounded-xl border border-line px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold capitalize">{monthLabel(d, p.month)}</span>
                    <span className="flex items-center gap-2">
                      {p.status === "CLOSED" && !state.open && (
                        <ButtonLink href={`${BASE}?reopen=${p.month}`} scroll={false} variant="ghost" className="min-h-8 px-2 text-sm text-primary">
                          <RotateCcw className="h-3.5 w-3.5" />
                          {d.periods.reopen}
                        </ButtonLink>
                      )}
                      <Badge tone={p.status === "OPEN" ? "ok" : "neutral"}>{d.periods.status[p.status]}</Badge>
                    </span>
                  </div>
                  <ol className="mt-2 flex flex-col gap-1 text-xs text-mute">
                    {p.events.map((e) => (
                      <li key={e.id}>
                        <span className="font-semibold text-ink">{d.periods.actions[e.action]}</span> · {dateLabel(d, e.at)}
                        {e.byName && ` · ${fmt(d.periods.by, { name: e.byName })}`}
                        {e.reason && ` · « ${e.reason} »`}
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          )}
          {state.open && state.closed.length > 0 && <p className="mt-3 text-xs text-mute">{d.periods.reopenBlocked}</p>}
        </Card>
      </div>

      {summary && state.open && (
        <SlideOver title={fmt(d.periods.closeTitle, { month: monthLabel(d, state.open) })} subtitle={d.periods.closeHint} closeHref={BASE} closeLabel={d.lists.close}>
          <div className="mb-5 grid grid-cols-3 gap-2">
            <Figure label={d.periods.insurance} value={money(d, summary.insurance)} />
            <Figure label={d.periods.fund} value={money(d, summary.fund)} />
            <Figure label={d.periods.lines} value={String(summary.lines)} />
          </div>
          <div className="mb-5 rounded-xl border border-line px-4 py-3">
            {summary.missing.length === 0 ? (
              <p className="flex items-center gap-2 text-sm font-medium text-ok">
                <CalendarCheck2 className="h-4 w-4" />
                {d.periods.allPaid}
              </p>
            ) : (
              <>
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-warn">
                  <UserX className="h-4 w-4" />
                  {fmt(d.periods.missingTitle, { n: summary.missing.length, t: summary.members })}
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {summary.missing.map((m) => (
                    <li key={m.memberId}>
                      <Badge>{m.name}</Badge>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <ValidatorForm
            d={d}
            action={closePeriod}
            id={state.open}
            validators={validators}
            confirmPrefix={d.periods.confirmClose}
            submitLabel={d.periods.close}
            icon={<Lock className="h-4 w-4" />}
            successHref={BASE}
          />
        </SlideOver>
      )}

      {reopening && (
        <SlideOver title={fmt(d.periods.reopenTitle, { month: monthLabel(d, reopening) })} subtitle={d.periods.reopenHint} closeHref={BASE} closeLabel={d.lists.close}>
          <ValidatorForm
            d={d}
            action={reopenPeriod}
            id={reopening}
            validators={validators}
            confirmPrefix={d.periods.confirmReopen}
            submitLabel={d.periods.reopen}
            icon={<RotateCcw className="h-4 w-4" />}
            successHref={BASE}
          >
            <Field label={d.periods.reopenReason}>
              <Input id="reopen-reason" name="reason" required />
            </Field>
          </ValidatorForm>
        </SlideOver>
      )}
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-primary-soft/50 px-3 py-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-mute">{label}</div>
      <div className="tabular font-bold">{value}</div>
    </div>
  );
}
