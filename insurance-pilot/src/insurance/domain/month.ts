/** Un mois métier, au format `YYYY-MM`. */
export type Month = string;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export const isMonth = (value: string): value is Month => MONTH_RE.test(value);
export const isIsoDate = (value: string): boolean => DATE_RE.test(value);

export function monthOf(date: Date): Month {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** Date locale `YYYY-MM-DD` (jamais toISOString, qui passe en UTC). */
export function isoDateOf(date: Date): string {
  return `${monthOf(date)}-${String(date.getDate()).padStart(2, "0")}`;
}

/** La veille d'une date `YYYY-MM-DD`. */
export function previousDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return isoDateOf(new Date(y, m - 1, d - 1, 12));
}

export function monthOfIsoDate(isoDate: string): Month {
  return isoDate.slice(0, 7);
}

export function addMonths(month: Month, count: number): Month {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const index = y * 12 + (m - 1) + count;
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Nombre de mois de `from` à `to` (positif si `to` est après). */
export function monthsBetween(from: Month, to: Month): number {
  const [fy, fm] = from.split("-").map(Number) as [number, number];
  const [ty, tm] = to.split("-").map(Number) as [number, number];
  return ty * 12 + tm - (fy * 12 + fm);
}

export function monthRange(from: Month, to: Month): Month[] {
  const n = monthsBetween(from, to);
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => addMonths(from, i));
}
