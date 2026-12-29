import { fail } from "./errors";
import type { Amount, EventTerms } from "./model";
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

  delay(value: number): void {
    if (!Number.isInteger(value) || value < 0) fail("INVALID_DELAY");
  },

  /** R7, R8 : en part fixe, le montant versé se calcule à l'encaissement ; seule la part est exigée. */
  terms(t: Omit<EventTerms, "transport" | "penalty"> & Partial<Pick<EventTerms, "transport" | "penalty">>): EventTerms {
    if (t.fixedShare !== null) InsuranceValidator.amount(t.fixedShare, "fixedShare");
    InsuranceValidator.amount(t.amount, "amount", { allowZero: t.fixedShare !== null });
    InsuranceValidator.delay(t.delayMonths);
    const fixed = t.fixedShare !== null;
    return { amount: fixed ? 0 : t.amount, delayMonths: t.delayMonths, fixedShare: t.fixedShare, ...InsuranceValidator.extras(t, fixed) };
  },

  /** R90, R91 : transport et sanction, facultatifs ; sans objet en part fixe. */
  extras(t: { transport?: Amount | null; penalty?: Amount | null }, fixed: boolean): { transport: Amount | null; penalty: Amount | null } {
    if (fixed) return { transport: null, penalty: null };
    const transport = t.transport ?? null;
    const penalty = t.penalty ?? null;
    if (transport !== null) InsuranceValidator.amount(transport, "transport", { allowZero: true });
    if (penalty !== null) InsuranceValidator.amount(penalty, "penalty", { allowZero: true });
    return { transport, penalty };
  },

  /** Période d'affectation : fin incluse, jamais avant le début. */
  period(startDate: string, endDate: string | null): void {
    InsuranceValidator.isoDate(startDate, "startDate");
    if (endDate !== null) {
      InsuranceValidator.isoDate(endDate, "endDate");
      if (endDate < startDate) fail("INVALID_PERIOD");
    }
  },
};
