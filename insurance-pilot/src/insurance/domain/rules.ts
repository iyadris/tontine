import { fail } from "./errors";
import type {
  AidRequest,
  Amount,
  EventStatus,
  EventStatusChange,
  EventTerms,
  EventTermsVersion,
  FundMovement,
  Id,
  InsurableEvent,
  InsuranceMovement,
  Member,
  Payout,
  PeriodEvent,
  Position,
  PositionAssignment,
} from "./model";
import { addMonths, type Month } from "./month";

// ---------- Soldes ----------

export const signedInsurance = (m: InsuranceMovement): Amount =>
  m.type === "DEDUCTION" || m.type === "WITHDRAWAL" ? -m.amount : m.amount;

export const signedFund = (m: FundMovement): Amount => (m.type === "TO_INSURANCE" ? -m.amount : m.amount);

/** Solde assurance, à la fin de `upTo` si précisé, sinon tous mouvements. Peut être négatif. */
export function insuranceBalance(movements: InsuranceMovement[], upTo?: Month): Amount {
  return movements.filter((m) => !upTo || m.month <= upTo).reduce((s, m) => s + signedInsurance(m), 0);
}

/** Solde fonds de caisse. Jamais négatif (garanti à l'écriture, R21). */
export function fundBalance(movements: FundMovement[], upTo?: Month): Amount {
  return movements.filter((m) => !upTo || m.month <= upTo).reduce((s, m) => s + signedFund(m), 0);
}

// ---------- Plafond et valeur assurable (R1 à R4, R67) ----------

/** Ce qu'il faut pour calculer le plafond d'un mois : il découle des événements (R67). */
export interface CeilingSource {
  events: InsurableEvent[];
  terms: EventTermsVersion[];
  statuses: EventStatusChange[];
  members: Member[];
}

/** R67 : un événement compte à partir du mois où il devient actif (sa date d'activation, sinon sa création). */
export const eventStartMonth = (e: InsurableEvent): Month => (e.activeFrom ?? e.createdAt).slice(0, 7);

/** R67 : statut d'un événement en `month` : sa dernière activation ou désactivation datée ≤ `month`. */
export function eventStatusIn(e: InsurableEvent, statuses: EventStatusChange[], month: Month): EventStatus {
  const own = statuses.filter((s) => s.eventId === e.id);
  if (own.length === 0) return e.status;
  let best: EventStatusChange | undefined;
  for (const s of own) {
    if (s.month <= month && (!best || s.month > best.month || (s.month === best.month && s.at >= best.at))) best = s;
  }
  return best?.status ?? "ACTIVE";
}

/** Membres actifs comptés en `month` : entrés au plus tard ce mois-là. */
export const activeMembersIn = (members: Member[], month: Month): number =>
  members.filter((m) => m.status === "ACTIVE" && m.joinedMonth <= month).length;

/** Part par membre d'un événement : sa part fixe, ou montant ÷ membres actifs arrondi au franc supérieur (R7, R8). */
export const shareOf = (t: EventTerms, members: number): Amount => t.fixedShare ?? Math.ceil(t.amount / Math.max(1, members));

export const countsIn = (src: CeilingSource, e: InsurableEvent, month: Month): boolean =>
  eventStartMonth(e) <= month && eventStatusIn(e, src.statuses, month) === "ACTIVE";

/** R67 : le détail du plafond de `month`, événement par événement. */
export function ceilingParts(src: CeilingSource, month: Month): { eventId: Id; label: string; share: Amount }[] {
  const n = activeMembersIn(src.members, month);
  return src.events
    .filter((e) => countsIn(src, e, month))
    .map((e) => ({ eventId: e.id, label: e.label, share: shareOf(termsAt(e, src.terms, month), n) }))
    .sort((a, b) => b.share - a.share || a.label.localeCompare(b.label));
}

/** R67 : plafond du mois = somme des parts par membre des événements actifs ce mois-là. */
export function ceilingAt(src: CeilingSource, month: Month): Amount {
  return ceilingParts(src, month).reduce((s, p) => s + p.share, 0);
}

/** Une aide encaissée au mois e avec un délai d compte pour les mois e … e+d−1. */
export const aidReducesIn = (payout: Payout, month: Month): boolean =>
  payout.paidMonth <= month && month < payout.endMonth;

export function aidsInProgress(aids: AidRequest[], month: Month): AidRequest[] {
  return aids.filter((a) => a.status === "PAID" && a.payout && aidReducesIn(a.payout, month));
}

/** R1 : plafond du mois − parts des aides encore dans leur délai, jamais sous zéro. */
export function assurableValueAt(src: CeilingSource, aids: AidRequest[], month: Month): Amount {
  const reduction = aidsInProgress(aids, month).reduce((s, a) => s + a.payout!.sharePerMember, 0);
  return Math.max(0, ceilingAt(src, month) - reduction);
}

/** R4 */
export const isAssurable = (balance: Amount, assurableValue: Amount): boolean => balance >= assurableValue;
export const missingToBeAssurable = (balance: Amount, assurableValue: Amount): Amount =>
  Math.max(0, assurableValue - balance);

/** R30 : le fonds d'un membre n'est négatif à aucun mois. */
export function fundNeverNegative(movements: FundMovement[]): boolean {
  const months = [...new Set(movements.map((m) => m.month))].sort();
  return months.every((month) => fundBalance(movements, month) >= 0);
}

