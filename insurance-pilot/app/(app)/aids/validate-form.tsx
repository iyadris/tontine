"use client";

import { Check, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { fmt } from "@/i18n/format";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Select } from "@/ui";
import { validateAid } from "../../actions";

/**
 * Validation d'une demande (R12) : le valideur (trésorier ou commissaire aux comptes)
 * est choisi, puis confirmé explicitement par son nom.
 */
export function ValidateForm({ d, aidId, validators }: { d: Dict; aidId: string; validators: { id: string; name: string; role: string }[] }) {
  const [validatorId, setValidatorId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const chosen = validators.find((v) => v.id === validatorId);

  if (validators.length === 0) return <p className="rounded-lg bg-primary-soft px-3 py-2 text-xs text-primary-strong">{d.aids.noValidators}</p>;

  return (
    <ActionForm action={validateAid} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={aidId} />
      <Select
        id={`validator-${aidId}`}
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
            {v.name} · {v.role}
          </option>
        ))}
      </Select>
      <span className="flex items-center gap-1 text-xs text-mute">
        <ShieldCheck className="h-3.5 w-3.5" />
        {d.aids.validatorHint}
      </span>
      <label className={`flex min-h-11 items-start gap-2 rounded-lg border px-3 py-2 text-sm ${chosen ? "border-primary/40 bg-primary-soft/50" : "border-line text-mute"}`}>
        <input
          id={`confirm-validate-${aidId}`}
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
            {fmt(d.aids.confirmValidate, { name: "" })}
            <strong>{chosen.name}</strong>
          </span>
        ) : (
          d.aids.confirmPick
        )}
      </label>
      <SubmitButton variant="soft" className={confirmed ? "" : "pointer-events-none opacity-50"}>
        <Check className="h-4 w-4" />
        {d.aids.validate}
      </SubmitButton>
    </ActionForm>
  );
}
