import { ArrowLeft } from "lucide-react";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { ButtonLink, Card, PageHeader } from "@/ui";
import { CsvImport } from "./csv-import";

export default async function ImportPage() {
  const d = await getDict();
  return (
    <>
      <PageHeader
        title={d.import.title}
        subtitle={d.import.subtitle}
        actions={
          <ButtonLink href="/members" variant="ghost">
            <ArrowLeft className="h-4 w-4" />
            {d.nav.members}
          </ButtonLink>
        }
      />
      <Card>
        <CsvImport d={d} month={monthOf(new Date())} />
      </Card>
    </>
  );
}
