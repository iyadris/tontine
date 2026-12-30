import { PiggyBank, Save } from "lucide-react";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton, AmountInput } from "@/ui/client";
import { Badge, Card, CardTitle, Field, Input, PageHeader } from "@/ui";
import { safeFrom, withParams } from "@/ui/return-to";
import { setupFund } from "@app/actions";

export const dynamic = "force-dynamic";

/** R18, R46 : création du fonds de caisse et montant mensuel suggéré. */
export default async function FundSettingsPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const from = safeFrom((await searchParams).from);
  const d = await getDict();
  const { fund } = await (await insurance()).config.get();
  return (
    <>
      <PageHeader title={d.fund.title} subtitle={d.fund.subtitle} />
      <Card className="max-w-xl">
        <CardTitle hint={d.fund.suggestedHint} right={fund ? <Badge tone="ok">{fmt(d.fund.created, { d: dateLabel(d, fund.createdAt) })}</Badge> : <Badge tone="warn">{d.fund.notCreated}</Badge>}>
          <span className="flex items-center gap-2">
            <PiggyBank className="h-5 w-5 text-primary" />
            {d.fund.suggested}
          </span>
        </CardTitle>
        {fund && (
          <p className="mb-4 text-sm text-mute">
            {d.fund.suggested} : <strong className="tabular text-ink">{money(d, fund.suggestedMonthly)}</strong>
          </p>
        )}
        <ActionForm action={setupFund} successHref={from && withParams(from, { flash: "fund" })} className="flex flex-col gap-4 sm:flex-row sm:items-end" resetOnSuccess={false}>
          <Field label={d.fund.suggested} className="flex-1">
            <AmountInput id="suggestedMonthly" name="suggestedMonthly" defaultValue={fund?.suggestedMonthly ?? ""} required />
          </Field>
          <SubmitButton>
            <Save className="h-4 w-4" />
            {fund ? d.common.save : d.fund.create}
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
