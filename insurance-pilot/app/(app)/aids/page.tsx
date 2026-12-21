import Link from "next/link";
import { Banknote, HandCoins, Inbox, X } from "lucide-react";
import { addMonths, isoDateOf } from "@/insurance/domain/month";
import type { AidView, MemberView } from "@/insurance/application/api";
import type { Payout } from "@/insurance/domain/model";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Badge, ButtonLink, Card, CardTitle, EmptyState, Input, PageHeader, Select, cn } from "@/ui";
import { canValidateAids } from "@/insurance/domain/rules";
import { payAid, rejectAid } from "../../actions";
import { CreateAidForm } from "./create-aid-form";
import { ValidateForm } from "./validate-form";

export const dynamic = "force-dynamic";

const columns = ["PENDING", "VALIDATED", "PAID", "REJECTED"] as const;

type Status = (typeof columns)[number];

export default async function AidsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams;
  const tab: Status = (columns as readonly string[]).includes(rawTab ?? "") ? (rawTab as Status) : "PENDING";
  const d = await getDict();
  const api = await insurance();
  const [aids, events, members] = await Promise.all([api.aids.list(), api.events.list(), api.members.list()]);
  const active = members.filter((m) => m.status === "ACTIVE");
  const usable = events.filter((e) => e.status === "ACTIVE");
  const previews = new Map<string, Payout | undefined>(
    await Promise.all(
      aids
        .filter((a) => a.status === "VALIDATED")
        .map(async (a) => [a.id, await api.aids.previewPayout(a.id).catch(() => undefined)] as const),
    ),
  );

  return (
    <>
      <PageHeader title={d.aids.title} subtitle={d.aids.subtitle} />
      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardTitle>{d.aids.create}</CardTitle>
          {usable.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-mute">{d.aids.noEvents}</p>
              <ButtonLink href="/events" variant="soft">
                {d.events.create}
              </ButtonLink>
            </div>
          ) : (
            <CreateAidForm
              d={d}
              today={isoDateOf(new Date())}
              events={usable.map((e) => ({ id: e.id, label: e.label, amountLabel: money(d, e.fixedPayoutPreview ?? e.amount), delayMonths: e.delayMonths }))}
              members={active.map((m) => ({ id: m.id, label: m.assurable ? m.name : `${m.name} · ${d.members.notAssurable}` }))}
            />
          )}
        </Card>

        {aids.length === 0 ? (
          <EmptyState icon={<HandCoins className="h-6 w-6" />} title={d.aids.empty} />
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            <nav aria-label={d.aids.title}>
              <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-card p-1 sm:inline-flex">
                {columns.map((status) => {
                  const count = aids.filter((a) => a.status === status).length;
                  const current = status === tab;
                  return (
                    <Link
                      key={status}
                      href={`/aids?tab=${status}`}
                      scroll={false}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors",
                        current ? "bg-primary text-on-primary" : "text-mute hover:bg-primary-soft/60 hover:text-ink",
                      )}
                    >
                      {d.aids.columns[status]}
                      <span
                        className={cn(
                          "inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold",
                          current ? "bg-white/25 text-on-primary" : "bg-primary-soft text-primary-strong",
                        )}
                      >
                        {count}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </nav>
            {(() => {
              const list = aids.filter((a) => a.status === tab);
              return list.length === 0 ? (
                <EmptyState icon={<Inbox className="h-6 w-6" />} title={d.aids.emptyTab} />
              ) : (
                <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                  {list.map((a) => (
                    <AidCard key={a.id} d={d} aid={a} active={active} preview={previews.get(a.id)} />
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </>
  );
}

function AidCard({ d, aid, active, preview }: { d: Dict; aid: AidView; active: MemberView[]; preview?: Payout }) {
  // R12 : trésorier ou commissaire aux comptes, jamais le bénéficiaire.
  const validators = active
    .filter((m) => m.id !== aid.memberId && canValidateAids(m.role))
    .map((m) => ({ id: m.id, name: m.name, role: d.roles[m.role] }));
  return (
    <article className="rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(14,34,56,.05)]">
      <div className="font-bold">{aid.eventLabel}</div>
      <div className="text-sm">{aid.memberName}</div>
      <div className="mt-1 text-xs text-mute">
        {dateLabel(d, aid.eventDate)} · {fmt(d.aids.balanceAt, { a: money(d, aid.balanceAtSubmission) })}
      </div>
      <div className={`mt-1 text-xs ${aid.delayMonths !== aid.plannedDelayMonths ? "font-semibold text-warn" : "text-mute"}`}>
        {aid.delayMonths !== aid.plannedDelayMonths
          ? fmt(d.aids.delayRevised, { chosen: aid.delayMonths, planned: aid.plannedDelayMonths })
          : fmt(d.aids.delayLine, { n: aid.delayMonths })}
      </div>

      {aid.status === "PENDING" && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          {!aid.beneficiaryAssurableNow && <Badge tone="warn">{d.aids.notAssurableNow}</Badge>}
          <ValidateForm d={d} aidId={aid.id} validators={validators} />
          <RejectForm d={d} aid={aid} members={active} />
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
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input id={`confirm-${aid.id}`} type="checkbox" required className="h-4 w-4 accent-[var(--p)]" />
                {d.aids.confirmPay}
              </label>
              <SubmitButton>
                <Banknote className="h-4 w-4" />
                {d.aids.pay}
              </SubmitButton>
            </ActionForm>
          )}
          <RejectForm d={d} aid={aid} members={active} />
        </div>
      )}

      {aid.status === "PAID" && aid.payout && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-ok">
          {fmt(d.aids.paid, {
            t: money(d, aid.payout.paidAmount),
            s: money(d, aid.payout.sharePerMember),
            m: monthLabel(d, addMonths(aid.payout.endMonth, -1)),
          })}
          <span className="block text-mute">
            {d.aids.validator} : {aid.validatorName}
          </span>
        </p>
      )}

      {aid.status === "REJECTED" && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-mute">
          {d.aids.rejectedBy} {aid.rejectedByName} : <span className="text-bad">{aid.rejectionReason}</span>
        </p>
      )}
    </article>
  );
}

function RejectForm({ d, aid, members }: { d: Dict; aid: AidView; members: MemberView[] }) {
  return (
    <details>
      <summary className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold text-bad">{d.aids.reject}</summary>
      <ActionForm action={rejectAid} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="id" value={aid.id} />
        <Select id={`rejector-${aid.id}`} name="rejectedById" aria-label={d.aids.rejecterHint} required>
          {members
            .filter((m) => canValidateAids(m.role))
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {d.roles[m.role]}
              </option>
            ))}
        </Select>
        <span className="text-xs text-mute">{d.aids.rejecterHint}</span>
        <Input id={`reason-${aid.id}`} name="reason" placeholder={d.aids.reason} required />
        <SubmitButton variant="danger">
          <X className="h-4 w-4" />
          {d.aids.reject}
        </SubmitButton>
      </ActionForm>
    </details>
  );
}
