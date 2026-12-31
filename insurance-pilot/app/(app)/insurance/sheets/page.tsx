import { getDict } from "@/i18n";
import { dateLabel, money } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Card, CardTitle, pickTab, td, th } from "@/ui";
import { InsuranceMonthSheet, SheetHeader, YearSheet, sheetPeriod } from "@/ui/sheets";

export const dynamic = "force-dynamic";

const VIEWS = ["month", "year", "journal"] as const;

/** R98 : fiches de l'assurance, tous les membres, et le journal du mois. */
export default async function InsuranceSheetsPage({ searchParams }: { searchParams: Promise<{ view?: string; month?: string }> }) {
  const sp = await searchParams;
  const shown = pickTab(sp.view, VIEWS);
  const view = shown === "year" ? "year" : "month";
  const d = await getDict();
  const api = await insurance();
  const period = await sheetPeriod(sp.month, view);
  const g = shown === "journal" ? null : await api.reports.grid({ from: period.from, to: period.to });

  return (
    <>
      <SheetHeader
        d={d}
        title={d.nav.insuranceSheet}
        module={d.nav.insuranceSheet}
        view={view}
        period={period}
        base="/insurance/sheets"
        views={VIEWS.map((v) => ({ key: v, label: d.sheets[v], active: v === shown }))}
        landscape={view === "year"}
      />
      {!g ? <Journal month={period.month} /> : view === "year" ? <YearSheet d={d} g={g} year={period.month.slice(0, 4)} ledger="INSURANCE" /> : <InsuranceMonthSheet d={d} g={g} month={period.month} />}
    </>
  );

  async function Journal({ month }: { month: string }) {
    const j = await api.reports.journal(month);
    // R97 : le fonds a son propre historique ; ici, seulement les comptes assurance.
    const isFund = (kind: string) => kind.startsWith("FUND_");
    const kinds = (Object.keys(j.totals) as (keyof typeof j.totals)[]).filter((kind) => !isFund(kind));
    const entries = j.entries.filter((e) => !isFund(e.kind));
    const corrections = j.corrections.filter((c) => c.ledger === "INSURANCE");
    return (
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="overflow-x-auto print:overflow-visible rounded-2xl border border-line bg-card">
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
