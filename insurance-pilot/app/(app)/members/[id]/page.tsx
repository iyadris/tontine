import { ArrowLeft, ArrowRightLeft, PiggyBank, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { notFound } from "next/navigation";
import { DomainError } from "@/insurance/domain/errors";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Badge, Button, ButtonLink, Card, CardTitle, Field, Input, PageHeader, Stat, Table, td, th } from "@/ui";
import { setMemberStatus, transferFund, updateMember } from "../../../actions";

export const dynamic = "force-dynamic";

const statusTone = { PENDING: "warn", VALIDATED: "primary", PAID: "ok", REJECTED: "bad" } as const;

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDict();
  const api = await insurance();
  const s = await api.reports.member(id, monthOf(new Date())).catch((e) => {
    if (e instanceof DomainError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const m = s.member;
  const dash = (n: number, sign = "") => (n ? `${sign}${money(d, n)}` : "—");

  return (
    <>
      <div className="mb-4">
        <ButtonLink href="/members" variant="ghost" className="-ml-3">
          <ArrowLeft className="h-4 w-4" />
          {d.nav.members}
        </ButtonLink>
      </div>
      <PageHeader
        title={m.name}
        subtitle={[m.positions.map((p) => p.label).join(", "), m.phone, `${d.members.joinedMonth} : ${monthLabel(d, m.joinedMonth)}`].filter(Boolean).join(" · ")}
        actions={
          <form action={setMemberStatus}>
            <input type="hidden" name="id" value={m.id} />
            <input type="hidden" name="status" value={m.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
            <Button variant={m.status === "ACTIVE" ? "danger" : "soft"}>{m.status === "ACTIVE" ? d.common.deactivate : d.common.reactivate}</Button>
          </form>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          tone="hero"
          icon={<ShieldCheck className="h-4 w-4" />}
          label={d.members.balance}
          value={money(d, m.balance)}
          detail={
            m.assurable
              ? m.excess > 0
                ? `${d.members.assurable} · ${fmt(d.members.excess, { a: money(d, m.excess) })}`
                : d.members.assurable
              : fmt(d.members.missing, { a: money(d, m.missing) })
          }
        />
        <Stat icon={<TrendingUp className="h-4 w-4" />} label={d.member.totalContributions} value={money(d, s.totalContributions)} />
        <Stat icon={<TrendingDown className="h-4 w-4" />} label={d.member.totalDeductions} value={money(d, s.totalDeductions)} />
        <Stat
          icon={<PiggyBank className="h-4 w-4" />}
          label={d.nav.fund}
          value={money(d, m.fundBalance)}
          detail={s.suggestedFund !== null ? fmt(d.member.suggested, { a: money(d, s.suggestedFund) }) : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          <section>
            <h2 className="mb-3 text-[17px] font-bold">{d.member.history}</h2>
            <Table>
              <thead>
                <tr>
                  <th className={th}>{d.common.month}</th>
                  <th className={`${th} text-right`}>{d.member.contributions}</th>
                  <th className={`${th} text-right`}>{d.member.deductions}</th>
                  <th className={`${th} text-right`}>{d.member.withdrawalsCol}</th>
                  <th className={`${th} text-right`}>{d.member.balanceEnd}</th>
                  <th className={`${th} text-right`}>{d.member.value}</th>
                  <th className={`${th} text-right`}>{d.member.fundIn}</th>
                  <th className={`${th} text-right`}>{d.member.fundEnd}</th>
                </tr>
              </thead>
              <tbody>
                {s.lines.map((l) => (
                  <tr key={l.month}>
                    <td className={`${td} whitespace-nowrap font-semibold`}>{monthLabel(d, l.month, "short")}</td>
                    <td className={`${td} tabular text-right`}>
                      {dash(l.contributions + l.opening + l.fromFund, "+")}
                      {l.opening > 0 && <div className="text-xs text-mute">{d.member.opening}</div>}
                      {l.fromFund > 0 && <div className="text-xs text-mute">{d.member.fromFund}</div>}
                    </td>
                    <td className={`${td} tabular text-right text-bad`}>{dash(l.deductions, "−")}</td>
                    <td className={`${td} tabular text-right text-bad`}>{dash(l.withdrawals, "−")}</td>
                    <td className={`${td} tabular text-right font-semibold`}>
                      <span className={l.assurable ? "text-ok" : l.balanceEnd < 0 ? "text-bad" : "text-warn"}>{money(d, l.balanceEnd)}</span>
                    </td>
                    <td className={`${td} tabular text-right text-mute`}>{money(d, l.assurableValue)}</td>
                    <td className={`${td} tabular text-right`}>{dash(l.fundIn, "+")}</td>
                    <td className={`${td} tabular text-right text-mute`}>{money(d, l.fundBalanceEnd)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </section>

          <section>
            <h2 className="mb-3 text-[17px] font-bold">{d.member.aids}</h2>
            {s.aids.length === 0 ? (
              <p className="text-sm text-mute">{d.member.noAids}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {s.aids.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card px-4 py-3">
                    <div>
                      <div className="font-semibold">{a.eventLabel}</div>
                      <div className="text-sm text-mute">{dateLabel(d, a.eventDate)}</div>
                    </div>
                    <Badge tone={statusTone[a.status]}>{a.origin === "IMPORTED" ? d.aids.imported : d.aids.columns[a.status]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold">{d.member.withdrawals}</h2>
              {m.excess > 0 && m.status === "ACTIVE" && (
                <ButtonLink href={`/withdrawals?member=${m.id}`} variant="soft">
                  {d.member.requestWithdrawal}
                </ButtonLink>
              )}
            </div>
            {s.withdrawals.length === 0 ? (
              <p className="text-sm text-mute">{d.member.noWithdrawals}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {s.withdrawals.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card px-4 py-3">
                    <div>
                      <div className="tabular font-semibold">{money(d, w.amount)}</div>
                      <div className="text-sm text-mute">
                        {fmt(d.withdrawals.requestedOn, { d: dateLabel(d, w.createdAt) })}
                        {w.note && ` · ${w.note}`}
                      </div>
                    </div>
                    <Badge tone={statusTone[w.status]}>{d.withdrawals.columns[w.status]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle right={<ButtonLink href="/positions" variant="ghost" className="-mr-2 min-h-9 px-2 text-sm">{d.nav.positions}</ButtonLink>}>{d.member.positions}</CardTitle>
            {s.assignments.length === 0 ? (
              <p className="text-sm text-mute">{d.member.noPositions}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {s.assignments.map((a) => (
                  <li key={a.id} className={`flex items-center justify-between gap-2 ${a.current ? "" : "text-mute"}`}>
                    <span className="font-semibold">{a.positionLabel}</span>
                    <span className="text-xs">
                      {a.endDate
                        ? fmt(d.positions.period, { a: dateLabel(d, a.startDate), b: dateLabel(d, a.endDate) })
                        : fmt(a.current ? d.positions.from : d.positions.future, { d: dateLabel(d, a.startDate) })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardTitle hint={d.member.transferHint}>{d.member.transfer}</CardTitle>
            <ActionForm action={transferFund} className="flex flex-col gap-4">
              <input type="hidden" name="memberId" value={m.id} />
              <p className="rounded-xl bg-primary-soft px-3 py-2 text-sm font-medium text-primary-strong">
                {fmt(d.member.transferAvailable, { a: money(d, m.fundBalance) })}
              </p>
              <Field label={d.common.amount}>
                <Input id="transfer-amount" name="amount" inputMode="numeric" required />
              </Field>
              <Field label={`${d.common.note} (${d.common.optional})`}>
                <Input id="transfer-note" name="note" />
              </Field>
              <SubmitButton variant="soft" className="w-full">
                <ArrowRightLeft className="h-4 w-4" />
                {d.member.transferSubmit}
              </SubmitButton>
            </ActionForm>
          </Card>
          <Card>
            <CardTitle>{d.member.editInfo}</CardTitle>
            <ActionForm action={updateMember} className="flex flex-col gap-4" resetOnSuccess={false}>
              <input type="hidden" name="id" value={m.id} />
              <Field label={d.common.name}>
                <Input id="edit-name" name="name" defaultValue={m.name} required />
              </Field>
              <Field label={d.common.phone}>
                <Input id="edit-phone" name="phone" type="tel" defaultValue={m.phone ?? ""} />
              </Field>
              <SubmitButton variant="ghost" className="border border-line">
                {d.common.save}
              </SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
