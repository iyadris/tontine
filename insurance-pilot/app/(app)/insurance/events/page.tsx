import { ArrowRight, CalendarClock, Check, Clock, FilePenLine, Pencil, Plus, ShieldCheck, ShieldOff, TriangleAlert } from "lucide-react";
import type { ChangeRequestView, EventView } from "@/insurance/application/api";
import type { EventTerms } from "@/insurance/domain/model";
import { monthOf } from "@/insurance/domain/month";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, Segmented, SlideOver, th, td, Table } from "@/ui";
import { ActionForm, SubmitButton } from "@/ui/client";
import { CeilingBanner, ImpactNotice, type ImpactParams } from "@/ui/impact";
import { RejectForm, ValidatorForm } from "@/ui/validator-form";
import { validatorsFrom } from "@/ui/validators";
import { applyChange, createChange, createEvent, rejectChange, setEventStatus, updateEvent } from "@app/actions";
import { ChangeRequestForm, CreateEventForm, EditEventForm } from "./event-form";

export const dynamic = "force-dynamic";

const termsText = (d: Dict, t: EventTerms) =>
  t.fixedShare !== null
    ? fmt(d.changes.fixedLine, { s: money(d, t.fixedShare), n: t.delayMonths })
    : fmt(d.changes.termsLine, { a: money(d, t.amount), n: t.delayMonths });

type Sp = ImpactParams & { view?: string; new?: string; change?: string; edit?: string; handle?: string };

