import { KeyRound } from "lucide-react";
import { getDict } from "@/i18n";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Input } from "@/ui";
import { Validated } from "@/ui/validated";
import { Logo } from "@/ui/logo";
import { isChristmasSeason } from "@/ui/season";
import { login } from "@app/actions";

export default async function LoginPage() {
  const d = await getDict();
  const hat = isChristmasSeason(new Date());
  return (
    <div className="grid min-h-full lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section className="relative hidden overflow-hidden bg-primary p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <Logo className="h-10 w-10 [&>rect:first-child]:fill-white/15" hat={hat} />
          <span className="text-lg font-extrabold">{d.app.name}</span>
        </div>
        <Shield />
        <div className="relative max-w-[30rem]">
          <h1 className="text-[44px] font-extrabold leading-[1.05] tracking-tight">{d.login.heroTitle}</h1>
          <p className="mt-4 text-lg text-white/80">{d.login.heroText}</p>
        </div>
      </section>
      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo hat={hat} />
            <span className="text-lg font-extrabold">{d.app.name}</span>
          </div>
          <h2 className="text-[32px] font-extrabold tracking-tight">{d.login.title}</h2>
          <p className="mt-2 text-mute">{d.login.subtitle}</p>
          <ActionForm action={login} className="mt-8 flex flex-col gap-4" resetOnSuccess={false}>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">{d.login.password}</span>
              <Validated>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
                  <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus className="pl-9" />
                </div>
              </Validated>
            </label>
            <SubmitButton className="w-full">{d.login.submit}</SubmitButton>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}

/** Illustration : un bouclier en couches, sur fond bleu azur. */
function Shield() {
  return (
    <svg viewBox="0 0 400 360" className="absolute -right-16 top-[8%] h-[58%] opacity-95" aria-hidden="true">
      <defs>
        <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7CC4FF" />
          <stop offset="1" stopColor="#0760B8" />
        </linearGradient>
        <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".95" />
          <stop offset="1" stopColor="#E5F2FF" stopOpacity=".85" />
        </linearGradient>
      </defs>
      <circle cx="250" cy="180" r="170" fill="#ffffff" opacity=".06" />
      <circle cx="250" cy="180" r="120" fill="#ffffff" opacity=".07" />
      <ellipse cx="250" cy="330" rx="110" ry="14" fill="#04345f" opacity=".25" />
      <path d="M250 40l110 44v80c0 74-47 128-110 152-63-24-110-78-110-152V84l110-44z" fill="url(#g1)" />
      <path d="M250 40l110 44v80c0 74-47 128-110 152V40z" fill="#04345f" opacity=".18" />
      <path d="M250 70l84 34v62c0 56-36 98-84 117-48-19-84-61-84-117v-62l84-34z" fill="url(#g2)" />
      <path d="M212 176l26 26 52-56" fill="none" stroke="#0B7BEA" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
