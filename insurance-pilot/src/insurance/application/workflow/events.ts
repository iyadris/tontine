import { fail } from "../../domain/errors";
import type { InsurableEvent } from "../../domain/model";
import { fixedSharePayout, isEventLocked, isEventUsableOn } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { EventInput, InsurableEventApi } from "../api";
import type { Repositories } from "../spi";
import { activeMembers, currentMonth, mustGet, nowIso, today, type WorkflowContext } from "./context";

function validate(input: EventInput): EventInput {
  const label = InsuranceValidator.required(input.label, "label");
  // En mode part fixe, le montant versé se calcule à l'encaissement (R8) : seule la part est exigée.
  if (input.fixedShare !== null) InsuranceValidator.amount(input.fixedShare, "fixedShare");
  InsuranceValidator.amount(input.amount, "amount", { allowZero: input.fixedShare !== null });
  InsuranceValidator.delay(input.delayMonths);
  if (input.activeFrom) InsuranceValidator.isoDate(input.activeFrom, "activeFrom");
  return { ...input, label, activeFrom: input.activeFrom || null };
}

async function assertLabelFree(r: Repositories, label: string, selfId?: string) {
  const other = await r.events.findByLabel(label);
  if (other && other.id !== selfId) fail("EVENT_LABEL_TAKEN", { label });
}

export function insurableEventWorkflow(ctx: WorkflowContext): InsurableEventApi {
  return {
    list: () =>
      ctx.uow.read(async (r) => {
        const [events, aids, active] = await Promise.all([r.events.list(), r.aids.list(), activeMembers(r)]);
        const month = currentMonth(ctx);
        return events
          .sort((a, b) => a.label.localeCompare(b.label))
          .map((e) => ({
            ...e,
            locked: isEventLocked(e, aids, month),
            usableToday: isEventUsableOn(e, today(ctx)),
            fixedPayoutPreview: e.fixedShare !== null ? fixedSharePayout(e.fixedShare, active.length) : null,
          }));
      }),

    create: (raw) =>
      ctx.uow.write(async (r) => {
        const input = validate(raw);
        await assertLabelFree(r, input.label);
        const event: InsurableEvent = { id: ctx.ids.next(), ...input, status: "ACTIVE", createdAt: nowIso(ctx) };
        await r.events.save(event);
        return event;
      }),

    // R10 : verrouillé → seul le libellé reste modifiable.
    update: (id, raw) =>
      ctx.uow.write(async (r) => {
        const input = validate(raw);
        const event = await mustGet(r.events.get(id), "event", id);
        await assertLabelFree(r, input.label, id);
        const locked = isEventLocked(event, await r.aids.list(), currentMonth(ctx));
        const financialChange =
          input.amount !== event.amount ||
          input.delayMonths !== event.delayMonths ||
          input.fixedShare !== event.fixedShare ||
          input.activeFrom !== event.activeFrom;
        if (locked && financialChange) fail("EVENT_LOCKED", { label: event.label });
        const updated = { ...event, ...input };
        await r.events.save(updated);
        return updated;
      }),

    setStatus: (id, status) =>
      ctx.uow.write(async (r) => {
        const event = await mustGet(r.events.get(id), "event", id);
        const updated = { ...event, status };
        await r.events.save(updated);
        return updated;
      }),
  };
}
