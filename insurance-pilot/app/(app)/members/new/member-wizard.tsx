"use client";

import { ArrowLeft, ArrowRight, Check, Loader2, ShieldAlert, UserPlus } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import type { Dict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Field, Input, Select, cn } from "@/ui";
import type { Validator } from "@/ui/validators";
import { checkMemberIdentity, registerMember, type IdentityCheck } from "@app/actions";

type Step = "identity" | "insurance" | "fund" | "review";
type IdentityKey = keyof IdentityCheck["fields"];

const parse = (v: string) => {
  const n = Number(v.replace(/[\s\u00a0\u202f]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

/** R53 : assistant d'enregistrement. Chaque étape se valide avant la suivante ; l'enregistrement est fait à la fin. */
export function MemberWizard({
  d,
  currentMonth,
  minMonth,
  insuranceOn,
  required,
  suggestedFund,
  validators,
}: {
  d: Dict;
  currentMonth: string;
  minMonth: string | null;
  insuranceOn: boolean;
  /** Valeur assurable exigée, par mois d'entrée (R49). */
  required: Record<string, number>;
  /** Null : pas de fonds de caisse. */
  suggestedFund: number | null;
  validators: Validator[];
}) {
  const steps: Step[] = ["identity", ...(insuranceOn ? (["insurance"] as const) : []), ...(suggestedFund !== null ? (["fund"] as const) : []), "review"];
  const [step, setStep] = useState<Step>("identity");
  const [v, setV] = useState({ firstName: "", lastName: "", phone: "", email: "", joinedMonth: currentMonth, opening: "", openingFund: "", waiverBy: "", waiverReason: "" });
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<IdentityKey, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();
  const index = steps.indexOf(step);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [k]: e.target.value }));
    if (k in errors) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const need = required[v.joinedMonth] ?? 0;
  const opening = parse(v.opening);
  const below = insuranceOn && opening < need;
  const validator = validators.find((x) => x.id === v.waiverBy);
  const insuranceOk = !below || (validator !== undefined && v.waiverReason.trim() !== "" && confirmed);

  const next = () => setStep(steps[index + 1]!);
  const back = () => setStep(steps[index - 1]!);
  const checkIdentity = () =>
    startCheck(async () => {
      const missing: Partial<Record<IdentityKey, string>> = {};
      for (const k of ["firstName", "lastName", "phone"] as const) if (!v[k].trim()) missing[k] = fmt(d.errors.REQUIRED_FIELD, { field: d.fields[k] });
      if (Object.keys(missing).length) return setErrors(missing);
      const result = await checkMemberIdentity({ firstName: v.firstName, lastName: v.lastName, phone: v.phone, email: v.email });
      setErrors(result.fields);
      setFormError(result.error);
      if (!result.error && Object.keys(result.fields).length === 0) next();
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <ol className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-1">
        {steps.map((s, i) => {
          const done = i < index;
          const current = s === step;
          return (
            <li key={s} className="flex-none">
              <button
                type="button"
                disabled={!done}
                onClick={() => setStep(s)}
                className={cn(
                  "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition-colors",
                  current ? "bg-card text-ink shadow-[0_1px_3px_rgba(14,34,56,.10)] ring-1 ring-line" : done ? "text-ink hover:bg-primary-soft/60" : "text-mute",
                )}
              >
                <span
                  className={cn(
                    "grid h-7 w-7 flex-none place-items-center rounded-full text-xs font-bold",
                    done ? "bg-ok text-white" : current ? "bg-primary text-on-primary" : "bg-primary-soft text-mute",
                  )}
                >
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                {d.wizard.steps[s]}
              </button>
            </li>
          );
        })}
      </ol>

      <section className="rounded-2xl border border-line bg-card p-5 sm:p-7">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-primary">{fmt(d.wizard.step, { n: index + 1, t: steps.length })}</p>
        <h2 className="mb-5 mt-1 text-xl font-bold">{d.wizard.steps[step]}</h2>

        {step === "identity" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <WizardField label={d.wizard.firstName} error={errors.firstName}>
              <Input id="firstName" value={v.firstName} onChange={set("firstName")} autoComplete="given-name" aria-invalid={!!errors.firstName} autoFocus />
            </WizardField>
            <WizardField label={d.wizard.lastName} error={errors.lastName}>
              <Input id="lastName" value={v.lastName} onChange={set("lastName")} autoComplete="family-name" aria-invalid={!!errors.lastName} />
            </WizardField>
            <WizardField label={d.wizard.phone} hint={d.wizard.phoneHint} error={errors.phone}>
              <Input id="phone" type="tel" value={v.phone} onChange={set("phone")} autoComplete="tel" aria-invalid={!!errors.phone} />
            </WizardField>
            <WizardField label={`${d.wizard.email} (${d.common.optional})`} hint={d.wizard.emailHint} error={errors.email}>
              <Input id="email" type="email" value={v.email} onChange={set("email")} autoComplete="email" aria-invalid={!!errors.email} />
            </WizardField>
            <Field label={d.wizard.joinedMonth}>
              <Input id="joinedMonth" type="month" value={v.joinedMonth} min={minMonth ?? undefined} max={currentMonth} onChange={set("joinedMonth")} required />
            </Field>
          </div>
        )}

        {step === "insurance" && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-primary-soft px-4 py-3">
              <div className="font-bold text-primary-strong">{fmt(d.wizard.requiredValue, { m: monthLabel(d, v.joinedMonth), a: money(d, need) })}</div>
              <div className="text-sm text-primary-strong/80">{d.wizard.requiredHint}</div>
            </div>
            <Field label={d.wizard.opening}>
              <Input id="opening" inputMode="numeric" value={v.opening} onChange={set("opening")} placeholder={String(need)} autoFocus />
            </Field>
            {below && (
              <div className="flex flex-col gap-3 rounded-xl border border-warn/30 bg-[color-mix(in_srgb,var(--warn)_7%,transparent)] p-4">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-5 w-5 flex-none text-warn" />
                  <div>
                    <div className="font-bold text-warn">{d.wizard.belowTitle}</div>
                    <div className="text-sm">{fmt(d.wizard.belowHint, { a: money(d, need - opening) })}</div>
                  </div>
                </div>
                {validators.length === 0 ? (
                  <p className="text-sm text-mute">{d.wizard.noValidators}</p>
                ) : (
                  <>
                    <Field label={d.wizard.authorizedBy}>
                      <Select
                        id="waiverBy"
                        value={v.waiverBy}
                        onChange={(e) => {
                          set("waiverBy")(e);
                          setConfirmed(false);
                        }}
                      >
                        <option value="">{d.aids.chooseValidator}</option>
                        {validators.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name} · {x.positions}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={d.wizard.reason}>
                      <Input id="waiverReason" value={v.waiverReason} onChange={set("waiverReason")} />
                    </Field>
                    <label className={cn("flex min-h-11 items-start gap-2 rounded-lg border px-3 py-2 text-sm", validator ? "border-primary/40 bg-card" : "border-line text-mute")}>
                      <input
                        id="waiverConfirm"
                        type="checkbox"
                        disabled={!validator}
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 flex-none accent-[var(--p)]"
                      />
                      {validator ? (
                        <span>
                          {d.wizard.confirmPrefix}
                          <strong>{validator.name}</strong>
                        </span>
                      ) : (
                        d.aids.confirmPick
                      )}
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {step === "fund" && suggestedFund !== null && (
          <Field label={`${d.wizard.fundOpening} (${d.common.optional})`} hint={fmt(d.wizard.fundHint, { a: money(d, suggestedFund) })}>
            <Input id="openingFund" inputMode="numeric" value={v.openingFund} onChange={set("openingFund")} placeholder="0" autoFocus />
          </Field>
        )}

        {step === "review" && (
          <ActionForm action={registerMember} resetOnSuccess={false} className="flex flex-col gap-5">
            {Object.entries({ ...v, opening: String(opening), openingFund: String(parse(v.openingFund)), waiverBy: below ? v.waiverBy : "", waiverReason: below ? v.waiverReason : "" }).map(([k, value]) => (
              <input key={k} type="hidden" name={k} value={value} />
            ))}
            <p className="-mt-2 text-sm text-mute">{d.wizard.reviewHint}</p>
            <dl className="grid gap-x-8 gap-y-4 rounded-xl border border-line p-4 sm:grid-cols-2">
              <Item label={d.wizard.firstName} value={v.firstName} />
              <Item label={d.wizard.lastName} value={v.lastName} />
              <Item label={d.wizard.phone} value={v.phone} />
              <Item label={d.wizard.email} value={v.email || "—"} />
              <Item label={d.wizard.joinedMonth} value={monthLabel(d, v.joinedMonth)} />
              {insuranceOn ? <Item label={d.wizard.opening} value={money(d, opening)} /> : <Item label={d.wizard.steps.insurance} value={d.wizard.insuranceSkipped} />}
              {below && validator && <Item label={d.waiver.title} value={`${validator.name} · ${v.waiverReason}`} />}
              {suggestedFund !== null ? <Item label={d.wizard.fundOpening} value={money(d, parse(v.openingFund))} /> : <Item label={d.wizard.steps.fund} value={d.wizard.fundSkipped} />}
            </dl>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={back} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold hover:bg-primary-soft">
                <ArrowLeft className="h-4 w-4" />
                {d.wizard.back}
              </button>
              <SubmitButton className="ml-auto">
                <UserPlus className="h-4 w-4" />
                {d.wizard.submit}
              </SubmitButton>
            </div>
          </ActionForm>
        )}

        {formError && <p className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--bad)_12%,transparent)] px-3 py-2 text-sm font-medium text-bad">{formError}</p>}

        {step !== "review" && (
          <div className="mt-7 flex flex-wrap gap-2 border-t border-line pt-5">
            {index > 0 && (
              <button type="button" onClick={back} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold hover:bg-primary-soft">
                <ArrowLeft className="h-4 w-4" />
                {d.wizard.back}
              </button>
            )}
            <button
              type="button"
              disabled={checking || (step === "insurance" && !insuranceOk)}
              onClick={step === "identity" ? checkIdentity : next}
              className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-on-primary hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
            >
              {checking && <Loader2 className="h-4 w-4 animate-spin" />}
              {checking ? d.wizard.checking : d.wizard.next}
              {!checking && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function WizardField({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {error ? <span className="text-xs font-semibold text-bad">{error}</span> : hint ? <span className="text-xs text-mute">{hint}</span> : null}
    </label>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-mute">{label}</dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}
