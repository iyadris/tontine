"use client";

import { Save, Send } from "lucide-react";
import { useState } from "react";
import type { CeilingVersion } from "@/insurance/domain/model";
import { ceilingVersionAt } from "@/insurance/domain/rules";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { ActionForm, SubmitButton, type FormAction, AmountInput } from "@/ui/client";
import { cn, Field, Input, Select } from "@/ui";
import { amountOr, ExtrasFields, ShareNotice } from "@/ui/extras-fields";
import { termsText } from "./terms-text";

export interface TermsDefaults {
  amount: number;
  delayMonths: number;
  fixedShare: number | null;
  transport: number | null;
  penalty: number | null;
}

const toInt = (v: string) => Number(v.replace(/[\s\u00a0\u202f]/g, "")) || 0;

/** R91 : transport et sanction de l'association pour un mois. */
const associationExtras = (ceilings: CeilingVersion[], month: string) => {
  const v = ceilingVersionAt(ceilings, month);
  return { transport: v?.transport ?? 0, penalty: v?.penalty ?? 0 };
};

/** Aide au bénéficiaire (montant, transport, sanction) ou part fixe, et délai, avec l'aperçu du versement (R7, R8, R90). */
export function TermsFields({ d, prefix, activeMembers, association, defaults }: { d: Dict; prefix: string; activeMembers: number; association: { transport: number; penalty: number }; defaults?: TermsDefaults }) {
  const [useFixed, setUseFixed] = useState(defaults?.fixedShare != null);
  const [amount, setAmount] = useState(defaults?.amount ? String(defaults.amount) : "");
  const [share, setShare] = useState(String(defaults?.fixedShare ?? ""));
  const [extras, setExtras] = useState({ transport: String(defaults?.transport ?? ""), penalty: String(defaults?.penalty ?? "") });
  const n = Math.max(activeMembers, 1);
  const transport = amountOr(extras.transport, association.transport);
  const total = toInt(amount) + transport;
  const preview = useFixed
    ? fmt(d.events.fixedPreview, { s: money(d, toInt(share)), n: activeMembers, t: money(d, toInt(share) * activeMembers) })
    : fmt(d.events.normalPreview, { s: money(d, Math.ceil(total / n)), a: money(d, total), n: activeMembers });

  return (
    <>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">{d.events.kind}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([false, true] as const).map((fixed) => (
            <label key={String(fixed)} className={cn("flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5", useFixed === fixed ? "border-primary bg-primary-soft/50" : "border-line")}>
              <input id={`${prefix}-${fixed ? "useFixed" : "useAid"}`} type="radio" name="useFixed" value={fixed ? "1" : ""} checked={useFixed === fixed} onChange={() => setUseFixed(fixed)} className="mt-1 h-4 w-4 flex-none accent-[var(--p)]" />
              <span>
                <span className="block text-sm font-semibold">{fixed ? d.events.kindFixed : d.events.kindAid}</span>
                <span className="block text-xs text-mute">{fixed ? d.events.kindFixedHint : d.events.kindAidHint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {useFixed ? (
        <Field label={d.events.fixedShare} hint={d.events.fixedShareHint}>
          <AmountInput id={`${prefix}-fixedShare`} name="fixedShare" value={share} onChange={(e) => setShare(e.target.value)} required />
        </Field>
      ) : (
        <>
          <Field label={d.events.amount}>
            <AmountInput id={`${prefix}-amount`} name="amount" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </Field>
          <ExtrasFields d={d} prefix={prefix} planned={association} hint={d.extras.association} value={extras} onChange={setExtras} />
        </>
      )}
      <p className="rounded-xl border border-dashed border-primary/40 px-3 py-2 text-sm font-medium text-primary-strong">
        {!useFixed && transport > 0 && <span className="block font-bold">{fmt(d.extras.breakdown, { a: money(d, toInt(amount)), t: money(d, transport), s: money(d, total) })}</span>}
        {preview}
      </p>
      <ShareNotice d={d} share={useFixed ? toInt(share) : toInt(amount) ? Math.ceil(total / n) : 0} penalty={useFixed ? 0 : amountOr(extras.penalty, association.penalty)} members={activeMembers} />
      <Field label={`${d.events.delay} (${d.common.months})`} hint={d.events.delayHint}>
        <Input id={`${prefix}-delay`} name="delayMonths" type="number" min={0} step={1} defaultValue={defaults?.delayMonths ?? 6} required />
      </Field>
    </>
  );
}

/** Création d'un événement : libellé, conditions d'origine, mois d'activation. */
export function CreateEventForm({ d, action, activeMembers, ceilings, month, successHref }: { d: Dict; action: FormAction; activeMembers: number; ceilings: CeilingVersion[]; month: string; successHref?: string }) {
  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-4">
      <Field label={d.events.label}>
        <Input id="new-label" name="label" placeholder={d.events.labelPlaceholder} required />
      </Field>
      <TermsFields d={d} prefix="new" activeMembers={activeMembers} association={associationExtras(ceilings, month)} />
      <Field label={`${d.events.activeFrom} (${d.common.optional})`}>
        <Input id="new-activeFrom" name="activeFrom" type="month" />
      </Field>
      <SubmitButton>
        <Save className="h-4 w-4" />
        {d.common.add}
      </SubmitButton>
    </ActionForm>
  );
}

/** R35 : libellé et mois d'activation seulement. */
export function EditEventForm({ d, action, id, label, activeFrom, successHref }: { d: Dict; action: FormAction; id: string; label: string; activeFrom: string | null; successHref?: string }) {
  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-4" resetOnSuccess={false}>
      <input type="hidden" name="id" value={id} />
      <Field label={d.events.label}>
        <Input id={`${id}-label`} name="label" defaultValue={label} required />
      </Field>
      <Field label={`${d.events.activeFrom} (${d.common.optional})`}>
        <Input id={`${id}-activeFrom`} name="activeFrom" type="month" defaultValue={activeFrom ?? ""} />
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
}

/** R35 : demande de modification des conditions, à partir d'un mois. */
export function ChangeRequestForm({
  d,
  action,
  events,
  activeMembers,
  ceilings,
  month,
  initialEventId,
  successHref,
}: {
  d: Dict;
  action: FormAction;
  events: ChangeEventOption[];
  activeMembers: number;
  ceilings: CeilingVersion[];
  month: string;
  initialEventId?: string;
  successHref?: string;
}) {
  const [eventId, setEventId] = useState(initialEventId && events.some((e) => e.id === initialEventId) ? initialEventId : "");
  const [effective, setEffective] = useState(month);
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
            {fmt(d.changes.current, { t: termsText(d, event) })}
          </p>
          <Field label={d.changes.effectiveMonth}>
            <Input id="change-month" name="effectiveMonth" type="month" min={month} value={effective} onChange={(e) => setEffective(e.target.value)} required />
          </Field>
          <TermsFields key={event.id} d={d} prefix="change" activeMembers={activeMembers} association={associationExtras(ceilings, effective)} defaults={event} />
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
