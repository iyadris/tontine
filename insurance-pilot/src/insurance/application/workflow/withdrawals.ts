import { fail } from "../../domain/errors";
import type { Withdrawal } from "../../domain/model";
import { ceilingAt, excessOf, insuranceBalance } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { WithdrawalApi } from "../api";
import type { Repositories } from "../spi";
import { ceilingSource, activeMember, assertValidator, currentMonth, mustGet, nowIso, today, type WorkflowContext } from "./context";
import { loadWithdrawalViews } from "./views";

export function withdrawalWorkflow(ctx: WorkflowContext): WithdrawalApi {
  /**
   * R32, R33 : le montant tient dans l'excédent du moment, moins les autres retraits
   * en cours du même membre. Un retrait ne fait jamais passer le solde sous le plafond.
   */
  const assertWithinExcess = async (r: Repositories, memberId: string, amount: number, selfId?: string) => {
    const [ins, ceilings, all] = await Promise.all([r.insuranceMovements.list({ memberId }), ceilingSource(r), r.withdrawals.list()]);
    const reserved = all
      .filter((w) => w.memberId === memberId && w.id !== selfId && (w.status === "PENDING" || w.status === "VALIDATED"))
      .reduce((s, w) => s + w.amount, 0);
    const excess = Math.max(0, excessOf(insuranceBalance(ins), ceilingAt(ceilings, currentMonth(ctx))) - reserved);
    if (amount > excess) fail("WITHDRAWAL_EXCEEDS_EXCESS", { excess });
  };

  const openOne = async (r: Repositories, id: string) => {
    const w = await mustGet(r.withdrawals.get(id), "withdrawal", id);
    if (w.status === "PAID" || w.status === "REJECTED") fail("REQUEST_CLOSED");
    return w;
  };

  return {
    list: () => ctx.uow.read((r) => loadWithdrawalViews(r, currentMonth(ctx), today(ctx))),

    create: ({ memberId, amount, note }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.amount(amount, "amount");
        await activeMember(r, memberId);
        await assertWithinExcess(r, memberId, amount);
        const withdrawal: Withdrawal = {
          id: ctx.ids.next(),
          memberId,
          amount,
          note: note?.trim() || null,
          status: "PENDING",
          createdAt: nowIso(ctx),
          validatorId: null,
          validatedAt: null,
          rejectedById: null,
          rejectionReason: null,
          rejectedAt: null,
          paidAt: null,
          paidMonth: null,
        };
        await r.withdrawals.save(withdrawal);
        return withdrawal;
      }),

    validate: (id, validatorId) =>
      ctx.uow.write(async (r) => {
        const w = await openOne(r, id);
        if (w.status !== "PENDING") fail("REQUEST_CLOSED");
        await assertValidator(ctx, r, validatorId, w.memberId);
        await assertWithinExcess(r, w.memberId, w.amount, w.id);
        const updated: Withdrawal = { ...w, status: "VALIDATED", validatorId, validatedAt: nowIso(ctx) };
        await r.withdrawals.save(updated);
        return updated;
      }),

    reject: (id, { rejectedById, reason }) =>
      ctx.uow.write(async (r) => {
        const w = await openOne(r, id);
        await assertValidator(ctx, r, rejectedById);
        const updated: Withdrawal = {
          ...w,
          status: "REJECTED",
          rejectedById,
          rejectionReason: InsuranceValidator.required(reason, "reason"),
          rejectedAt: nowIso(ctx),
        };
        await r.withdrawals.save(updated);
        return updated;
      }),

    // R33 : décaissement = mouvement WITHDRAWAL sur le compte assurance.
    pay: (id) =>
      ctx.uow.write(async (r) => {
        const w = await openOne(r, id);
        if (w.status !== "VALIDATED") fail("REQUEST_NOT_VALIDATED");
        await assertWithinExcess(r, w.memberId, w.amount, w.id);
        const at = nowIso(ctx);
        const month = currentMonth(ctx);
        await r.insuranceMovements.add([
          { id: ctx.ids.next(), memberId: w.memberId, month, at, type: "WITHDRAWAL", amount: w.amount, aidId: null, fundMovementId: null, reversesId: null, note: w.note },
        ]);
        const updated: Withdrawal = { ...w, status: "PAID", paidAt: at, paidMonth: month };
        await r.withdrawals.save(updated);
        return updated;
      }),
  };
}
