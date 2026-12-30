import { ArrowRight, FilePenLine, HandCoins, NotebookPen, PiggyBank, Settings, ShieldCheck, Users, Wallet } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getDict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { cn } from "@/ui";
import { Guide } from "@/ui/guide";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

/** R42 : le lanceur — une carte par module. */
export default async function HomePage() {
  const d = await getDict();
  const api = await insurance();
  const [settings, setup, dashboard, periods] = await Promise.all([api.association.get(), api.association.setup(), api.reports.dashboard(), api.periods.state()]);
  // R73 : les premiers pas, dans l'ordre où on les fait ; chacun disparaît une fois réglé.
  const tips = setupTips(d, setup, ["members", "ceiling", "events", "validators"], "/");
  const todo = [
        { href: "/insurance/aids", label: d.nav.aids, n: dashboard.pendingCount + dashboard.validatedCount, icon: <HandCoins className="h-4 w-4" /> },
        { href: "/insurance/withdrawals", label: d.nav.withdrawals, n: dashboard.openWithdrawals, icon: <Wallet className="h-4 w-4" /> },
        { href: "/insurance/events", label: d.nav.changes, n: dashboard.pendingChanges, icon: <FilePenLine className="h-4 w-4" /> },
  ];

  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:py-12">
      <header className="pb-8">
        <p className="text-sm font-semibold text-primary">{settings.name || d.header.unnamed}</p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-tight tracking-tight sm:text-[38px]">{d.home.hello}</h1>
        <p className="mt-1 text-mute">{d.home.subtitle}</p>
        <Guide d={d} tips={tips} className="mt-4" />
      </header>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <ModuleCard
          href="/members"
          icon={<Users className="h-6 w-6" />}
          title={d.modules.members.title}
          desc={d.modules.members.desc}
          cta={d.home.open}
          lines={[fmt(d.home.activeMembers, { n: setup.members }), fmt(d.home.validators, { n: setup.validators })]}
        />
        <ModuleCard
          href="/entries"
          icon={<NotebookPen className="h-6 w-6" />}
          title={d.modules.entries.title}
          desc={d.modules.entries.desc}
          cta={d.home.open}
          lines={[fmt(d.home.openMonth, { m: monthLabel(d, periods.open) })]}
        />
        <ModuleCard
          href="/insurance"
          icon={<ShieldCheck className="h-6 w-6" />}
          title={d.modules.insurance.title}
          desc={d.modules.insurance.desc}
          cta={d.home.open}
          lines={[
            setup.ceiling === 0 ? d.home.noCeiling : fmt(d.home.value, { a: money(d, dashboard.assurableValue) }),
            fmt(d.home.pending, { n: dashboard.pendingCount + dashboard.validatedCount + dashboard.openWithdrawals + dashboard.pendingChanges }),
          ]}
        />
        <ModuleCard
          href="/fund"
          icon={<PiggyBank className="h-6 w-6" />}
          title={d.modules.fund.title}
          desc={d.modules.fund.desc}
          cta={d.home.open}
          lines={setup.fund ? [fmt(d.home.fundTotal, { a: money(d, dashboard.fundTotal) }), fmt(d.home.fundMonth, { a: money(d, dashboard.monthFund) })] : [d.fund.notCreated]}
        />
        <ModuleCard href="/settings" icon={<Settings className="h-6 w-6" />} title={d.modules.settings.title} desc={d.modules.settings.desc} cta={d.home.open} lines={[d.home.settingsHint]} />
      </div>

      <section className="mt-10">
        <h2 className="mb-3 text-[17px] font-bold">{d.home.todo}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {todo.map((t) => (
            <Link key={t.href} href={t.href} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3.5 transition-colors hover:border-primary/40">
              <span className="flex items-center gap-2.5 font-semibold">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-primary">{t.icon}</span>
                {t.label}
              </span>
              <span className={cn("tabular rounded-full px-2.5 py-0.5 text-sm font-bold", t.n > 0 ? "bg-primary text-on-primary" : "bg-primary-soft text-mute")}>{t.n}</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

function ModuleCard({
  href,
  icon,
  title,
  desc,
  badge,
  lines,
  cta,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  desc: string;
  badge?: ReactNode;
  lines: string[];
  cta: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-3xl border border-line bg-card p-6 shadow-[0_1px_2px_rgba(14,34,56,.04)] transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_34px_rgba(11,123,234,.12)]"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-on-primary">{icon}</span>
        {badge}
      </div>
      <h2 className="mt-5 text-xl font-extrabold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-mute">{desc}</p>
      <ul className="mt-5 flex flex-col gap-1.5 border-t border-line pt-4 text-sm">
        {lines.map((l) => (
          <li key={l} className="font-medium">
            {l}
          </li>
        ))}
      </ul>
      <span className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm font-bold text-primary">
        {cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
