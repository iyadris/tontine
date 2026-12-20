import type { Row } from "@libsql/client";
import type {
  AidRequest,
  CashFund,
  CeilingVersion,
  FundMovement,
  InsurableEvent,
  InsuranceMovement,
  Member,
} from "../../domain/model";

/** Frontière SQL ↔ domaine (lignes libsql → objets métier). */

const s = (v: unknown): string => String(v);
const ns = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const n = (v: unknown): number => Number(v);
const nn = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export const RowConverter = {
  member: (r: Row): Member => ({
    id: s(r.id),
    name: s(r.name),
    phone: ns(r.phone),
    status: s(r.status) as Member["status"],
    role: s(r.role ?? "MEMBER") as Member["role"],
    joinedMonth: s(r.joined_month),
    createdAt: s(r.created_at),
  }),

  ceiling: (r: Row): CeilingVersion => ({
    id: s(r.id),
    effectiveMonth: s(r.effective_month),
    amount: n(r.amount),
    createdAt: s(r.created_at),
  }),

  event: (r: Row): InsurableEvent => ({
    id: s(r.id),
    label: s(r.label),
    amount: n(r.amount),
    delayMonths: n(r.delay_months),
    activeFrom: ns(r.active_from),
    status: s(r.status) as InsurableEvent["status"],
    fixedShare: nn(r.fixed_share),
    createdAt: s(r.created_at),
  }),

  aid: (r: Row): AidRequest => ({
    id: s(r.id),
    eventId: s(r.event_id),
    memberId: s(r.member_id),
    eventDate: s(r.event_date),
    delayMonths: n(r.delay_months),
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
          },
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
    note: ns(r.note),
  }),

  fund: (r: Row): CashFund => ({ suggestedMonthly: n(r.suggested_monthly), createdAt: s(r.created_at) }),

  fundMovement: (r: Row): FundMovement => ({
    id: s(r.id),
    memberId: s(r.member_id),
    month: s(r.month),
    at: s(r.at),
    type: s(r.type) as FundMovement["type"],
    amount: n(r.amount),
    note: ns(r.note),
  }),
};
