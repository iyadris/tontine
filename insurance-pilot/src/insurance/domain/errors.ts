/**
 * Codes d'erreur métier. L'interface les traduit (FR/EN) : le domaine ne porte
 * aucun texte destiné à l'utilisateur.
 */
export type DomainErrorCode =
  | "NOT_FOUND"
  | "INVALID_AMOUNT"
  | "INVALID_MONTH"
  | "INVALID_DATE"
  | "INVALID_DELAY"
  | "REQUIRED_FIELD"
  | "FUTURE_MONTH"
  | "CEILING_BACKDATED"
  | "EVENT_LABEL_TAKEN"
  | "EVENT_NOT_USABLE"
  | "MEMBER_INACTIVE"
  | "MEMBER_DELETE_BLOCKED"
  | "DELETE_NAME_MISMATCH"
  | "MEMBER_NOT_ASSURABLE"
  | "VALIDATOR_IS_BENEFICIARY"
  | "VALIDATOR_ROLE_NOT_ALLOWED"
  | "POSITION_LABEL_TAKEN"
  | "ASSIGNMENT_OVERLAP"
  | "INVALID_PERIOD"
  | "ASSIGNMENT_ENDED"
  | "MOVEMENT_NOT_CORRECTABLE"
  | "CORRECTION_EXCEEDS"
  | "CORRECTION_FUND_NEGATIVE"
  | "CONTRIBUTION_BEFORE_JOIN"
  | "WITHDRAWAL_EXCEEDS_EXCESS"
  | "REQUEST_CLOSED"
  | "REQUEST_NOT_VALIDATED"
  | "CHANGE_BACKDATED"
  | "CHANGE_ALREADY_PENDING"
  | "CHANGE_UNCHANGED"
  | "DELAY_CHANGE_NOT_CONFIRMED"
  | "AID_ALREADY_PAID"
  | "AID_ALREADY_REJECTED"
  | "AID_NOT_VALIDATED"
  | "NO_ACTIVE_MEMBERS"
  | "FUND_NOT_CREATED"
  | "FUND_INSUFFICIENT"
  | "NOTHING_TO_RECORD"
  | "INVALID_PHONE"
  | "INVALID_EMAIL"
  | "MEMBER_NAME_TAKEN"
  | "PHONE_TAKEN"
  | "EMAIL_TAKEN"
  | "OPENING_BELOW_VALUE"
  | "INSURANCE_NOT_READY"
  | "INSURANCE_ALREADY_ACTIVE"
  | "INSURANCE_NOT_ACTIVE"
  | "INSURANCE_START_NOT_OPEN"
  | "PERIOD_NOT_OPEN"
  | "PERIOD_ALREADY_OPEN"
  | "PERIOD_NOT_NEXT"
  | "PERIOD_NOT_CLOSED";

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    readonly params: Record<string, string | number> = {},
  ) {
    super(`${code}${Object.keys(params).length ? " " + JSON.stringify(params) : ""}`);
    this.name = "DomainError";
  }
}

export const fail = (code: DomainErrorCode, params?: Record<string, string | number>): never => {
  throw new DomainError(code, params);
};
