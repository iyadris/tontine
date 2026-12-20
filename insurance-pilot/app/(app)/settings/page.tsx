import { Save } from "lucide-react";
import { getDict } from "@/i18n";
import { money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Badge, ButtonLink, Card, CardTitle, Field, Input, PageHeader } from "@/ui";
import { setCeiling } from "../../actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const d = await getDict();
  const c = await (await insurance()).config.get();
  const currentVersion = c.ceilings.find((v) => v.effectiveMonth <= c.currentMonth);

  return (
    <>
      <PageHeader title={d.settings.title} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardTitle hint={d.settings.ceilingHint}>{d.settings.ceiling}</CardTitle>
          <ActionForm action={setCeiling} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label={d.settings.effectiveMonth}>
              <Input id="effectiveMonth" name="effectiveMonth" type="month" min={c.currentMonth} defaultValue={c.currentMonth} required />
            </Field>
            <Field label={d.common.amount}>
              <Input id="ceiling-amount" name="amount" inputMode="numeric" defaultValue={c.currentCeiling || ""} required />
            </Field>
            <SubmitButton>
              <Save className="h-4 w-4" />
              {d.common.save}
            </SubmitButton>
          </ActionForm>

          <h3 className="mb-3 mt-8 text-sm font-bold text-mute">{d.settings.history}</h3>
          {c.ceilings.length === 0 ? (
            <p className="text-sm text-mute">{d.settings.noCeiling}</p>
          ) : (
            <ol className="relative flex flex-col gap-3 border-l-2 border-primary-soft pl-5">
              {c.ceilings.map((v) => {
                const state = v.effectiveMonth > c.currentMonth ? "upcoming" : v.id === currentVersion?.id ? "current" : "past";
                return (
                  <li key={v.id} className="relative">
                    <span className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-card ${state === "current" ? "bg-primary" : state === "upcoming" ? "bg-accent" : "bg-line"}`} />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular text-lg font-bold">{money(d, v.amount)}</span>
                      <span className="text-sm text-mute">{monthLabel(d, v.effectiveMonth)}</span>
                      <Badge tone={state === "current" ? "primary" : state === "upcoming" ? "warn" : "neutral"}>{d.settings[state]}</Badge>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <Card className="h-fit">
          <CardTitle hint={d.fund.suggestedHint}>{d.settings.fund}</CardTitle>
          {c.fund ? (
            <p className="text-lg">
              {d.fund.suggested} : <strong className="tabular">{money(d, c.fund.suggestedMonthly)}</strong>
            </p>
          ) : (
            <p className="text-mute">{d.fund.notCreated}</p>
          )}
          <ButtonLink href="/fund" variant="soft" className="mt-4">
            {d.nav.fund}
          </ButtonLink>
        </Card>
      </div>
    </>
  );
}
