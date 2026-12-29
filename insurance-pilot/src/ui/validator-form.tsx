"use client";

import { Check, ShieldCheck, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Dict } from "@/i18n";
import { ActionForm, SubmitButton, type FormAction } from "./client";
import { Input, Select } from "./index";
import type { Validator } from "./validators";
import { Guide } from "./guide";
import { withParams } from "./return-to";
import { Validated } from "./validated";

/**
 * Validation par un membre autorisé (R26) : on choisit le valideur, puis on confirme
 * explicitement en voyant son nom. Sert aux aides, aux retraits et aux modifications.
 */
export function ValidatorForm({
  d,
  action,
  id,
  validators,
  confirmPrefix,
  submitLabel,
  icon = <Check className="h-4 w-4" />,
  successHref,
  children,
}: {
  d: Dict;
  action: FormAction;
  id: string;
  validators: Validator[];
  confirmPrefix: string;
  submitLabel: string;
  icon?: ReactNode;
  /** Après succès, on quitte le formulaire (ex. fermer le panneau). */
  successHref?: string;
  /** Champs en plus, avant le choix du valideur (ex. un motif). */
  children?: ReactNode;
}) {
  const [validatorId, setValidatorId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const chosen = validators.find((v) => v.id === validatorId);
  const path = usePathname();
  const query = useSearchParams().toString();

  // R73 : sans valideur, on dit où en nommer un, au moment où on en a besoin, et on revient ici (R79).
  if (validators.length === 0) return <Guide d={d} tips={[{ tone: "info", text: d.guide.noValidator, href: withParams("/members/positions", { from: query ? `${path}?${query}` : path }), cta: d.guide.validatorCta }]} />;

  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      {children}
      <Validated>
        <Select
          id={`validator-${id}`}
          name="validatorId"
          aria-label={d.aids.chooseValidator}
          required
          value={validatorId}
          onChange={(e) => {
            setValidatorId(e.target.value);
            setConfirmed(false);
          }}
        >
          <option value="" disabled>
            {d.aids.chooseValidator}
          </option>
          {validators.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} · {v.positions}
            </option>
          ))}
        </Select>
      </Validated>
      <span className="flex items-center gap-1 text-xs text-mute">
        <ShieldCheck className="h-3.5 w-3.5" />
        {d.aids.validatorHint}
      </span>
      <Validated>
        <label className={`flex min-h-11 items-start gap-2 rounded-lg border px-3 py-2 text-sm ${chosen ? "border-primary/40 bg-primary-soft/50" : "border-line text-mute"}`}>
          <input
            id={`confirm-${id}`}
            type="checkbox"
            name="confirm"
            value="1"
            required
            disabled={!chosen}
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 flex-none accent-[var(--p)]"
          />
          {chosen ? (
            <span>
              {confirmPrefix}
              <strong>{chosen.name}</strong>
            </span>
          ) : (
            d.aids.confirmPick
          )}
        </label>
      </Validated>
      <SubmitButton variant="soft" className={confirmed ? "" : "pointer-events-none opacity-50"}>
        {icon}
        {submitLabel}
      </SubmitButton>
    </ActionForm>
  );
}

/** Rejet avec motif, par un membre autorisé à valider (R26). */
export function RejectForm({ d, action, id, validators, successHref }: { d: Dict; action: FormAction; id: string; validators: Validator[]; successHref?: string }) {
  // Sans valideur, personne ne peut rejeter non plus : le conseil au-dessus suffit.
  if (validators.length === 0) return null;
  return (
    <details>
      <summary className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold text-bad">{d.aids.reject}</summary>
      <ActionForm action={action} successHref={successHref} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <Validated hint={d.aids.rejecterHint}>
          <Select id={`rejector-${id}`} name="rejectedById" aria-label={d.aids.rejecterHint} required defaultValue="">
            <option value="" disabled>
              {d.aids.chooseValidator}
            </option>
            {validators.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.positions}
              </option>
            ))}
          </Select>
        </Validated>
        <Validated>
          <Input id={`reason-${id}`} name="reason" aria-label={d.aids.reason} placeholder={d.aids.reason} required />
        </Validated>
        <SubmitButton variant="danger">
          <X className="h-4 w-4" />
          {d.aids.reject}
        </SubmitButton>
      </ActionForm>
    </details>
  );
}
