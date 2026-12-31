import { ChevronDown, CornerDownRight, Lock, PencilLine, Plus, Save, Undo2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { EntryLine } from "@/insurance/application/api";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, AmountInput, SubmitButton } from "@/ui/client";
import { Avatar, Badge, ButtonLink, Card, CardTitle, EmptyState, Field, Input, PageHeader, Segmented, SlideOver, Toolbar, cn, pickTab } from "@/ui";
import { MonthPicker, pickMonth } from "@/ui/month-picker";
import { recordMonth, reverseLine } from "@app/actions";
import { AssurableValue } from "@/ui/assurable-value";
import { Guide, type Tip } from "@/ui/guide";
import { withParams } from "@/ui/return-to";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

const FILTERS = ["all", "paid", "unpaid"] as const;

interface Group {
  memberId: string;
  name: string;
  lines: EntryLine[];
  insurance: number;
  fund: number;
  /** Solde assurance aujourd'hui, et ce qui manque pour atteindre la valeur assurable en cours (R4). */
  balance: number;
  missing: number;
  /** Au-dessus du plafond, donc retirable (R31). 0 tant qu'aucun plafond n'est défini. */
  excess: number;
  /** Cumul du fonds : versements moins transferts (R95). */
  fundBalance: number;
}

/** R56 à R58, R62 : la saisie du mois, regroupée par membre ; nouvelle saisie et correctifs en panneau. */
export default async function EntriesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; member?: string; fix?: string; filter?: string }>;
}) {
  const sp = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const setup = await api.association.setup();
  const periods = await api.periods.state();
  // Après la clôture du mois en cours, le mois ouvert a un mois d'avance (R77).
  const max = periods.open > periods.currentMonth ? periods.open : periods.currentMonth;
  const month = pickMonth(sp.month, periods.open, max);
  const isOpen = periods.open === month;
  const isClosed = periods.closed.includes(month);
  const filter = pickTab(sp.filter, FILTERS);
  const [members, lines, config, legacy] = await Promise.all([api.members.list(), api.contributions.lines(month), api.config.get(), api.contributions.corrections(month)]);
  const fund = config.fund;

  // Les membres attendus ce mois-là, plus ceux qui ont des lignes (ex. devenus inactifs).
  const expected = members.filter((m) => (m.status === "ACTIVE" && m.joinedMonth <= month) || lines.some((l) => l.memberId === m.id));
  const groups: Group[] = expected
    .map((m) => {
      const own = lines.filter((l) => l.memberId === m.id);
      const sum = (ledger: EntryLine["ledger"]) => own.filter((l) => l.ledger === ledger).reduce((s, l) => s + l.amount, 0);
      return { memberId: m.id, name: m.name, lines: own, insurance: sum("INSURANCE"), fund: sum("FUND"), balance: m.balance, missing: m.missing, excess: config.currentCeiling > 0 ? m.excess : 0, fundBalance: m.fundBalance };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const paid = groups.filter((g) => g.lines.length > 0);
  const shown = filter === "paid" ? paid : filter === "unpaid" ? groups.filter((g) => g.lines.length === 0) : groups;
  const base = `/entries?month=${month}${filter !== "all" ? `&filter=${filter}` : ""}`;
  const total = (ledger: EntryLine["ledger"]) => lines.filter((l) => l.ledger === ledger).reduce((s, l) => s + l.amount, 0);

  const newFor = isOpen && sp.member ? groups.find((g) => g.memberId === sp.member) : undefined;
  const fixLine = isOpen && sp.fix ? lines.find((l) => l.movementId === sp.fix && !l.reversesId && l.remaining > 0) : undefined;

  // Remonter plus loin que le premier membre ou la première période ne montrerait que du vide.
  const firstJoined = members.map((m) => m.joinedMonth).sort()[0] ?? periods.open;
  const min = [firstJoined, periods.open, ...periods.closed].sort()[0]!;
  // R79 : le nouveau membre entre dans le mois affiché, et on revient à cette saisie.
  const newMember = `/members/new?${new URLSearchParams({ from: base, joined: month })}`;
  // R78 : un seul sujet à la fois. Hors du mois ouvert, dire où l'on saisit suffit.
  const tips: Tip[] = !isOpen
    ? [{ tone: "lock", text: fmt(d.entries.readOnly, { month: monthLabel(d, periods.open) }), href: "/entries", cta: d.entries.goOpen }]
    : members.length === 0
      ? []
      : [
          ...setupTips(d, setup, ["members", "ceiling", "fund"], base).map((t) => (t.href?.startsWith("/members/new") ? { ...t, href: newMember } : t)),
          ...(periods.first
            ? [{ tone: "info" as const, text: fmt(d.entries.startEarlier, { month: monthLabel(d, periods.open) }), href: withParams("/settings/periods", { from: "/entries" }), cta: d.entries.startEarlierCta }]
            : []),
        ];

  return (
    <>
      <PageHeader
        title={d.entries.title}
        subtitle={d.entries.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {isOpen && paid.length > 0 && month <= periods.currentMonth && (
              <ButtonLink href={withParams("/settings/periods", { close: "1", from: "/entries" })} variant="ghost" className="text-sm">
                <Lock className="h-4 w-4" />
                {d.entries.close}
              </ButtonLink>
            )}
            <PeriodBadge d={d} open={isOpen} closed={isClosed} />
            <MonthPicker d={d} month={month} min={min} max={max} base="/entries" extra={filter !== "all" ? { filter } : {}} />
          </div>
        }
      />
      <AssurableValue d={d} config={config} />
      <Guide d={d} tips={tips} className="-mt-2 mb-5" />

      {members.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={d.entries.noMember}
          hint={d.entries.noMemberHint}
          action={
            <ButtonLink href={newMember} className="mt-2">
              <UserPlus className="h-4 w-4" />
              {d.guide.memberCta}
            </ButtonLink>
          }
        />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={fmt(d.entries.empty, { month: monthLabel(d, month) })}
          hint={fmt(d.entries.emptyFirst, { month: monthLabel(d, firstJoined) })}
          action={
            isOpen ? (
              <ButtonLink href={newMember} className="mt-2">
                <UserPlus className="h-4 w-4" />
                {d.guide.memberCta}
              </ButtonLink>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <Total label={d.entries.insurance} value={money(d, total("INSURANCE"))} />
            <Total label={d.entries.fund} value={fund ? money(d, total("FUND")) : "—"} detail={fund ? fmt(d.entries.cumulative, { a: money(d, members.reduce((s, m) => s + m.fundBalance, 0)) }) : undefined} />
            <Total label={d.entries.totalMonth} value={fmt(d.entries.paidCount, { n: paid.length, t: groups.length })} />
          </div>
          <p className="-mt-2 mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
            <span>{d.entries.monthLegend}</span>
            <span>{d.entries.balanceLegend}</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-ok" />
              {d.entries.covered}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-bad" />
              {d.entries.notCovered}
            </span>
            <span>{d.entries.excessLegend}</span>
          </p>
          <Toolbar right={fmt(d.lists.count, { n: shown.length })}>
            <Segmented
              items={FILTERS.map((f) => ({
                href: `/entries?month=${month}${f !== "all" ? `&filter=${f}` : ""}`,
                label: d.entries.filter[f],
                active: f === filter,
              }))}
            />
          </Toolbar>
          <Card className="divide-y divide-line/70 p-0">
            {shown.map((g) => (
              <MemberGroup key={g.memberId} d={d} g={g} hasFund={!!fund} canEdit={isOpen} base={base} month={month} />
            ))}
            {isOpen && (
              <Link href={newMember} className="flex min-h-12 items-center gap-2 px-4 text-sm font-semibold text-primary hover:bg-primary-soft/30">
                <UserPlus className="h-4 w-4" />
                {d.guide.memberCta}
              </Link>
            )}
          </Card>
        </>
      )}

      {legacy.length > 0 && (
        <Card className="mt-6">
          <CardTitle>{d.entries.legacy}</CardTitle>
          <ul className="flex flex-col gap-2 text-sm">
            {legacy.map((c) => (
              <li key={c.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-primary-soft/40 px-3 py-2">
                <span className="font-semibold">{c.memberName}</span>
                <span className="tabular">
                  <span className="text-mute line-through">{money(d, c.oldAmount)}</span> → {c.newAmount === 0 ? d.entries.deleted : money(d, c.newAmount)}
                </span>
                <span className="w-full text-xs text-mute">
                  {d.entries.ledger[c.ledger]} · {dateLabel(d, c.at)} · {c.reason}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {newFor && (
        <SlideOver title={newFor.name} subtitle={`${d.entries.newEntry} · ${monthLabel(d, month)}`} closeHref={base} closeLabel={d.lists.close}>
          <ActionForm action={recordMonth} successHref={base} className="flex flex-col gap-4">
            <input type="hidden" name="month" value={month} />
            <input type="hidden" name="memberId" value={newFor.memberId} />
            {/* R74 : sans plafond, prévenir avant la saisie ; le lien ramène à ce panneau. */}
            <Guide d={d} tips={setupTips(d, setup, ["ceiling"], `${base}&member=${newFor.memberId}`)} />
            <dl className="grid gap-3 rounded-xl border border-line px-4 py-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold text-mute">{d.entries.balance}</dt>
                <dd className={`tabular font-bold ${newFor.missing > 0 ? "text-bad" : "text-ok"}`}>{money(d, newFor.balance)}</dd>
                <dd className="text-xs text-mute">{balanceNote(d, newFor)}</dd>
              </div>
              {fund && (
                <div>
                  <dt className="text-xs font-semibold text-mute">{d.entries.fund}</dt>
                  <dd className="tabular font-bold">{money(d, newFor.fundBalance)}</dd>
                  <dd className="text-xs text-mute">{d.entries.cumulativeLabel}</dd>
                </div>
              )}
            </dl>
            <p className="text-sm text-mute">{d.entries.newEntryHint}</p>
            {newFor.lines.length > 0 && (
              <p className="rounded-xl bg-primary-soft/60 px-3 py-2 text-sm">
                {d.entries.monthInsurance} : {d.entries.insurance} <strong className="tabular">{money(d, newFor.insurance)}</strong>
                {fund && (
                  <>
                    {" · "}
                    {d.entries.fund} <strong className="tabular">{money(d, newFor.fund)}</strong>
                  </>
                )}
              </p>
            )}
            <Field label={d.entries.insurance}>
              <AmountInput id={`ins_${newFor.memberId}`} name={`ins_${newFor.memberId}`} placeholder="0" autoFocus />
            </Field>
            {fund && (
              <Field label={d.entries.fund} hint={fmt(d.entries.suggested, { a: money(d, fund.suggestedMonthly) })}>
                <AmountInput id={`fund_${newFor.memberId}`} name={`fund_${newFor.memberId}`} placeholder="0" />
              </Field>
            )}
            <SubmitButton>
              <Save className="h-4 w-4" />
              {d.entries.submit}
            </SubmitButton>
          </ActionForm>
        </SlideOver>
      )}

      {fixLine && (
        <SlideOver title={d.entries.correctTitle} subtitle={`${fixLine.memberName} · ${monthLabel(d, month)}`} closeHref={base} closeLabel={d.lists.close}>
          <ActionForm action={reverseLine} successHref={base} className="flex flex-col gap-4">
            <input type="hidden" name="ledger" value={fixLine.ledger} />
            <input type="hidden" name="movementId" value={fixLine.movementId} />
            <p className="text-sm text-mute">{d.entries.correctHint}</p>
            <div className="rounded-xl border border-line px-4 py-3">
              <div className="text-xs font-semibold text-mute">{d.entries.line}</div>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="flex flex-wrap items-center gap-1.5 text-sm">
                  {dateLabel(d, fixLine.at)}
                  <LineBadges d={d} l={fixLine} />
                </span>
                <span className="tabular font-bold">{money(d, fixLine.amount)}</span>
              </div>
            </div>
            <Field label={d.entries.amountToRemove} hint={fmt(d.entries.remaining, { a: money(d, fixLine.remaining) })}>
              <AmountInput id="fix-amount" name="amount" defaultValue={fixLine.remaining} maxAmount={fixLine.remaining} maxMessage={fmt(d.entries.tooMuch, { a: money(d, fixLine.remaining) })} required autoFocus />
            </Field>
            <Field label={d.entries.reason}>
              <Input id="fix-reason" name="reason" required />
            </Field>
            <SubmitButton>
              <Undo2 className="h-4 w-4" />
              {d.entries.submitCorrection}
            </SubmitButton>
          </ActionForm>
        </SlideOver>
      )}
    </>
  );
}

function PeriodBadge({ d, open, closed }: { d: Dict; open: boolean; closed: boolean }) {
  if (open)
    return (
      <Badge tone="ok" className="gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {d.entries.open}
      </Badge>
    );
  return (
    <Badge className="gap-1.5">
      <Lock className="h-3 w-3" />
      {closed ? d.entries.closedMonth : d.entries.outside}
    </Badge>
  );
}

/** Ce qui manque, l'excédent retirable, ou « à jour ». */
const balanceNote = (d: Dict, g: Pick<Group, "missing" | "excess">) =>
  g.missing > 0 ? fmt(d.entries.missing, { a: money(d, g.missing) }) : g.excess > 0 ? fmt(d.members.excess, { a: money(d, g.excess) }) : d.entries.upToDate;

function Total({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-3">
      <div className="text-xs font-semibold text-mute">{label}</div>
      <div className="tabular mt-0.5 text-lg font-bold">{value}</div>
      {detail && <div className="tabular text-xs text-mute">{detail}</div>}
    </div>
  );
}

function LineBadges({ d, l }: { d: Dict; l: EntryLine }) {
  return (
    <>
      <Badge tone={l.ledger === "INSURANCE" ? "primary" : "neutral"}>{d.entries.ledger[l.ledger]}</Badge>
      {l.type === "OPENING" && <Badge>{d.entries.type.OPENING}</Badge>}
      {l.reversesId && <Badge tone="warn">{d.entries.fix}</Badge>}
    </>
  );
}

/** Une ligne par membre ; déroulée, ses saisies du mois, chaque correctif sous la ligne qu'il corrige. */
function MemberGroup({ d, g, hasFund, canEdit, base, month }: { d: Dict; g: Group; hasFund: boolean; canEdit: boolean; base: string; month: string }) {
  const amounts = (
    <div className="tabular ml-8 flex flex-1 flex-wrap items-start gap-x-5 gap-y-2 text-sm sm:ml-0 sm:flex-none sm:flex-nowrap sm:gap-8">
      {/* R96 : une colonne par module ; le montant saisi ce mois d'abord, le reste dessous. */}
      <Amount
        label={d.entries.ledger.INSURANCE}
        value={g.lines.some((l) => l.ledger === "INSURANCE") ? money(d, g.insurance) : "—"}
        detail={
          <>
            <div>
              {d.sheets.balance.toLowerCase()} <span className={`font-bold ${g.missing > 0 ? "text-bad" : "text-ok"}`}>{money(d, g.balance)}</span>
            </div>
            <div className={g.missing > 0 ? "text-bad" : "text-ok"}>{balanceNote(d, g)}</div>
          </>
        }
      />
      {hasFund && <Amount label={d.entries.ledger.FUND} value={g.lines.some((l) => l.ledger === "FUND") ? money(d, g.fund) : "—"} detail={fmt(d.entries.cumulative, { a: money(d, g.fundBalance) })} />}
    </div>
  );
  const add = canEdit && (
    <ButtonLink href={`${base}&member=${g.memberId}`} scroll={false} variant="soft" className="min-h-9 px-3 text-sm">
      <Plus className="h-4 w-4" />
      <span className="hidden sm:inline">{d.entries.newEntry}</span>
    </ButtonLink>
  );
  const head = (
    <div className="flex min-w-0 basis-[calc(100%-2rem)] items-center gap-3 sm:flex-1 sm:basis-auto">
      <Avatar name={g.name} />
      <div className="min-w-0">
        <Link href={`/members/${g.memberId}?tab=sheet&month=${month}`} title={d.sheets.open} className="block truncate font-semibold hover:text-primary hover:underline">
          {g.name}
        </Link>
        <div className="text-xs text-mute">{g.lines.length ? fmt(d.entries.linesCount, { n: g.lines.length }) : d.entries.noLines}</div>
      </div>
    </div>
  );

  if (g.lines.length === 0)
    return (
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
        <span className="w-5 flex-none" />
        {head}
        {amounts}
        {add}
      </div>
    );

  // Les originaux dans l'ordre, chacun suivi de ses correctifs.
  const originals = g.lines.filter((l) => !l.reversesId);
  const fixesOf = (id: string) => g.lines.filter((l) => l.reversesId === id);
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 hover:bg-primary-soft/30 sm:flex-nowrap [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-5 w-5 flex-none -rotate-90 text-mute transition-transform group-open:rotate-0" />
        {head}
        {amounts}
        {add}
      </summary>
      <ul className="border-t border-line/60 bg-bg/60 px-4 py-2 sm:pl-14">
        {originals.map((l) => (
          <li key={l.movementId}>
            <LineRow d={d} l={l} canEdit={canEdit} base={base} />
            {fixesOf(l.movementId).map((f) => (
              <LineRow key={f.movementId} d={d} l={f} canEdit={false} base={base} original={l} />
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Amount({ label, value, detail }: { label: string; value: string; detail?: ReactNode }) {
  return (
    <div className="min-w-24 text-right">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-mute">{label}</div>
      <div className="text-[15px] font-bold">{value}</div>
      {detail && <div className="text-xs font-medium text-mute">{detail}</div>}
    </div>
  );
}

function LineRow({ d, l, canEdit, base, original }: { d: Dict; l: EntryLine; canEdit: boolean; base: string; original?: EntryLine }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm", original && "pl-6")}>
      {original && <CornerDownRight className="h-4 w-4 flex-none text-mute" />}
      <span className="w-[5.5rem] flex-none text-mute sm:w-24">{dateLabel(d, l.at)}</span>
      <span className="flex flex-wrap items-center gap-1.5">
        <LineBadges d={d} l={l} />
      </span>
      {original && l.note && <span className="text-xs text-mute">« {l.note} » · {fmt(d.entries.fixOf, { date: dateLabel(d, original.at) })}</span>}
      <span className={cn("tabular ml-auto font-semibold", l.amount < 0 && "text-bad")}>{money(d, l.amount)}</span>
      <span className="flex-none text-right sm:w-24">
        {canEdit && l.remaining > 0 && (
          <Link href={`${base}&fix=${l.movementId}`} scroll={false} className="inline-flex min-h-8 items-center gap-1 font-semibold text-primary hover:underline">
            <PencilLine className="h-3.5 w-3.5" />
            {d.entries.correct}
          </Link>
        )}
      </span>
    </div>
  );
}
