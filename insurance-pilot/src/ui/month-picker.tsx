import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { addMonths, type Month } from "@/insurance/domain/month";
import type { Dict } from "@/i18n";
import { monthLabel } from "@/i18n/format";

/** Navigation mois par mois via `?month=` (les autres paramètres sont conservés). */
export function MonthPicker({ d, month, min, max, base, extra = {}, label, step = 1 }: { d: Dict; month: Month; min?: Month; max?: Month; base: string; extra?: Record<string, string>; label?: string; /** 12 : d'année en année, sans sortir des bornes. */ step?: 1 | 12 }) {
  const href = (m: Month) => `${base}?${new URLSearchParams({ ...extra, month: m }).toString()}`;
  const key = (m: Month) => (step === 12 ? m.slice(0, 4) : m);
  const canPrevious = !min || key(month) > key(min);
  const canNext = !max || key(month) < key(max);
  const back = addMonths(month, -step);
  const forward = addMonths(month, step);
  const previous = min && back < min ? min : back;
  const next = max && forward > max ? max : forward;
  const btn = "grid h-11 w-11 place-items-center rounded-xl border border-line bg-card text-ink hover:bg-primary-soft";
  return (
    <div className="flex items-center gap-2">
      {canPrevious ? (
        <Link href={href(previous)} className={btn} aria-label={d.common.previous}>
          <ChevronLeft className="h-4 w-4" />
        </Link>
      ) : (
        <span className={`${btn} opacity-40`} aria-hidden="true">
          <ChevronLeft className="h-4 w-4" />
        </span>
      )}
      <span className="min-w-36 text-center font-bold">{label ?? monthLabel(d, month)}</span>
      {canNext ? (
        <Link href={href(next)} className={btn} aria-label={d.common.next}>
          <ChevronRight className="h-4 w-4" />
        </Link>
      ) : (
        <span className={`${btn} opacity-40`} aria-hidden="true">
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}

export function pickMonth(value: string | undefined, fallback: Month, max?: Month): Month {
  const ok = value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && (!max || value <= max);
  return ok ? value : fallback;
}
