import { ArrowLeft } from "lucide-react";
import { addMonths, monthOf } from "@/insurance/domain/month";
import { MEMBER_POSITION } from "@/insurance/domain/positions";
import { getDict } from "@/i18n";
import { insurance } from "@/server/container";
import { ButtonLink, PageHeader } from "@/ui";
import { pickMonth } from "@/ui/month-picker";
import { safeFrom } from "@/ui/return-to";
import { MemberWizard } from "./member-wizard";

export const dynamic = "force-dynamic";

/** R53 : assistant d'enregistrement d'un membre. */
export default async function NewMemberPage({ searchParams }: { searchParams: Promise<{ from?: string; joined?: string }> }) {
  const sp = await searchParams;
  const back = safeFrom(sp.from);
  const d = await getDict();
  const api = await insurance();
  const [config, positions] = await Promise.all([api.config.get(), api.positions.list()]);
  const current = monthOf(new Date());
  // R75 : valeur assurable selon le mois d'entrée (les 24 derniers mois au plus), pour prévenir.
  const from = addMonths(current, -23);
  // Venu de la saisie d'un mois : le membre entre ce mois-là, pour y apparaître au retour.
  const joined = pickMonth(sp.joined, current, current);
  const values = (await api.reports.grid({ from, to: current })).values;
  return (
    <>
      <PageHeader
        title={d.wizard.title}
        subtitle={d.wizard.subtitle}
        actions={
          <ButtonLink href={back ?? "/members"} variant="ghost">
            <ArrowLeft className="h-4 w-4" />
            {back ? d.guide.back : d.nav.members}
          </ButtonLink>
        }
      />
      <MemberWizard
        d={d}
        currentMonth={current}
        minMonth={from}
        initialMonth={joined >= from ? joined : current}
        from={back}
        positions={positions.map((p) => ({ id: p.id, label: p.label, canValidate: p.canValidate }))}
        defaultPositionId={positions.find((p) => p.label === MEMBER_POSITION)?.id ?? null}
        ceiling={config.currentCeiling}
        required={Object.fromEntries(values.map((v) => [v.month, v.value]))}
        suggestedFund={config.fund?.suggestedMonthly ?? null}
      />
    </>
  );
}
