"use client";

import { CalendarClock, Plus } from "lucide-react";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Field, Input, Select } from "@/ui";
import { createAid } from "@app/actions";
import { Validated } from "@/ui/validated";

interface EventOption {
  id: string;
  label: string;
  amountLabel: string;
  delayMonths: number;
}

/**
 * Nouvelle demande (R11, R11b) : le délai prévu par l'événement est proposé ;
 * le changer exige une confirmation qui rappelle les deux valeurs.
 */
export function CreateAidForm({
  d,
  events,
  members,
  today,
  successHref,
}: {
  d: Dict;
  events: EventOption[];
  members: { id: string; label: string }[];
  today: string;
  successHref?: string;
}) {
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const event = events.find((e) => e.id === eventId);
  const planned = event?.delayMonths ?? 0;
  const [delay, setDelay] = useState(String(planned));
  const [confirmed, setConfirmed] = useState(false);
  const chosen = Number(delay);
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
            const next = events.find((x) => x.id === e.target.value);
            setEventId(e.target.value);
            setDelay(String(next?.delayMonths ?? 0));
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
        <Input id="eventDate" name="eventDate" type="date" defaultValue={today} required />
      </Field>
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
          <label className="flex min-h-11 items-start gap-2 rounded-lg border border-warn/40 bg-[color-mix(in_srgb,var(--warn)_10%,transparent)] px-3 py-2 text-sm">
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
