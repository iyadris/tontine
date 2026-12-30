import { NotebookPen, PiggyBank, Save, Settings, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { getDict } from "@/i18n";
import { money } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Badge, Card, CardTitle, Field, Input, PageHeader } from "@/ui";
import { renameAssociation } from "@app/actions";

export const dynamic = "force-dynamic";

/** R46 : réglages généraux de l'association et état des modules. */
export default async function AssociationPage() {
  const d = await getDict();
  const api = await insurance();
  const [settings, setup] = await Promise.all([api.association.get(), api.association.setup()]);
  const row = "flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3";

  return (
    <>
      <PageHeader title={d.association.title} subtitle={d.association.subtitle} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="h-fit">
          <CardTitle>{d.association.name}</CardTitle>
          <ActionForm action={renameAssociation} resetOnSuccess={false} className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <Field label={d.association.name} className="flex-1">
              <Input id="association-name" name="name" defaultValue={settings.name} placeholder={d.association.namePlaceholder} required />
            </Field>
            <SubmitButton>
              <Save className="h-4 w-4" />
              {d.common.save}
            </SubmitButton>
          </ActionForm>
        </Card>

        <Card className="h-fit">
          <CardTitle hint={d.association.modulesHint}>{d.association.modules}</CardTitle>
          <div className="flex flex-col gap-2">
            <div className={row}>
              <span className="flex items-center gap-3 font-semibold">
                <Users className="h-5 w-5 text-primary" />
                {d.modules.members.title}
              </span>
              <Badge tone="ok">{d.association.alwaysOn}</Badge>
            </div>
            <Link href="/entries" className={`${row} transition-colors hover:border-primary/40`}>
              <span className="flex items-center gap-3 font-semibold">
                <NotebookPen className="h-5 w-5 text-primary" />
                {d.modules.entries.title}
              </span>
              <Badge tone="ok">{d.association.alwaysOn}</Badge>
            </Link>
            <Link href="/insurance/ceiling" className={`${row} transition-colors hover:border-primary/40`}>
              <span className="flex items-center gap-3 font-semibold">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {d.modules.insurance.title}
              </span>
              <Badge tone={setup.ceiling === 0 ? "warn" : "ok"}>{setup.ceiling === 0 ? d.home.noCeiling : money(d, setup.ceiling)}</Badge>
            </Link>
            <Link href="/fund/settings" className={`${row} transition-colors hover:border-primary/40`}>
              <span className="flex items-center gap-3 font-semibold">
                <PiggyBank className="h-5 w-5 text-primary" />
                {d.modules.fund.title}
              </span>
              <Badge tone={setup.fund ? "ok" : "warn"}>{setup.fund ? d.common.active : d.fund.notCreated}</Badge>
            </Link>
            <div className={row}>
              <span className="flex items-center gap-3 font-semibold">
                <Settings className="h-5 w-5 text-primary" />
                {d.modules.settings.title}
              </span>
              <Badge tone="ok">{d.association.alwaysOn}</Badge>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
