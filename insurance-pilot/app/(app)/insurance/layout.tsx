import { ArrowRight, BarChart3, CalendarRange, Gauge, HandCoins, LayoutDashboard, ShieldCheck, ShieldOff, Sparkles, Wallet, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { getDict } from "@/i18n";
import { insurance } from "@/server/container";
import { ButtonLink, EmptyState } from "@/ui";
import { ModuleShell } from "@/ui/module-shell";

/** R45 : module Assurance ; tant qu'il n'est pas actif, ses écrans renvoient vers l'activation. */
export default async function InsuranceLayout({ children }: { children: ReactNode }) {
  const d = await getDict();
  const settings = await (await insurance()).association.get();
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
      {settings.insuranceActive ? (
        children
      ) : (
        <div className="mx-auto max-w-2xl pt-8">
          <EmptyState
            icon={<ShieldOff className="h-6 w-6" />}
            title={d.moduleOff.title}
            hint={d.moduleOff.hint}
            action={
              <ButtonLink href="/settings/insurance" className="mt-2">
                {d.moduleOff.go}
                <ArrowRight className="h-4 w-4" />
              </ButtonLink>
            }
          />
        </div>
      )}
    </ModuleShell>
  );
}
