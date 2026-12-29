"use client";

import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { Field } from "./index";
import { AmountInput } from "./client";

export interface ExtrasText {
  transport: string;
  penalty: string;
}

/**
 * R91 : transport et sanction, facultatifs. Laissés vides, ils reprennent le montant prévu,
 * rappelé dans le champ et dessous ; 0 veut dire « aucun ».
 */
export function ExtrasFields({
  d,
  prefix,
  planned,
  hint,
  value,
  onChange,
}: {
  d: Dict;
  prefix: string;
  planned: { transport: number; penalty: number };
  /** Modèle d'aide, avec {a} = montant prévu. */
  hint: string;
  value: ExtrasText;
  onChange: (next: ExtrasText) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(["transport", "penalty"] as const).map((k) => (
        <Field key={k} label={d.extras[k]} hint={value[k] === "" ? fmt(hint, { a: money(d, planned[k]) }) : d.extras.overridden}>
          <AmountInput id={`${prefix}-${k}`} name={k} value={value[k]} placeholder={planned[k].toLocaleString(d.locale)} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
        </Field>
      ))}
    </div>
  );
}

/** Montant tapé, ou montant prévu si le champ est vide. */
export const amountOr = (text: string, planned: number) => (text.trim() === "" ? planned : Number(text.replace(/\D/g, "")) || 0);
