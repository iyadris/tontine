import type { SetupView } from "@/insurance/application/api";
import type { Dict } from "@/i18n";
import type { Tip } from "./guide";

export type TipTopic = "members" | "ceiling" | "events" | "period" | "validators" | "fund";

/**
 * R73 : un conseil par sujet demandé, seulement s'il manque quelque chose.
 * Membres : 0 → créer ; 1 → en ajouter un autre ; 2 et plus → rien. Valideurs : même logique.
 */
export function setupTips(d: Dict, s: SetupView, topics: TipTopic[], here?: string): Tip[] {
  const g = d.guide;
  const tips: Tip[] = [];
  for (const topic of topics) {
    if (topic === "members" && s.members === 0) tips.push({ tone: "info", text: g.noMember, href: "/members/new", cta: g.memberCta });
    if (topic === "members" && s.members === 1) tips.push({ tone: "info", text: g.oneMember, href: "/members/new", cta: g.memberCta });
    if (topic === "ceiling" && s.ceiling === 0) tips.push({ tone: "warn", text: g.ceilingUnset, href: "/insurance/ceiling?new=1", cta: g.ceilingCta });
    if (topic === "events" && s.events === 0) tips.push({ tone: "info", text: g.noEvent, href: "/insurance/events?new=1", cta: g.eventCta });
    if (topic === "period" && !s.openMonth) tips.push({ tone: "info", text: g.noPeriod, href: "/settings/periods", cta: g.periodCta });
    if (topic === "validators" && s.validators === 0) tips.push({ tone: "info", text: g.noValidator, href: "/members/positions", cta: g.validatorCta });
    if (topic === "validators" && s.validators === 1) tips.push({ tone: "info", text: g.oneValidator, href: "/members/positions", cta: g.validatorCta });
    if (topic === "fund" && !s.fund) tips.push({ tone: "info", text: g.noFund, href: "/settings/fund", cta: g.fundCta });
  }
  // Sur l'écran même qui règle le point, le lien ne mènerait nulle part.
  return tips.map((t) => (t.href === here ? { tone: t.tone, text: t.text } : t));
}
