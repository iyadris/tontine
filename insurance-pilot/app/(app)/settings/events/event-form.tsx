"use client";

import { Save, Send } from "lucide-react";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { ActionForm, SubmitButton, type FormAction } from "@/ui/client";
import { Field, Input, Select } from "@/ui";

export interface TermsDefaults {
  amount: number;
  delayMonths: number;
  fixedShare: number | null;
}

const toInt = (v: string) => Number(v.replace(/[\s\u00a0\u202f]/g, "")) || 0;

/** Montant ou part fixe, et délai, avec l'aperçu du versement (R7, R8). */
export function TermsFields({ d, prefix, activeMembers, defaults }: { d: Dict; prefix: string; activeMembers: number; defaults?: TermsDefaults }) {
  const [useFixed, setUseFixed] = useState(defaults?.fixedShare != null);
  const [amount, setAmount] = useState(defaults?.amount ? String(defaults.amount) : "");
  const [share, setShare] = useState(String(defaults?.fixedShare ?? ""));
  const n = Math.max(activeMembers, 1);
  const preview = useFixed
    ? fmt(d.events.fixedPreview, { s: money(d, toInt(share)), n: activeMembers, t: money(d, toInt(share) * activeMembers) })
    : fmt(d.events.normalPreview, { s: money(d, Math.ceil(toInt(amount) / n)), a: money(d, toInt(amount)), n: activeMembers });

  return (
    <>
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
        <input
          id={`${prefix}-useFixed`}
          type="checkbox"
          name="useFixed"
          checked={useFixed}
          onChange={(e) => setUseFixed(e.target.checked)}
          className="h-5 w-5 accent-[var(--p)]"
        />
        {d.events.fixedShareToggle}
      </label>
      {useFixed ? (
        <Field label={d.events.fixedShare} hint={d.events.fixedShareHint}>
          <Input id={`${prefix}-fixedShare`} name="fixedShare" inputMode="numeric" value={share} onChange={(e) => setShare(e.target.value)} required />
        </Field>
      ) : (
        <Field label={d.events.amount}>
          <Input id={`${prefix}-amount`} name="amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
      )}
      <p className="rounded-xl border border-dashed border-primary/40 px-3 py-2 text-sm font-medium text-primary-strong">{preview}</p>
      <Field label={`${d.events.delay} (${d.common.months})`} hint={d.events.delayHint}>
        <Input id={`${prefix}-delay`} name="delayMonths" type="number" min={0} step={1} defaultValue={defaults?.delayMonths ?? 6} required />
      </Field>
    </>
  );
}

/** Création d'un événement : libellé, conditions d'origine, date d'activation. */
export function CreateEventForm({ d, action, activeMembers, successHref }: { d: Dict; action: FormAction; activeMembers: number; successHref?: string }) {
  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-4">
      <Field label={d.events.label}>
        <Input id="new-label" name="label" placeholder={d.events.labelPlaceholder} required />
      </Field>
      <TermsFields d={d} prefix="new" activeMembers={activeMembers} />
      <Field label={`${d.events.activeFrom} (${d.common.optional})`}>
        <Input id="new-activeFrom" name="activeFrom" type="date" />
      </Field>
      <SubmitButton>
        <Save className="h-4 w-4" />
        {d.common.add}
      </SubmitButton>
    </ActionForm>
  );
}

/** R35 : libellé et date d'activation seulement. */
export function EditEventForm({ d, action, id, label, activeFrom }: { d: Dict; action: FormAction; id: string; label: string; activeFrom: string | null }) {
  return (
    <ActionForm action={action} className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end" resetOnSuccess={false}>
      <input type="hidden" name="id" value={id} />
      <Field label={d.events.label}>
        <Input id={`${id}-label`} name="label" defaultValue={label} required />
      </Field>
      <Field label={`${d.events.activeFrom} (${d.common.optional})`}>
        <Input id={`${id}-activeFrom`} name="activeFrom" type="date" defaultValue={activeFrom ?? ""} />
      </Field>
      <SubmitButton variant="ghost" className="border border-line">
        <Save className="h-4 w-4" />
        {d.common.save}
      </SubmitButton>
    </ActionForm>
  );
}

export interface ChangeEventOption extends TermsDefaults {
  id: string;
  label: string;
  pending: boolean;
}

/** R35 : demande de modification des conditions, à partir d'un mois. */
export function ChangeRequestForm({
  d,
  action,
  events,
  activeMembers,
  month,
  initialEventId,
  successHref,
}: {
  d: Dict;
  action: FormAction;
  events: ChangeEventOption[];
  activeMembers: number;
  month: string;
  initialEventId?: string;
  successHref?: string;
}) {
  const [eventId, setEventId] = useState(initialEventId && events.some((e) => e.id === initialEventId) ? initialEventId : "");
  const event = events.find((e) => e.id === eventId);
  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-4">
      <Field label={d.changes.event}>
        <Select id="change-event" name="eventId" required value={eventId} onChange={(e) => setEventId(e.target.value)}>
          <option value="" disabled>
            {d.changes.chooseEvent}
          </option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
              {e.pending ? ` · ${d.events.pendingChange}` : ""}
            </option>
          ))}
        </Select>
      </Field>
      {event && (
        <>
          <p className="rounded-xl bg-primary-soft px-3 py-2 text-sm text-primary-strong">
            {fmt(d.changes.current, {
              t:
                event.fixedShare !== null
                  ? fmt(d.changes.fixedLine, { s: money(d, event.fixedShare), n: event.delayMonths })
                  : fmt(d.changes.termsLine, { a: money(d, event.amount), n: event.delayMonths }),
            })}
          </p>
          <Field label={d.changes.effectiveMonth}>
            <Input id="change-month" name="effectiveMonth" type="month" min={month} defaultValue={month} required />
          </Field>
          <TermsFields key={event.id} d={d} prefix="change" activeMembers={activeMembers} defaults={event} />
          <Field label={`${d.changes.reason} (${d.common.optional})`}>
            <Input id="change-reason" name="reason" />
          </Field>
          <SubmitButton>
            <Send className="h-4 w-4" />
            {d.events.requestChange}
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