/** Événements assurables et leurs modifications, dans un seul tableau (R35, R36). */
export default async function EventsPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const view = sp.view === "requests" ? "requests" : "events";
  const base = view === "requests" ? "/insurance/events?view=requests" : "/insurance/events";
  const panel = (k: string, v: string) => `/insurance/events?${new URLSearchParams({ ...(view === "requests" ? { view } : {}), [k]: v }).toString()}`;
  const d = await getDict();
  const api = await insurance();
  const [events, changes, members, config] = await Promise.all([api.events.list(), api.changes.list(), api.members.list(), api.config.get()]);
  const outlook = { currentMonth: config.currentMonth, timeline: config.timeline, balances: config.balances.map((b) => b.balance), activeMembers: config.activeMembers };
  const shareOf = new Map(config.parts.map((p) => [p.eventId, p.share]));
  const active = members.filter((m) => m.status === "ACTIVE");
  const validators = validatorsFrom(active);
  const pendingOf = (e: EventView) => changes.find((q) => q.id === e.pendingChangeId);
  const done = changes.filter((q) => q.status !== "PENDING");
  const handled = sp.handle ? changes.find((q) => q.id === sp.handle && q.status === "PENDING") : undefined;
  const editing = sp.edit ? events.find((e) => e.id === sp.edit) : undefined;

  return (
    <>
      <PageHeader
        title={d.events.title}
        subtitle={d.events.subtitle}
        actions={
          <>
            {events.length > 0 && (
              <ButtonLink href={panel("change", "1")} variant="ghost" className="border border-line" scroll={false}>
                <FilePenLine className="h-4 w-4" />
                {d.events.requestChange}
              </ButtonLink>
            )}
            <ButtonLink href={panel("new", "1")} scroll={false}>
              <Plus className="h-4 w-4" />
              {d.lists.newEvent}
            </ButtonLink>
          </>
        }
      />
      <ImpactNotice d={d} sp={sp} closeHref={base} />
      <CeilingBanner d={d} config={config} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          items={[
            { href: "/insurance/events", label: `${d.events.tabEvents} · ${events.length}`, active: view === "events" },
            { href: "/insurance/events?view=requests", label: `${d.events.tabRequests} · ${done.length}`, active: view === "requests" },
          ]}
        />
        <p className="max-w-[60ch] text-sm text-mute">{d.events.termsHint}</p>
      </div>

      {view === "events" &&
        (events.length === 0 ? (
          <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title={d.events.empty} hint={d.events.emptyHint} />
        ) : (
          <Card className="overflow-hidden p-0">
            <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] gap-4 border-b border-line px-5 py-3 text-xs font-semibold text-mute lg:grid">
              <span>{d.changes.event}</span>
              <span>{d.events.terms}</span>
              <span>{d.events.activeFrom}</span>
              <span className="w-[330px] text-right">{d.common.actions}</span>
            </div>
            <ul>
              {events.map((e) => (
                <EventRow key={e.id} d={d} e={e} share={shareOf.get(e.id)} pending={pendingOf(e)} activeMembers={active.length} changeHref={panel("change", e.id)} editHref={panel("edit", e.id)} handleHref={(id) => panel("handle", id)} />
              ))}
            </ul>
          </Card>
        ))}

      {view === "requests" &&
        (done.length === 0 ? (
          <EmptyState icon={<FilePenLine className="h-6 w-6" />} title={d.events.noRequests} />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>{d.common.date}</th>
                <th className={th}>{d.changes.event}</th>
                <th className={th}>{d.events.change}</th>
                <th className={th}>{d.changes.effectiveMonth}</th>
                <th className={th}>{d.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {done.map((q) => (
                <tr key={q.id}>
                  <td className={`${td} whitespace-nowrap text-sm text-mute`}>{dateLabel(d, q.createdAt)}</td>
                  <td className={`${td} font-semibold`}>{q.eventLabel}</td>
                  <td className={`${td} text-sm`}>
                    <span className="tabular text-mute">{termsText(d, q.before)}</span>
                    <ArrowRight className="mx-1.5 inline h-3.5 w-3.5 text-mute" />
                    <span className="tabular font-semibold">{termsText(d, q)}</span>
                    {q.reason && <span className="block text-xs text-mute">{q.reason}</span>}
                  </td>
                  <td className={`${td} whitespace-nowrap text-sm`}>{monthLabel(d, q.effectiveMonth)}</td>
                  <td className={`${td} text-sm`}>
                    {q.status === "APPLIED" ? (
                      <>
                        <Badge tone="ok">{d.changes.columns.APPLIED}</Badge>
                        <span className="mt-1 block text-xs text-mute">{fmt(d.changes.appliedBy, { name: q.validatorName ?? "?", d: dateLabel(d, q.appliedAt!) })}</span>
                      </>
                    ) : (
                      <>
                        <Badge tone="bad">{d.changes.columns.REJECTED}</Badge>
                        <span className="mt-1 block text-xs text-mute">
                          {q.rejectedByName} : {q.rejectionReason}
                        </span>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ))}

      {sp.new === "1" && (
        <SlideOver title={d.events.create} subtitle={d.events.termsHint} closeHref={base} closeLabel={d.lists.close}>
          <CreateEventForm d={d} action={createEvent} activeMembers={active.length} back={base} outlook={outlook} />
        </SlideOver>
      )}

      {sp.change && events.length > 0 && (
        <SlideOver title={d.changes.create} subtitle={d.changes.subtitle} closeHref={base} closeLabel={d.lists.close}>
          <ChangeRequestForm
            successHref={base}
            d={d}
            action={createChange}
            activeMembers={active.length}
            month={monthOf(new Date())}
            initialEventId={sp.change}
            outlook={outlook}
            events={events.map((e) => ({ id: e.id, label: e.label, amount: e.amount, delayMonths: e.delayMonths, fixedShare: e.fixedShare, pending: e.pendingChangeId !== null, active: shareOf.has(e.id) }))}
          />
        </SlideOver>
      )}

      {editing && (
        <SlideOver title={editing.label} subtitle={d.events.editInfo} closeHref={base} closeLabel={d.lists.close}>
          <EditEventForm d={d} action={updateEvent} id={editing.id} label={editing.label} activeFrom={editing.activeFrom} successHref={base} />
          <h3 className="mt-8 mb-2 text-sm font-bold">{d.events.terms}</h3>
          <ol className="flex flex-col divide-y divide-line rounded-xl border border-line text-sm">
            {[...editing.history, ...editing.upcoming.filter((u) => !editing.history.some((h) => h.effectiveMonth === u.effectiveMonth))].map((h, i) => (
              <li key={i} className="flex justify-between gap-3 px-3 py-2">
                <span className="text-mute">{h.effectiveMonth ? fmt(d.events.fromMonth, { m: monthLabel(d, h.effectiveMonth) }) : d.events.origin}</span>
                <span className="tabular font-semibold">{termsText(d, h)}</span>
              </li>
            ))}
          </ol>
          <ActionForm action={setEventStatus} className="mt-6 flex flex-col gap-2 border-t border-line pt-4">
            <input type="hidden" name="id" value={editing.id} />
            <input type="hidden" name="back" value={base} />
            <input type="hidden" name="status" value={editing.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
            {(() => {
              // R68 : ce que la (dés)activation changerait dès ce mois.
              const own = shareOf.get(editing.id) ?? (editing.fixedShare ?? Math.ceil(editing.amount / Math.max(1, config.activeMembers)));
              const to = editing.status === "ACTIVE" ? Math.max(0, config.assurableValue - (shareOf.get(editing.id) ?? 0)) : config.assurableValue + own;
              return <p className="text-sm text-mute">{fmt(d.impact.statusHint, { a: money(d, config.assurableValue), b: money(d, to) })}</p>;
            })()}
            <SubmitButton variant={editing.status === "ACTIVE" ? "danger" : "soft"} className="w-full">
              {editing.status === "ACTIVE" ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
              {editing.status === "ACTIVE" ? d.events.deactivate : d.common.reactivate}
            </SubmitButton>
          </ActionForm>
        </SlideOver>
      )}

      {handled && (
        <SlideOver title={handled.eventLabel} subtitle={fmt(d.events.fromMonth, { m: monthLabel(d, handled.effectiveMonth) })} closeHref={base} closeLabel={d.lists.close}>
          <ChangeSummary d={d} q={handled} />
          <div className="mt-5 flex flex-col gap-4">
            {handled.blockedBy ? (
              <p className="rounded-lg bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2 text-sm font-medium text-bad">{d.changes.blocked[handled.blockedBy]}</p>
            ) : (
              <ValidatorForm d={d} action={applyChange} id={handled.id} validators={validators} confirmPrefix={d.changes.confirmApply} submitLabel={d.changes.apply}>
                <input type="hidden" name="back" value={base} />
              </ValidatorForm>
            )}
            <RejectForm d={d} action={rejectChange} id={handled.id} validators={validators} successHref={base} />
          </div>
        </SlideOver>
      )}
    </>
  );
}

function ChangeSummary({ d, q }: { d: Dict; q: ChangeRequestView }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
        {dateLabel(d, q.createdAt)}
        {q.blockedBy ? (
          <Badge tone="bad">
            <TriangleAlert className="h-3 w-3" />
            {d.changes.notEligible}
          </Badge>
        ) : (
          <Badge tone="ok">
            <Check className="h-3 w-3" />
            {d.changes.eligible}
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-primary-soft/50 px-3 py-2 text-sm">
        <div>
          <div className="text-xs text-mute">{d.changes.before}</div>
          <div className="tabular font-semibold">{termsText(d, q.before)}</div>
        </div>
        <ArrowRight className="h-4 w-4 text-mute" />
        <div>
          <div className="text-xs text-mute">{d.changes.after}</div>
          <div className="tabular font-semibold text-primary-strong">{termsText(d, q)}</div>
        </div>
      </div>
      {q.reason && <p className="text-sm text-mute">{q.reason}</p>}
    </div>
  );
}

function EventRow({
  d,
  e,
  share,
  pending,
  activeMembers,
  changeHref,
  editHref,
  handleHref,
}: {
  d: Dict;
  e: EventView;
  share?: number;
  pending?: ChangeRequestView;
  activeMembers: number;
  changeHref: string;
  editHref: string;
  handleHref: (id: string) => string;
}) {
  const off = e.status === "INACTIVE";
  return (
    <li className="border-b border-line last:border-b-0">
      <div className={`grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center lg:gap-4 ${off ? "opacity-60" : ""}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">{e.label}</span>
            {off ? <Badge>{d.common.inactive}</Badge> : !e.usableToday ? <Badge tone="warn">{d.events.notYetActive}</Badge> : <Badge tone="ok">{d.common.active}</Badge>}
          </div>
        </div>
        <div className="text-sm">
          <div className="tabular font-semibold">
            {e.fixedShare !== null ? `${d.events.fixedShare} ${money(d, e.fixedShare)}` : money(d, e.amount)} · {e.delayMonths} {d.common.months}
          </div>
          <div className={`text-xs font-semibold ${share !== undefined ? "text-primary-strong" : "text-mute"}`}>
            {share !== undefined ? fmt(d.impact.share, { s: money(d, share) }) : d.impact.notCounted}
          </div>
          {e.fixedPayoutPreview !== null && (
            <div className="text-xs text-mute">
              {money(d, e.fixedShare!)} × {activeMembers} = {money(d, e.fixedPayoutPreview)}
            </div>
          )}
          {e.upcoming.map((u) => (
            <div key={u.effectiveMonth} className="text-xs text-warn">
              {d.events.upcoming} · {fmt(d.events.fromMonth, { m: monthLabel(d, u.effectiveMonth) })} : {termsText(d, u)}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-sm text-mute">
          <CalendarClock className="h-4 w-4 flex-none" />
          {e.activeFrom ? dateLabel(d, e.activeFrom) : d.events.immediately}
        </div>
        <div className="flex flex-wrap gap-2 lg:w-[330px] lg:justify-end">
          {!pending && !off && (
            <ButtonLink href={changeHref} variant="soft" scroll={false} className="min-h-9 px-3 text-sm">
              <FilePenLine className="h-4 w-4" />
              {d.events.changeTerms}
            </ButtonLink>
          )}
          <ButtonLink href={editHref} variant="ghost" scroll={false} className="min-h-9 border border-line px-3 text-sm">
            <Pencil className="h-4 w-4" />
            {d.common.edit}
          </ButtonLink>
        </div>
      </div>
      {pending && (
        <div className="mx-5 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color-mix(in_srgb,var(--warn)_7%,transparent)] px-4 py-3 text-sm">
          <Clock className="h-4 w-4 flex-none text-warn" />
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-warn">{d.events.pendingChange}</span>
            <span className="text-mute"> · {fmt(d.events.fromMonth, { m: monthLabel(d, pending.effectiveMonth) })} : </span>
            <span className="tabular text-mute">{termsText(d, pending.before)}</span>
            <ArrowRight className="mx-1 inline h-3.5 w-3.5 text-mute" />
            <span className="tabular font-semibold">{termsText(d, pending)}</span>
            {pending.blockedBy && <span className="ml-2 text-xs font-semibold text-bad">{d.changes.notEligible}</span>}
          </div>
          <ButtonLink href={handleHref(pending.id)} scroll={false} className="min-h-9 px-3 text-sm">
            {d.events.handle}
          </ButtonLink>
        </div>
      )}
    </li>
  );
}
