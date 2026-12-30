import { fail } from "./errors";
import type {
  AidRequest,
  Amount,
  CeilingVersion,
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
import { addMonths, type Month, monthOfIsoDate, previousDay } from "./month";

// ---------- Soldes ----------

export const signedInsurance = (m: InsuranceMovement): Amount =>
  m.type === "DEDUCTION" || m.type === "WITHDRAWAL" || m.type === "PENALTY" ? -m.amount : m.amount;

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

/** Dernière version dont le mois d'effet est ≤ `month`. */
export function ceilingVersionAt(versions: CeilingVersion[], month: Month): CeilingVersion | undefined {
  let best: CeilingVersion | undefined;
  for (const v of versions) {
    if (v.effectiveMonth <= month && (!best || v.effectiveMonth > best.effectiveMonth)) best = v;
  }
  return best;
}

/** Plafond en vigueur en `month` ; 0 s'il n'a jamais été défini (R74). */
export const ceilingAt = (versions: CeilingVersion[], month: Month): Amount => ceilingVersionAt(versions, month)?.amount ?? 0;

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

/** R30 : le fonds d'un membre n'est négatif à aucun mois. */
export function fundNeverNegative(movements: FundMovement[]): boolean {
  const months = [...new Set(movements.map((m) => m.month))].sort();
  return months.every((month) => fundBalance(movements, month) >= 0);
}

/** R31 : ce qui dépasse le plafond du mois. */
export const excessOf = (balance: Amount, ceiling: Amount): Amount => Math.max(0, balance - ceiling);

export type SituationKind = "EXCESS" | "OK" | "MISSING" | "NEGATIVE" | "NONE";
export interface Situation {
  kind: SituationKind;
  /** Excédent ou manque ; 0 sinon. */
  amount: Amount;
}

/** R99 : où en est un solde, avec la valeur assurable et le plafond du même mois. */
export function situationOf(balance: Amount, assurableValue: Amount, ceiling: Amount): Situation {
  if (!isAssurable(balance, assurableValue)) return { kind: balance < 0 ? "NEGATIVE" : "MISSING", amount: missingToBeAssurable(balance, assurableValue) };
  if (ceiling <= 0) return { kind: "NONE", amount: 0 };
  const excess = excessOf(balance, ceiling);
  return excess > 0 ? { kind: "EXCESS", amount: excess } : { kind: "OK", amount: 0 };
}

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

/** R9, R83 : utilisable dès le premier jour de son mois. */
export const isEventUsableOn = (event: InsurableEvent, isoDate: string): boolean =>
  event.status === "ACTIVE" && (event.activeFrom === null || monthOfIsoDate(isoDate) >= event.activeFrom);

export const termsOf = (t: EventTerms): EventTerms => ({
  amount: t.amount,
  delayMonths: t.delayMonths,
  fixedShare: t.fixedShare,
  transport: t.transport,
  penalty: t.penalty,
});

/** R37, R38 : conditions en vigueur en `month` (dernière version dont le mois d'effet est ≤ `month`, sinon celles d'origine). */
export function termsAt(event: InsurableEvent, versions: EventTermsVersion[], month: Month): EventTerms {
  let best: EventTermsVersion | undefined;
  for (const v of versions) {
    if (v.eventId === event.id && v.effectiveMonth <= month && (!best || v.effectiveMonth > best.effectiveMonth)) best = v;
  }
  const t = best ?? event;
  return termsOf(t);
}

export const sameTerms = (a: EventTerms, b: EventTerms): boolean =>
  a.amount === b.amount && a.delayMonths === b.delayMonths && a.fixedShare === b.fixedShare && a.transport === b.transport && a.penalty === b.penalty;

export interface Extras {
  transport: Amount;
  penalty: Amount;
}

/**
 * R91 : le plus précis l'emporte : la demande, puis l'événement, puis l'association au mois de l'événement.
 * R90 : un événement à part fixe n'a ni transport ni sanction.
 */
export function extrasFor(terms: EventTerms, versions: CeilingVersion[], month: Month, own?: { transport: Amount | null; penalty: Amount | null }): Extras {
  if (terms.fixedShare !== null) return { transport: 0, penalty: 0 };
  const common = ceilingVersionAt(versions, month);
  return {
    transport: own?.transport ?? terms.transport ?? common?.transport ?? 0,
    penalty: own?.penalty ?? terms.penalty ?? common?.penalty ?? 0,
  };
}

/** Montant que recevra le bénéficiaire avec une part fixe (R8). */
export const fixedSharePayout = (share: Amount, activeMembers: number): Amount => share * activeMembers;

// ---------- Encaissement (R14) ----------

export function computePayout(
  terms: EventTerms,
  activeMembers: Member[],
  paidMonth: Month,
  paidAt: string,
  delayMonths: number = terms.delayMonths,
  extras: Extras = { transport: 0, penalty: 0 },
): Payout {
  const count = activeMembers.length;
  if (count === 0) fail("NO_ACTIVE_MEMBERS");
  const fixed = terms.fixedShare !== null;
  // R90 : le transport s'ajoute à l'aide, et tous le remboursent avec elle.
  const total = terms.amount + extras.transport;
  // Part arrondie au franc supérieur : la somme des parts couvre l'aide.
  const sharePerMember = fixed ? terms.fixedShare! : Math.ceil(total / count);
  const paidAmount = fixed ? fixedSharePayout(terms.fixedShare!, count) : total;
  return {
    sharePerMember,
    activeMembers: count,
    paidAmount,
    paidMonth,
    endMonth: addMonths(paidMonth, delayMonths),
    paidAt,
    fixedShare: fixed,
    transport: fixed ? 0 : extras.transport,
    penalty: fixed ? 0 : extras.penalty,
  };
}

// ---------- Absents (R92) ----------

/** `NONE` : pas de sanction ; `SOON` : trop tôt ; `OPEN` : à confirmer ; `DONE` : confirmé. */
export type AttendanceState = "NONE" | "SOON" | "OPEN" | "DONE";

/** Les absents se connaissent la veille de l'événement. */
export const attendanceFrom = (aid: AidRequest): string => previousDay(aid.eventDate);

export function attendanceState(aid: AidRequest, today: string): AttendanceState {
  if (!aid.payout || aid.origin === "IMPORTED" || aid.payout.penalty === 0) return "NONE";
  if (aid.attendance) return "DONE";
  return today >= attendanceFrom(aid) ? "OPEN" : "SOON";
}

/** Sanctions d'une aide encore dues (une sanction annulée par un correctif ne compte plus). */
export function activePenalties(aidId: Id, movements: InsuranceMovement[]): InsuranceMovement[] {
  const own = movements.filter((m) => m.type === "PENALTY" && m.aidId === aidId);
  return own.filter((m) => !m.reversesId && remainingOf(m, own) > 0);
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

// ---------- Périodes de saisie (R56 à R60) ----------

export interface PeriodState {
  /** Le mois ouvert à la saisie : il y en a toujours un (R77). */
  open: Month;
  /** Faux tant que ce mois est ouvert d'office et n'a rien reçu : on peut encore revenir en arrière. */
  started: boolean;
  /** Mois clôturés, du plus ancien au plus récent. */
  closed: Month[];
  /** Rien n'a encore commencé : le mois de départ peut se choisir. */
  first: boolean;
}

/**
 * L'état d'un mois est celui de sa dernière action ; un seul mois est ouvert à la fois.
 * R77 : sans action, c'est le mois en cours ; après une clôture, le mois qui suit.
 */
export function periodState(events: PeriodEvent[], current: Month): PeriodState {
  const last = new Map<Month, PeriodEvent>();
  for (const e of [...events].sort((a, b) => a.at.localeCompare(b.at))) last.set(e.month, e);
  const explicit = [...last.values()].find((e) => e.action !== "CLOSE")?.month;
  const closed = [...last.values()].filter((e) => e.action === "CLOSE").map((e) => e.month).sort();
  const lastClosed = closed.at(-1);
  return { open: explicit ?? (lastClosed ? addMonths(lastClosed, 1) : current), started: explicit !== undefined, closed, first: events.length === 0 };
}

/** R58 : ne saisit et ne corrige que dans le mois ouvert. */
export function assertOpen(state: PeriodState, month: Month): void {
  if (state.open !== month) fail("PERIOD_NOT_OPEN", { month: state.open });
}

// ---------- Correctifs (R62) ----------

/** Ce qu'il reste d'une ligne une fois ses correctifs déduits. */
export const remainingOf = <T extends { id: Id; amount: Amount; reversesId: Id | null }>(line: T, all: T[]): Amount =>
  line.amount + all.filter((m) => m.reversesId === line.id).reduce((s, m) => s + m.amount, 0);
