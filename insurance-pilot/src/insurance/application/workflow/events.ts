import { DEFAULT_EVENTS } from "../../domain/default-events";
import { fail } from "../../domain/errors";
import type { EventChangeRequest, EventTerms, EventTermsVersion, InsurableEvent } from "../../domain/model";
import { extrasFor, fixedSharePayout, isEventUsableOn, sameTerms, termsAt, termsOf } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { ChangeRequestView, EventChangeApi, EventInput, InsurableEventApi } from "../api";
import type { Repositories } from "../spi";
import { activeMembers, assertValidator, currentMonth, mustGet, nowIso, today, type WorkflowContext } from "./context";

async function assertLabelFree(r: Repositories, label: string, selfId?: string) {
  const other = await r.events.findByLabel(label);
  if (other && other.id !== selfId) fail("EVENT_LABEL_TAKEN", { label });
}

export function insurableEventWorkflow(ctx: WorkflowContext): InsurableEventApi {
  return {
    list: () =>
      ctx.uow.read(async (r) => {
        const [events, versions, requests, active, ceilings] = await Promise.all([r.events.list(), r.eventTerms.list(), r.changeRequests.list(), activeMembers(r), r.ceilings.list()]);
        const month = currentMonth(ctx);
        return events
          .sort((a, b) => a.label.localeCompare(b.label))
          .map((e) => {
            const current = termsAt(e, versions, month);
            const extras = extrasFor(current, ceilings, month);
            const own = versions.filter((v) => v.eventId === e.id).sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth));
            return {
              ...e,
              ...current,
              usableToday: isEventUsableOn(e, today(ctx)),
              fixedPayoutPreview: current.fixedShare !== null ? fixedSharePayout(current.fixedShare, active.length) : null,
              transportDue: extras.transport,
              penaltyDue: extras.penalty,
              upcoming: own.filter((v) => v.effectiveMonth > month).map((v) => ({ ...termsOf(v), effectiveMonth: v.effectiveMonth })),
              history: [{ ...termsOf(e), effectiveMonth: null }, ...own.map((v) => ({ ...termsOf(v), effectiveMonth: v.effectiveMonth }))],
              pendingChangeId: requests.find((q) => q.eventId === e.id && q.status === "PENDING")?.id ?? null,
            };
          });
      }),

    // R94
    installDefaults: async () => {
      if ((await ctx.uow.read((r) => r.events.list())).length > 0) return;
      await ctx.uow.write(async (r) => {
        if ((await r.events.list()).length > 0) return;
        for (const e of DEFAULT_EVENTS)
          await r.events.save({ id: ctx.ids.next(), ...e, amount: 0, transport: null, penalty: null, activeFrom: null, status: "ACTIVE", createdAt: nowIso(ctx) });
      });
    },

    create: (raw: EventInput) =>
      ctx.uow.write(async (r) => {
        const label = InsuranceValidator.required(raw.label, "label");
        const terms = InsuranceValidator.terms(raw);
        if (raw.activeFrom) InsuranceValidator.month(raw.activeFrom, "activeFrom");
        await assertLabelFree(r, label);
        const event: InsurableEvent = { id: ctx.ids.next(), label, ...terms, activeFrom: raw.activeFrom || null, status: "ACTIVE", createdAt: nowIso(ctx) };
        await r.events.save(event);
        return event;
      }),

    // R35 : le reste passe par une demande de modification.
    update: (id, { label, activeFrom }) =>
      ctx.uow.write(async (r) => {
        const event = await mustGet(r.events.get(id), "event", id);
        const clean = InsuranceValidator.required(label, "label");
        if (activeFrom) InsuranceValidator.month(activeFrom, "activeFrom");
        await assertLabelFree(r, clean, id);
        const updated = { ...event, label: clean, activeFrom: activeFrom || null };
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

/** R36 : ce qui empêche d'appliquer la demande aujourd'hui (hors demande déjà en attente, vérifiée à la création). */
function blockedBy(ctx: WorkflowContext, q: EventChangeRequest, before: EventTerms): ChangeRequestView["blockedBy"] {
  if (q.effectiveMonth < currentMonth(ctx)) return "CHANGE_BACKDATED";
  if (sameTerms(before, q)) return "CHANGE_UNCHANGED";
  return null;
}

async function context(r: Repositories, eventId: string) {
  const event = await mustGet(r.events.get(eventId), "event", eventId);
  const versions = (await r.eventTerms.list()).filter((v) => v.eventId === eventId);
  return { event, versions };
}

export function eventChangeWorkflow(ctx: WorkflowContext): EventChangeApi {
  const open = (q: EventChangeRequest) => {
    if (q.status !== "PENDING") fail("REQUEST_CLOSED");
  };

  return {
    list: () =>
      ctx.uow.read(async (r) => {
        const [requests, events, versions, members] = await Promise.all([r.changeRequests.list(), r.events.list(), r.eventTerms.list(), r.members.list()]);
        const eventById = new Map(events.map((e) => [e.id, e]));
        const name = new Map(members.map((m) => [m.id, m.name]));
        return requests
          .map((q) => {
            const event = eventById.get(q.eventId)!;
            // Avant : ce qui serait en vigueur au mois d'effet sans cette demande.
            const before = termsAt(event, versions.filter((v) => v.changeRequestId !== q.id), q.effectiveMonth);
            return {
              ...q,
              eventLabel: event.label,
              before,
              blockedBy: q.status === "PENDING" ? blockedBy(ctx, q, before) : null,
              validatorName: q.validatorId ? name.get(q.validatorId) ?? "?" : null,
              rejectedByName: q.rejectedById ? name.get(q.rejectedById) ?? "?" : null,
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }),

    // R35, R36
    create: (input) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.month(input.effectiveMonth, "effectiveMonth");
        const terms = InsuranceValidator.terms(input);
        const { event, versions } = await context(r, input.eventId);
        if ((await r.changeRequests.list()).some((q) => q.eventId === event.id && q.status === "PENDING"))
          fail("CHANGE_ALREADY_PENDING", { label: event.label });
        const request: EventChangeRequest = {
          id: ctx.ids.next(),
          eventId: event.id,
          effectiveMonth: input.effectiveMonth,
          ...terms,
          reason: input.reason?.trim() || null,
          status: "PENDING",
          createdAt: nowIso(ctx),
          validatorId: null,
          appliedAt: null,
          rejectedById: null,
          rejectionReason: null,
          rejectedAt: null,
        };
        const blocked = blockedBy(ctx, request, termsAt(event, versions, input.effectiveMonth));
        if (blocked) fail(blocked, { month: input.effectiveMonth });
        await r.changeRequests.save(request);
        return request;
      }),

    // R37 : une nouvelle version des conditions, à partir du mois d'effet.
    apply: (id, validatorId) =>
      ctx.uow.write(async (r) => {
        const q = await mustGet(r.changeRequests.get(id), "change", id);
        open(q);
        await assertValidator(ctx, r, validatorId);
        const { event, versions } = await context(r, q.eventId);
        const blocked = blockedBy(ctx, q, termsAt(event, versions, q.effectiveMonth));
        if (blocked) fail(blocked, { month: q.effectiveMonth });
        const at = nowIso(ctx);
        const version: EventTermsVersion = {
          id: versions.find((v) => v.effectiveMonth === q.effectiveMonth)?.id ?? ctx.ids.next(),
          eventId: q.eventId,
          effectiveMonth: q.effectiveMonth,
          ...termsOf(q),
          changeRequestId: q.id,
          createdAt: at,
        };
        await r.eventTerms.save(version);
        const updated: EventChangeRequest = { ...q, status: "APPLIED", validatorId, appliedAt: at };
        await r.changeRequests.save(updated);
        return updated;
      }),

    reject: (id, { rejectedById, reason }) =>
      ctx.uow.write(async (r) => {
        const q = await mustGet(r.changeRequests.get(id), "change", id);
        open(q);
        await assertValidator(ctx, r, rejectedById);
        const updated: EventChangeRequest = {
          ...q,
          status: "REJECTED",
          rejectedById,
          rejectionReason: InsuranceValidator.required(reason, "reason"),
          rejectedAt: nowIso(ctx),
        };
        await r.changeRequests.save(updated);
        return updated;
      }),
  };
}
