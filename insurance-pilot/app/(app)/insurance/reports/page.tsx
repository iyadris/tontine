import Link from "next/link";
import { ChevronRight, Scale, ShieldCheck, Users } from "lucide-react";
import { addMonths, monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Avatar, Badge, Card, CardTitle, PageHeader, Stat } from "@/ui";
import { MonthPicker, pickMonth } from "@/ui/month-picker";

export const dynamic = "force-dynamic";

const tone = { PENDING: "warn", VALIDATED: "primary", PAID: "ok", REJECTED: "bad" } as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const d = await getDict();
  const current = monthOf(new Date());
  const month = pickMonth((await searchParams).month, current, current);
  const api = await insurance();
  const [r, members] = await Promise.all([api.reports.association(month), api.members.list()]);
  const max = Math.max(1, ...r.history12.flatMap((h) => [h.contributions, h.deductions]));

  return (
    <>
      <PageHeader title={d.reports.title} subtitle={d.reports.association} actions={<MonthPicker d={d} month={month} max={current} base="/insurance/reports" />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat tone="hero" icon={<ShieldCheck className="h-4 w-4" />} label={d.dashboard.assurableValue} value={money(d, r.assurableValue)} detail={`${d.dashboard.ofCeiling} ${money(d, r.ceiling)}`} />
        <Stat icon={<Users className="h-4 w-4" />} label={d.reports.rate} value={`${r.assurabilityRate.toLocaleString(d.locale)} %`} detail={`${r.assurableMembers} / ${r.activeMembers}`} />
        <Stat
          icon={<Scale className="h-4 w-4" />}
          label={d.reports.netBalance}
          value={<span className={r.netBalance < 0 ? "text-bad" : ""}>{money(d, r.netBalance)}</span>}
          detail={r.negativeMembers ? fmt(d.reports.negatives, { n: r.negativeMembers }) : d.reports.netHint}
        />
        <Stat label={d.reports.paid12} value={money(d, r.paidAmount12)} detail={`${fmt(d.reports.paidCount, { n: r.paidCount12 })} · ${fmt(d.reports.rejected12, { n: r.rejectedCount12 })}`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardTitle
            right={
              <div className="flex gap-4 text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <i className="h-2.5 w-2.5 rounded-sm bg-primary" />
                  {d.member.contributions}
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="h-2.5 w-2.5 rounded-sm bg-bad" />
                  {d.member.deductions}
                </span>
              </div>
            }
          >
            {d.reports.history}
          </CardTitle>
          <div className="flex flex-col gap-2">
            {r.history12.map((h) => (
              <div key={h.month} className="grid grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 text-sm">
                <span className="text-mute">{monthLabel(d, h.month, "short")}</span>
                <div className="flex items-center justify-end gap-2">
                  <span className="tabular text-xs text-mute">{h.deductions ? money(d, h.deductions) : ""}</span>
                  <div className="h-3 rounded-l-full bg-bad/80" style={{ width: `${(h.deductions / max) * 70}%` }} />
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 rounded-r-full bg-primary" style={{ width: `${(h.contributions / max) * 70}%` }} />
                  <span className="tabular text-xs text-mute">{h.contributions ? money(d, h.contributions) : ""}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm sm:grid-cols-3">
            {[
              [d.reports.monthContrib, r.monthContributions],
              [d.reports.monthDeduct, r.monthDeductions],
              [d.reports.contrib12, r.contributions12],
              [d.reports.deduct12, r.deductions12],
              [d.reports.withdrawals12, r.withdrawals12],
              [d.reports.penalties12, r.penalties12],
            ].map(([l, v]) => (
              <div key={l as string}>
                <div className="text-mute">{l}</div>
                <div className="tabular text-base font-bold">{money(d, v as number)}</div>
              </div>
            ))}
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardTitle>{d.reports.byStatus}</CardTitle>
            <div className="grid grid-cols-2 gap-3">
              {(Object.keys(r.byStatus) as (keyof typeof r.byStatus)[]).map((s) => (
                <div key={s} className="rounded-xl border border-line p-3">
                  <Badge tone={tone[s]}>{d.aids.columns[s]}</Badge>
                  <div className="mt-2 text-2xl font-extrabold">{r.byStatus[s]}</div>
                </div>
              ))}
            </div>
            {r.inProgress.length > 0 && (
              <ul className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-sm">
                {r.inProgress.map((a) => (
                  <li key={a.aidId} className="flex justify-between gap-2">
                    <span>
                      <strong>{a.eventLabel}</strong> · {fmt(d.dashboard.endsIn, { m: monthLabel(d, addMonths(a.endMonth, -1)) })}
                    </span>
                    <span className="tabular font-semibold text-primary-strong">−{money(d, a.sharePerMember)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardTitle hint={d.reports.memberHint}>{d.reports.memberReports}</CardTitle>
            <ul className="flex max-h-96 flex-col overflow-y-auto">
              {members.map((m) => (
                <li key={m.id}>
                  <Link href={`/members/${m.id}`} className="flex min-h-12 items-center gap-3 rounded-xl px-2 hover:bg-primary-soft/60">
                    <Avatar name={m.name} className="h-8 w-8" />
                    <span className="flex-1 font-medium">{m.name}</span>
                    <span className={`tabular text-sm font-semibold ${m.balance < 0 ? "text-bad" : m.assurable ? "text-ok" : "text-warn"}`}>{money(d, m.balance)}</span>
                    <ChevronRight className="h-4 w-4 text-mute" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
