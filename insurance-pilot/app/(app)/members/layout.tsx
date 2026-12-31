import { Briefcase, DatabaseBackup, FileText, Users } from "lucide-react";
import type { ReactNode } from "react";
import { getDict } from "@/i18n";
import { ModuleShell } from "@/ui/module-shell";

/** R44 : module Membres. */
export default async function MembersLayout({ children }: { children: ReactNode }) {
  const d = await getDict();
  const i = "h-[18px] w-[18px] flex-none";
  return (
    <ModuleShell
      title={d.modules.members.title}
      icon={<Users className="h-4 w-4" />}
      items={[
        { href: "/members", label: d.nav.members, icon: <Users className={i} />, exclude: ["/members/positions", "/members/import", "/members/sheets"] },
        { href: "/members/sheets", label: d.nav.generalSheet, icon: <FileText className={i} /> },
        { href: "/members/positions", label: d.nav.positions, icon: <Briefcase className={i} /> },
        { href: "/members/import", label: d.nav.takeover, icon: <DatabaseBackup className={i} /> },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
