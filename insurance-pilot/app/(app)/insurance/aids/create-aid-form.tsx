"use client";

import { CalendarClock, Plus } from "lucide-react";
import { useState } from "react";
import type { CeilingVersion, EventTerms } from "@/insurance/domain/model";
import { extrasFor } from "@/insurance/domain/rules";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Field, Input, Select } from "@/ui";
import { createAid } from "@app/actions";
import { amountOr, ExtrasFields, ShareNotice } from "@/ui/extras-fields";
import { Validated } from "@/ui/validated";

interface EventOption {
  id: string;
  label: string;
  amountLabel: string;
  /** Conditions d'origine (mois null) puis versions datées (R38). */
  history: (EventTerms & { effectiveMonth: string | null })[];
}

/** Les conditions en vigueur au mois de l'événement. */
const termsOn = (e: EventOption | undefined, month: string) =>
  e?.history.filter((h) => h.effectiveMonth === null || h.effectiveMonth <= month).sort((a, b) => (a.effectiveMonth ?? "").localeCompare(b.effectiveMonth ?? "")).at(-1);

/**
 * Nouvelle demande (R11, R11b) : le délai prévu par l'événement est proposé ;
 * le changer exige une confirmation qui rappelle les deux valeurs.
 */
export function CreateAidForm({
  d,
  events,
  members,
  ceilings,
  today,
  successHref,
}: {
  d: Dict;
  events: EventOption[];
  members: { id: string; label: string }[];
  ceilings: CeilingVersion[];
  today: string;
  successHref?: string;
}) {
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const event = events.find((e) => e.id === eventId);
  const [date, setDate] = useState(today);
  const month = date.slice(0, 7);
  const terms = termsOn(event, month);
  const planned = terms?.delayMonths ?? 0;
  // Null : pas touché, donc le délai prévu, même si la date change.
  const [ownDelay, setDelay] = useState<string | null>(null);
  const delay = ownDelay ?? String(planned);
  const [extras, setExtras] = useState({ transport: "", penalty: "" });
  const [confirmed, setConfirmed] = useState(false);
  const chosen = Number(delay);
  const plannedExtras = terms ? extrasFor(terms, ceilings, month) : { transport: 0, penalty: 0 };
  const transport = amountOr(extras.transport, plannedExtras.transport);
  const changed = delay !== "" && Number.isInteger(chosen) && chosen !== planned;

  return (
    <ActionForm action={createAid} successHref={successHref} className="flex flex-col gap-4">
      <Field label={d.aids.event}>
        <Select
          id="eventId"
          name="eventId"
          required
          value={eventId}
          onChange={(e) => {
            setEventId(e.target.value);
            setDelay(null);
            setExtras({ transport: "", penalty: "" });
            setConfirmed(false);
          }}
        >
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label} · {e.amountLabel}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={d.aids.beneficiary}>
        <Select id="memberId" name="memberId" required>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={d.aids.eventDate}>
        <Input id="eventDate" name="eventDate" type="date" value={date} onChange={(e) => (setDate(e.target.value), setConfirmed(false))} required />
      </Field>
      {terms?.fixedShare === null && (
        <>
          <ExtrasFields d={d} prefix="aid" planned={plannedExtras} hint={d.extras.planned} value={extras} onChange={setExtras} />
          <p className="tabular rounded-xl border border-dashed border-primary/40 px-3 py-2 text-sm font-medium text-primary-strong">
            <span className="block font-bold">{fmt(d.extras.breakdown, { a: money(d, terms.amount), t: money(d, transport), s: money(d, terms.amount + transport) })}</span>
            {fmt(d.events.normalPreview, { s: money(d, Math.ceil((terms.amount + transport) / Math.max(members.length, 1))), a: money(d, terms.amount + transport), n: members.length })}
          </p>
        </>
      )}
      {terms && <ShareNotice d={d} share={terms.fixedShare ?? Math.ceil((terms.amount + transport) / Math.max(members.length, 1))} penalty={terms.fixedShare === null ? amountOr(extras.penalty, plannedExtras.penalty) : 0} members={members.length} />}
      <Field label={`${d.events.delay} (${d.common.months})`}>
        <Input
          id="delayMonths"
          name="delayMonths"
          type="number"
          min={0}
          step={1}
          required
          value={delay}
          onChange={(e) => {
            setDelay(e.target.value);
            setConfirmed(false);
          }}
        />
        <span className="flex items-center gap-1 text-xs text-mute">
          <CalendarClock className="h-3.5 w-3.5" />
          {fmt(d.aids.plannedDelay, { n: planned })}
        </span>
      </Field>
      {changed && (
        <Validated>
          <label className="flex min-h-11 items-start gap-2 rounded-lg bg-tip px-3 py-2 text-sm">
            <input
              id="delayChangeConfirmed"
              type="checkbox"
              name="delayChangeConfirmed"
              value="1"
              required
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 flex-none accent-[var(--warn)]"
            />
            <span>{fmt(d.aids.confirmDelay, { chosen, planned })}</span>
          </label>
        </Validated>
      )}
      <SubmitButton className={changed && !confirmed ? "pointer-events-none opacity-50" : ""}>
        <Plus className="h-4 w-4" />
        {d.aids.submit}
      </SubmitButton>
    </ActionForm>
  );
}
