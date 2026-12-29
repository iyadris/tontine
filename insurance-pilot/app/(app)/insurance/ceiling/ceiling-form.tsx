"use client";

import { Save } from "lucide-react";
import { useState } from "react";
import type { CeilingVersion } from "@/insurance/domain/model";
import { addMonths } from "@/insurance/domain/month";
import { ceilingVersionAt } from "@/insurance/domain/rules";
import type { Dict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { cn, Field, Input } from "@/ui";
import { ActionForm, AmountInput, SubmitButton, type FormAction } from "@/ui/client";

export interface CeilingFormProps {
  d: Dict;
  action: FormAction;
  successHref: string;
  currentMonth: string;
  currentCeiling: number;
  /** Versions existantes du plafond (R5). */
  versions: CeilingVersion[];
  /** Plafond et valeur assurable des 12 mois à partir du mois courant. */
  timeline: { month: string; ceiling: number; value: number }[];
  /** Aides encore dans leur délai : leur part baisse la valeur assurable jusqu'à leur fin (R1, R6). */
  inProgress: { aidId: string; eventLabel: string; memberName: string; sharePerMember: number; endMonth: string }[];
}

const toInt = (v: string) => Number(v.replace(/\D/g, "")) || 0;

/**
 * R5 : un nouveau plafond s'applique à partir d'un mois choisi, jamais passé.
 * On voit les aides en cours et la valeur assurable mois par mois, avant et après.
 */
export function CeilingForm({ d, action, successHref, currentMonth, currentCeiling, versions, timeline, inProgress }: CeilingFormProps) {
  const [amount, setAmount] = useState(currentCeiling ? String(currentCeiling) : "");
  const [month, setMonth] = useState(currentMonth);
  // R91 : tant qu'on n'y touche pas, ce sont les montants en vigueur au mois choisi.
  const [extras, setExtras] = useState<{ transport?: string; penalty?: string }>({});
  const inForce = ceilingVersionAt(versions, month);
  const x = toInt(amount);

  // Le nouveau plafond vaut à partir de `month`, jusqu'à la prochaine version déjà prévue.
  const nextVersion = versions.map((v) => v.effectiveMonth).filter((m) => m > month).sort()[0];
  const ceilingAfter = (m: string, before: number) => (m >= month && (!nextVersion || m < nextVersion) ? x : before);
  const lastEnd = inProgress.map((a) => a.endMonth).sort().at(-1) ?? currentMonth;
  const until = [month, lastEnd].sort().at(-1)!;
  const rows = timeline.filter((p, i) => i < 2 || p.month <= until).slice(0, 12);

  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-4">
      <Field label={d.ceiling.amount}>
        <AmountInput id="ceiling-amount" name="amount" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
      <Field label={d.ceiling.from} hint={d.ceiling.fromHint}>
        <Input id="effectiveMonth" name="effectiveMonth" type="month" min={currentMonth} value={month} onChange={(e) => setMonth(e.target.value)} required />
      </Field>

      <fieldset className="flex flex-col gap-3 rounded-xl border border-line p-3">
        <legend className="px-1 text-sm font-bold">{d.extras.title}</legend>
        <p className="text-xs text-mute">{d.extras.hint}</p>
        {(["transport", "penalty"] as const).map((k) => (
          <Field key={k} label={d.extras[k]} hint={k === "transport" ? d.extras.transportHint : d.extras.penaltyHint}>
            <AmountInput id={`ceiling-${k}`} name={k} value={extras[k] ?? String(inForce?.[k] ?? 0)} onChange={(e) => setExtras((v) => ({ ...v, [k]: e.target.value }))} />
          </Field>
        ))}
      </fieldset>

      <div>
        <h3 className="mb-2 text-sm font-bold">{d.ceiling.inProgress}</h3>
        {inProgress.length === 0 ? (
          <p className="rounded-xl bg-primary-soft/50 px-3 py-2 text-sm text-mute">{d.ceiling.noAid}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-xl border border-line text-sm">
            {inProgress.map((a) => (
              <li key={a.aidId} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2">
                <span>
                  <span className="font-semibold">{a.eventLabel}</span> <span className="text-mute">· {a.memberName}</span>
                </span>
                <span className="tabular text-xs text-mute">
                  {fmt(d.ceiling.aidLine, { s: money(d, a.sharePerMember), m: monthLabel(d, addMonths(a.endMonth, -1)) })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-bold">{d.ceiling.preview}</h3>
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-primary-soft/40 text-xs text-mute">
                <th className="px-3 py-2 text-left font-semibold">{d.common.month}</th>
                <th className="px-3 py-2 text-right font-semibold">{d.ceiling.before}</th>
                <th className="px-3 py-2 text-right font-semibold">{d.ceiling.after}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const reduction = p.ceiling - p.value;
                const after = ceilingAfter(p.month, p.ceiling) - reduction;
                const changed = after !== p.value;
                return (
                  <tr key={p.month} className="border-t border-line/70">
                    <td className="px-3 py-1.5">{monthLabel(d, p.month)}</td>
                    <td className="tabular px-3 py-1.5 text-right text-mute">{money(d, p.value)}</td>
                    <td className={cn("tabular px-3 py-1.5 text-right", changed ? "font-bold text-primary-strong" : "text-mute")}>{money(d, after)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-1.5 text-xs text-mute">{d.ceiling.previewHint}</p>
      </div>

      <SubmitButton>
        <Save className="h-4 w-4" />
        {d.common.save}
      </SubmitButton>
    </ActionForm>
  );
}
