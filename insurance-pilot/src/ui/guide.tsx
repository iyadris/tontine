import { ArrowRight, Lightbulb, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { Dict } from "@/i18n";
import { cn } from "./cn";

/** Un conseil : `info` suggère la suite, `warn` signale un réglage manquant. Jamais bloquant (R73). */
export interface Tip {
  tone: "info" | "warn";
  text: string;
  href?: string;
  cta?: string;
}

/** R73 : l'application guide au lieu de bloquer. Rien à dire, rien d'affiché. */
export function Guide({ d, tips, className }: { d: Dict; tips: Tip[]; className?: string }) {
  if (tips.length === 0) return null;
  return (
    <ul aria-label={d.guide.label} className={cn("flex flex-col gap-2", className)}>
      {tips.map((t) => (
        <li
          key={t.text}
          className={cn(
            "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 text-sm",
            t.tone === "warn" ? "border-warn/30 bg-[color-mix(in_srgb,var(--warn)_7%,transparent)]" : "border-primary/20 bg-primary-soft/60",
          )}
        >
          <span className="flex min-w-0 flex-1 items-start gap-2.5">
            {t.tone === "warn" ? <TriangleAlert className="mt-0.5 h-4 w-4 flex-none text-warn" /> : <Lightbulb className="mt-0.5 h-4 w-4 flex-none text-primary" />}
            <span className="font-medium">{t.text}</span>
          </span>
          {t.href && t.cta && (
            <Link href={t.href} scroll={false} className="inline-flex min-h-9 items-center gap-1 font-bold text-primary hover:underline">
              {t.cta}
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
