import { ArrowLeft } from "lucide-react";
import { addMonths, monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { insurance } from "@/server/container";
import { ButtonLink, PageHeader } from "@/ui";
import { MemberWizard } from "./member-wizard";

export const dynamic = "force-dynamic";

/** R53 : assistant d'enregistrement d'un membre. */
export default async function NewMemberPage() {
  const d = await getDict();
  const api = await insurance();
  const config = await api.config.get();
  const current = monthOf(new Date());
  // R75 : valeur assurable selon le mois d'entrée (les 24 derniers mois au plus), pour prévenir.
  const from = addMonths(current, -23);
  const values = (await api.reports.grid({ from, to: current })).values;
  return (
    <>
      <PageHeader
        title={d.wizard.title}
        subtitle={d.wizard.subtitle}
        actions={
          <ButtonLink href="/members" variant="ghost">
            <ArrowLeft className="h-4 w-4" />
            {d.nav.members}
          </ButtonLink>
        }
      />
      <MemberWizard
        d={d}
        currentMonth={current}
        minMonth={from}
        ceiling={config.currentCeiling}
        required={Object.fromEntries(values.map((v) => [v.month, v.value]))}
        suggestedFund={config.fund?.suggestedMonthly ?? null}
      />
    </>
  );
}