/** R31 : ce qui dépasse le plafond du mois. */
export const excessOf = (balance: Amount, ceiling: Amount): Amount => Math.max(0, balance - ceiling);

// ---------- Postes (R25, R26) ----------

/** Dates `YYYY-MM-DD` : la comparaison de chaînes suit l'ordre des jours. */
export const holdsOn = (a: PositionAssignment, isoDate: string): boolean =>
  a.startDate <= isoDate && (a.endDate === null || isoDate <= a.endDate);

/** Deux périodes [début, fin] (fin incluse, null = sans fin) se chevauchent-elles ? */
export function periodsOverlap(a: { startDate: string; endDate: string | null }, b: { startDate: string; endDate: string | null }): boolean {
  const aEnd = a.endDate ?? "9999-12-31";
  const bEnd = b.endDate ?? "9999-12-31";
  return a.startDate <= bEnd && b.startDate <= aEnd;
}

export function positionsOn(memberId: Id, assignments: PositionAssignment[], positions: Position[], isoDate: string): Position[] {
  const byId = new Map(positions.map((p) => [p.id, p]));
  return assignments
    .filter((a) => a.memberId === memberId && holdsOn(a, isoDate))
    .map((a) => byId.get(a.positionId))
    .filter((p): p is Position => !!p);
}

/** R26 : tient, à cette date, au moins un poste « peut valider ». */
export const canValidateOn = (memberId: Id, assignments: PositionAssignment[], positions: Position[], isoDate: string): boolean =>
  positionsOn(memberId, assignments, positions, isoDate).some((p) => p.canValidate);

// ---------- Événements (R7 à R10) ----------

/** R9 */
export const isEventUsableOn = (event: InsurableEvent, isoDate: string): boolean =>
  event.status === "ACTIVE" && (event.activeFrom === null || isoDate >= event.activeFrom);

/** R37, R38 : conditions en vigueur en `month` (dernière version dont le mois d'effet est ≤ `month`, sinon celles d'origine). */
export function termsAt(event: InsurableEvent, versions: EventTermsVersion[], month: Month): EventTerms {
  let best: EventTermsVersion | undefined;
  for (const v of versions) {
    if (v.eventId === event.id && v.effectiveMonth <= month && (!best || v.effectiveMonth > best.effectiveMonth)) best = v;
  }
  const t = best ?? event;
  return { amount: t.amount, delayMonths: t.delayMonths, fixedShare: t.fixedShare };
}

export const sameTerms = (a: EventTerms, b: EventTerms): boolean =>
  a.amount === b.amount && a.delayMonths === b.delayMonths && a.fixedShare === b.fixedShare;

/** Montant que recevra le bénéficiaire avec une part fixe (R8). */
export const fixedSharePayout = (share: Amount, activeMembers: number): Amount => share * activeMembers;

// ---------- Encaissement (R14) ----------

export function computePayout(
  terms: EventTerms,
  activeMembers: Member[],
  paidMonth: Month,
  paidAt: string,
  delayMonths: number = terms.delayMonths,
): Payout {
  const count = activeMembers.length;
  if (count === 0) fail("NO_ACTIVE_MEMBERS");
  const fixed = terms.fixedShare !== null;
  // Part arrondie au franc supérieur : la somme des parts couvre l'aide.
  const sharePerMember = fixed ? terms.fixedShare! : Math.ceil(terms.amount / count);
  const paidAmount = fixed ? fixedSharePayout(terms.fixedShare!, count) : terms.amount;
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
  src: CeilingSource,
  aids: AidRequest[],
  from: Month,
  count: number,
): { month: Month; ceiling: Amount; value: Amount }[] {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(from, i);
    return { month, ceiling: ceilingAt(src, month), value: assurableValueAt(src, aids, month) };
  });
}

// ---------- Périodes de saisie (R56 à R60) ----------

export interface PeriodState {
  /** Le mois ouvert à la saisie, s'il y en a un. */
  open: Month | null;
  /** Mois clôturés, du plus ancien au plus récent. */
  closed: Month[];
  /** Mois qu'on peut ouvrir maintenant : null si un mois est ouvert ou si c'est la première ouverture (choix libre). */
  next: Month | null;
  /** Aucune période n'a encore été ouverte. */
  first: boolean;
}

/** L'état d'un mois est celui de sa dernière action ; un seul mois est ouvert à la fois. */
export function periodState(events: PeriodEvent[]): PeriodState {
  const last = new Map<Month, PeriodEvent>();
  for (const e of [...events].sort((a, b) => a.at.localeCompare(b.at))) last.set(e.month, e);
  const open = [...last.values()].find((e) => e.action !== "CLOSE")?.month ?? null;
  const closed = [...last.values()].filter((e) => e.action === "CLOSE").map((e) => e.month).sort();
  const first = events.length === 0;
  const next = open || first ? null : addMonths(closed[closed.length - 1]!, 1);
  return { open, closed, next, first };
}

/** R58 : ne saisit et ne corrige que dans le mois ouvert. */
export function assertOpen(state: PeriodState, month: Month): void {
  if (state.open !== month) fail("PERIOD_NOT_OPEN", { month: state.open ?? "" });
}

// ---------- Correctifs (R62) ----------

/** Ce qu'il reste d'une ligne une fois ses correctifs déduits. */
export const remainingOf = <T extends { id: Id; amount: Amount; reversesId: Id | null }>(line: T, all: T[]): Amount =>
  line.amount + all.filter((m) => m.reversesId === line.id).reduce((s, m) => s + m.amount, 0);
