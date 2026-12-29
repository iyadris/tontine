"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { Avatar, cn, Field, Input } from "@/ui";
import { ActionForm, AmountInput, SubmitButton, type FormAction } from "@/ui/client";
import { Validated } from "@/ui/validated";

export interface ExcessMember {
  id: string;
  name: string;
  balance: number;
  /** Excédent encore libre : au-dessus du plafond, moins les retraits déjà en cours. */
  available: number;
}

const toInt = (v: string) => Number(v.replace(/\D/g, "")) || 0;

/** R31, R32 : on choisit un membre excédentaire, le montant part de tout son excédent libre. */
export function WithdrawalForm({ d, action, members, ceiling, initialId, successHref }: { d: Dict; action: FormAction; members: ExcessMember[]; ceiling: number; initialId?: string; successHref: string }) {
  const start = members.find((m) => m.id === initialId) ?? (members.length === 1 ? members[0] : undefined);
  const [memberId, setMemberId] = useState(start?.id ?? "");
  const [amount, setAmount] = useState(start ? String(start.available) : "");
  const m = members.find((x) => x.id === memberId);
  const n = toInt(amount);
  const over = !!m && n > m.available;

  const choose = (x: ExcessMember) => {
    setMemberId(x.id);
    setAmount(String(x.available));
  };

  return (
    <ActionForm action={action} successHref={successHref} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-semibold">{d.withdrawals.member}</legend>
        <Validated className="gap-2">
          {members.map((x) => {
            const sel = x.id === memberId;
            return (
              <label
                key={x.id}
                className={cn(
                  "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors",
                  sel ? "border-primary bg-primary-soft/60 ring-2 ring-primary/20" : "border-line hover:bg-primary-soft/40",
                )}
              >
                <input type="radio" name="memberId" value={x.id} checked={sel} onChange={() => choose(x)} required className="sr-only" />
                <Avatar name={x.name} />
                <span className="min-w-0 flex-1 truncate font-semibold">{x.name}</span>
                <span className="tabular text-sm font-bold text-ok">+{money(d, x.available)}</span>
              </label>
            );
          })}
        </Validated>
      </fieldset>

      {m && (
        <>
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-primary-soft/60 p-3 text-sm">
            <div>
              <dt className="text-xs text-mute">{d.withdrawals.balance}</dt>
              <dd className="tabular font-semibold">{money(d, m.balance)}</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">{d.withdrawals.ceiling}</dt>
              <dd className="tabular font-semibold">{money(d, ceiling)}</dd>
            </div>
            <div>
              <dt className="text-xs text-mute">{d.withdrawals.free}</dt>
              <dd className="tabular font-bold text-ok">{money(d, m.available)}</dd>
            </div>
          </dl>
          <Field label={d.common.amount}>
            <div className="flex gap-2">
              <AmountInput id="withdrawal-amount" name="amount" value={amount} onChange={(e) => setAmount(e.target.value)} required aria-invalid={over || undefined} className={over ? "border-bad focus:border-bad focus:ring-bad/20" : ""} />
              <button type="button" onClick={() => setAmount(String(m.available))} className="min-h-11 flex-none rounded-xl border border-line px-3 text-sm font-semibold text-primary hover:bg-primary-soft">
                {d.withdrawals.all}
              </button>
            </div>
          </Field>
          <p className={cn("-mt-2 text-sm", over ? "font-semibold text-bad" : "text-mute")}>
            {over ? fmt(d.withdrawals.over, { a: money(d, m.available) }) : fmt(d.withdrawals.after, { a: money(d, m.available - n), b: money(d, m.balance - n) })}
          </p>
          <Field label={`${d.withdrawals.note} (${d.common.optional})`}>
            <Input id="withdrawal-note" name="note" />
          </Field>
          <SubmitButton disabled={over || n <= 0}>
            <Send className="h-4 w-4" />
            {d.aids.submit}
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
