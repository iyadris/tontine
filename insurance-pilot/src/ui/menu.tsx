"use client";

import { ChevronDown, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./index";

/** Menu déroulant : se ferme au clic dehors, à Échap et au changement de page. */
export function Dropdown({
  trigger,
  label,
  children,
  align = "left",
  className,
}: {
  trigger: ReactNode;
  label: string;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-bar-ink transition-colors hover:bg-white/10 aria-expanded:bg-white/10"
      >
        {trigger}
        <ChevronDown className={cn("h-4 w-4 flex-none text-bar-mute transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute top-[calc(100%+8px)] z-50 w-[min(92vw,340px)] overflow-hidden rounded-2xl border border-line bg-card p-1.5 text-ink shadow-[0_18px_50px_rgba(8,26,46,.22)]",
            align === "right" ? "right-0" : "left-0",
          )}
          onClick={(e) => (e.target as HTMLElement).closest("a,button[type=submit]") && setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export interface ModuleEntry {
  key: "members" | "entries" | "insurance" | "fund" | "settings";
  href: string;
  title: string;
  desc: string;
  icon: ReactNode;
  badge?: ReactNode;
}

/** R42 : le sélecteur de module de l'en-tête ; le module courant vient de l'adresse. */
export function ModuleSwitcher({ modules, homeLabel, label }: { modules: ModuleEntry[]; homeLabel: string; label: string }) {
  const path = usePathname();
  const current = modules.find((m) => path === m.href || path.startsWith(`${m.href}/`));
  return (
    <Dropdown
      label={label}
      trigger={
        <>
          <LayoutGrid className="h-[18px] w-[18px] flex-none text-bar-mute" />
          <span className="truncate text-[15px] font-semibold max-sm:max-w-[33vw]">{current?.title ?? homeLabel}</span>
        </>
      }
    >
      <div className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.08em] text-mute">{label}</div>
      {modules.map((m) => {
        const active = m.key === current?.key;
        return (
          <Link
            key={m.key}
            href={m.href}
            role="menuitem"
            aria-current={active ? "page" : undefined}
            className={cn("flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-primary-soft/70", active && "bg-primary-soft")}
          >
            <span className={cn("grid h-10 w-10 flex-none place-items-center rounded-xl", active ? "bg-primary text-on-primary" : "bg-primary-soft text-primary")}>{m.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 font-semibold">
                {m.title}
                {m.badge}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-mute">{m.desc}</span>
            </span>
          </Link>
        );
      })}
    </Dropdown>
  );
}

/** Lien du menu latéral d'un module. `exact` : seulement cette adresse ; `exclude` : sous-pages qui ont leur propre lien. */
export function SideLink({ href, icon, children, exact = false, exclude = [] }: { href: string; icon: ReactNode; children: ReactNode; exact?: boolean; exclude?: string[] }) {
  const path = usePathname();
  const active = (exact ? path === href : path === href || path.startsWith(`${href}/`)) && !exclude.some((e) => path === e || path.startsWith(`${e}/`));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-10 flex-none items-center gap-3 whitespace-nowrap rounded-xl px-3 text-[14.5px] font-medium transition-colors",
        active ? "bg-card text-primary shadow-[0_1px_3px_rgba(14,34,56,.10)] ring-1 ring-line" : "text-side-ink hover:bg-primary-softer/60",
      )}
    >
      {icon}
      <span>{children}</span>
    </Link>
  );
}
