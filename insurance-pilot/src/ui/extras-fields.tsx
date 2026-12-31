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
 * Les deux champs restent alignés même si un libellé prend deux lignes (sous-grille).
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
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-y-1.5">
      {(["transport", "penalty"] as const).map((k) => (
        <Field key={k} className="sm:row-span-2 sm:grid sm:grid-rows-subgrid sm:[&>span:first-child]:self-end" label={d.extras[k]} hint={value[k] === "" ? fmt(hint, { a: money(d, planned[k]) }) : d.extras.overridden}>
          <AmountInput id={`${prefix}-${k}`} name={k} value={value[k]} placeholder={planned[k].toLocaleString(d.locale)} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
        </Field>
      ))}
    </div>
  );
}

/** R102 : ce que paiera chaque membre actif, et chaque absent (part + sanction), en rouge et bien visible avant de valider. */
export function ShareNotice({ d, share, penalty, members }: { d: Dict; share: number; penalty: number; members: number }) {
  if (share <= 0 || members <= 0) return null;
  const amount = "tabular flex-none whitespace-nowrap text-lg font-extrabold leading-tight";
  const row = "flex items-center justify-between gap-3";
  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-bad bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2.5 text-sm font-bold text-bad">
      <p className={row}>
        <span>{fmt(penalty > 0 ? d.extras.eachPaysAtLeast : d.extras.eachPays, { n: members })}</span>
        <span className={amount}>{money(d, share)}</span>
      </p>
      {penalty > 0 && (
        <p className={`${row} border-t border-bad/30 pt-2`}>
          <span>
            {d.extras.absentPays}
            <span className="block text-xs font-medium">{fmt(d.extras.absentDetail, { s: money(d, share), p: money(d, penalty) })}</span>
          </span>
          <span className={amount}>{money(d, share + penalty)}</span>
        </p>
      )}
    </div>
  );
}

/** Montant tapé, ou montant prévu si le champ est vide. */
export const amountOr = (text: string, planned: number) => (text.trim() === "" ? planned : Number(text.replace(/\D/g, "")) || 0);
