import { fail } from "./errors";
import type {
  AidRequest,
  Amount,
  CeilingVersion,
  FundMovement,
  InsurableEvent,
  InsuranceMovement,
  Member,
  MemberRole,
  Payout,
} from "./model";
import { addMonths, type Month } from "./month";

// ---------- Soldes ----------

export const signedInsurance = (m: InsuranceMovement): Amount =>
  m.type === "DEDUCTION" ? -m.amount : m.amount;

export const signedFund = (m: FundMovement): Amount => (m.type === "TO_INSURANCE" ? -m.amount : m.amount);

/** Solde assurance, à la fin de `upTo` si précisé, sinon tous mouvements. Peut être négatif. */
export function insuranceBalance(movements: InsuranceMovement[], upTo?: Month): Amount {
  return movements.filter((m) => !upTo || m.month <= upTo).reduce((s, m) => s + signedInsurance(m), 0);
}

/** Solde fonds de caisse. Jamais négatif (garanti à l'écriture, R21). */
export function fundBalance(movements: FundMovement[], upTo?: Month): Amount {
  return movements.filter((m) => !upTo || m.month <= upTo).reduce((s, m) => s + signedFund(m), 0);
}

// ---------- Plafond et valeur assurable (R1 à R6) ----------

/** Plafond en vigueur en `month` : dernière version dont le mois d'effet est ≤ `month`. */
export function ceilingAt(versions: CeilingVersion[], month: Month): Amount {
  let best: CeilingVersion | undefined;
  for (const v of versions) {
    if (v.effectiveMonth <= month && (!best || v.effectiveMonth > best.effectiveMonth)) best = v;
  }
  return best?.amount ?? 0;
}

/** Une aide encaissée au mois e avec un délai d compte pour les mois e … e+d−1. */
export const aidReducesIn = (payout: Payout, month: Month): boolean =>
  payout.paidMonth <= month && month < payout.endMonth;

export function aidsInProgress(aids: AidRequest[], month: Month): AidRequest[] {
  return aids.filter((a) => a.status === "PAID" && a.payout && aidReducesIn(a.payout, month));
}

/** R1 : plafond du mois − parts des aides encore dans leur délai. */
export function assurableValueAt(versions: CeilingVersion[], aids: AidRequest[], month: Month): Amount {
  const reduction = aidsInProgress(aids, month).reduce((s, a) => s + a.payout!.sharePerMember, 0);
  return ceilingAt(versions, month) - reduction;
}

/** R4 */
export const isAssurable = (balance: Amount, assurableValue: Amount): boolean => balance >= assurableValue;
export const missingToBeAssurable = (balance: Amount, assurableValue: Amount): Amount =>
  Math.max(0, assurableValue - balance);

// ---------- Rôles ----------

/** R12 : seuls le trésorier et le commissaire aux comptes valident (ou rejettent) une demande. */
export const VALIDATOR_ROLES: readonly MemberRole[] = ["TREASURER", "AUDITOR"];
export const canValidateAids = (role: MemberRole): boolean => VALIDATOR_ROLES.includes(role);

// ---------- Événements (R7 à R10) ----------

/** R9 */
export const isEventUsableOn = (event: InsurableEvent, isoDate: string): boolean =>
  event.status === "ACTIVE" && (event.activeFrom === null || isoDate >= event.activeFrom);

/** R10 : verrouillé tant qu'une demande est ouverte ou qu'une aide encaissée est dans son délai. */
export function isEventLocked(event: InsurableEvent, aids: AidRequest[], currentMonth: Month): boolean {
  return aids.some(
    (a) =>
      a.eventId === event.id &&
      (a.status === "PENDING" ||
        a.status === "VALIDATED" ||
        (a.status === "PAID" && a.payout !== null && currentMonth < a.payout.endMonth)),
  );
}

/** Montant que recevra le bénéficiaire avec une part fixe (R8). */
export const fixedSharePayout = (share: Amount, activeMembers: number): Amount => share * activeMembers;

// ---------- Encaissement (R14) ----------

export function computePayout(
  event: InsurableEvent,
  activeMembers: Member[],
  paidMonth: Month,
  paidAt: string,
  delayMonths: number = event.delayMonths,
): Payout {
  const count = activeMembers.length;
  if (count === 0) fail("NO_ACTIVE_MEMBERS");
  const fixed = event.fixedShare !== null;
  // Part arrondie au franc supérieur : la somme des parts couvre l'aide.
  const sharePerMember = fixed ? event.fixedShare! : Math.ceil(event.amount / count);
  const paidAmount = fixed ? fixedSharePayout(event.fixedShare!, count) : event.amount;
  return {
    sharePerMember,
    activeMembers: count,
    paidAmount,
    paidMonth,
    endMonth: addMonths(paidMonth, delayMonths),
    paidAt,
    fixedShare: fixed,
  };
}

/** Les marches de la valeur assurable sur `count` mois à partir de `from`. */
export function assurableTimeline(
  versions: CeilingVersion[],
  aids: AidRequest[],
  from: Month,
  count: number,
): { month: Month; ceiling: Amount; value: Amount }[] {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(from, i);
    return { month, ceiling: ceilingAt(versions, month), value: assurableValueAt(versions, aids, month) };
  });
}
