import Link from "next/link";
import type { ReactNode } from "react";
import type { GridCell, GridView, JournalEntry, Situation, SituationKind, TimelinePoint } from "@/insurance/application/api";
import { addMonths, monthOf, type Month } from "@/insurance/domain/month";
import type { Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, PageHeader, Segmented, cn, td, th } from "./index";
import { MonthPicker, pickMonth } from "./month-picker";
import { PrintButton } from "./print-button";

/** R98 à R100 : fiches à consulter et à imprimer, communes à tous les modules. */

export type SheetView = "month" | "year";
type Row = GridView["rows"][number];

export interface SheetPeriod {
  month: Month;
  min: Month;
  max: Month;
  /** Bornes de la grille à charger. */
  from: Month;
  to: Month;
}

/** Du premier membre au mois ouvert (ou au mois en cours s'il est plus loin). */
export async function sheetPeriod(raw: string | undefined, view: SheetView): Promise<SheetPeriod> {
  const api = await insurance();
  const [periods, members] = await Promise.all([api.periods.state(), api.members.list()]);
  const current = monthOf(new Date());
  const max = periods.open > current ? periods.open : current;
  const min = [periods.open, ...periods.closed, ...members.map((m) => m.joinedMonth)].sort()[0]!;
  const month = pickMonth(raw, periods.open, max);
  const year = month.slice(0, 4);
  if (view === "month") return { month, min, max, from: month, to: month };
  return { month, min, max, from: `${year}-01`, to: `${year}-12` < max ? `${year}-12` : max };
}

export const periodLabel = (d: Dict, p: Pick<SheetPeriod, "month">, view: SheetView) => (view === "year" ? p.month.slice(0, 4) : monthLabel(d, p.month));

const situationClass: Record<SituationKind, string> = {
  EXCESS: "bg-primary-soft text-primary-strong",
  OK: "bg-[color-mix(in_srgb,var(--ok)_14%,transparent)] text-ok",
  MISSING: "bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-warn",
  NEGATIVE: "bg-[color-mix(in_srgb,var(--bad)_14%,transparent)] text-bad",
  NONE: "text-mute",
};
const situationSign: Record<SituationKind, string> = { EXCESS: "▲", OK: "", MISSING: "▼", NEGATIVE: "▼", NONE: "" };

function situationText(d: Dict, s: Situation) {
  if (s.kind === "NONE") return "—";
  if (s.kind === "OK") return d.entries.upToDate;
  return fmt(s.kind === "EXCESS" ? d.members.excess : d.entries.missing, { a: money(d, s.amount) });
}

function SituationTag({ d, s }: { d: Dict; s: Situation }) {
  return <span className={cn("tabular inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-semibold max-sm:px-1.5 max-sm:text-[11px] print:text-[11px]", situationClass[s.kind])}>{situationText(d, s)}</span>;
}

const num = (d: Dict, n: number) => money(d, n).replace(/\s*\S+$/, "");
const signed = (d: Dict, n: number, sign: "+" | "−") => (n === 0 ? "—" : `${n < 0 ? "" : sign}${money(d, n)}`);
const sum = <T,>(list: T[], pick: (t: T) => number) => list.reduce((s, t) => s + pick(t), 0);

// ---------- Cadre ----------

/** Titre et commandes à l'écran ; à l'impression, un en-tête sobre avec l'association, la période et la date. */
export async function SheetHeader({
  d,
  title,
  module,
  view,
  period,
  base,
  extra = {},
  views,
  landscape,
  action,
  compact,
}: {
  d: Dict;
  title: string;
  /** Nom du module ou du membre, pour l'en-tête imprimé et le nom du fichier. */
  module: string;
  view: SheetView;
  period: SheetPeriod;
  base: string;
  extra?: Record<string, string>;
  /** Vues proposées ; mois et année si absent. */
  views?: { key: string; label: string; active: boolean }[];
  landscape: boolean;
  action?: ReactNode;
  /** Dans une page qui a déjà son titre. */
  compact?: boolean;
}) {
  const label = periodLabel(d, period, view);
  const tabs = views ?? (["month", "year"] as const).map((v) => ({ key: v, label: d.sheets[v], active: v === view }));
  const active = tabs.find((t) => t.active)!.key;
  const controls = (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented items={tabs.map((t) => ({ href: `${base}?${new URLSearchParams({ ...extra, view: t.key, month: period.month })}`, label: t.label, active: t.active }))} />
      <MonthPicker d={d} month={period.month} min={period.min} max={period.max} base={base} extra={{ ...extra, view: active }} step={view === "year" ? 12 : 1} label={label} />
      {action ?? <PrintButton label={d.sheets.print} fileName={`${module.replace(" · ", " - ")} - ${label}`} />}
    </div>
  );
  return (
    <>
      <style>{`@page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 11mm; }`}</style>
      <div className="print:hidden">{compact ? <div className="mb-5">{controls}</div> : <PageHeader title={title} subtitle={d.sheets.subtitle} actions={controls} />}</div>
      {!action && <PrintTitle d={d} title={module} label={label} />}
    </>
  );
}

