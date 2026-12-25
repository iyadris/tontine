import { ArrowRight, Check, FilePenLine, Inbox, Plus, TriangleAlert } from "lucide-react";
import type { ChangeRequestView } from "@/insurance/application/api";
import type { EventTerms } from "@/insurance/domain/model";
import { monthOf } from "@/insurance/domain/month";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, ButtonLink, Card, CardTitle, EmptyState, PageHeader, pickTab, SlideOver, StatusTabs } from "@/ui";
import { RejectForm, ValidatorForm } from "@/ui/validator-form";
import { validatorsFrom, type Validator } from "@/ui/validators";
import { applyChange, createChange, rejectChange } from "@app/actions";
import { ChangeRequestForm } from "@app/(app)/settings/events/event-form";

export const dynamic = "force-dynamic";

const columns = ["PENDING", "APPLIED", "REJECTED"] as const;

const termsText = (d: Dict, t: EventTerms) =>
  t.fixedShare !== null
    ? fmt(d.changes.fixedLine, { s: money(d, t.fixedShare), n: t.delayMonths })
    : fmt(d.changes.termsLine, { a: money(d, t.amount), n: t.delayMonths });

export default async function ChangesPage({ searchParams }: { searchParams: Promise<{ tab?: string; event?: string; new?: string }> }) {
  const sp = await searchParams;
  const tab = pickTab(sp.tab, columns);
  const d = await getDict();
  const api = await insurance();
  const [changes, events, members] = await Promise.all([api.changes.list(), api.events.list(), api.members.list()]);
  const active = members.filter((m) => m.status === "ACTIVE");
  const validators = validatorsFrom(active);
  const list = changes.filter((q) => q.status === tab);

  return (
    <>
      <PageHeader
        title={d.changes.title}
        subtitle={d.changes.subtitle}
        actions={
          <ButtonLink href={`/insurance/changes?tab=${tab}&new=1`} scroll={false}>
            <Plus className="h-4 w-4" />
            {d.lists.newChange}
          </ButtonLink>
        }
      />
      <div>

        <div className="flex min-w-0 flex-col gap-4">
          <StatusTabs
            label={d.changes.title}
            current={tab}
            href={(k) => `/insurance/changes?tab=${k}`}
            items={columns.map((s) => ({ key: s, label: d.changes.columns[s], count: changes.filter((q) => q.status === s).length }))}
          />
          {list.length === 0 ? (
            <EmptyState icon={changes.length === 0 ? <FilePenLine className="h-6 w-6" /> : <Inbox className="h-6 w-6" />} title={d.changes.emptyTab} />
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {list.map((q) => (
                <ChangeCard key={q.id} d={d} q={q} validators={validators} />
              ))}
            </div>
          )}
        </div>
      </div>
      {(sp.new === "1" || sp.event) && (
        <SlideOver title={d.changes.create} closeHref={`/insurance/changes?tab=${tab}`} closeLabel={d.lists.close}>
          {events.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-mute">{d.changes.noEvents}</p>
              <ButtonLink href="/settings/events" variant="soft">
                {d.events.create}
              </ButtonLink>
            </div>
          ) : (
            <ChangeRequestForm
              successHref="/insurance/changes?tab=PENDING"
              d={d}
              action={createChange}
              activeMembers={active.length}
              month={monthOf(new Date())}
              initialEventId={sp.event}
              events={events.map((e) => ({ id: e.id, label: e.label, amount: e.amount, delayMonths: e.delayMonths, fixedShare: e.fixedShare, pending: e.pendingChangeId !== null }))}
            />
          )}
        </SlideOver>
      )}
    </>
  );
}

function ChangeCard({ d, q, validators }: { d: Dict; q: ChangeRequestView; validators: Validator[] }) {
  return (
    <article className="rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(14,34,56,.05)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-bold">{q.eventLabel}</div>
          <div className="text-xs text-mute">
            {fmt(d.events.fromMonth, { m: monthLabel(d, q.effectiveMonth) })} · {dateLabel(d, q.createdAt)}
          </div>
        </div>
        {q.status === "PENDING" &&
          (q.blockedBy ? (
            <Badge tone="bad">
              <TriangleAlert className="h-3 w-3" />
              {d.changes.notEligible}
            </Badge>
          ) : (
            <Badge tone="ok">
              <Check className="h-3 w-3" />
              {d.changes.eligible}
            </Badge>
          ))}
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-primary-soft/50 px-3 py-2 text-sm">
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
      {q.reason && <p className="mt-2 text-sm text-mute">{q.reason}</p>}

      {q.status === "PENDING" && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          {q.blockedBy ? (
            <p className="rounded-lg bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2 text-xs font-medium text-bad">{d.changes.blocked[q.blockedBy]}</p>
          ) : (
            <ValidatorForm d={d} action={applyChange} id={q.id} validators={validators} confirmPrefix={d.changes.confirmApply} submitLabel={d.changes.apply} />
          )}
          <RejectForm d={d} action={rejectChange} id={q.id} validators={validators} />
        </div>
      )}
      {q.status === "APPLIED" && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-ok">{fmt(d.changes.appliedBy, { name: q.validatorName ?? "?", d: dateLabel(d, q.appliedAt!) })}</p>
      )}
      {q.status === "REJECTED" && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-mute">
          {d.aids.rejectedBy} {q.rejectedByName} : <span className="text-bad">{q.rejectionReason}</span>
        </p>
      )}
    </article>
  );
}
