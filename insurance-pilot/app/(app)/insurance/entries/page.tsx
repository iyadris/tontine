import { PencilLine, Save, Users } from "lucide-react";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Badge, Card, CardTitle, EmptyState, Field, Input, PageHeader, td, th } from "@/ui";
import { MonthPicker, pickMonth } from "@/ui/month-picker";
import { correctLine, recordMonth } from "@app/actions";

export const dynamic = "force-dynamic";

export default async function EntriesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const d = await getDict();
  const current = monthOf(new Date());
  const month = pickMonth((await searchParams).month, current, current);
  const api = await insurance();
  const [members, grid, config, lines, corrections] = await Promise.all([
    api.members.list(),
    api.reports.grid({ from: month, to: month }),
    api.config.get(),
    api.contributions.lines(month),
    api.contributions.corrections(month),
  ]);
  // R30 : on ne cotise qu'à partir de son mois d'entrée.
  const active = members.filter((m) => m.status === "ACTIVE" && m.joinedMonth <= month);
  const already = new Map(grid.rows.map((r) => [r.member.id, r.cells[0]!]));
  const fund = config.fund;

  return (
    <>
      <PageHeader title={d.entries.title} subtitle={d.entries.subtitle} actions={<MonthPicker d={d} month={month} max={current} base="/insurance/entries" />} />
      {!fund && <p className="mb-4 rounded-xl bg-primary-soft px-4 py-3 text-sm font-medium text-primary-strong">{d.entries.noFund}</p>}
      {active.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />} title={d.entries.empty} />
      ) : (
        <Card className="p-0">
          <ActionForm action={recordMonth} key={month}>
            <input type="hidden" name="month" value={month} />
            <div className="overflow-x-auto">
              <table className="w-full text-[15px]">
                <thead>
                  <tr>
                    <th className={th}>{d.common.member}</th>
                    <th className={th}>{d.entries.insurance}</th>
                    <th className={th}>
                      {d.entries.fund}
                      {fund && <span className="ml-1 font-normal">· {fmt(d.entries.suggested, { a: money(d, fund.suggestedMonthly) })}</span>}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((m) => {
                    const done = already.get(m.id);
                    return (
                      <tr key={m.id}>
                        <td className={td}>
                          <input type="hidden" name="memberId" value={m.id} />
                          <div className="flex items-center gap-3">
                            <Avatar name={m.name} />
                            <div>
                              <div className="font-semibold">{m.name}</div>
                              <div className={`tabular text-xs ${m.balance < 0 ? "text-bad" : "text-mute"}`}>{money(d, m.balance)}</div>
                            </div>
                          </div>
                        </td>
                        <td className={`${td} min-w-40`}>
                          <Input id={`ins_${m.id}`} name={`ins_${m.id}`} inputMode="numeric" placeholder="0" aria-label={`${d.entries.insurance} ${m.name}`} />
                          {done && done.insurance > 0 && (
                            <div className="mt-1 text-xs text-ok">
                              {d.entries.already} : {money(d, done.insurance)}
                            </div>
                          )}
                        </td>
                        <td className={`${td} min-w-40`}>
                          <Input
                            id={`fund_${m.id}`}
                            name={`fund_${m.id}`}
                            inputMode="numeric"
                            disabled={!fund}
                            placeholder={fund ? String(fund.suggestedMonthly) : "—"}
                            aria-label={`${d.entries.fund} ${m.name}`}
                          />
                          {done && done.fund > 0 && (
                            <div className="mt-1 text-xs text-ok">
                              {d.entries.already} : {money(d, done.fund)}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end p-4">
              <SubmitButton>
                <Save className="h-4 w-4" />
                {d.entries.submit}
              </SubmitButton>
            </div>
          </ActionForm>
        </Card>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section>
          <CardTitle hint={d.entries.linesHint}>{d.entries.lines}</CardTitle>
          {lines.length === 0 ? (
            <p className="text-sm text-mute">{d.entries.noLines}</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-card">
              <table className="w-full text-[15px]">
                <thead>
                  <tr>
                    <th className={th}>{d.common.member}</th>
                    <th className={th}>{d.entries.ledgerLabel}</th>
                    <th className={`${th} text-right`}>{d.common.amount}</th>
                    <th className={th} />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.movementId} className="align-top">
                      <td className={`${td} font-semibold`}>
                        {l.memberName}
                        <div className="text-xs font-normal text-mute">{dateLabel(d, l.at)}</div>
                      </td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1">
                          <Badge tone={l.ledger === "INSURANCE" ? "primary" : "neutral"}>{d.entries.ledger[l.ledger]}</Badge>
                          {l.type === "OPENING" && <Badge>{d.entries.type.OPENING}</Badge>}
                        </div>
                      </td>
                      <td className={`${td} tabular text-right font-semibold`}>{money(d, l.amount)}</td>
                      <td className={`${td} w-0`}>
                        <details className="min-w-0">
                          <summary className="inline-flex min-h-9 cursor-pointer items-center gap-1 whitespace-nowrap text-sm font-semibold text-primary">
                            <PencilLine className="h-4 w-4" />
                            {d.entries.correct}
                          </summary>
                          <ActionForm action={correctLine} className="mt-2 flex w-64 flex-col gap-2">
                            <input type="hidden" name="ledger" value={l.ledger} />
                            <input type="hidden" name="movementId" value={l.movementId} />
                            <Field label={d.entries.newAmount}>
                              <Input id={`new-${l.movementId}`} name="newAmount" inputMode="numeric" defaultValue={String(l.amount)} required />
                            </Field>
                            <Field label={d.entries.reason}>
                              <Input id={`reason-${l.movementId}`} name="reason" required />
                            </Field>
                            <SubmitButton variant="soft">{d.entries.submitCorrection}</SubmitButton>
                          </ActionForm>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <Card className="h-fit">
          <CardTitle>{d.entries.corrections}</CardTitle>
          {corrections.length === 0 ? (
            <p className="text-sm text-mute">{d.entries.noCorrections}</p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {corrections.map((c) => (
                <li key={c.id} className="rounded-xl bg-primary-soft/50 px-3 py-2">
                  <div className="flex justify-between gap-2 font-semibold">
                    <span>{c.memberName}</span>
                    <span className="tabular">
                      <span className="text-mute line-through">{money(d, c.oldAmount)}</span> → {c.newAmount === 0 ? d.entries.deleted : money(d, c.newAmount)}
                    </span>
                  </div>
                  <div className="text-xs text-mute">
                    {d.entries.ledger[c.ledger]} · {dateLabel(d, c.at)} · {c.reason}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
