import type { Month } from "./month";

/** Montants en FCFA, entiers. */
export type Amount = number;
export type Id = string;

export type MemberStatus = "ACTIVE" | "INACTIVE";

/** Poste fixe d'un membre. Plusieurs membres peuvent occuper le même poste ; pas d'historique. */
export const MEMBER_ROLES = ["MEMBER", "PRESIDENT", "TREASURER", "SECRETARY_GENERAL", "AUDITOR", "CENSOR"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export interface Member {
  id: Id;
  name: string;
  phone: string | null;
  status: MemberStatus;
  role: MemberRole;
  joinedMonth: Month;
  createdAt: string;
}

/** Une version du plafond d'assurance, en vigueur à partir de `effectiveMonth`. */
export interface CeilingVersion {
  id: Id;
  effectiveMonth: Month;
  amount: Amount;
  createdAt: string;
}

export type EventStatus = "ACTIVE" | "INACTIVE";

export interface InsurableEvent {
  id: Id;
  label: string;
  /** Montant de l'aide (mode normal). */
  amount: Amount;
  delayMonths: number;
  /** `YYYY-MM-DD`, ou null pour « actif tout de suite ». */
  activeFrom: string | null;
  status: EventStatus;
  /** Part fixe par membre (R8). Null = mode normal. */
  fixedShare: Amount | null;
  createdAt: string;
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
}

export interface AidRequest {
  id: Id;
  eventId: Id;
  memberId: Id;
  eventDate: string;
  /** Délai retenu pour cette aide : celui de l'événement, ou un autre confirmé à la création. */
  delayMonths: number;
  status: AidStatus;
  balanceAtSubmission: Amount;
  validatorId: Id | null;
  validatedAt: string | null;
  rejectedById: Id | null;
  rejectionReason: string | null;
  rejectedAt: string | null;
  payout: Payout | null;
  createdAt: string;
}

export type InsuranceMovementType = "OPENING" | "CONTRIBUTION" | "DEDUCTION" | "FROM_FUND";

export interface InsuranceMovement {
  id: Id;
  memberId: Id;
  month: Month;
  at: string;
  type: InsuranceMovementType;
  /** Toujours positif ; le sens vient du type. */
  amount: Amount;
  aidId: Id | null;
  fundMovementId: Id | null;
  note: string | null;
}

export interface CashFund {
  suggestedMonthly: Amount;
  createdAt: string;
}

export type FundMovementType = "CONTRIBUTION" | "TO_INSURANCE";

export interface FundMovement {
  id: Id;
  memberId: Id;
  month: Month;
  at: string;
  type: FundMovementType;
  amount: Amount;
  note: string | null;
}
