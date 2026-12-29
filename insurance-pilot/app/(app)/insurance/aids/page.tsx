import { Banknote, CalendarClock, HandCoins, History, Inbox, Pencil, Plus, UserX } from "lucide-react";
import { addMonths, isoDateOf } from "@/insurance/domain/month";
import type { AidView } from "@/insurance/application/api";
import type { Payout } from "@/insurance/domain/model";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Badge, ButtonLink, Card, CardTitle, EmptyState, PageHeader, pickTab, SlideOver, StatusTabs } from "@/ui";
import { RejectForm, ValidatorForm } from "@/ui/validator-form";
import { validatorsFrom, type Validator } from "@/ui/validators";
import { payAid, recordAttendance, rejectAid, validateAid } from "@app/actions";
import { AttendancePicker } from "./attendance-picker";
import { CreateAidForm } from "./create-aid-form";
import { AssurableValue } from "@/ui/assurable-value";
import { Guide } from "@/ui/guide";
import { setupTips } from "@/ui/setup-tips";
import { Validated } from "@/ui/validated";

export const dynamic = "force-dynamic";

const columns = ["PENDING", "VALIDATED", "PAID", "REJECTED"] as const;

export default async function AidsPage({ searchParams }: { searchParams: Promise<{ tab?: string; new?: string; absents?: string }> }) {
  const sp = await searchParams;
  const tab = pickTab(sp.tab, columns);
  const d = await getDict();
  const api = await insurance();
  const setup = await api.association.setup();
  const [aids, events, members, config] = await Promise.all([api.aids.list(), api.events.list(), api.members.list(), api.config.get()]);
  const active = members.filter((m) => m.status === "ACTIVE");
  const usable = events.filter((e) => e.status === "ACTIVE");
  // R92 : la liste des absents d'une aide, si elle est ouverte ou déjà faite.
  const toConfirm = aids.filter((a) => a.attendanceState === "OPEN").length;
  const marked = aids.find((a) => a.id === sp.absents && (a.attendanceState === "OPEN" || a.attendanceState === "DONE"));
  const sheet = marked && (await api.aids.attendance(marked.id));
  const previews = new Map<string, Payout | undefined>(
    await Promise.all(
      aids
        .filter((a) => a.status === "VALIDATED")
        .map(async (a) => [a.id, await api.aids.previewPayout(a.id).catch(() => undefined)] as const),
    ),
  );

  return (
    <>
      <PageHeader
        title={d.aids.title}
        subtitle={d.aids.subtitle}
        actions={
          <ButtonLink href={`/insurance/aids?tab=${tab}&new=1`} scroll={false}>
            <Plus className="h-4 w-4" />
            {d.lists.newAid}
          </ButtonLink>
        }
      />
      <AssurableValue d={d} config={config} />
      <Guide d={d} tips={setupTips(d, setup, ["members", "events", ...(tab === "PENDING" && aids.some((a) => a.status === "PENDING") ? [] : (["validators"] as const))], "/insurance/aids")} className="mb-5" />
      {toConfirm > 0 && tab !== "PAID" && (
        <Guide d={d} tips={[{ tone: "warn", text: fmt(d.attendance.todo, { n: toConfirm }), href: "/insurance/aids?tab=PAID", cta: d.attendance.cta }]} className="mb-5" />
      )}
      <div>

        {aids.length === 0 ? (
          <EmptyState icon={<HandCoins className="h-6 w-6" />} title={d.aids.empty} />
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            <StatusTabs
              label={d.aids.title}
              current={tab}
              href={(k) => `/insurance/aids?tab=${k}`}
              items={columns.map((status) => ({ key: status, label: d.aids.columns[status], count: aids.filter((a) => a.status === status).length }))}
            />
            {(() => {
              const list = aids.filter((a) => a.status === tab);
              return list.length === 0 ? (
                <EmptyState icon={<Inbox className="h-6 w-6" />} title={d.aids.emptyTab} />
              ) : (
                <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                  {list.map((a) => (
                    <AidCard key={a.id} d={d} aid={a} validators={validatorsFrom(active)} preview={previews.get(a.id)} />
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </div>
      {sp.new === "1" && (
        <SlideOver title={d.aids.create} closeHref={`/insurance/aids?tab=${tab}`} closeLabel={d.lists.close}>
          {usable.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-mute">{d.aids.noEvents}</p>
              <ButtonLink href="/insurance/events?new=1" variant="soft">
                {d.events.create}
              </ButtonLink>
            </div>
          ) : (
            <CreateAidForm
              successHref="/insurance/aids?tab=PENDING"
              d={d}
              today={isoDateOf(new Date())}
              events={usable.map((e) => ({ id: e.id, label: e.label, amountLabel: money(d, e.fixedPayoutPreview ?? e.amount), history: e.history }))}
              ceilings={config.ceilings}
              members={active.map((m) => ({ id: m.id, label: m.assurable ? m.name : `${m.name} · ${d.members.notAssurable}` }))}
            />
          )}
        </SlideOver>
      )}
      {marked && sheet && (
        <SlideOver
          title={d.attendance.title}
          subtitle={fmt(d.attendance.subtitle, { e: sheet.eventLabel, b: sheet.beneficiaryName, d: dateLabel(d, sheet.eventDate) })}
          closeHref="/insurance/aids?tab=PAID"
          closeLabel={d.lists.close}
        >
          {marked.attendanceState === "DONE" && <Guide d={d} tips={[{ tone: "info", text: d.attendance.correctHint }]} className="mb-4" />}
          <ValidatorForm
            d={d}
            action={recordAttendance}
            id={marked.id}
            validators={validatorsFrom(active).filter((v) => v.id !== marked.memberId)}
            confirmPrefix={d.attendance.confirm}
            submitLabel={d.attendance.submit}
            successHref="/insurance/aids?tab=PAID"
          >
            <AttendancePicker d={d} penalty={sheet.penalty} rows={sheet.rows} />
          </ValidatorForm>
        </SlideOver>
      )}
    </>
  );
}

function AidCard({ d, aid, validators, preview }: { d: Dict; aid: AidView; validators: Validator[]; preview?: Payout }) {
  // R26 : un membre d'un poste autorisé, jamais le bénéficiaire.
  const allowed = validators.filter((v) => v.id !== aid.memberId);
  return (
    <article className="rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(14,34,56,.05)]">
      <div className="flex items-start justify-between gap-2">
        <div className="font-bold">{aid.eventLabel}</div>
        {aid.origin === "IMPORTED" && (
          <Badge>
            <History className="h-3 w-3" />
            {d.aids.imported}
          </Badge>
        )}
      </div>
      <div className="text-sm">{aid.memberName}</div>
      <div className="mt-1 text-xs text-mute">
        {dateLabel(d, aid.eventDate)}
        {aid.origin === "REQUEST" && <> · {fmt(d.aids.balanceAt, { a: money(d, aid.balanceAtSubmission) })}</>}
      </div>
      <div className={`mt-1 text-xs ${aid.delayMonths !== aid.plannedDelayMonths ? "font-semibold text-warn" : "text-mute"}`}>
        {aid.delayMonths !== aid.plannedDelayMonths
          ? fmt(d.aids.delayRevised, { chosen: aid.delayMonths, planned: aid.plannedDelayMonths })
          : fmt(d.aids.delayLine, { n: aid.delayMonths })}
      </div>

      {aid.aidAmount !== null && aid.origin === "REQUEST" && (
        <div className="tabular mt-2 rounded-lg bg-primary-soft/50 px-3 py-2 text-xs">
          <div className={aid.transportDue !== aid.plannedTransport && aid.status !== "PAID" ? "font-semibold text-warn" : "font-semibold"}>
            {fmt(d.extras.breakdown, { a: money(d, aid.aidAmount), t: money(d, aid.transportDue), s: money(d, aid.aidAmount + aid.transportDue) })}
          </div>
          <div className={aid.penaltyDue !== aid.plannedPenalty && aid.status !== "PAID" ? "font-semibold text-warn" : "text-mute"}>
            {d.extras.penalty} : {money(d, aid.penaltyDue)}
          </div>
        </div>
      )}

      {aid.status === "PENDING" && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          {!aid.beneficiaryAssurableNow && <Badge tone="warn">{d.aids.notAssurableNow}</Badge>}
          <ValidatorForm d={d} action={validateAid} id={aid.id} validators={allowed} confirmPrefix={fmt(d.aids.confirmValidate, { name: "" })} submitLabel={d.aids.validate} />
          <RejectForm d={d} action={rejectAid} id={aid.id} validators={validators} />
        </div>
      )}

      {aid.status === "VALIDATED" && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          <div className="text-xs text-mute">
            {d.aids.validator} : <span className="font-semibold text-ink">{aid.validatorName}</span>
          </div>
          {preview && (
            <ActionForm action={payAid} className="flex flex-col gap-2">
              <input type="hidden" name="id" value={aid.id} />
              <p className="rounded-lg bg-primary-soft px-3 py-2 text-xs leading-relaxed text-primary-strong">
                {fmt(d.aids.payPreview, {
                  s: money(d, preview.sharePerMember),
                  n: preview.activeMembers,
                  t: money(d, preview.paidAmount),
                  m: monthLabel(d, addMonths(preview.endMonth, -1)),
                })}
              </p>
              <Validated>
                <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                  <input id={`confirm-${aid.id}`} type="checkbox" required className="h-4 w-4 accent-[var(--p)]" />
                  {d.aids.confirmPay}
                </label>
              </Validated>
              <SubmitButton>
                <Banknote className="h-4 w-4" />
                {d.aids.pay}
              </SubmitButton>
            </ActionForm>
          )}
          <RejectForm d={d} action={rejectAid} id={aid.id} validators={validators} />
        </div>
      )}

      {aid.status === "PAID" && aid.payout && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-ok">
          {fmt(d.aids.paid, {
            t: money(d, aid.payout.paidAmount),
            s: money(d, aid.payout.sharePerMember),
            m: monthLabel(d, addMonths(aid.payout.endMonth, -1)),
          })}
          {aid.validatorName && (
            <span className="block text-mute">
              {d.aids.validator} : {aid.validatorName}
            </span>
          )}
        </p>
      )}

      {aid.attendanceState === "SOON" && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-mute">
          <CalendarClock className="h-3.5 w-3.5" />
          {fmt(d.attendance.soon, { d: dateLabel(d, aid.attendanceFrom) })}
        </p>
      )}
      {aid.attendanceState === "OPEN" && (
        <ButtonLink href={`/insurance/aids?tab=PAID&absents=${aid.id}`} scroll={false} variant="soft" className="mt-3 w-full">
          <UserX className="h-4 w-4" />
          {d.attendance.open}
        </ButtonLink>
      )}
      {aid.attendanceState === "DONE" && (
        <div className="mt-2 flex items-start justify-between gap-2 text-xs">
          <div>
            <div>{aid.absents.length === 0 ? d.attendance.doneNone : fmt(d.attendance.done, { n: aid.absents.length, p: money(d, aid.penaltyDue), names: aid.absents.join(", ") })}</div>
            <div className="text-mute">{fmt(d.attendance.by, { name: aid.attendanceByName ?? "?" })}</div>
          </div>
          <ButtonLink href={`/insurance/aids?tab=PAID&absents=${aid.id}`} scroll={false} variant="ghost" className="-my-1 min-h-9 px-2 text-xs">
            <Pencil className="h-3.5 w-3.5" />
            {d.attendance.correct}
          </ButtonLink>
        </div>
      )}

      {aid.status === "REJECTED" && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-mute">
          {d.aids.rejectedBy} {aid.rejectedByName} : <span className="text-bad">{aid.rejectionReason}</span>
        </p>
      )}
    </article>
  );
}