async function PrintTitle({ d, title, label }: { d: Dict; title: string; label: string }) {
  const settings = await (await insurance()).association.get();
  return (
    <div className="mb-4 hidden items-end justify-between gap-4 border-b-2 border-primary pb-2 print:flex">
      <div>
        <div className="text-xs font-semibold text-mute">{settings.name || d.app.name}</div>
        <div className="text-xl font-extrabold">
          {title} · {label}
        </div>
      </div>
      <div className="whitespace-nowrap text-xs text-mute">{fmt(d.sheets.printedOn, { d: dateLabel(d, new Date().toISOString()) })}</div>
    </div>
  );
}

function References({ d, v }: { d: Dict; v: TimelinePoint }) {
  return (
    <p className="tabular mb-3 text-sm text-mute">
      {d.history.valueRow} <strong className="text-ink">{money(d, v.value)}</strong> · {d.sheets.ceiling} <strong className="text-ink">{money(d, v.ceiling)}</strong>
    </p>
  );
}

function Legend({ d }: { d: Dict }) {
  const kinds = ["EXCESS", "OK", "MISSING", "NEGATIVE"] as const;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-mute">
      {kinds.map((k) => (
        <span key={k} className={cn("rounded-md px-1.5 py-0.5 font-semibold", situationClass[k])}>
          {situationSign[k]} {d.sheets.kinds[k]}
        </span>
      ))}
      <span>{d.sheets.legend}</span>
    </p>
  );
}

const frame = "overflow-x-auto rounded-2xl border border-line bg-card print:overflow-visible print:rounded-none print:border-0";
const head = `${th} max-sm:px-2 print:px-1.5 print:py-1.5`;
const cell = `${td} max-sm:px-2 print:px-1.5 print:py-1.5`;
const right = `${cell} tabular whitespace-nowrap text-right`;
const small = "border-b border-line/70 px-2 py-2.5 print:px-1 print:py-1";
const first = "sticky left-0 z-10 bg-card print:static";

const memberHref = (id: string, view: SheetView, month: Month) => `/members/${id}?tab=sheet&view=${view}&month=${month}`;

function MemberName({ d, row, view, month }: { d: Dict; row: Row; view: SheetView; month: Month }) {
  return (
    <>
      <Link href={memberHref(row.member.id, view, month)} className="font-semibold hover:text-primary">
        {row.member.name}
      </Link>
      {row.member.status === "INACTIVE" && <Badge className="ml-2">{d.common.inactive}</Badge>}
    </>
  );
}

/** Membres déjà là pendant la période. */
export const presentRows = (g: GridView) => g.rows.filter((r) => r.cells.some((c) => c.member));

function Deducted({ d, c }: { d: Dict; c: Pick<GridCell, "deductions" | "withdrawals" | "penalties"> }) {
  return (
    <>
      <span className={c.deductions ? "text-bad" : "text-mute"}>{signed(d, c.deductions, "−")}</span>
      {c.withdrawals > 0 && <div className="text-xs text-mute">{fmt(d.sheets.withdrawal, { a: money(d, c.withdrawals) })}</div>}
      {c.penalties > 0 && <div className="text-xs text-mute">{fmt(d.member.penalty, { a: money(d, c.penalties) })}</div>}
    </>
  );
}

// ---------- Tous les membres ----------

