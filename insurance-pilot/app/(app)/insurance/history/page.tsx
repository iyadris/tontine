import Link from "next/link";
import { addMonths, monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Card, CardTitle, PageHeader, Segmented, td, th } from "@/ui";
import { MonthPicker, pickMonth } from "@/ui/month-picker";

export const dynamic = "force-dynamic";


export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ view?: string; month?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === "journal" ? "journal" : "grid";
  const d = await getDict();
  const current = monthOf(new Date());
  const api = await insurance();
  // Fenêtre de 6 mois qui se termine par défaut au mois ouvert ; les flèches la décalent d'un mois.
  const periods = await api.periods.state();
  const max = periods.open > current ? periods.open : current;
  const month = pickMonth(sp.month, periods.open, max);
  const windowLabel = `${monthLabel(d, addMonths(month, -5), "short")} → ${monthLabel(d, month, "short")}`;
  const k = (n: number) => (n === 0 ? "—" : n >= 1000 && n % 100 === 0 ? `${(n / 1000).toLocaleString(d.locale)}k` : n.toLocaleString(d.locale));

  return (
    <>
      <PageHeader
        title={d.history.title}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              items={[
                { href: `/insurance/history?view=grid&month=${month}`, label: d.history.grid, active: view === "grid" },
                { href: `/insurance/history?view=journal&month=${month}`, label: d.history.journal, active: view === "journal" },
              ]}
            />
            <MonthPicker d={d} month={month} max={max} base="/insurance/history" extra={{ view }} label={view === "grid" ? windowLabel : undefined} />
          </div>
        }
      />
      {view === "grid" ? <Grid month={month} /> : <Journal month={month} />}
    </>
  );

  async function Grid({ month }: { month: string }) {
    const g = await api.reports.grid({ from: addMonths(month, -5), to: month });
    return (
      <>
        <p className="mb-3 text-sm text-mute">{d.history.gridHint}</p>
        <div className="overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={`${th} sticky left-0 bg-card`}>{d.common.member}</th>
                {g.months.map((m) => (
                  <th key={m} className={`${th} whitespace-nowrap text-center`}>
                    {monthLabel(d, m, "short")}
                  </th>
                ))}
              </tr>
              <tr className="bg-primary-soft/60">
                <td className={`${td} sticky left-0 bg-primary-soft font-semibold text-primary-strong`}>{d.history.valueRow}</td>
                {g.values.map((v) => (
                  <td key={v.month} className={`${td} tabular text-center font-bold text-primary-strong`}>
                    {money(d, v.value)}
                  </td>
                ))}
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r) => (
                <tr key={r.member.id} className={r.member.status === "INACTIVE" ? "opacity-55" : ""}>
                  <td className={`${td} sticky left-0 whitespace-nowrap bg-card font-semibold`}>
                    <Link href={`/members/${r.member.id}`} className="hover:text-primary">
                      {r.member.name}
                    </Link>
                  </td>
                  {r.cells.map((c) =>
                    c.member ? (
                      <td key={c.month} className={`${td} text-center`}>
                        <div className="tabular text-xs text-mute">
                          {k(c.insurance)}
                        </div>
                        <div
                          className={`tabular mt-1 inline-block rounded-md px-1.5 py-0.5 text-[13px] font-semibold ${
                            c.assurable ? "bg-[color-mix(in_srgb,var(--ok)_14%,transparent)] text-ok" : c.balance < 0 ? "bg-[color-mix(in_srgb,var(--bad)_14%,transparent)] text-bad" : "bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-warn"
                          }`}
                        >
                          {money(d, c.balance)}
                        </div>
                      </td>
                    ) : (
                      <td key={c.month} className={`${td} text-center text-xs text-mute/70`}>
                        {d.history.notMember}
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
  }

  async function Journal({ month }: { month: string }) {
    const j = await api.reports.journal(month);
    // R97 : le fonds a son propre historique ; ici, seulement les comptes assurance.
    const isFund = (kind: string) => kind.startsWith("FUND_");
    const kinds = (Object.keys(j.totals) as (keyof typeof j.totals)[]).filter((kind) => !isFund(kind));
    const entries = j.entries.filter((e) => !isFund(e.kind));
    const corrections = j.corrections.filter((c) => c.ledger === "INSURANCE");
    return (
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="overflow-x-auto rounded-2xl border border-line bg-card">
          {entries.length === 0 ? (
            <p className="p-8 text-center text-mute">{d.history.journalEmpty}</p>
          ) : (
            <table className="w-full text-[15px]">
              <thead>
                <tr>
                  <th className={th}>{d.common.date}</th>
                  <th className={th}>{d.common.member}</th>
                  <th className={th}>{d.common.status}</th>
                  <th className={`${th} text-right`}>{d.common.amount}</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e, i) => (
                  <tr key={i}>
                    <td className={`${td} whitespace-nowrap text-mute`}>{dateLabel(d, e.at)}</td>
                    <td className={`${td} font-semibold`}>{e.memberName}</td>
                    <td className={td}>
                      {d.history.kinds[e.kind]}
                      {e.note && <div className="text-xs text-mute">{e.note}</div>}
                    </td>
                    <td className={`${td} tabular text-right font-semibold ${e.amount < 0 ? "text-bad" : e.kind === "AID_PAID" ? "text-primary-strong" : "text-ok"}`}>
                      {e.amount > 0 && e.kind !== "AID_PAID" ? "+" : ""}
                      {money(d, e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <Card className="h-fit">
          <CardTitle>{d.history.totals}</CardTitle>
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between rounded-xl bg-primary-soft px-3 py-2 font-semibold text-primary-strong">
              <dt>{d.history.valueRow}</dt>
              <dd className="tabular">{money(d, j.assurableValue)}</dd>
            </div>
            {kinds.map((kind) => (
              <div key={kind} className="flex justify-between px-3 py-1">
                <dt className="text-mute">{d.history.kinds[kind]}</dt>
                <dd className="tabular font-semibold">{money(d, j.totals[kind])}</dd>
              </div>
            ))}
          </dl>
                  {corrections.length > 0 && (
            <>
              <h3 className="mb-2 mt-5 text-sm font-bold">{d.history.corrections}</h3>
              <ul className="flex flex-col gap-2 text-xs">
                {corrections.map((c) => (
                  <li key={c.id} className="rounded-lg bg-primary-soft/50 px-2 py-1.5">
                    <span className="font-semibold">{c.memberName}</span> · {d.entries.ledger[c.ledger]} :{" "}
                    <span className="tabular">
                      {money(d, c.oldAmount)} → {c.newAmount === 0 ? d.entries.deleted : money(d, c.newAmount)}
                    </span>
                    <span className="block text-mute">{c.reason}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
    );
  }
}
