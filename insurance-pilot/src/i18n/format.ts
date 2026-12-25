import type { Dict } from "./fr";

/** Remplace les `{clé}` d'un texte traduit. */
export function fmt(template: string, params: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in params ? String(params[k]) : `{${k}}`));
}

export function money(d: Dict, amount: number): string {
  // Espaces insécables partout : un montant ne se coupe jamais sur deux lignes.
  const n = new Intl.NumberFormat(d.locale, { maximumFractionDigits: 0 }).format(amount).replace(/[\s\u202f]/g, "\u00a0");
  return `${n}\u00a0${d.common.currency}`;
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
