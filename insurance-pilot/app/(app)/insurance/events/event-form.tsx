"use client";

import { Save, Send, TrendingUp, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import type { Dict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { ActionForm, SubmitButton, type FormAction, AmountInput } from "@/ui/client";
import { Field, Input, Select } from "@/ui";

export interface TermsDefaults {
  amount: number;
  delayMonths: number;
  fixedShare: number | null;
}

const toInt = (v: string) => Number(v.replace(/[\s\u00a0\u202f]/g, "")) || 0;

/** R68 : ce qu'il faut pour annoncer la nouvelle valeur assurable pendant la saisie. */
export interface Outlook {
  currentMonth: string;
  timeline: { month: string; value: number }[];
  balances: number[];
  activeMembers: number;
}

const valueIn = (o: Outlook, month: string) => {
  const m = month > o.currentMonth ? month : o.currentMonth;
  return (o.timeline.find((p) => p.month === m) ?? o.timeline.at(-1))?.value ?? 0;
};

/** R68 : valeur assurable avant → après, et les membres qui ne seraient plus assurables. */
export function ImpactPreview({ d, outlook, month, delta }: { d: Dict; outlook: Outlook; month: string; delta: number }) {
  const m = month > outlook.currentMonth ? month : outlook.currentMonth;
  const from = valueIn(outlook, m);
  const to = Math.max(0, from + delta);
  const short = outlook.balances.filter((b) => b < to);
  const gap = short.reduce((s, b) => s + (to - b), 0);
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-primary/30 bg-primary-soft/50 px-3 py-2.5 text-sm">
      <div className="flex items-center gap-2 font-semibold text-primary-strong">
        <TrendingUp className="h-4 w-4 flex-none" />
        <span>
          {fmt(d.impact.value, { a: money(d, from), b: money(d, to), m: monthLabel(d, m) })}
        </span>
      </div>
      {short.length > 0 ? (
        <div className="flex items-start gap-2 text-bad">
          <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />
          <span>{fmt(d.impact.out, { n: short.length, g: money(d, gap) })}</span>
        </div>
      ) : (
        <div className="text-mute">{d.impact.allIn}</div>
      )}
    </div>
  );
}

/** Montant ou part fixe, et délai, avec l'aperçu du versement (R7, R8). */
export function TermsFields({ d, prefix, activeMembers, defaults, onShare }: { d: Dict; prefix: string; activeMembers: number; defaults?: TermsDefaults; onShare?: (share: number) => void }) {
  const [useFixed, setUseFixed] = useState(defaults?.fixedShare != null);
  const [amount, setAmount] = useState(defaults?.amount ? String(defaults.amount) : "");
  const [share_, setShare] = useState(String(defaults?.fixedShare ?? ""));
  const n = Math.max(activeMembers, 1);
  // R67 : la part par membre de l'événement, celle qui entre dans le plafond.
  const share = useFixed ? toInt(share_) : Math.ceil(toInt(amount) / n);
  useEffect(() => onShare?.(share), [share, onShare]);
  const preview = useFixed
    ? fmt(d.events.fixedPreview, { s: money(d, toInt(share_)), n: activeMembers, t: money(d, toInt(share_) * activeMembers) })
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
          <AmountInput id={`${prefix}-fixedShare`} name="fixedShare" value={share_} onChange={(e) => setShare(e.target.value)} required />
        </Field>
      ) : (
        <Field label={d.events.amount}>
          <AmountInput id={`${prefix}-amount`} name="amount" value={amount} onChange={(e) => setAmount(e.target.value)} required />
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
export function CreateEventForm({ d, action, activeMembers, back, outlook }: { d: Dict; action: FormAction; activeMembers: number; back: string; outlook: Outlook }) {
  const [share, setShare] = useState(0);
  const [activeFrom, setActiveFrom] = useState("");
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <input type="hidden" name="back" value={back} />
      <Field label={d.events.label}>
        <Input id="new-label" name="label" placeholder={d.events.labelPlaceholder} required />
      </Field>
      <TermsFields d={d} prefix="new" activeMembers={activeMembers} onShare={setShare} />
      <Field label={`${d.events.activeFrom} (${d.common.optional})`}>
        <Input id="new-activeFrom" name="activeFrom" type="date" value={activeFrom} onChange={(e) => setActiveFrom(e.target.value)} />
      </Field>
      <ImpactPreview d={d} outlook={outlook} month={activeFrom.slice(0, 7) || outlook.currentMonth} delta={share} />
      <SubmitButton>
        <Save className="h-4 w-4" />
        {d.common.add}
      </SubmitButton>
    </ActionForm>
  );
}

/** R35 : libellé et date d'activation seulement. */
export function EditEventForm({ d, action, id, label, activeFrom, successHref }: { d: Dict; action: FormAction; id: string; label: string; activeFrom: string | null; successHref?: string }) {
  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-4" resetOnSuccess={false}>
      <input type="hidden" name="id" value={id} />
      <Field label={d.events.label}>
        <Input id={`${id}-label`} name="label" defaultValue={label} required />
      </Field>
      <Field label={`${d.events.activeFrom} (${d.common.optional})`}>
        <Input id={`${id}-activeFrom`} name="activeFrom" type="date" defaultValue={activeFrom ?? ""} />
      </Field>
      <SubmitButton>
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
  /** Compte dans le plafond aujourd'hui. */
  active: boolean;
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
  outlook,
}: {
  d: Dict;
  action: FormAction;
  events: ChangeEventOption[];
  activeMembers: number;
  month: string;
  initialEventId?: string;
  successHref?: string;
  outlook: Outlook;
}) {
  const [eventId, setEventId] = useState(initialEventId && events.some((e) => e.id === initialEventId) ? initialEventId : "");
  const [effective, setEffective] = useState(month);
  const [share, setShare] = useState(0);
  const event = events.find((e) => e.id === eventId);
  const oldShare = event ? (event.fixedShare ?? Math.ceil(event.amount / Math.max(1, activeMembers))) : 0;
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
            <Input id="change-month" name="effectiveMonth" type="month" min={month} value={effective} onChange={(e) => setEffective(e.target.value)} required />
          </Field>
          <TermsFields key={event.id} d={d} prefix="change" activeMembers={activeMembers} defaults={event} onShare={setShare} />
          {event.active && <ImpactPreview d={d} outlook={outlook} month={effective} delta={share - oldShare} />}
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
