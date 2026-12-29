import { ArrowRight, Lightbulb, Lock, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { cn } from "./cn";

/** Un conseil : `info` suggère la suite, `warn` signale un réglage manquant, `lock` une lecture seule. Jamais bloquant (R73). */
export interface Tip {
  tone: "info" | "warn" | "lock";
  text: string;
  href?: string;
  cta?: string;
}

const ICONS = { info: Lightbulb, warn: TriangleAlert, lock: Lock };

/** R73, R78 : une seule ligne discrète, le conseil le plus utile d'abord ; les autres se déplient. */
export function Guide({ d, tips, className }: { d: Dict; tips: Tip[]; className?: string }) {
  const [first, ...others] = tips;
  if (!first) return null;
  if (others.length === 0)
    return (
      <div role="note" aria-label={d.guide.label} className={className}>
        <Line tip={first} />
      </div>
    );
  return (
    <details role="note" aria-label={d.guide.label} className={className}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
        <Line tip={first} />
        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary-strong">{fmt(d.guide.more, { n: others.length })}</span>
      </summary>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {others.map((t) => (
          <li key={t.text}>
            <Line tip={t} />
          </li>
        ))}
      </ul>
    </details>
  );
}

function Line({ tip }: { tip: Tip }) {
  const Icon = ICONS[tip.tone];
  return (
    <span className="flex items-start gap-2 text-[13px] leading-5 text-mute">
      <Icon className={cn("mt-[3px] h-3.5 w-3.5 flex-none", tip.tone === "warn" ? "text-warn" : tip.tone === "info" ? "text-primary" : "")} />
      <span>
        {tip.text}{" "}
        {tip.href && tip.cta && (
          <Link href={tip.href} scroll={false} className="ml-1 inline-flex items-center gap-0.5 whitespace-nowrap font-semibold text-primary hover:underline">
            {tip.cta}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </span>
    </span>
  );
}
