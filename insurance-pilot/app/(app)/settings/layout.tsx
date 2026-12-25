import { Building2, CalendarRange, PiggyBank, Settings, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { getDict } from "@/i18n";
import { ModuleShell } from "@/ui/module-shell";

/** R46 : module Configuration. */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const d = await getDict();
  const i = "h-[18px] w-[18px] flex-none";
  return (
    <ModuleShell
      title={d.modules.settings.title}
      icon={<Settings className="h-4 w-4" />}
      items={[
        { href: "/settings", label: d.association.title, icon: <Building2 className={i} />, exact: true },
        { href: "/settings/periods", label: d.nav.periods, icon: <CalendarRange className={i} /> },
        { href: "/settings/fund", label: d.nav.fund, icon: <PiggyBank className={i} /> },
        { href: "/settings/insurance", label: d.activation.title, icon: <ShieldCheck className={i} /> },
        { href: "/settings/events", label: d.nav.events, icon: <Sparkles className={i} /> },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
