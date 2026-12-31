import { getDict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { insurance } from "@/server/container";
import { pickTab } from "@/ui";
import { PrintButton } from "@/ui/print-button";
import { AllMemberSheets, SheetHeader, periodLabel, presentRows, sheetPeriod } from "@/ui/sheets";

export const dynamic = "force-dynamic";

/** R98, R100 : les fiches de tous les membres, tous modules, imprimées d'un coup. */
export default async function MemberSheetsPage({ searchParams }: { searchParams: Promise<{ view?: string; month?: string }> }) {
  const sp = await searchParams;
  const view = pickTab(sp.view, ["month", "year"] as const);
  const d = await getDict();
  const api = await insurance();
  const period = await sheetPeriod(sp.month, view);
  const [g, config, journal] = await Promise.all([
    api.reports.grid({ from: period.from, to: period.to }),
    api.config.get(),
    view === "month" ? api.reports.journal(period.month) : null,
  ]);
  return (
    <>
      <SheetHeader
        d={d}
        title={d.nav.generalSheet}
        module={d.nav.generalSheet}
        view={view}
        period={period}
        base="/members/sheets"
        landscape={view === "year"}
        action={<PrintButton label={fmt(d.sheets.printAll, { n: presentRows(g).length })} fileName={`${d.nav.generalSheet} - ${periodLabel(d, period, view)}`} />}
      />
      <AllMemberSheets d={d} g={g} view={view} period={period} hasFund={!!config.fund} entries={journal?.entries ?? []} />
    </>
  );
}
