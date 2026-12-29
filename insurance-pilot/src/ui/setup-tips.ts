import type { SetupView } from "@/insurance/application/api";
import type { Dict } from "@/i18n";
import type { Tip } from "./guide";
import { withParams } from "./return-to";

export type TipTopic = "members" | "ceiling" | "events" | "validators" | "fund";

/**
 * R73 : un conseil par sujet demandé, seulement s'il manque quelque chose.
 * Membres : 0 → créer ; 1 → en ajouter un autre ; 2 et plus → rien. Valideurs : même logique.
 * `at` : l'écran affiché, où l'on revient ensuite (R79) ; un lien vers cet écran même est retiré.
 */
export function setupTips(d: Dict, s: SetupView, topics: TipTopic[], at?: string): Tip[] {
  const g = d.guide;
  const tips: Tip[] = [];
  const add = (tone: Tip["tone"], text: string, href: string, cta: string) =>
    tips.push(at && href.split("?")[0] === at.split("?")[0] ? { tone, text } : { tone, text, cta, href: withParams(href, { from: at }) });
  for (const topic of topics) {
    if (topic === "members" && s.members === 0) add("info", g.noMember, "/members/new", g.memberCta);
    if (topic === "members" && s.members === 1) add("info", g.oneMember, "/members/new", g.memberCta);
    if (topic === "ceiling" && s.ceiling === 0) add("warn", g.ceilingUnset, "/insurance/ceiling?new=1", g.ceilingCta);
    if (topic === "events" && s.events === 0) add("info", g.noEvent, "/insurance/events?new=1", g.eventCta);
    if (topic === "validators" && s.validators === 0) add("info", g.noValidator, "/members/positions", g.validatorCta);
    if (topic === "validators" && s.validators === 1) add("info", g.oneValidator, "/members/positions", g.validatorCta);
    if (topic === "fund" && !s.fund) add("info", g.noFund, "/settings/fund", g.fundCta);
  }
  return tips;
}
