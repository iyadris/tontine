import type { EventTerms } from "@/insurance/domain/model";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";

/** Les conditions en une ligne ; transport et pénalité seulement s'ils sont propres à l'événement (R91). */
export function termsText(d: Dict, t: EventTerms): string {
  if (t.fixedShare !== null) return fmt(d.changes.fixedLine, { s: money(d, t.fixedShare), n: t.delayMonths });
  return [
    fmt(d.changes.termsLine, { a: money(d, t.amount), n: t.delayMonths }),
    ...(t.transport !== null ? [fmt(d.changes.transportPart, { a: money(d, t.transport) })] : []),
    ...(t.penalty !== null ? [fmt(d.changes.penaltyPart, { a: money(d, t.penalty) })] : []),
  ].join(" · ");
}
