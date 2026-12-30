import { getDict } from "@/i18n";
import { insurance } from "@/server/container";
import { pickTab } from "@/ui";
import { FundMonthSheet, SheetHeader, YearSheet, sheetPeriod } from "@/ui/sheets";

export const dynamic = "force-dynamic";

/** R98 : fiches du fonds de caisse, tous les membres. */
export default async function FundSheetsPage({ searchParams }: { searchParams: Promise<{ view?: string; month?: string }> }) {
  const sp = await searchParams;
  const view = pickTab(sp.view, ["month", "year"] as const);
  const d = await getDict();
  const period = await sheetPeriod(sp.month, view);
  const g = await (await insurance()).reports.grid({ from: period.from, to: period.to });
  return (
    <>
      <SheetHeader d={d} title={d.nav.sheets} module={d.modules.fund.title} view={view} period={period} base="/fund/sheets" landscape={view === "year"} />
      {view === "year" ? <YearSheet d={d} g={g} year={period.month.slice(0, 4)} ledger="FUND" /> : <FundMonthSheet d={d} g={g} month={period.month} />}
    </>
  );
}
