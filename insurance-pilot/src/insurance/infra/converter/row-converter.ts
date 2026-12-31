import type { Row } from "@libsql/client";
import { displayName } from "../../domain/identity";
import type {
  AidRequest,
  AssociationSettings,
  OpeningWaiver,
  CashFund,
  CeilingVersion,
  Correction,
  EventChangeRequest,
  EventTermsVersion,
  FundMovement,
  InsurableEvent,
  InsuranceMovement,
  Member,
  PeriodEvent,
  Position,
  PositionAssignment,
  Withdrawal,
} from "../../domain/model";

/** Frontière SQL ↔ domaine (lignes libsql → objets métier). */

const s = (v: unknown): string => String(v);
const ns = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const n = (v: unknown): number => Number(v);
const nn = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export const RowConverter = {
  settings: (r: Row): AssociationSettings => ({
    name: s(r.name),
    shortAmounts: n(r.short_amounts) === 1,
  }),

  waiver: (r: Row): OpeningWaiver => ({
    id: s(r.id),
    memberId: s(r.member_id),
    authorizedById: s(r.authorized_by_id),
    reason: s(r.reason),
    required: n(r.required),
    opened: n(r.opened),
    at: s(r.at),
  }),

  member: (r: Row): Member => ({
    id: s(r.id),
    firstName: s(r.first_name),
    lastName: s(r.last_name),
    // R95 : calculé à la lecture, pour que les membres déjà enregistrés suivent aussi.
    name: displayName(s(r.first_name), s(r.last_name)),
    phone: ns(r.phone),
    email: ns(r.email),
    status: s(r.status) as Member["status"],
    diaspora: n(r.diaspora) === 1,
    joinedMonth: s(r.joined_month),
    createdAt: s(r.created_at),
  }),

  ceiling: (r: Row): CeilingVersion => ({
    id: s(r.id),
    effectiveMonth: s(r.effective_month),
    amount: n(r.amount),
    transport: n(r.transport),
    penalty: n(r.penalty),
    createdAt: s(r.created_at),
  }),

  event: (r: Row): InsurableEvent => ({
    id: s(r.id),
    label: s(r.label),
    amount: n(r.amount),
    delayMonths: n(r.delay_months),
    // Les anciennes bases portent un jour (`YYYY-MM-DD`) : seul le mois compte (R83).
    activeFrom: ns(r.active_from)?.slice(0, 7) ?? null,
    status: s(r.status) as InsurableEvent["status"],
    fixedShare: nn(r.fixed_share),
    transport: nn(r.transport),
    penalty: nn(r.penalty),
    createdAt: s(r.created_at),
  }),

  aid: (r: Row): AidRequest => ({
    id: s(r.id),
    origin: s(r.origin ?? "REQUEST") as AidRequest["origin"],
    eventId: s(r.event_id),
    memberId: s(r.member_id),
    eventDate: s(r.event_date),
    delayMonths: n(r.delay_months),
    transport: nn(r.transport),
    penalty: nn(r.penalty),
    status: s(r.status) as AidRequest["status"],
    balanceAtSubmission: n(r.balance_at_submission),
    validatorId: ns(r.validator_id),
    validatedAt: ns(r.validated_at),
    rejectedById: ns(r.rejected_by_id),
    rejectionReason: ns(r.rejection_reason),
    rejectedAt: ns(r.rejected_at),
    payout:
      r.payout_paid_month === null || r.payout_paid_month === undefined
        ? null
        : {
            sharePerMember: n(r.payout_share),
            activeMembers: n(r.payout_active_members),
            paidAmount: n(r.payout_paid_amount),
            paidMonth: s(r.payout_paid_month),
            endMonth: s(r.payout_end_month),
            paidAt: s(r.payout_paid_at),
            fixedShare: n(r.payout_fixed_share) === 1,
            transport: nn(r.payout_transport) ?? 0,
            penalty: nn(r.payout_penalty) ?? 0,
          },
    attendance: ns(r.attendance_at) === null ? null : { at: s(r.attendance_at), validatorId: s(r.attendance_by_id) },
    createdAt: s(r.created_at),
  }),

  insuranceMovement: (r: Row): InsuranceMovement => ({
    id: s(r.id),
    memberId: s(r.member_id),
    month: s(r.month),
    at: s(r.at),
    type: s(r.type) as InsuranceMovement["type"],
    amount: n(r.amount),
    aidId: ns(r.aid_id),
    fundMovementId: ns(r.fund_movement_id),
    reversesId: ns(r.reverses_id),
    note: ns(r.note),
  }),

  position: (r: Row): Position => ({ id: s(r.id), label: s(r.label), canValidate: n(r.can_validate) === 1, createdAt: s(r.created_at) }),

  assignment: (r: Row): PositionAssignment => ({
    id: s(r.id),
    positionId: s(r.position_id),
    memberId: s(r.member_id),
    startDate: s(r.start_date),
    endDate: ns(r.end_date),
    createdAt: s(r.created_at),
  }),

  eventTerms: (r: Row): EventTermsVersion => ({
    id: s(r.id),
    eventId: s(r.event_id),
    effectiveMonth: s(r.effective_month),
    amount: n(r.amount),
    delayMonths: n(r.delay_months),
    fixedShare: nn(r.fixed_share),
    transport: nn(r.transport),
    penalty: nn(r.penalty),
    changeRequestId: ns(r.change_request_id),
    createdAt: s(r.created_at),
  }),

  changeRequest: (r: Row): EventChangeRequest => ({
    id: s(r.id),
    eventId: s(r.event_id),
    effectiveMonth: s(r.effective_month),
    amount: n(r.amount),
    delayMonths: n(r.delay_months),
    fixedShare: nn(r.fixed_share),
    transport: nn(r.transport),
    penalty: nn(r.penalty),
    reason: ns(r.reason),
    status: s(r.status) as EventChangeRequest["status"],
    createdAt: s(r.created_at),
    validatorId: ns(r.validator_id),
    appliedAt: ns(r.applied_at),
    rejectedById: ns(r.rejected_by_id),
    rejectionReason: ns(r.rejection_reason),
    rejectedAt: ns(r.rejected_at),
  }),

  withdrawal: (r: Row): Withdrawal => ({
    id: s(r.id),
    memberId: s(r.member_id),
    amount: n(r.amount),
    note: ns(r.note),
    status: s(r.status) as Withdrawal["status"],
    createdAt: s(r.created_at),
    validatorId: ns(r.validator_id),
    validatedAt: ns(r.validated_at),
    rejectedById: ns(r.rejected_by_id),
    rejectionReason: ns(r.rejection_reason),
    rejectedAt: ns(r.rejected_at),
    paidAt: ns(r.paid_at),
    paidMonth: ns(r.paid_month),
  }),

  correction: (r: Row): Correction => ({
    id: s(r.id),
    ledger: s(r.ledger) as Correction["ledger"],
    movementId: s(r.movement_id),
    memberId: s(r.member_id),
    month: s(r.month),
    movementType: s(r.movement_type),
    oldAmount: n(r.old_amount),
    newAmount: n(r.new_amount),
    reason: s(r.reason),
    at: s(r.at),
  }),

  fund: (r: Row): CashFund => ({ suggestedMonthly: n(r.suggested_monthly), createdAt: s(r.created_at) }),

  fundMovement: (r: Row): FundMovement => ({
    id: s(r.id),
    memberId: s(r.member_id),
    month: s(r.month),
    at: s(r.at),
    type: s(r.type) as FundMovement["type"],
    amount: n(r.amount),
    reversesId: ns(r.reverses_id),
    note: ns(r.note),
  }),

  period: (r: Row): PeriodEvent => ({
    id: s(r.id),
    month: s(r.month),
    action: s(r.action) as PeriodEvent["action"],
    byId: ns(r.by_id),
    reason: ns(r.reason),
    at: s(r.at),
  }),
};
