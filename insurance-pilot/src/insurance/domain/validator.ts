import { fail } from "./errors";
import { MEMBER_ROLES, type Amount, type MemberRole } from "./model";
import { isIsoDate, isMonth, type Month } from "./month";

/** Validations des entrées. Aucune dépendance : appelé par les workflows. */
export const InsuranceValidator = {
  amount(value: Amount, field: string, { allowZero = false } = {}): void {
    if (!Number.isInteger(value) || value < 0 || (!allowZero && value === 0)) fail("INVALID_AMOUNT", { field });
  },

  month(value: string, field = "month"): void {
    if (!isMonth(value)) fail("INVALID_MONTH", { field });
  },

  notFuture(month: Month, current: Month): void {
    if (month > current) fail("FUTURE_MONTH", { month });
  },

  isoDate(value: string, field: string): void {
    if (!isIsoDate(value)) fail("INVALID_DATE", { field });
  },

  required(value: string | null | undefined, field: string): string {
    const v = (value ?? "").trim();
    if (!v) fail("REQUIRED_FIELD", { field });
    return v;
  },

  role(value: string): MemberRole {
    if (!(MEMBER_ROLES as readonly string[]).includes(value)) fail("INVALID_ROLE", { role: value });
    return value as MemberRole;
  },

  delay(value: number): void {
    if (!Number.isInteger(value) || value < 0) fail("INVALID_DELAY");
  },
};
