import {
  BarChart3,
  Briefcase,
  CalendarRange,
  DatabaseBackup,
  FilePenLine,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  PiggyBank,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  WalletCards,
} from "lucide-react";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { getDict, getLang } from "@/i18n";
import { NavLink } from "@/ui/client";
import { cn } from "@/ui";
import { Logo } from "@/ui/logo";
import { isChristmasSeason } from "@/ui/season";
import { logout, setPreference } from "../actions";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const d = await getDict();
  const lang = await getLang();
  const theme = (await cookies()).get("theme")?.value ?? "system";
  const icon = "h-[18px] w-[18px] flex-none";
  const groups = [
    {
      label: d.nav.groups.follow,
      items: [
        { href: "/", label: d.nav.dashboard, icon: <LayoutDashboard className={icon} /> },
        { href: "/history", label: d.nav.history, icon: <CalendarRange className={icon} /> },
        { href: "/reports", label: d.nav.reports, icon: <BarChart3 className={icon} /> },
      ],
    },
    {
      label: d.nav.groups.operations,
      items: [
        { href: "/members", label: d.nav.members, icon: <Users className={icon} /> },
        { href: "/entries", label: d.nav.entries, icon: <WalletCards className={icon} /> },
        { href: "/fund", label: d.nav.fund, icon: <PiggyBank className={icon} /> },
      ],
    },
    {
      label: d.nav.groups.requests,
      items: [
        { href: "/aids", label: d.nav.aids, icon: <HandCoins className={icon} /> },
        { href: "/withdrawals", label: d.nav.withdrawals, icon: <Wallet className={icon} /> },
        { href: "/changes", label: d.nav.changes, icon: <FilePenLine className={icon} /> },
      ],
    },
    {
      label: d.nav.groups.setup,
      items: [
        { href: "/events", label: d.nav.events, icon: <ShieldCheck className={icon} /> },
        { href: "/positions", label: d.nav.positions, icon: <Briefcase className={icon} /> },
        { href: "/members/import", label: d.nav.takeover, icon: <DatabaseBackup className={icon} /> },
        { href: "/settings", label: d.nav.settings, icon: <Settings className={icon} /> },
      ],
    },
  ];
  const pill = (active: boolean) =>
    cn("grid h-9 min-w-9 place-items-center rounded-lg px-2 text-xs font-bold", active ? "bg-card text-primary shadow-sm" : "text-side-ink hover:text-ink");

  return (
    <div className="min-h-full lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <aside className="sticky top-0 z-20 flex flex-col gap-2 bg-side px-3 py-3 lg:h-screen lg:py-5">
        <div className="flex items-center gap-3 px-2 lg:pb-4">
          <Logo hat={isChristmasSeason(new Date())} />
          <div className="leading-tight">
            <div className="font-extrabold">{d.app.name}</div>
            <div className="text-xs text-side-ink">{d.app.pilot}</div>
          </div>
        </div>
        <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-4 lg:overflow-y-auto">
          {groups.map((g) => (
            <div key={g.label} className="flex gap-1 lg:flex-col lg:gap-0.5">
              <div className="hidden px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-side-ink/70 lg:block">{g.label}</div>
              {g.items.map((n) => (
                <NavLink key={n.href} href={n.href} icon={n.icon}>
                  {n.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="hidden flex-col gap-3 border-t border-primary-softer/70 px-1 pt-3 lg:flex">
          <form action={setPreference} className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-side-ink">{d.nav.language}</span>
            <div className="flex rounded-xl bg-primary-softer/60 p-1">
              {(["fr", "en"] as const).map((l) => (
                <button key={l} name="lang" value={l} className={pill(lang === l)} aria-pressed={lang === l}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
          </form>
          <form action={setPreference} className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-side-ink">{d.nav.theme}</span>
            <div className="flex rounded-xl bg-primary-softer/60 p-1">
              {[
                { v: "light", i: <Sun className="h-4 w-4" />, l: d.nav.light },
                { v: "dark", i: <Moon className="h-4 w-4" />, l: d.nav.dark },
                { v: "system", i: <Monitor className="h-4 w-4" />, l: d.nav.system },
              ].map((t) => (
                <button key={t.v} name="theme" value={t.v} title={t.l} aria-label={t.l} aria-pressed={theme === t.v} className={pill(theme === t.v)}>
                  {t.i}
                </button>
              ))}
            </div>
          </form>
          <form action={logout}>
            <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-side-ink hover:bg-primary-softer/70">
              <LogOut className={icon} />
              {d.nav.logout}
            </button>
          </form>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-[1240px] px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        {children}
        <footer className="mt-12 flex flex-wrap items-center gap-3 border-t border-line pt-6 lg:hidden">
          <form action={setPreference} className="flex gap-1">
            {(["fr", "en"] as const).map((l) => (
              <button key={l} name="lang" value={l} className={pill(lang === l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </form>
          <form action={setPreference} className="flex gap-1">
            <button name="theme" value="light" className={pill(theme === "light")} aria-label={d.nav.light}>
              <Sun className="h-4 w-4" />
            </button>
            <button name="theme" value="dark" className={pill(theme === "dark")} aria-label={d.nav.dark}>
              <Moon className="h-4 w-4" />
            </button>
            <button name="theme" value="system" className={pill(theme === "system")} aria-label={d.nav.system}>
              <Monitor className="h-4 w-4" />
            </button>
          </form>
          <form action={logout} className="ml-auto">
            <button className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-mute">
              <LogOut className="h-4 w-4" />
              {d.nav.logout}
            </button>
          </form>
        </footer>
      </main>
    </div>
  );
}
