"use client";

import { CircleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { fmt } from "@/i18n/format";
import { cn } from "./cn";
import { useFieldTexts, type ErrorTexts } from "./pickers";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function messageFor(el: Control, t: ErrorTexts): string {
  const v = el.validity;
  if (v.customError) return el.validationMessage;
  if (v.valueMissing) return el.type === "checkbox" ? t.check : el.type === "radio" || el instanceof HTMLSelectElement ? t.choose : t.required;
  if (v.typeMismatch && el.type === "email") return t.email;
  if (v.rangeUnderflow) return fmt(t.min, { n: (el as HTMLInputElement).min });
  if (v.rangeOverflow) return fmt(t.max, { n: (el as HTMLInputElement).max });
  if (v.badInput || v.stepMismatch) return t.number;
  return t.invalid;
}

/** Le message d'erreur d'un champ : le même partout (R82). */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} role="alert" className="flex items-start gap-1.5 text-[13px] font-medium text-bad">
      <CircleAlert className="mt-0.5 h-3.5 w-3.5 flex-none" />
      {children}
    </span>
  );
}

/**
 * R82 : l'erreur de saisie s'écrit sous le champ, au style de l'application, à la place de la bulle
 * du navigateur. Elle remplace l'aide du champ et disparaît dès que la saisie est bonne.
 */
export function Validated({ children, hint, className }: { children: ReactNode; hint?: string; className?: string }) {
  const { errors } = useFieldTexts();
  const box = useRef<HTMLSpanElement>(null);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  useEffect(() => {
    const root = box.current;
    if (!root) return;
    // Les listes et calendriers maison portent leur valeur dans un champ caché : on signale le bouton visible.
    const visible = (el: Element) => (el.getAttribute("aria-hidden") === "true" ? (root.querySelector("button") ?? el) : el);
    const show = (el: Control) => {
      setError(messageFor(el, errors));
      visible(el).setAttribute("aria-invalid", "true");
      visible(el).setAttribute("aria-describedby", errorId);
    };
    const clear = () => {
      setError(null);
      for (const el of root.querySelectorAll(`[aria-describedby="${errorId}"]`)) {
        el.removeAttribute("aria-invalid");
        el.removeAttribute("aria-describedby");
      }
    };
    const onInvalid = (e: Event) => {
      const el = e.target as Control;
      e.preventDefault();
      show(el);
      if (el.form?.querySelector(":invalid:not(fieldset)") === el) el.focus();
    };
    const onEdit = (e: Event) => {
      const el = e.target as Control;
      if (!el.validity) return;
      if (el.validity.valid) clear();
      else if (el.validity.customError) show(el);
    };
    root.addEventListener("invalid", onInvalid, true);
    for (const type of ["input", "change", "validity"]) root.addEventListener(type, onEdit);
    const form = root.closest("form");
    form?.addEventListener("reset", clear);
    return () => {
      root.removeEventListener("invalid", onInvalid, true);
      for (const type of ["input", "change", "validity"]) root.removeEventListener(type, onEdit);
      form?.removeEventListener("reset", clear);
    };
  }, [errors, errorId]);

  return (
    <span
      ref={box}
      className={cn(
        "flex flex-col gap-1.5",
        error &&
          "[&_[aria-invalid]]:border-bad [&_[aria-invalid]:focus]:border-bad [&_[aria-invalid]:focus]:ring-bad/20 [&_[aria-invalid][type=checkbox]]:outline-2 [&_[aria-invalid][type=checkbox]]:outline-bad",
        className,
      )}
    >
      {children}
      {error ? (
        <FieldError id={errorId}>{error}</FieldError>
      ) : (
        hint && <span className="text-xs text-mute">{hint}</span>
      )}
    </span>
  );
}
