import type { Dict } from "./fr";

/** Remplace les `{clé}` d'un texte traduit. */
export function fmt(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in params ? String(params[k]) : `{${k}}`));
}

/** R101 : à partir de 10 000, en milliers (k) ou en millions (M), seulement si deux décimales suffisent : jamais d'arrondi. */
function shorten(amount: number): { value: number; unit: string } {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000 && abs % 10_000 === 0) return { value: amount / 1_000_000, unit: "M" };
  if (abs >= 10_000 && abs % 10 === 0) return { value: amount / 1_000, unit: "k" };
  return { value: amount, unit: "" };
}

export function money(d: Dict, amount: number): string {
  const { value, unit } = d.shortAmounts ? shorten(amount) : { value: amount, unit: "" };
  // Espaces insécables partout : un montant ne se coupe jamais sur deux lignes.
  const n = new Intl.NumberFormat(d.locale, { maximumFractionDigits: unit ? 2 : 0 }).format(value).replace(/[\s\u202f]/g, "\u00a0");
  return `${n}${unit}\u00a0${d.common.currency}`;
}

export function monthLabel(d: Dict, month: string, style: "long" | "short" = "long"): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const label = new Intl.DateTimeFormat(d.locale, { month: style, year: "numeric" }).format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function dateLabel(d: Dict, iso: string): string {
  const date = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return new Intl.DateTimeFormat(d.locale, { day: "numeric", month: "short", year: "numeric" }).format(date);
}

/** Téléphone lisible : chiffres par groupes de trois (après l'indicatif s'il y en a un). */
export function phoneLabel(phone: string | null): string {
  if (!phone) return "";
  const intl = phone.startsWith("+");
  const digits = phone.replace(/\D/g, "");
  const local = digits.length > 9 && intl ? digits.slice(-9) : digits;
  const prefix = digits.length > 9 && intl ? `+${digits.slice(0, digits.length - 9)} ` : intl ? "+" : "";
  return prefix + (local.match(/.{1,3}/g) ?? []).join(" ");
}
