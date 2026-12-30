import Link from "next/link";
import { NotebookPen, PiggyBank, Settings } from "lucide-react";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Avatar, ButtonLink, EmptyState, PageHeader, Stat, Table, td, th } from "@/ui";
import { Guide } from "@/ui/guide";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

export default async function FundPage() {
  const d = await getDict();
  const month = monthOf(new Date());
  const api = await insurance();
  const setup = await api.association.setup();
  const [config, members, grid] = await Promise.all([api.config.get(), api.members.list(), api.reports.grid({ from: month, to: month })]);
  const fund = config.fund;
  const paid = new Map(grid.rows.map((r) => [r.member.id, r.cells[0]!.fund]));
  const total = members.reduce((s, m) => s + m.fundBalance, 0);
  const monthTotal = [...paid.values()].reduce((s, v) => s + v, 0);
  const active = members.filter((m) => m.status === "ACTIVE");


  if (!fund)
    return (
      <>
        <PageHeader title={d.fund.title} subtitle={d.fund.subtitle} />
        <Guide d={d} tips={setupTips(d, setup, ["fund"], "/fund")} className="mb-5" />
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title={d.fund.notCreated}
          hint={d.fund.suggestedHint}
          action={
            <ButtonLink href="/fund/settings" className="mt-2">
              <Settings className="h-4 w-4" />
              {d.fund.create}
            </ButtonLink>
          }
        />
      </>
    );

  return (
    <>
      <PageHeader
        title={d.fund.title}
        subtitle={d.fund.subtitle}
        actions={
          <ButtonLink href="/entries">
            <NotebookPen className="h-4 w-4" />
            {d.nav.entries}
          </ButtonLink>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat tone="hero" icon={<PiggyBank className="h-4 w-4" />} label={d.fund.total} value={money(d, total)} detail={fmt(d.fund.created, { d: dateLabel(d, fund.createdAt) })} />
        <Stat label={`${d.fund.thisMonth} · ${monthLabel(d, month)}`} value={money(d, monthTotal)} detail={`/ ${money(d, fund.suggestedMonthly * active.length)}`} />
        <Stat label={d.fund.suggested} value={money(d, fund.suggestedMonthly)} detail={d.fund.suggestedHint} />
      </div>
      <div className="mt-6">
        <div>
          <Table>
            <thead>
              <tr>
                <th className={th}>{d.common.member}</th>
                <th className={th}>{d.fund.paidVsSuggested}</th>
                <th className={`${th} text-right`}>{d.fund.balance}</th>
              </tr>
            </thead>
            <tbody>
              {active.map((m) => {
                const p = paid.get(m.id) ?? 0;
                const pct = fund.suggestedMonthly ? Math.min(100, (p / fund.suggestedMonthly) * 100) : 0;
                return (
                  <tr key={m.id}>
                    <td className={td}>
                      <Link href={`/members/${m.id}?tab=fund`} className="flex items-center gap-3 font-semibold hover:text-primary">
                        <Avatar name={m.name} />
                        {m.name}
                      </Link>
                    </td>
                    <td className={`${td} min-w-48`}>
                      <div className="tabular mb-1 text-sm">
                        {money(d, p)} <span className="text-mute">/ {money(d, fund.suggestedMonthly)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-primary-soft">
                        <div className={`h-full rounded-full ${p >= fund.suggestedMonthly ? "bg-ok" : "bg-accent"}`} style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td className={`${td} tabular text-right font-semibold`}>{money(d, m.fundBalance)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <p className="mt-3 text-sm text-mute">
            {d.fund.balanceHint} {d.fund.transferHint}
          </p>
        </div>
      </div>
    </>
  );
}
