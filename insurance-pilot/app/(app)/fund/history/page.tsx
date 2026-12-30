import Link from "next/link";
import { addMonths, monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { PageHeader, td, th } from "@/ui";
import { MonthPicker, pickMonth } from "@/ui/month-picker";

export const dynamic = "force-dynamic";

/** R95, R97 : versements au fonds sur 6 mois, avec le cumul de chaque membre en fin de mois. */
export default async function FundHistoryPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const periods = await api.periods.state();
  const current = monthOf(new Date());
  const max = periods.open > current ? periods.open : current;
  const month = pickMonth(sp.month, periods.open, max);
  const from = addMonths(month, -5);
  const g = await api.reports.grid({ from, to: month });
  const totals = g.months.map((_, i) => ({
    paid: g.rows.reduce((s, r) => s + r.cells[i]!.fund, 0),
    balance: g.rows.reduce((s, r) => s + r.cells[i]!.fundBalance, 0),
  }));

  return (
    <>
      <PageHeader
        title={d.nav.history}
        subtitle={d.fund.historyHint}
        actions={<MonthPicker d={d} month={month} max={max} base="/fund/history" label={`${monthLabel(d, from, "short")} → ${monthLabel(d, month, "short")}`} />}
      />
      <div className="overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={`${th} sticky left-0 bg-card`}>{d.common.member}</th>
              {g.months.map((m) => (
                <th key={m} className={`${th} whitespace-nowrap text-right`}>
                  {monthLabel(d, m, "short")}
                </th>
              ))}
            </tr>
            <tr className="bg-primary-soft/60 text-primary-strong">
              <td className={`${td} sticky left-0 bg-primary-soft font-semibold`}>{d.common.total}</td>
              {totals.map((t, i) => (
                <Cell key={g.months[i]} paid={t.paid} balance={t.balance} />
              ))}
            </tr>
          </thead>
          <tbody>
            {g.rows.map((r) => (
              <tr key={r.member.id} className={r.member.status === "INACTIVE" ? "opacity-55" : ""}>
                <td className={`${td} sticky left-0 whitespace-nowrap bg-card font-semibold`}>
                  <Link href={`/members/${r.member.id}?tab=fund`} className="hover:text-primary">
                    {r.member.name}
                  </Link>
                </td>
                {r.cells.map((c) =>
                  c.member ? (
                    <Cell key={c.month} paid={c.fund} balance={c.fundBalance} />
                  ) : (
                    <td key={c.month} className={`${td} text-right text-mute`}>
                      ·
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );

  function Cell({ paid, balance }: { paid: number; balance: number }) {
    return (
      <td className={`${td} tabular whitespace-nowrap text-right`}>
        <div className={paid === 0 ? "text-mute" : "font-semibold"}>{paid === 0 ? "—" : `+${money(d, paid)}`}</div>
        <div className="text-xs text-mute">{money(d, balance)}</div>
      </td>
    );
  }
}
