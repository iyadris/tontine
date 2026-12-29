import { BarChart3, CalendarRange, Gauge, HandCoins, LayoutDashboard, ShieldCheck, Sparkles, Wallet, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { getDict } from "@/i18n";
import { ModuleShell } from "@/ui/module-shell";

/** R45, R72 : module Assurance, ouvert d'emblée ; chaque écran guide sur ce qui manque (R73). */
export default async function InsuranceLayout({ children }: { children: ReactNode }) {
  const d = await getDict();
  const i = "h-[18px] w-[18px] flex-none";
  return (
    <ModuleShell
      title={d.modules.insurance.title}
      icon={<ShieldCheck className="h-4 w-4" />}
      items={[
        { href: "/insurance", label: d.nav.dashboard, icon: <LayoutDashboard className={i} />, exact: true },
        { href: "/insurance/ceiling", label: d.nav.ceiling, icon: <Gauge className={i} /> },
        { href: "/insurance/events", label: d.nav.events, icon: <Sparkles className={i} /> },
        { href: "/insurance/entries", label: d.nav.entries, icon: <WalletCards className={i} /> },
        { href: "/insurance/withdrawals", label: d.nav.withdrawals, icon: <Wallet className={i} /> },
        { href: "/insurance/aids", label: d.nav.aids, icon: <HandCoins className={i} /> },
        { href: "/insurance/history", label: d.nav.history, icon: <CalendarRange className={i} /> },
        { href: "/insurance/reports", label: d.nav.reports, icon: <BarChart3 className={i} /> },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
