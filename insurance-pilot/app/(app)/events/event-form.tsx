"use client";

import { Lock, Save } from "lucide-react";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { ActionForm, SubmitButton, type FormAction } from "@/ui/client";
import { Field, Input } from "@/ui";

export interface EventDefaults {
  id?: string;
  label: string;
  amount: number;
  delayMonths: number;
  activeFrom: string | null;
  fixedShare: number | null;
}

const toInt = (v: string) => Number(v.replace(/[\s\u00a0\u202f]/g, "")) || 0;

/** Formulaire d'événement assurable avec aperçu du versement (R8) et verrou (R10). */
export function EventForm({
  d,
  action,
  activeMembers,
  defaults,
  locked = false,
  submitLabel,
}: {
  d: Dict;
  action: FormAction;
  activeMembers: number;
  defaults?: EventDefaults;
  locked?: boolean;
  submitLabel: string;
}) {
  const [useFixed, setUseFixed] = useState(defaults?.fixedShare != null);
  const [amount, setAmount] = useState(String(defaults?.amount || ""));
  const [share, setShare] = useState(String(defaults?.fixedShare ?? ""));
  const prefix = defaults?.id ?? "new";
  const n = Math.max(activeMembers, 1);
  const preview = useFixed
    ? fmt(d.events.fixedPreview, { s: money(d, toInt(share)), n: activeMembers, t: money(d, toInt(share) * activeMembers) })
    : fmt(d.events.normalPreview, { s: money(d, Math.ceil(toInt(amount) / n)), a: money(d, toInt(amount)), n: activeMembers });

  return (
    <ActionForm action={action} className="flex flex-col gap-4" resetOnSuccess={!defaults}>
      {defaults?.id && <input type="hidden" name="id" value={defaults.id} />}
      <Field label={d.events.label}>
        <Input id={`${prefix}-label`} name="label" defaultValue={defaults?.label} placeholder={d.events.labelPlaceholder} required />
      </Field>
      {locked && (
        <p className="flex items-start gap-2 rounded-xl bg-primary-soft px-3 py-2 text-sm text-primary-strong">
          <Lock className="mt-0.5 h-4 w-4 flex-none" />
          {d.events.lockedHint}
        </p>
      )}
      <fieldset disabled={locked} className="flex flex-col gap-4 disabled:opacity-60">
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
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${d.events.delay} (${d.common.months})`} hint={d.events.delayHint}>
            <Input id={`${prefix}-delay`} name="delayMonths" type="number" min={0} step={1} defaultValue={defaults?.delayMonths ?? 6} required />
          </Field>
          <Field label={`${d.events.activeFrom} (${d.common.optional})`}>
            <Input id={`${prefix}-activeFrom`} name="activeFrom" type="date" defaultValue={defaults?.activeFrom ?? ""} />
          </Field>
        </div>
      </fieldset>
      {locked && (
        <>
          {/* Champs verrouillés : on renvoie les valeurs actuelles pour ne modifier que le libellé. */}
          {useFixed && <input type="hidden" name="useFixed" value="on" />}
          <input type="hidden" name="amount" value={defaults?.amount ?? 0} />
          <input type="hidden" name="fixedShare" value={defaults?.fixedShare ?? ""} />
          <input type="hidden" name="delayMonths" value={defaults?.delayMonths ?? 0} />
          <input type="hidden" name="activeFrom" value={defaults?.activeFrom ?? ""} />
        </>
      )}
      <SubmitButton>
        <Save className="h-4 w-4" />
        {submitLabel}
      </SubmitButton>
    </ActionForm>
  );
}