export function InsuranceMonthSheet({ d, g, month }: { d: Dict; g: GridView; month: Month }) {
  const rows = presentRows(g);
  const cells = rows.map((r) => r.cells[0]!);
  return (
    <>
      <References d={d} v={g.values[0]!} />
      <div className={frame}>
        <table className="w-full border-collapse text-[15px] max-sm:text-[13px] print:text-[12px]">
          <thead>
            <tr>
              <th className={head}>{d.common.member}</th>
              <th className={`${head} text-right`}>{d.sheets.paid}</th>
              <th className={`${head} text-right`}>{d.sheets.deducted}</th>
              <th className={`${head} text-right`}>{d.sheets.balance}</th>
              <th className={`${head} hidden sm:table-cell`}>{d.sheets.situation}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const c = r.cells[0]!;
              return (
                <tr key={r.member.id} className="break-inside-avoid">
                  <td className={cell}>
                    <MemberName d={d} row={r} view="month" month={month} />
                  </td>
                  <td className={right}>{signed(d, c.insurance, "+")}</td>
                  <td className={right}>
                    <Deducted d={d} c={c} />
                  </td>
                  <td className={`${right} font-semibold`}>
                    {money(d, c.balance)}
                    <div className="mt-1 sm:hidden">
                      <SituationTag d={d} s={c.situation} />
                    </div>
                  </td>
                  <td className={`${cell} hidden sm:table-cell`}>
                    <SituationTag d={d} s={c.situation} />
                  </td>
                </tr>
              );
            })}
            <tr className="break-inside-avoid bg-primary-soft/60 font-bold">
              <td className={cell}>{d.common.total}</td>
              <td className={right}>{signed(d, sum(cells, (c) => c.insurance), "+")}</td>
              <td className={right}>{signed(d, sum(cells, (c) => c.deductions), "−")}</td>
              <td className={right}>{money(d, sum(cells, (c) => c.balance))}</td>
              <td className={`${cell} hidden sm:table-cell`} />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-mute">{d.sheets.paidHint}</p>
    </>
  );
}

export function FundMonthSheet({ d, g, month }: { d: Dict; g: GridView; month: Month }) {
  const rows = presentRows(g);
  const cells = rows.map((r) => r.cells[0]!);
  return (
    <div className={frame}>
      <table className="w-full border-collapse text-[15px] max-sm:text-[13px] print:text-[12px]">
        <thead>
          <tr>
            <th className={head}>{d.common.member}</th>
            <th className={`${head} text-right`}>{d.sheets.paid}</th>
            <th className={`${head} text-right`}>{d.sheets.transferred}</th>
            <th className={`${head} text-right`}>{d.fund.balance}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = r.cells[0]!;
            return (
              <tr key={r.member.id} className="break-inside-avoid">
                <td className={cell}>
                  <MemberName d={d} row={r} view="month" month={month} />
                </td>
                <td className={right}>{signed(d, c.fund, "+")}</td>
                <td className={`${right} ${c.fundOut ? "text-bad" : "text-mute"}`}>{signed(d, c.fundOut, "−")}</td>
                <td className={`${right} font-semibold`}>{money(d, c.fundBalance)}</td>
              </tr>
            );
          })}
          <tr className="break-inside-avoid bg-primary-soft/60 font-bold">
            <td className={cell}>{d.common.total}</td>
            <td className={right}>{signed(d, sum(cells, (c) => c.fund), "+")}</td>
            <td className={right}>{signed(d, sum(cells, (c) => c.fundOut), "−")}</td>
            <td className={right}>{money(d, sum(cells, (c) => c.fundBalance))}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Une ligne par membre, un chiffre par mois : le solde pour l'assurance, le versé pour le fonds. */
