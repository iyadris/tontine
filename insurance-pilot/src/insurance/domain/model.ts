import type { Month } from "./month";

/** Montants en FCFA, entiers. */
export type Amount = number;
export type Id = string;

export type MemberStatus = "ACTIVE" | "INACTIVE";

export interface Member {
  id: Id;
  firstName: string;
  lastName: string;
  /** Nom affiché : prénom puis nom. */
  name: string;
  phone: string | null;
  email: string | null;
  status: MemberStatus;
  /** R93 : vit loin ; proposé absent aux événements, sauf indication contraire. */
  diaspora: boolean;
  joinedMonth: Month;
  createdAt: string;
}

/** R50 : ouverture sous la valeur assurable, autorisée par un valideur. */
export interface OpeningWaiver {
  id: Id;
  memberId: Id;
  authorizedById: Id;
  reason: string;
  /** Valeur assurable exigée et montant réellement ouvert. */
  required: Amount;
  opened: Amount;
  at: string;
}

/** R46 : réglages de l'association. Le module Assurance n'a plus d'activation (R72). */
export interface AssociationSettings {
  name: string;
  /** R101 : 10 000 F affiché « 10k F ». Non par défaut. */
  shortAmounts: boolean;
}

/** Poste du bureau, créé librement (R24). */
export interface Position {
  id: Id;
  label: string;
  /** Le titulaire peut valider aides, retraits et modifications (R26). */
  canValidate: boolean;
  createdAt: string;
}

/** Un membre tient un poste du `startDate` au `endDate` inclus (R25). Dates `YYYY-MM-DD`. */
export interface PositionAssignment {
  id: Id;
  positionId: Id;
  memberId: Id;
  startDate: string;
  endDate: string | null;
  createdAt: string;
}

/** Une version du plafond d'assurance, en vigueur à partir de `effectiveMonth`, avec les montants de l'association (R91). */
export interface CeilingVersion {
  id: Id;
  effectiveMonth: Month;
  amount: Amount;
  /** Transport des accompagnants, ajouté à chaque aide au bénéficiaire. */
  transport: Amount;
  /** Sanction d'un membre absent à un événement. */
  penalty: Amount;
  createdAt: string;
}

export type EventStatus = "ACTIVE" | "INACTIVE";

/** Conditions financières d'un événement (R7, R8). */
export interface EventTerms {
  /** Montant de l'aide (mode normal). */
  amount: Amount;
  delayMonths: number;
  /** Part fixe par membre (R8). Null = aide au bénéficiaire (R90). */
  fixedShare: Amount | null;
  /** Transport et sanction propres à l'événement (R91). Null = montants de l'association. */
  transport: Amount | null;
  penalty: Amount | null;
}

/** Les champs financiers sont les conditions d'origine ; les versions suivantes sont dans EventTermsVersion. */
export interface InsurableEvent extends EventTerms {
  id: Id;
  label: string;
  /** Premier mois d'utilisation (R83), ou null pour « actif tout de suite ». */
  activeFrom: Month | null;
  status: EventStatus;
  createdAt: string;
}

/** Nouvelles conditions d'un événement, en vigueur à partir de `effectiveMonth` (R37). */
export interface EventTermsVersion extends EventTerms {
  id: Id;
  eventId: Id;
  effectiveMonth: Month;
  changeRequestId: Id | null;
  createdAt: string;
}

export type ChangeRequestStatus = "PENDING" | "APPLIED" | "REJECTED";

/** Demande de modification des conditions d'un événement (R35 à R37). */
export interface EventChangeRequest extends EventTerms {
  id: Id;
  eventId: Id;
  effectiveMonth: Month;
  reason: string | null;
  status: ChangeRequestStatus;
  createdAt: string;
  validatorId: Id | null;
  appliedAt: string | null;
  rejectedById: Id | null;
  rejectionReason: string | null;
  rejectedAt: string | null;
}

export type AidStatus = "PENDING" | "VALIDATED" | "PAID" | "REJECTED";

