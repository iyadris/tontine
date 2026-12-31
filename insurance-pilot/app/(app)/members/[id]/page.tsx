import { ArrowLeft, ArrowRightLeft, CheckCircle2, Mail, Phone, PiggyBank, Save, ShieldAlert, ShieldCheck, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { notFound } from "next/navigation";
import { DomainError } from "@/insurance/domain/errors";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel, phoneLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton, AmountInput } from "@/ui/client";
import { Avatar, Badge, Button, ButtonLink, Card, CardTitle, Field, Input, Stat, Table, Tabs, pickTab, td, th } from "@/ui";
import { deleteMember, setMemberStatus, transferFund, updateMember } from "@app/actions";
import { MemberSheet, SheetHeader, sheetPeriod } from "@/ui/sheets";
import { ValidatorForm } from "@/ui/validator-form";
import { validatorsFrom } from "@/ui/validators";

const VIEWS = ["month", "year"] as const;

export const dynamic = "force-dynamic";

const statusTone = { PENDING: "warn", VALIDATED: "primary", PAID: "ok", REJECTED: "bad" } as const;

/** R44 : la fiche d'un membre, en onglets. */
export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; created?: string; view?: string; month?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const [s, config] = await Promise.all([
    api.reports.member(id, monthOf(new Date())).catch((e) => {
      if (e instanceof DomainError && e.code === "NOT_FOUND") notFound();
      throw e;
    }),
    api.config.get(),
  ]);
  const m = s.member;
  const tabs = ["insurance", ...(config.fund ? (["fund"] as const) : []), "sheet", "positions", "identity"] as const;
  const tab = pickTab(sp.tab, tabs);
  const dash = (n: number, sign = "") => (n ? `${sign}${money(d, n)}` : "—");

  return (
    <>
      <div className="mb-3 print:hidden">
        <ButtonLink href="/members" variant="ghost" className="-ml-3">
          <ArrowLeft className="h-4 w-4" />
          {d.nav.members}
        </ButtonLink>
      </div>

      {sp.created && (
        <p role="status" className="mb-5 flex items-center gap-2 rounded-xl bg-[color-mix(in_srgb,var(--ok)_12%,transparent)] px-4 py-3 text-sm font-semibold text-ok">
          <CheckCircle2 className="h-4 w-4" />
          {d.wizard.created}
        </p>
      )}

      <header className={`mb-6 flex flex-wrap items-start gap-4 ${tab === "sheet" ? "print:hidden" : ""}`}>
        <Avatar name={m.name} className="h-14 w-14 text-base" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[30px]">{m.name}</h1>
            {m.status === "INACTIVE" ? <Badge>{d.common.inactive}</Badge> : <Badge tone="ok">{d.common.active}</Badge>}
            {m.diaspora && <Badge>{d.members.diaspora}</Badge>}
            {m.positions.map((p) => (
              <Badge key={p.id} tone="primary">
                {p.label}
              </Badge>
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-mute">
            {m.phone && (
              <span className="tabular flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" />
                {phoneLabel(m.phone)}
              </span>
            )}
            {m.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" />
                {m.email}
              </span>
            )}
            <span>
              {d.members.joinedMonth} : {monthLabel(d, m.joinedMonth)}
            </span>
          </div>
        </div>
        <form action={setMemberStatus}>
          <input type="hidden" name="id" value={m.id} />
          <input type="hidden" name="status" value={m.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
          <Button variant={m.status === "ACTIVE" ? "danger" : "soft"}>{m.status === "ACTIVE" ? d.common.deactivate : d.common.reactivate}</Button>
        </form>
      </header>

      {m.waiver && tab !== "sheet" && (
        <div className="mb-6 flex items-start gap-3 rounded-xl bg-tip px-4 py-3 text-sm">
          <ShieldAlert className="mt-0.5 h-5 w-5 flex-none text-warn" />
          <div>
            <div className="font-bold text-warn">{d.waiver.title}</div>
            {fmt(d.waiver.text, { by: m.waiver.authorizedByName, r: m.waiver.reason, req: money(d, m.waiver.required), op: money(d, m.waiver.opened) })}
            <span className="text-mute"> · {dateLabel(d, m.waiver.at)}</span>
          </div>
        </div>
      )}

      <div className="print:hidden">
        <Tabs label={m.name} items={tabs.map((t) => ({ href: `/members/${m.id}?tab=${t}`, label: d.memberTabs[t], active: t === tab }))} />
      </div>

      {tab === "sheet" && <SheetTab />}

      {tab === "insurance" && (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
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
          </div>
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
                    <td className={`${td} tabular text-right text-bad`}>
                      {dash(l.deductions + l.penalties, "−")}
                      {l.penalties > 0 && <div className="text-xs text-mute">{fmt(d.member.penalty, { a: money(d, l.penalties) })}</div>}
                    </td>
                    <td className={`${td} tabular text-right text-bad`}>{dash(l.withdrawals, "−")}</td>
                    <td className={`${td} tabular text-right font-semibold`}>
                      <span className={l.assurable ? "text-ok" : l.balanceEnd < 0 ? "text-bad" : "text-warn"}>{money(d, l.balanceEnd)}</span>
                    </td>
                    <td className={`${td} tabular text-right text-mute`}>{money(d, l.assurableValue)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </section>
          <div className="grid gap-6 lg:grid-cols-2">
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
                  <ButtonLink href={`/insurance/withdrawals?new=1&member=${m.id}`} variant="soft" className="min-h-9 px-3 text-sm">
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
        </div>
      )}

      {tab === "fund" && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex flex-col gap-4">
            <Stat
              tone="hero"
              icon={<PiggyBank className="h-4 w-4" />}
              label={d.nav.fund}
              value={money(d, m.fundBalance)}
              detail={s.suggestedFund !== null ? fmt(d.member.suggested, { a: money(d, s.suggestedFund) }) : undefined}
            />
            <Table>
              <thead>
                <tr>
                  <th className={th}>{d.common.month}</th>
                  <th className={`${th} text-right`}>{d.member.fundIn}</th>
                  <th className={`${th} text-right`}>{d.member.fundOut}</th>
                  <th className={`${th} text-right`}>{d.member.fundEnd}</th>
                </tr>
              </thead>
              <tbody>
                {s.lines.map((l) => (
                  <tr key={l.month}>
                    <td className={`${td} whitespace-nowrap font-semibold`}>{monthLabel(d, l.month, "short")}</td>
                    <td className={`${td} tabular text-right`}>{dash(l.fundIn, "+")}</td>
                    <td className={`${td} tabular text-right text-bad`}>{dash(l.fundOut, "−")}</td>
                    <td className={`${td} tabular text-right font-semibold`}>{money(d, l.fundBalanceEnd)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <Card className="h-fit">
            <CardTitle hint={d.member.transferHint}>{d.member.transfer}</CardTitle>
            <ActionForm action={transferFund} className="flex flex-col gap-4">
              <input type="hidden" name="memberId" value={m.id} />
              <p className="rounded-xl bg-primary-soft px-3 py-2 text-sm font-medium text-primary-strong">{fmt(d.member.transferAvailable, { a: money(d, m.fundBalance) })}</p>
              <Field label={d.common.amount}>
                <AmountInput id="transfer-amount" name="amount" required />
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
        </div>
      )}

      {tab === "positions" && (
        <Card className="max-w-2xl">
          <CardTitle
            right={
              <ButtonLink href="/members/positions" variant="ghost" className="-mr-2 min-h-9 px-2 text-sm">
                {d.nav.positions} →
              </ButtonLink>
            }
          >
            {d.member.positions}
          </CardTitle>
          {s.assignments.length === 0 ? (
            <p className="text-sm text-mute">{d.member.noPositions}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line text-sm">
              {s.assignments.map((a) => (
                <li key={a.id} className={`flex items-center justify-between gap-2 py-3 ${a.current ? "" : "text-mute"}`}>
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
      )}

      {tab === "identity" && (
        <Card className="max-w-2xl">
          <CardTitle>{d.member.editInfo}</CardTitle>
          <ActionForm action={updateMember} className="grid gap-4 sm:grid-cols-2" resetOnSuccess={false}>
            <input type="hidden" name="id" value={m.id} />
            <Field label={d.wizard.lastName}>
              <Input id="edit-lastName" name="lastName" defaultValue={m.lastName} required />
            </Field>
            <Field label={d.wizard.firstName}>
              <Input id="edit-firstName" name="firstName" defaultValue={m.firstName} required />
            </Field>
            <Field label={d.wizard.phone} hint={d.wizard.phoneHint}>
              <Input id="edit-phone" name="phone" type="tel" defaultValue={phoneLabel(m.phone)} />
            </Field>
            <Field label={`${d.wizard.email} (${d.common.optional})`}>
              <Input id="edit-email" name="email" type="email" defaultValue={m.email ?? ""} />
            </Field>
            <label className="flex min-h-11 items-start gap-3 sm:col-span-2">
              <input id="edit-diaspora" type="checkbox" name="diaspora" value="1" defaultChecked={m.diaspora} className="mt-0.5 h-5 w-5 flex-none accent-[var(--p)]" />
              <span>
                <span className="block text-sm font-semibold">{d.members.diasporaLabel}</span>
                <span className="block text-xs text-mute">{d.members.diasporaHint}</span>
              </span>
            </label>
            <div className="sm:col-span-2">
              <SubmitButton>
                <Save className="h-4 w-4" />
                {d.common.save}
              </SubmitButton>
            </div>
          </ActionForm>
        </Card>
      )}

      {tab === "identity" && <DangerZone id={m.id} />}
    </>
  );

  /** R98 : tous les modules du membre, au mois ou à l'année, à imprimer. */
  async function SheetTab() {
    const view = pickTab(sp.view, VIEWS);
    const period = await sheetPeriod(sp.month, view);
    const [g, journal] = await Promise.all([api.reports.grid({ from: period.from, to: period.to }), view === "month" ? api.reports.journal(period.month) : null]);
    return (
      <>
        <SheetHeader compact d={d} title={m.name} module={`${d.nav.generalSheet} · ${m.name}`} view={view} period={period} base={`/members/${m.id}`} extra={{ tab: "sheet" }} landscape={view === "year"} />
        <MemberSheet d={d} g={g} row={g.rows.find((r) => r.member.id === m.id)!} view={view} hasFund={!!config.fund} entries={(journal?.entries ?? []).filter((e) => e.memberId === m.id)} />
      </>
    );
  }

  /** R71 : suppression définitive, après avoir vu ce qu'elle emporte ; nom tapé et valideur. */
  async function DangerZone({ id }: { id: string }) {
    const [preview, members] = await Promise.all([api.members.deletionPreview(id), api.members.list()]);
    const c = preview.counts;
    return (
      <Card className="mt-6 max-w-2xl border-[color-mix(in_srgb,var(--bad)_35%,transparent)]">
        <CardTitle hint={d.deletion.hint}>
          <span className="flex items-center gap-2 text-bad">
            <Trash2 className="h-4 w-4" />
            {d.deletion.title}
          </span>
        </CardTitle>
        <p className="mb-3 text-sm">{fmt(d.deletion.counts, { i: c.insurance, f: c.fund, a: c.aids, w: c.withdrawals, p: c.positions })}</p>
        {preview.blockedBy ? (
          <p className="rounded-xl bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2 text-sm font-medium text-bad">{d.deletion.blocked[preview.blockedBy]}</p>
        ) : (
          <ValidatorForm
            d={d}
            action={deleteMember}
            id={id}
            validators={validatorsFrom(members.filter((x) => x.status === "ACTIVE")).filter((v) => v.id !== id)}
            confirmPrefix={d.deletion.confirm}
            submitLabel={d.deletion.submit}
            icon={<Trash2 className="h-4 w-4" />}
            successHref="/members"
          >
            <Field label={fmt(d.deletion.typeName, { name: preview.name })}>
              <Input id="delete-name" name="confirmName" autoComplete="off" required placeholder={preview.name} />
            </Field>
          </ValidatorForm>
        )}
      </Card>
    );
  }
}
