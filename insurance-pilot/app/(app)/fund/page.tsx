import Link from "next/link";
import { PiggyBank, Save } from "lucide-react";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Card, CardTitle, EmptyState, Field, Input, PageHeader, Stat, Table, td, th } from "@/ui";
import { setupFund } from "../../actions";

export const dynamic = "force-dynamic";

export default async function FundPage() {
  const d = await getDict();
  const month = monthOf(new Date());
  const api = await insurance();
  const [config, members, grid] = await Promise.all([api.config.get(), api.members.list(), api.reports.grid({ from: month, to: month })]);
  const fund = config.fund;
  const paid = new Map(grid.rows.map((r) => [r.member.id, r.cells[0]!.fund]));
  const total = members.reduce((s, m) => s + m.fundBalance, 0);
  const monthTotal = [...paid.values()].reduce((s, v) => s + v, 0);
  const active = members.filter((m) => m.status === "ACTIVE");

  const form = (
    <ActionForm action={setupFund} className="flex flex-col gap-4" resetOnSuccess={false}>
      <Field label={d.fund.suggested} hint={d.fund.suggestedHint}>
        <Input id="suggestedMonthly" name="suggestedMonthly" inputMode="numeric" defaultValue={fund?.suggestedMonthly ?? ""} required />
      </Field>
      <SubmitButton>
        <Save className="h-4 w-4" />
        {fund ? d.common.save : d.fund.create}
      </SubmitButton>
    </ActionForm>
  );

  if (!fund)
    return (
      <>
        <PageHeader title={d.fund.title} subtitle={d.fund.subtitle} />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <EmptyState icon={<PiggyBank className="h-6 w-6" />} title={d.fund.notCreated} hint={d.fund.suggestedHint} />
          <Card className="h-fit">
            <CardTitle>{d.fund.create}</CardTitle>
            {form}
          </Card>
        </div>
      </>
    );

  return (
    <>
      <PageHeader title={d.fund.title} subtitle={d.fund.subtitle} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat tone="hero" icon={<PiggyBank className="h-4 w-4" />} label={d.fund.total} value={money(d, total)} detail={fmt(d.fund.created, { d: dateLabel(d, fund.createdAt) })} />
        <Stat label={`${d.fund.thisMonth} · ${monthLabel(d, month)}`} value={money(d, monthTotal)} detail={`/ ${money(d, fund.suggestedMonthly * active.length)}`} />
        <Stat label={d.fund.suggested} value={money(d, fund.suggestedMonthly)} detail={d.fund.suggestedHint} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <Table>
            <thead>
              <tr>
                <th className={th}>{d.common.member}</th>
                <th className={th}>{d.fund.paidVsSuggested}</th>
                <th className={`${th} text-right`}>{d.fund.balance}</th>
              </tr>
            </thead>
            <tbody>
              {active.map((m) => {
                const p = paid.get(m.id) ?? 0;
                const pct = fund.suggestedMonthly ? Math.min(100, (p / fund.suggestedMonthly) * 100) : 0;
                return (
                  <tr key={m.id}>
                    <td className={td}>
                      <Link href={`/members/${m.id}`} className="flex items-center gap-3 font-semibold hover:text-primary">
                        <Avatar name={m.name} />
                        {m.name}
                      </Link>
                    </td>
                    <td className={`${td} min-w-48`}>
                      <div className="tabular mb-1 text-sm">
                        {money(d, p)} <span className="text-mute">/ {money(d, fund.suggestedMonthly)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-primary-soft">
                        <div className={`h-full rounded-full ${p >= fund.suggestedMonthly ? "bg-ok" : "bg-accent"}`} style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td className={`${td} tabular text-right font-semibold`}>{money(d, m.fundBalance)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <p className="mt-3 text-sm text-mute">{d.fund.transferHint}</p>
        </div>
        <Card className="h-fit">
          <CardTitle>{d.fund.suggested}</CardTitle>
          {form}
        </Card>
      </div>
    </>
  );
}
