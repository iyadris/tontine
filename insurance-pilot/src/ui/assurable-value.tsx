import { TrendingUp } from "lucide-react";
import Link from "next/link";
import type { ConfigView } from "@/insurance/application/api";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";

/** R89 : rappel discret de la valeur assurable du mois en cours. Sans plafond, le conseil (R74) suffit. */
export function AssurableValue({ d, config }: { d: Dict; config: ConfigView }) {
  if (config.currentCeiling === 0) return null;
  const reduction = config.currentCeiling - config.assurableValue;
  return (
    <Link href="/insurance/ceiling" className="-mt-3 mb-5 flex w-fit items-start gap-2 text-[13px] leading-5 text-mute hover:text-ink">
      <TrendingUp className="mt-[3px] h-3.5 w-3.5 flex-none" />
      <span className="tabular">
        {d.ceiling.value} : <strong className="font-semibold text-ink">{money(d, config.assurableValue)}</strong>
        {" · "}
        {reduction === 0 ? fmt(d.ceiling.fromCeiling, { c: money(d, config.currentCeiling) }) : fmt(d.ceiling.fromAids, { c: money(d, config.currentCeiling), r: money(d, reduction) })}
      </span>
    </Link>
  );
}
