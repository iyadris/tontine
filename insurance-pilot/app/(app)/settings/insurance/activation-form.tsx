"use client";

import { ShieldCheck, Wand2 } from "lucide-react";
import { useState } from "react";
import type { OpeningCandidate } from "@/insurance/application/api";
import type { Dict } from "@/i18n";
import { fmt, money as formatMoney } from "@/i18n/format";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Badge, Field, Input, Select, cn, td, th } from "@/ui";
import type { Validator } from "@/ui/validators";
import { activateInsurance } from "@app/actions";

const parse = (v: string) => {
  const n = Number(v.replace(/[\s\u00a0\u202f]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/** R48, R50 : mois de démarrage, montant d'ouverture de chaque membre actif, exceptions. */
export function ActivationForm({
  d,
  candidates,
  months,
  required,
  validators,
}: {
  d: Dict;
  candidates: OpeningCandidate[];
  months: { value: string; label: string }[];
  required: Record<string, number>;
  validators: Validator[];
}) {
  const [startMonth, setStartMonth] = useState(months.at(-1)?.value ?? "");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const need = required[startMonth] ?? 0;
  const money = (n: number) => formatMoney(d, n);
  const fillMinimum = () => setAmounts(Object.fromEntries(candidates.map((c) => [c.memberId, String(Math.max(0, need - c.balance) || "")])));

  return (
    <ActionForm action={activateInsurance} resetOnSuccess={false} successHref="/settings/insurance?activated=1" className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Field label={d.activation.startMonth} hint={d.activation.startHint}>
          <Select id="startMonth" name="startMonth" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} required>
            {months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="rounded-xl bg-primary-soft px-4 py-2.5">
          <div className="text-xs font-semibold text-primary-strong">{d.activation.required}</div>
          <div className="tabular text-lg font-extrabold text-primary-strong">{money(need)}</div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr>
              <th className={th}>{d.common.member}</th>
              <th className={`${th} whitespace-nowrap text-right`}>{d.activation.already}</th>
              <th className={th}>
                <span className="flex items-center justify-between gap-2 whitespace-nowrap">
                  {d.activation.toAdd}
                  <button type="button" onClick={fillMinimum} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-primary hover:bg-primary-soft">
                    <Wand2 className="h-3.5 w-3.5" />
                    min.
                  </button>
                </span>
              </th>
              <th className={`${th} whitespace-nowrap text-right`}>{d.activation.total}</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c) => {
              const total = c.balance + parse(amounts[c.memberId] ?? "");
              const missing = need - total;
              return (
                <tr key={c.memberId} className="align-top">
                  <td className={td}>
                    <input type="hidden" name="member" value={c.memberId} />
                    <span className="flex items-center gap-3 font-semibold">
                      <Avatar name={c.name} />
                      {c.name}
                    </span>
                    {missing > 0 && (
                      <div className="mt-3 flex min-w-[260px] flex-col gap-2 rounded-xl border border-warn/30 bg-[color-mix(in_srgb,var(--warn)_7%,transparent)] p-3">
                        <div className="text-xs font-bold text-warn">
                          {d.activation.exception} · {fmt(d.activation.below, { a: money(missing) })}
                        </div>
                        <Select id={`${c.memberId}_waiverBy`} name={`${c.memberId}_waiverBy`} aria-label={d.activation.authorizedBy} defaultValue="">
                          <option value="">{d.activation.authorizedBy}…</option>
                          {validators
                            .filter((v) => v.id !== c.memberId)
                            .map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.name} · {v.positions}
                              </option>
                            ))}
                        </Select>
                        <Input id={`${c.memberId}_waiverReason`} name={`${c.memberId}_waiverReason`} placeholder={d.activation.reason} />
                      </div>
                    )}
                  </td>
                  <td className={`${td} tabular text-right text-mute`}>{money(c.balance)}</td>
                  <td className={`${td} min-w-36`}>
                    <Input
                      id={`amount_${c.memberId}`}
                      name={`amount_${c.memberId}`}
                      inputMode="numeric"
                      placeholder="0"
                      value={amounts[c.memberId] ?? ""}
                      onChange={(e) => setAmounts((a) => ({ ...a, [c.memberId]: e.target.value }))}
                      aria-label={`${d.activation.toAdd} ${c.name}`}
                    />
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="tabular font-bold">{money(total)}</div>
                    {missing > 0 ? <Badge tone="warn">{d.activation.exception}</Badge> : <Badge tone="ok">{d.members.assurable}</Badge>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <label className={cn("flex min-h-11 items-start gap-3 rounded-xl border px-4 py-3 text-sm", confirmed ? "border-primary/40 bg-primary-soft/50" : "border-line")}>
        <input
          id="confirm-activation"
          type="checkbox"
          required
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-0.5 h-4 w-4 flex-none accent-[var(--p)]"
        />
        {d.activation.confirm}
      </label>
      <SubmitButton className={cn("self-start", confirmed ? "" : "pointer-events-none opacity-50")}>
        <ShieldCheck className="h-4 w-4" />
        {d.activation.submit}
      </SubmitButton>
    </ActionForm>
  );
}