export function YearSheet({ d, g, year, ledger }: { d: Dict; g: GridView; year: string; ledger: "INSURANCE" | "FUND" }) {
  const isFund = ledger === "FUND";
  const months = Array.from({ length: 12 }, (_, i) => addMonths(`${year}-01`, i));
  const base = isFund ? "/fund/sheets" : "/insurance/sheets";
  const rows = presentRows(g);
  const last = g.months[g.months.length - 1]!;
  // Avant le premier membre, rien à montrer.
  const anyone = (m: Month) => rows.some((r) => r.member.joinedMonth <= m);
  const paid = (r: Row) => sum(r.cells, (c) => (isFund ? c.fund : c.insurance));
  const lastFund = (r: Row) => r.cells[r.cells.length - 1]!.fundBalance;
  const shortMonth = (m: Month) => monthLabel(d, m, "short").replace(/\s*\d{4}$/, "");
  return (
    <>
      <p className="mb-3 text-sm text-mute">{isFund ? d.sheets.fundYearHint : d.sheets.insuranceYearHint} <span className="print:hidden">{d.sheets.monthHint}</span></p>
      <div className={frame}>
        <table className="w-full border-collapse text-[13px] print:text-[10px]">
          <thead>
            <tr className="text-xs font-semibold text-mute">
              <th className={`${small} ${first} text-left`}>{d.common.member}</th>
              {months.map((m) => (
                <th key={m} className={`${small} text-right font-semibold`}>
                  {g.months.includes(m) ? (
                    <Link href={`${base}?view=month&month=${m}`} className="hover:text-primary hover:underline" title={monthLabel(d, m)}>
                      {shortMonth(m)}
                    </Link>
                  ) : (
                    <span className="opacity-50">{shortMonth(m)}</span>
                  )}
                </th>
              ))}
              <th className={`${small} text-right font-semibold`}>{d.sheets.paidYear}</th>
              {isFund && <th className={`${small} text-right font-semibold`}>{d.fund.balance}</th>}
            </tr>
          </thead>
          <tbody>
            {!isFund && (
              <tr className="tabular bg-primary-soft/60 text-primary-strong">
                <td className={`${small} sticky left-0 z-10 bg-primary-soft font-semibold print:static`}>{d.history.valueRow}</td>
                {months.map((m) => {
                  const v = g.values.find((x) => x.month === m);
                  return (
                    <td key={m} className={`${small} whitespace-nowrap text-right font-semibold`}>
                      {v && anyone(m) && num(d, v.value)}
                    </td>
                  );
                })}
                <td className={small} />
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.member.id} className="tabular break-inside-avoid">
                <td className={`${small} ${first} whitespace-nowrap`}>
                  <MemberName d={d} row={r} view="year" month={last} />
                </td>
                {months.map((m) => {
                  const c = r.cells.find((x) => x.month === m);
                  return (
                    <td key={m} className={`${small} whitespace-nowrap text-right`}>
                      {!c ? null : !c.member ? (
                        <span className="text-mute">·</span>
                      ) : isFund ? (
                        <span className={c.fund ? "font-semibold" : "text-mute"}>{c.fund ? num(d, c.fund) : "—"}</span>
                      ) : (
                        <span title={situationText(d, c.situation)} className={cn("inline-block rounded px-1 py-0.5 font-semibold", situationClass[c.situation.kind])}>
                          {situationSign[c.situation.kind] && <span className="mr-0.5 text-[8px]">{situationSign[c.situation.kind]}</span>}
                          {num(d, c.balance)}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className={`${small} whitespace-nowrap text-right font-bold`}>{num(d, paid(r))}</td>
                {isFund && <td className={`${small} whitespace-nowrap text-right font-bold`}>{num(d, lastFund(r))}</td>}
              </tr>
            ))}
            <tr className="tabular break-inside-avoid bg-primary-soft/60 font-bold">
              <td className={`${small} sticky left-0 z-10 bg-primary-soft print:static`}>{d.common.total}</td>
              {months.map((m, i) => (
                <td key={m} className={`${small} whitespace-nowrap text-right`}>
                  {g.months[i] && anyone(m) && num(d, sum(rows, (r) => (isFund ? r.cells[i]!.fund : r.cells[i]!.balance)))}
                </td>
              ))}
              <td className={`${small} whitespace-nowrap text-right`}>{num(d, sum(rows, paid))}</td>
              {isFund && <td className={`${small} whitespace-nowrap text-right`}>{num(d, sum(rows, lastFund))}</td>}
            </tr>
          </tbody>
        </table>
      </div>
      {!isFund && <Legend d={d} />}
    </>
  );
}

// ---------- Un membre, tous les modules ----------

export function MemberSheet({ d, g, row, view, hasFund, entries }: { d: Dict; g: GridView; row: Row; view: SheetView; hasFund: boolean; entries: JournalEntry[] }) {
  if (!row.cells.some((c) => c.member)) return <p className="rounded-2xl border border-line bg-card p-6 text-mute">{d.history.notMember}</p>;
  return view === "month" ? <MemberMonth d={d} c={row.cells[0]!} v={g.values[0]!} hasFund={hasFund} entries={entries} /> : <MemberYear d={d} row={row} hasFund={hasFund} />;
}

function MemberMonth({ d, c, v, hasFund, entries }: { d: Dict; c: GridCell; v: TimelinePoint; hasFund: boolean; entries: JournalEntry[] }) {
  // L'aide reçue est versée au membre, elle ne passe pas par son compte.
  const own = entries.filter((e) => e.kind !== "AID_PAID");
  const isFund = (e: JournalEntry) => e.kind.startsWith("FUND_");
  return (
    <div className={cn("grid gap-5", hasFund && "lg:grid-cols-2 print:grid-cols-2")}>
      <Block
        title={d.modules.insurance.title}
        tag={<SituationTag d={d} s={c.situation} />}
        figures={[
          { label: d.sheets.paid, value: signed(d, c.insurance, "+") },
          { label: d.sheets.deducted, value: signed(d, c.deductions, "−"), bad: c.deductions > 0 },
          { label: d.sheets.balance, value: money(d, c.balance), strong: true },
        ]}
        note={`${d.history.valueRow} ${money(d, v.value)} · ${d.sheets.ceiling} ${money(d, v.ceiling)}`}
        d={d}
        entries={own.filter((e) => !isFund(e))}
      />
      {hasFund && (
        <Block
          title={d.modules.fund.title}
          figures={[
            { label: d.sheets.paid, value: signed(d, c.fund, "+") },
            { label: d.sheets.transferred, value: signed(d, c.fundOut, "−"), bad: c.fundOut > 0 },
            { label: d.fund.balance, value: money(d, c.fundBalance), strong: true },
          ]}
          d={d}
          entries={own.filter(isFund)}
        />
      )}
    </div>
  );
}

function Block({ d, title, tag, figures, note, entries }: { d: Dict; title: string; tag?: ReactNode; figures: { label: string; value: string; bad?: boolean; strong?: boolean }[]; note?: string; entries: JournalEntry[] }) {
  return (
    <section className="break-inside-avoid rounded-2xl border border-line bg-card p-5 print:p-4">
      <div className="mb-3 flex min-h-7 flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">{title}</h2>
        {tag}
      </div>
      <dl className="flex flex-col gap-1.5">
        {figures.map((f) => (
          <div key={f.label} className={cn("flex justify-between gap-3", f.strong && "border-t border-line pt-2 text-lg font-bold")}>
            <dt className={f.strong ? "" : "text-mute"}>{f.label}</dt>
            <dd className={cn("tabular font-semibold", f.bad && "text-bad")}>{f.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="tabular mt-2 text-xs text-mute">{note}</p>}
      <h3 className="mb-1 mt-4 text-xs font-semibold text-mute">{d.sheets.operations}</h3>
      {entries.length === 0 ? (
        <p className="text-sm text-mute">{d.history.journalEmpty}</p>
      ) : (
        <ul className="divide-y divide-line/70 text-sm">
          {entries.map((e, i) => (
            <li key={i} className="flex items-baseline gap-3 py-1.5">
              <span className="w-24 flex-none whitespace-nowrap text-mute">{dateLabel(d, e.at)}</span>
              <span className="flex-1">
                {d.history.kinds[e.kind]}
                {e.note && <span className="block text-xs text-mute">{e.note}</span>}
              </span>
              <span className={cn("tabular whitespace-nowrap font-semibold", e.amount < 0 && "text-bad")}>
                {e.amount > 0 && "+"}
                {money(d, e.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Deux colonnes au plus par module : ce qui bouge, puis où l'on en est. */
function MovesCell({ d, paid, c }: { d: Dict; paid: number; c: Pick<GridCell, "deductions" | "withdrawals" | "penalties"> }) {
  return (
    <td className={right}>
      {(paid !== 0 || c.deductions === 0) && <div className={paid ? "" : "text-mute"}>{signed(d, paid, "+")}</div>}
      {c.deductions !== 0 && <Deducted d={d} c={c} />}
    </td>
  );
}

function BalanceCell({ d, c }: { d: Dict; c: GridCell }) {
  return (
    <td className={right}>
      <div className="flex flex-col-reverse items-end justify-end gap-x-3 gap-y-1 sm:flex-row sm:items-center">
        <SituationTag d={d} s={c.situation} />
        <span className="font-semibold sm:min-w-20">{money(d, c.balance)}</span>
      </div>
    </td>
  );
}

function FundCell({ d, paid, out, balance }: { d: Dict; paid: number; out: number; balance: number }) {
  const moves = [paid !== 0 && fmt(d.sheets.paidIn, { a: signed(d, paid, "+") }), out !== 0 && fmt(d.sheets.movedOut, { a: signed(d, out, "−") })].filter(Boolean).join(" · ");
  return (
    <td className={`${right} border-l`}>
      <div className="flex flex-col-reverse items-end justify-end gap-x-3 sm:flex-row sm:items-baseline">
        <span className="text-xs font-normal text-mute max-sm:whitespace-normal">{moves}</span>
        <span className="font-semibold sm:min-w-20">{money(d, balance)}</span>
      </div>
    </td>
  );
}

/** En-têtes : le module, puis ses colonnes. */
function ModuleHeads({ d, label, hasFund }: { d: Dict; label: string; hasFund: boolean }) {
  return (
    <thead>
      <tr>
        <th className={head} />
        <th className={`${head} text-ink`} colSpan={2}>
          <div className="text-center">{d.modules.insurance.title}</div>
        </th>
        {hasFund && (
          <th className={`${head} border-l text-ink`}>
            <div className="text-right">{d.modules.fund.title}</div>
          </th>
        )}
      </tr>
      <tr>
        <th className={head}>{label}</th>
        <th className={head}>
          <div className="text-right">{d.sheets.moves}</div>
        </th>
        <th className={head}>
          <div className="text-right">{d.sheets.balance}</div>
        </th>
        {hasFund && (
          <th className={`${head} border-l`}>
            <div className="text-right">{d.sheets.fundLine}</div>
          </th>
        )}
      </tr>
    </thead>
  );
}

const totals = (cells: GridCell[]) => ({
  deductions: sum(cells, (c) => c.deductions),
  withdrawals: sum(cells, (c) => c.withdrawals),
  penalties: sum(cells, (c) => c.penalties),
});

function MemberYear({ d, row, hasFund }: { d: Dict; row: Row; hasFund: boolean }) {
  const cells = row.cells.filter((c) => c.member);
  const last = cells[cells.length - 1]!;
  return (
    <div className={frame}>
      <table className="w-full border-collapse text-[15px] max-sm:text-[13px] print:text-[12px]">
        <ModuleHeads d={d} label={d.common.month} hasFund={hasFund} />
        <tbody>
          {cells.map((c) => (
            <tr key={c.month} className="break-inside-avoid">
              <td className={`${cell} font-semibold sm:whitespace-nowrap`}>
                <Link href={memberHref(row.member.id, "month", c.month)} className="hover:text-primary hover:underline">
                  {monthLabel(d, c.month)}
                </Link>
              </td>
              <MovesCell d={d} paid={c.insurance} c={c} />
              <BalanceCell d={d} c={c} />
              {hasFund && <FundCell d={d} paid={c.fund} out={c.fundOut} balance={c.fundBalance} />}
            </tr>
          ))}
          <tr className="break-inside-avoid bg-primary-soft/60 font-bold">
            <td className={cell}>{d.common.total}</td>
            <MovesCell d={d} paid={sum(cells, (c) => c.insurance)} c={totals(cells)} />
            <td className={right}>{money(d, last.balance)}</td>
            {hasFund && <FundCell d={d} paid={sum(cells, (c) => c.fund)} out={sum(cells, (c) => c.fundOut)} balance={last.fundBalance} />}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ---------- Toutes les fiches de membre ----------

/** À l'écran, une liste courte ; à l'impression, une page par membre. */
export function AllMemberSheets({ d, g, view, period, hasFund, entries }: { d: Dict; g: GridView; view: SheetView; period: SheetPeriod; hasFund: boolean; entries: JournalEntry[] }) {
  const rows = presentRows(g);
  const label = periodLabel(d, period, view);
  return (
    <>
      <div className={`${frame} print:hidden`}>
        <table className="w-full border-collapse text-[15px] max-sm:text-[13px]">
          <ModuleHeads d={d} label={d.common.member} hasFund={hasFund} />
          <tbody>
            {rows.map((r) => {
              const last = r.cells[r.cells.length - 1]!;
              return (
                <tr key={r.member.id}>
                  <td className={cell}>
                    <MemberName d={d} row={r} view={view} month={period.month} />
                  </td>
                  <MovesCell d={d} paid={sum(r.cells, (c) => c.insurance)} c={totals(r.cells)} />
                  <BalanceCell d={d} c={last} />
                  {hasFund && <FundCell d={d} paid={sum(r.cells, (c) => c.fund)} out={sum(r.cells, (c) => c.fundOut)} balance={last.fundBalance} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="hidden print:block">
        {rows.map((r) => (
          <div key={r.member.id} className="break-after-page last:break-after-auto">
            <PrintTitle d={d} title={`${d.nav.generalSheet} · ${r.member.name}`} label={label} />
            <MemberSheet d={d} g={g} row={r} view={view} hasFund={hasFund} entries={entries.filter((e) => e.memberId === r.member.id)} />
          </div>
        ))}
      </div>
    </>
  );
}
