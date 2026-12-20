import { Save, Users } from "lucide-react";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Card, EmptyState, Input, PageHeader, td, th } from "@/ui";
import { MonthPicker, pickMonth } from "@/ui/month-picker";
import { recordMonth } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EntriesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const d = await getDict();
  const current = monthOf(new Date());
  const month = pickMonth((await searchParams).month, current, current);
  const api = await insurance();
  const [members, grid, config] = await Promise.all([api.members.list(), api.reports.grid({ from: month, to: month }), api.config.get()]);
  const active = members.filter((m) => m.status === "ACTIVE");
  const already = new Map(grid.rows.map((r) => [r.member.id, r.cells[0]!]));
  const fund = config.fund;

  return (
    <>
      <PageHeader title={d.entries.title} subtitle={d.entries.subtitle} actions={<MonthPicker d={d} month={month} max={current} base="/entries" />} />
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
    </>
  );
}
