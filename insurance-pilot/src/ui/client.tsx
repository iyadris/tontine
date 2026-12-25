"use client";

import { CheckCircle2, Loader2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonVariants, cn } from "./index";

export type ActionResult = { ok: boolean; message: string; at: number } | null;
export type FormAction = (prev: ActionResult, data: FormData) => Promise<ActionResult>;

/** Formulaire branché sur une server action : message traduit, remise à zéro après succès. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = true,
  successHref,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  /** Après succès, on quitte le formulaire (ex. fermer le panneau latéral). */
  successHref?: string;
}) {
  const [state, run] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
    if (state?.ok && successHref) router.replace(successHref, { scroll: false });
  }, [state, resetOnSuccess, successHref, router]);
  return (
    <form ref={ref} action={run} className={className}>
      {children}
      {state && (
        <p
          role="status"
          className={cn(
            "mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-medium",
            state.ok ? "bg-[color-mix(in_srgb,var(--ok)_12%,transparent)] text-ok" : "bg-[color-mix(in_srgb,var(--bad)_12%,transparent)] text-bad",
          )}
        >
          {state.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none" /> : <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />}
          {state.message}
        </p>
      )}
    </form>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  className,
  name,
  value,
}: {
  children: ReactNode;
  variant?: keyof typeof buttonVariants;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={cn(buttonVariants[variant], className)}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function NavLink({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) {
  const path = usePathname();
  // Le lien le plus précis gagne : « Membres » n'est pas actif sur « Reprise des données ».
  const active = href === "/" ? path === "/" : (path === href || path.startsWith(`${href}/`)) && !(href === "/members" && path.startsWith("/members/import"));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-10 flex-none items-center gap-3 whitespace-nowrap rounded-xl px-3 text-[14.5px] font-medium transition-colors",
        active ? "bg-primary text-on-primary shadow-sm" : "text-side-ink hover:bg-primary-softer/70",
      )}
    >
      {icon}
      <span>{children}</span>
    </Link>
  );
}
