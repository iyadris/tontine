import { CalendarClock, Clock, FilePenLine, Plus, ShieldCheck, ShieldOff } from "lucide-react";
import type { EventTerms } from "@/insurance/domain/model";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, Button, ButtonLink, Card, EmptyState, PageHeader, SlideOver } from "@/ui";
import { createEvent, setEventStatus, updateEvent } from "@app/actions";
import { CreateEventForm, EditEventForm } from "./event-form";

export const dynamic = "force-dynamic";

const termsText = (d: Dict, t: EventTerms) =>
  t.fixedShare !== null
    ? fmt(d.changes.fixedLine, { s: money(d, t.fixedShare), n: t.delayMonths })
    : fmt(d.changes.termsLine, { a: money(d, t.amount), n: t.delayMonths });

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const sp = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const [events, members] = await Promise.all([api.events.list(), api.members.list()]);
  const activeMembers = members.filter((m) => m.status === "ACTIVE").length;

  return (
    <>
      <PageHeader
        title={d.events.title}
        subtitle={d.events.subtitle}
        actions={
          <>
            <ButtonLink href="/insurance/changes" variant="ghost" className="border border-line">
              <FilePenLine className="h-4 w-4" />
              {d.nav.changes}
            </ButtonLink>
            <ButtonLink href="/settings/events?new=1" scroll={false}>
              <Plus className="h-4 w-4" />
              {d.lists.newEvent}
            </ButtonLink>
          </>
        }
      />
      <p className="-mt-3 mb-5 text-sm text-mute">{d.events.termsHint}</p>
      <div className="grid gap-4 2xl:grid-cols-2">
          {events.length === 0 ? (
            <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title={d.events.empty} hint={d.events.emptyHint} />
          ) : (
            events.map((e) => (
              <Card key={e.id} className={e.status === "INACTIVE" ? "opacity-70" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold">{e.label}</h2>
                      {e.status === "INACTIVE" ? (
                        <Badge>{d.common.inactive}</Badge>
                      ) : !e.usableToday ? (
                        <Badge tone="warn">{d.events.notYetActive}</Badge>
                      ) : (
                        <Badge tone="ok">{d.common.active}</Badge>
                      )}
                      {e.pendingChangeId && (
                        <Badge tone="warn">
                          <Clock className="h-3 w-3" />
                          {d.events.pendingChange}
                        </Badge>
                      )}
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="text-mute">{e.fixedShare !== null ? d.events.fixedShare : d.events.amount}</dt>
                        <dd className="tabular text-base font-bold">{money(d, e.fixedShare ?? e.amount)}</dd>
                      </div>
                      <div>
                        <dt className="text-mute">{d.events.delay}</dt>
                        <dd className="text-base font-bold">
                          {e.delayMonths} {d.common.months}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-mute">{d.events.activeFrom}</dt>
                        <dd className="flex items-center gap-1 text-base font-bold">
                          <CalendarClock className="h-4 w-4 text-mute" />
                          {e.activeFrom ? dateLabel(d, e.activeFrom) : d.events.immediately}
                        </dd>
                      </div>
                    </dl>
                    {e.fixedPayoutPreview !== null && (
                      <p className="mt-3 text-sm text-primary-strong">
                        → {money(d, e.fixedShare!)} × {activeMembers} = <strong>{money(d, e.fixedPayoutPreview)}</strong>
                      </p>
                    )}
                    {e.upcoming.map((u) => (
                      <p key={u.effectiveMonth} className="mt-2 text-sm text-warn">
                        {d.events.upcoming} · {fmt(d.events.fromMonth, { m: monthLabel(d, u.effectiveMonth) })} : <strong>{termsText(d, u)}</strong>
                      </p>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3">
                  <ButtonLink href={`/insurance/changes?event=${e.id}`} variant="ghost" className="-ml-3 text-sm text-primary">
                    <FilePenLine className="h-4 w-4" />
                    {d.events.requestChange}
                  </ButtonLink>
                  <details className="open:order-last open:w-full">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">{d.events.editInfo}</summary>
                    <div className="mt-3">
                      <EditEventForm d={d} action={updateEvent} id={e.id} label={e.label} activeFrom={e.activeFrom} />
                    </div>
                  </details>
                  {e.history.length > 1 && (
                    <details className="open:order-last open:w-full">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">{d.events.terms}</summary>
                      <ol className="mt-2 flex flex-col gap-1 text-sm">
                        {e.history.map((h, i) => (
                          <li key={i} className="flex justify-between gap-3">
                            <span className="text-mute">{h.effectiveMonth ? fmt(d.events.fromMonth, { m: monthLabel(d, h.effectiveMonth) }) : d.events.origin}</span>
                            <span className="tabular font-semibold">{termsText(d, h)}</span>
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  <form action={setEventStatus} className="ml-auto">
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="status" value={e.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
                    <Button variant="ghost" className="-mr-3 text-mute">
                      {e.status === "ACTIVE" ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                      {e.status === "ACTIVE" ? d.common.deactivate : d.common.activate}
                    </Button>
                  </form>
                </div>
              </Card>
            ))
          )}
      </div>
      {sp.new === "1" && (
        <SlideOver title={d.events.create} subtitle={d.events.termsHint} closeHref="/settings/events" closeLabel={d.lists.close}>
          <CreateEventForm d={d} action={createEvent} activeMembers={activeMembers} successHref="/settings/events" />
        </SlideOver>
      )}
    </>
  );
}
