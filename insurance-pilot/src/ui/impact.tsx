import { CheckCircle2, ShieldCheck, TrendingUp, TriangleAlert, Users, X } from "lucide-react";
import Link from "next/link";
import type { ConfigView } from "@/insurance/application/api";
import type { Dict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { cn } from "./cn";

export type ImpactParams = { impact?: string; label?: string; month?: string; from?: string; to?: string; out?: string; gap?: string };

/** R68 : bandeau affiché au retour d'une création, (dés)activation ou modification appliquée. */
export function ImpactNotice({ d, sp, closeHref }: { d: Dict; sp: ImpactParams; closeHref: string }) {
  const kind = sp.impact as keyof Dict["impact"]["notice"] | undefined;
  if (!kind || !(kind in d.impact.notice) || !sp.month || !/^\d{4}-\d{2}$/.test(sp.month)) return null;
  const from = Number(sp.from) || 0;
  const to = Number(sp.to) || 0;
  const out = Number(sp.out) || 0;
  return (
    <div role="status" className={cn("mb-5 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm", out > 0 ? "border-[color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color-mix(in_srgb,var(--warn)_8%,transparent)]" : "border-[color-mix(in_srgb,var(--ok)_35%,transparent)] bg-[color-mix(in_srgb,var(--ok)_8%,transparent)]")}>
      {out > 0 ? <TriangleAlert className="mt-0.5 h-5 w-5 flex-none text-warn" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 flex-none text-ok" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{fmt(d.impact.notice[kind], { label: sp.label ?? "" })}</p>
        <p className="mt-0.5">{fmt(d.impact.noticeValue, { a: money(d, from), b: money(d, to), m: monthLabel(d, sp.month) })}</p>
        <p className={cn("mt-0.5", out > 0 ? "font-semibold text-warn" : "text-mute")}>
          {out > 0 ? fmt(d.impact.noticeOut, { n: out, g: money(d, Number(sp.gap) || 0) }) : d.impact.noticeAllIn}
        </p>
      </div>
      <Link href={closeHref} scroll={false} aria-label={d.lists.close} className="grid h-8 w-8 flex-none place-items-center rounded-lg text-mute hover:bg-card hover:text-ink">
        <X className="h-4 w-4" />
      </Link>
    </div>
  );
}

/** R67, R68 : plafond en vigueur, valeur assurable du mois et sa prochaine marche, membres assurables. */
export function CeilingBanner({ d, config }: { d: Dict; config: ConfigView }) {
  const now = config.assurableValue;
  const next = config.timeline.find((p) => p.value !== now);
  const short = config.balances.filter((b) => b.balance < now);
  const gap = short.reduce((s, b) => s + (now - b.balance), 0);
  const tile = "flex flex-col gap-1 rounded-2xl border border-line bg-card p-4";
  return (
    <div className="mb-5 grid gap-3 md:grid-cols-3">
      <div className={tile}>
        <div className="flex items-center gap-2 text-sm font-medium text-mute">
          <ShieldCheck className="h-4 w-4" />
          {d.impact.ceiling}
        </div>
        <div className="tabular text-[24px] font-extrabold leading-tight">{money(d, config.currentCeiling)}</div>
        <div className="text-xs text-mute">{config.parts.length === 0 ? d.impact.noEvents : d.impact.ceilingHint}</div>
      </div>
      <div className="flex flex-col gap-1 rounded-2xl border border-primary bg-primary p-4 text-on-primary">
        <div className="flex items-center gap-2 text-sm font-medium opacity-85">
          <TrendingUp className="h-4 w-4" />
          {d.impact.valueTitle}
        </div>
        <div className="tabular text-[24px] font-extrabold leading-tight">{money(d, now)}</div>
        <div className="text-xs opacity-85">{next ? fmt(d.impact.next, { v: money(d, next.value), m: monthLabel(d, next.month) }) : d.impact.stable}</div>
      </div>
      <div className={tile}>
        <div className="flex items-center gap-2 text-sm font-medium text-mute">
          <Users className="h-4 w-4" />
          {d.impact.members}
        </div>
        <div className="tabular text-[24px] font-extrabold leading-tight">
          {config.balances.length - short.length} / {config.balances.length}
        </div>
        <div className={cn("text-xs", short.length > 0 ? "font-semibold text-bad" : "text-ok")}>
          {short.length > 0 ? fmt(d.impact.notAssurable, { n: short.length, g: money(d, gap) }) : d.impact.allAssurable}
        </div>
      </div>
    </div>
  );
}
