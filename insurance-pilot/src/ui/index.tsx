import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn, inputClass } from "./cn";
import { DateField, MonthField, SelectField } from "./pickers";
import { Validated } from "./validated";

export { cn, inputClass };

// ---------- Mise en page ----------

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-6">
      <div>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-[62ch] text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ className, children, ...rest }: ComponentProps<"section">) {
  return (
    <section className={cn("rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(14,34,56,.04)]", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardTitle({ children, hint, right }: { children: ReactNode; hint?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="text-[17px] font-bold">{children}</h2>
        {hint && <p className="mt-0.5 text-sm text-mute">{hint}</p>}
      </div>
      {right}
    </div>
  );
}

export function Stat({
  label,
  value,
  detail,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: "default" | "hero";
  icon?: ReactNode;
}) {
  const hero = tone === "hero";
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-2xl border p-5",
        hero ? "border-primary bg-primary text-on-primary" : "border-line bg-card",
      )}
    >
      <div className={cn("flex items-center gap-2 text-sm font-medium", hero ? "opacity-85" : "text-mute")}>
        {icon}
        {label}
      </div>
      <div className="tabular text-[26px] font-extrabold leading-tight tracking-tight">{value}</div>
      {detail && <div className={cn("text-sm", hero ? "opacity-85" : "text-mute")}>{detail}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-card px-6 py-12 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary-soft text-primary">{icon}</div>
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-[46ch] text-sm text-mute">{hint}</p>}
      {action}
    </div>
  );
}

// ---------- Éléments ----------

type Tone = "neutral" | "primary" | "ok" | "warn" | "bad";
const toneClass: Record<Tone, string> = {
  neutral: "bg-primary-soft/60 text-mute",
  primary: "bg-primary-soft text-primary-strong",
  ok: "bg-[color-mix(in_srgb,var(--ok)_14%,transparent)] text-ok",
  warn: "bg-[color-mix(in_srgb,var(--warn)_14%,transparent)] text-warn",
  bad: "bg-[color-mix(in_srgb,var(--bad)_14%,transparent)] text-bad",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", toneClass[tone], className)}>
      {children}
    </span>
  );
}

const buttonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-[15px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";
export const buttonVariants = {
  primary: `${buttonBase} bg-primary text-on-primary hover:bg-primary-strong`,
  soft: `${buttonBase} bg-primary-soft text-primary-strong hover:bg-primary-softer`,
  ghost: `${buttonBase} text-ink hover:bg-primary-soft`,
  danger: `${buttonBase} bg-[color-mix(in_srgb,var(--bad)_12%,transparent)] text-bad hover:bg-[color-mix(in_srgb,var(--bad)_20%,transparent)]`,
};

export function Button({ variant = "primary", className, ...rest }: ComponentProps<"button"> & { variant?: keyof typeof buttonVariants }) {
  return <button className={cn(buttonVariants[variant], className)} {...rest} />;
}

export function ButtonLink({ variant = "primary", className, ...rest }: ComponentProps<typeof Link> & { variant?: keyof typeof buttonVariants }) {
  return <Link className={cn(buttonVariants[variant], className)} {...rest} />;
}

/** Les champs date et mois ouvrent un calendrier maison, identique sur tous les navigateurs. */
export function Input({ className, type, ...rest }: ComponentProps<"input">) {
  if (type === "date") return <DateField className={className} {...rest} />;
  if (type === "month") return <MonthField className={className} {...rest} />;
  return <input type={type} className={cn(inputClass, className)} {...rest} />;
}

/** Liste déroulante maison : mêmes `<option>` qu'un select natif, recherche si la liste est longue. */
export function Select(props: ComponentProps<"select">) {
  return <SelectField {...props} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "min-h-28 py-2 font-mono text-sm", className)} {...rest} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-sm font-semibold">{label}</span>
      <Validated hint={hint}>{children}</Validated>
    </label>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span className={cn("grid h-9 w-9 flex-none place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-strong", className)}>
      {initials || "?"}
    </span>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-2xl border border-line bg-card", className)}>
      <table className="w-full border-collapse text-[15px]">{children}</table>
    </div>
  );
}

export const th = "border-b border-line px-4 py-3 text-left text-xs font-semibold text-mute";
export const td = "border-b border-line/70 px-4 py-3 align-middle";

export function Segmented({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <nav className="inline-flex rounded-xl border border-line bg-card p-1">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          className={cn(
            "inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold",
            it.active ? "bg-primary text-on-primary" : "text-mute hover:text-ink",
          )}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

/** Onglets d'étapes avec compteur ; l'onglet actif vit dans l'URL (`?tab=`), il survit aux actions. */
export function StatusTabs({ label, items, current, href }: { label: string; items: { key: string; label: string; count: number }[]; current: string; href: (key: string) => string }) {
  return (
    <nav aria-label={label}>
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-card p-1 sm:inline-flex">
        {items.map((it) => {
          const active = it.key === current;
          return (
            <Link
              key={it.key}
              href={href(it.key)}
              scroll={false}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors",
                active ? "bg-primary text-on-primary" : "text-mute hover:bg-primary-soft/60 hover:text-ink",
              )}
            >
              {it.label}
              <span
                className={cn(
                  "inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold",
                  active ? "bg-white/25 text-on-primary" : "bg-primary-soft text-primary-strong",
                )}
              >
                {it.count}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** `?tab=` lu parmi les valeurs permises, sinon la première. */
export function pickTab<T extends string>(raw: string | undefined, allowed: readonly T[]): T {
  return (allowed as readonly string[]).includes(raw ?? "") ? (raw as T) : allowed[0]!;
}

/**
 * R54 : formulaire de création dans un panneau latéral, ouvert par l'adresse (`?new=1`…).
 * Fermer = revenir à la liste ; fonctionne sans JavaScript.
 */
export function SlideOver({ title, subtitle, closeHref, closeLabel, children }: { title: string; subtitle?: string; closeHref: string; closeLabel: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <Link href={closeHref} scroll={false} aria-label={closeLabel} className="absolute inset-0 bg-[rgba(8,22,40,.45)] backdrop-blur-[1px]" />
      <div className="relative flex h-full w-full max-w-[480px] flex-col bg-card shadow-[-12px_0_40px_rgba(8,26,46,.25)]">
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-5">
          <div>
            <h2 className="text-lg font-bold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-mute">{subtitle}</p>}
          </div>
          <Link href={closeHref} scroll={false} className="grid h-10 w-10 flex-none place-items-center rounded-xl text-mute hover:bg-primary-soft hover:text-ink" aria-label={closeLabel}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

/** Barre d'outils au-dessus d'une liste : filtres à gauche, compteur à droite. */
export function Toolbar({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {right && <div className="text-sm text-mute">{right}</div>}
    </div>
  );
}

/** Onglets soulignés d'une fiche ; l'onglet actif vit dans l'URL. */
export function Tabs({ items, label }: { items: { href: string; label: string; active: boolean; count?: number }[]; label: string }) {
  return (
    <nav aria-label={label} className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          scroll={false}
          aria-current={it.active ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 flex-none items-center gap-2 border-b-2 px-3 text-sm font-semibold transition-colors",
            it.active ? "border-primary text-primary" : "border-transparent text-mute hover:text-ink",
          )}
        >
          {it.label}
          {it.count !== undefined && <span className="rounded-full bg-primary-soft px-1.5 text-xs font-bold text-primary-strong">{it.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
