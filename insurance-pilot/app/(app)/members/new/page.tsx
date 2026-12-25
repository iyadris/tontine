import { ArrowLeft } from "lucide-react";
import { addMonths, monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { insurance } from "@/server/container";
import { ButtonLink, PageHeader } from "@/ui";
import { validatorsFrom } from "@/ui/validators";
import { MemberWizard } from "./member-wizard";

export const dynamic = "force-dynamic";

/** R53 : assistant d'enregistrement d'un membre. */
export default async function NewMemberPage() {
  const d = await getDict();
  const api = await insurance();
  const [settings, config, members] = await Promise.all([api.association.get(), api.config.get(), api.members.list()]);
  const current = monthOf(new Date());
  // R49 : valeur assurable exigée selon le mois d'entrée (les 24 derniers mois au plus).
  const from = settings.insuranceStartMonth && settings.insuranceStartMonth > addMonths(current, -23) ? settings.insuranceStartMonth : addMonths(current, -23);
  const values = settings.insuranceActive ? (await api.reports.grid({ from, to: current })).values : [];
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
        minMonth={settings.insuranceActive ? from : null}
        insuranceOn={settings.insuranceActive}
        required={Object.fromEntries(values.map((v) => [v.month, v.value]))}
        suggestedFund={config.fund?.suggestedMonthly ?? null}
        validators={validatorsFrom(members.filter((m) => m.status === "ACTIVE"))}
      />
    </>
  );
}