/** Photo figée à l'encaissement (R14, R15). */
export interface Payout {
  sharePerMember: Amount;
  activeMembers: number;
  paidAmount: Amount;
  paidMonth: Month;
  /** Premier mois où la part ne réduit plus la valeur assurable. */
  endMonth: Month;
  paidAt: string;
  fixedShare: boolean;
  /** Transport compris dans `paidAmount` (R90). */
  transport: Amount;
  /** Sanction due par chaque absent (R92) ; 0 = pas de pointage. */
  penalty: Amount;
}

/** R92 : les absents ont été confirmés par un valideur. Les sanctions sont dans le journal assurance. */
export interface Attendance {
  validatorId: Id;
  at: string;
}

/** `IMPORTED` : aide en cours reprise d'avant l'application, sans déduction (R41). */
export type AidOrigin = "REQUEST" | "IMPORTED";

export interface AidRequest {
  id: Id;
  origin: AidOrigin;
  eventId: Id;
  memberId: Id;
  eventDate: string;
  /** Délai retenu pour cette aide : celui de l'événement, ou un autre confirmé à la création. */
  delayMonths: number;
  /** Transport et sanction propres à cette demande (R91). Null = ceux de l'événement. */
  transport: Amount | null;
  penalty: Amount | null;
  status: AidStatus;
  balanceAtSubmission: Amount;
  validatorId: Id | null;
  validatedAt: string | null;
  rejectedById: Id | null;
  rejectionReason: string | null;
  rejectedAt: string | null;
  payout: Payout | null;
  attendance: Attendance | null;
  createdAt: string;
}

export type InsuranceMovementType = "OPENING" | "CONTRIBUTION" | "DEDUCTION" | "FROM_FUND" | "WITHDRAWAL" | "PENALTY";

export interface InsuranceMovement {
  id: Id;
  memberId: Id;
  month: Month;
  at: string;
  type: InsuranceMovementType;
  /**
   * Positif ; le sens vient du type. Négatif seulement pour un correctif (R62) :
   * même type que la ligne corrigée, `reversesId` pointe vers elle et `note` porte le motif.
   */
  amount: Amount;
  aidId: Id | null;
  fundMovementId: Id | null;
  reversesId: Id | null;
  note: string | null;
}

export interface CashFund {
  suggestedMonthly: Amount;
  createdAt: string;
}

export type FundMovementType = "OPENING" | "CONTRIBUTION" | "TO_INSURANCE";

export interface FundMovement {
  id: Id;
  memberId: Id;
  month: Month;
  at: string;
  type: FundMovementType;
  /** Négatif seulement pour un correctif (R62). */
  amount: Amount;
  reversesId: Id | null;
  note: string | null;
}

export type WithdrawalStatus = "PENDING" | "VALIDATED" | "PAID" | "REJECTED";

/** Retrait de l'excédent au-dessus du plafond (R31 à R34). */
export interface Withdrawal {
  id: Id;
  memberId: Id;
  amount: Amount;
  note: string | null;
  status: WithdrawalStatus;
  createdAt: string;
  validatorId: Id | null;
  validatedAt: string | null;
  rejectedById: Id | null;
  rejectionReason: string | null;
  rejectedAt: string | null;
  paidAt: string | null;
  paidMonth: Month | null;
}

export type Ledger = "INSURANCE" | "FUND";

/** R56 à R60 : journal des périodes de saisie, communes à tous les modules. */
export type PeriodAction = "OPEN" | "CLOSE" | "REOPEN";

export interface PeriodEvent {
  id: Id;
  month: Month;
  action: PeriodAction;
  /** Valideur qui clôture ou rouvre ; null à l'ouverture. */
  byId: Id | null;
  reason: string | null;
  at: string;
}

/** Trace d'une correction de saisie d'avant les correctifs en ligne négative (R28, R29) : historique en lecture seule. */
export interface Correction {
  id: Id;
  ledger: Ledger;
  movementId: Id;
  memberId: Id;
  month: Month;
  movementType: string;
  oldAmount: Amount;
  newAmount: Amount;
  reason: string;
  at: string;
}
