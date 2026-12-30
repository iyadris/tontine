import { CalendarRange, PiggyBank, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { getDict } from "@/i18n";
import { ModuleShell } from "@/ui/module-shell";

/** R97 : module Fonds de caisse, séparé de l'Assurance. */
export default async function FundLayout({ children }: { children: ReactNode }) {
  const d = await getDict();
  const i = "h-[18px] w-[18px] flex-none";
  return (
    <ModuleShell
      title={d.modules.fund.title}
      icon={<PiggyBank className="h-4 w-4" />}
      items={[
        { href: "/fund", label: d.fund.overview, icon: <PiggyBank className={i} />, exact: true },
        { href: "/fund/history", label: d.nav.history, icon: <CalendarRange className={i} /> },
        { href: "/fund/settings", label: d.fund.settings, icon: <Settings className={i} /> },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
