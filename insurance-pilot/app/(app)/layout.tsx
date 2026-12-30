import { Building2, Languages, LogOut, Monitor, Moon, Settings, ShieldCheck, Sun, Users, NotebookPen, PiggyBank } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { getDict, getLang } from "@/i18n";
import { insurance } from "@/server/container";
import { cn } from "@/ui";
import { Flash } from "@/ui/flash";
import { Logo } from "@/ui/logo";
import { Dropdown, ModuleSwitcher } from "@/ui/menu";
import { isChristmasSeason } from "@/ui/season";
import { logout, setPreference } from "@app/actions";

export const dynamic = "force-dynamic";

const initials = (name: string) => (name.match(/\p{L}+/gu) ?? ["?"]).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** R43 : en-tête d'application standard — logo, module, association, langue, thème, compte. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const d = await getDict();
  const lang = await getLang();
  const theme = (await cookies()).get("theme")?.value ?? "system";
  const settings = await (await insurance()).association.get();
  const associationName = settings.name || d.header.unnamed;
  const icon = "h-5 w-5";
  const modules = [
    { key: "members" as const, href: "/members", title: d.modules.members.title, desc: d.modules.members.desc, icon: <Users className={icon} /> },
    { key: "entries" as const, href: "/entries", title: d.modules.entries.title, desc: d.modules.entries.desc, icon: <NotebookPen className={icon} /> },
    {
      key: "insurance" as const,
      href: "/insurance",
      title: d.modules.insurance.title,
      desc: d.modules.insurance.desc,
      icon: <ShieldCheck className={icon} />,
    },
    { key: "fund" as const, href: "/fund", title: d.modules.fund.title, desc: d.modules.fund.desc, icon: <PiggyBank className={icon} /> },
    { key: "settings" as const, href: "/settings", title: d.modules.settings.title, desc: d.modules.settings.desc, icon: <Settings className={icon} /> },
  ];
  const barButton = "flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-bar-ink transition-colors hover:bg-white/10";
  const themeItem = (value: string, label: string, i: ReactNode) => (
    <button
      key={value}
      name="theme"
      value={value}
      role="menuitemradio"
      aria-checked={theme === value}
      className={cn(
        "flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold",
        theme === value ? "bg-card text-primary shadow-sm" : "text-mute hover:text-ink",
      )}
    >
      {i}
      {label}
    </button>
  );
  const badge = (size: string) => (
    <span className={cn("grid place-items-center rounded-full bg-primary-soft font-extrabold text-primary-strong", size)}>{initials(associationName)}</span>
  );

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-40 bg-bar text-bar-ink shadow-[0_1px_0_rgba(0,0,0,.25)] print:hidden">
        <div className="flex h-16 items-center gap-1 px-3 sm:gap-2 sm:px-5">
          <Link href="/" className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 hover:bg-white/10" aria-label={d.modules.home}>
            <Logo className="h-9 w-9" hat={isChristmasSeason(new Date())} />
            <span className="hidden text-[19px] font-extrabold tracking-tight sm:block">{d.app.name}</span>
          </Link>
          <span className="mx-1 hidden h-7 w-px bg-bar-line sm:block" />
          <ModuleSwitcher modules={modules} homeLabel={d.modules.home} label={d.modules.switch} />
          <Link
            href="/settings"
            className="ml-2 hidden min-h-11 items-center gap-3 rounded-xl border border-bar-line px-3 py-1 transition-colors hover:bg-white/10 md:flex"
          >
            <Building2 className="h-4 w-4 flex-none text-bar-mute" />
            <span className="flex flex-col leading-tight">
              <span className="text-[11px] font-medium text-bar-mute">{d.header.association}</span>
              <span className="max-w-[24ch] truncate text-sm font-semibold">{associationName}</span>
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-1">
            <form action={setPreference}>
              <button name="lang" value={lang === "fr" ? "en" : "fr"} className={barButton} title={d.header.language} aria-label={d.header.language}>
                <Languages className="h-[18px] w-[18px]" />
                <span className="text-sm font-bold">{lang.toUpperCase()}</span>
              </button>
            </form>
            <form action={setPreference} className="hidden sm:block">
              <button name="theme" value={theme === "dark" ? "light" : "dark"} className={barButton} title={d.header.theme} aria-label={d.header.theme}>
                {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </button>
            </form>
            <span className="mx-1 hidden h-7 w-px bg-bar-line sm:block" />
            <Dropdown align="right" label={d.header.account} trigger={badge("h-9 w-9 text-xs")}>
              <div className="flex items-center gap-3 border-b border-line px-3 pb-3 pt-2">
                {badge("h-10 w-10 text-sm")}
                <div className="min-w-0">
                  <div className="truncate font-semibold">{d.header.account}</div>
                  <div className="truncate text-xs text-mute">{associationName}</div>
                </div>
              </div>
              <div className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.08em] text-mute">{d.header.theme}</div>
              <form action={setPreference} className="mx-2 flex gap-1 rounded-xl bg-primary-soft/60 p-1">
                {themeItem("light", d.nav.light, <Sun className="h-4 w-4" />)}
                {themeItem("dark", d.nav.dark, <Moon className="h-4 w-4" />)}
                {themeItem("system", d.nav.system, <Monitor className="h-4 w-4" />)}
              </form>
              <form action={logout} className="mt-2 border-t border-line pt-1.5">
                <button
                  type="submit"
                  role="menuitem"
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-bad hover:bg-[color-mix(in_srgb,var(--bad)_10%,transparent)]"
                >
                  <LogOut className="h-4 w-4" />
                  {d.nav.logout}
                </button>
              </form>
            </Dropdown>
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <Suspense>
        <Flash texts={d.flash} />
      </Suspense>
    </div>
  );
}
