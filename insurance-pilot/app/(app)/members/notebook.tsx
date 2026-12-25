import { ArrowRight, HandHeart, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import type { AidView, MemberView, WithdrawalView } from "@/insurance/application/api";
import type { Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { Avatar, Badge, SlideOver, cn } from "@/ui";

/**
 * Carnet du membre, en panneau : une rubrique par module. Pour l'instant l'Assurance :
 * statut, solde, valeur assurable, excédent ou manque, et ses demandes en cours.
 */
export function Notebook({
  d,
  m,
  insuranceOn,
  assurableValue,
  aids,
  withdrawals,
  closeHref,
}: {
  d: Dict;
  m: MemberView;
  insuranceOn: boolean;
  assurableValue: number;
  aids: AidView[];
  withdrawals: WithdrawalView[];
  closeHref: string;
}) {
  const openAids = aids.filter((a) => a.memberId === m.id && (a.status === "PENDING" || a.status === "VALIDATED"));
  const openWithdrawals = withdrawals.filter((w) => w.memberId === m.id && (w.status === "PENDING" || w.status === "VALIDATED"));
  return (
    <SlideOver title={fmt(d.notebook.title, { name: m.name })} subtitle={fmt(d.notebook.subtitle, { month: monthLabel(d, m.joinedMonth) })} closeHref={closeHref} closeLabel={d.lists.close}>
      <div className="mb-5 flex items-center gap-3">
        <Avatar name={m.name} className="h-12 w-12 text-base" />
        <div className="flex flex-wrap gap-1.5">
          {m.status === "INACTIVE" ? <Badge>{d.common.inactive}</Badge> : <Badge tone="ok">{d.common.active}</Badge>}
          {m.positions.map((p) => (
            <Badge key={p.id} tone="primary">
              {p.label}
            </Badge>
          ))}
        </div>
      </div>

      <section className="rounded-2xl border border-line">
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {d.notebook.insurance}
          </h3>
          {insuranceOn &&
            (m.assurable ? <Badge tone="ok">{d.members.assurable}</Badge> : <Badge tone="warn">{d.members.notAssurable}</Badge>)}
        </header>
        {!insuranceOn ? (
          <p className="px-4 py-4 text-sm text-mute">{d.notebook.off}</p>
        ) : (
          <>
            <dl className="divide-y divide-line/70 px-4">
              <Row label={d.notebook.balance} value={money(d, m.balance)} strong tone={m.balance < 0 ? "bad" : undefined} />
              <Row label={d.notebook.value} value={money(d, assurableValue)} />
              {m.excess > 0 && <Row label={d.notebook.excess} value={money(d, m.excess)} tone="primary" />}
              {m.missing > 0 && <Row label={d.notebook.missing} value={money(d, m.missing)} tone="warn" />}
            </dl>
            <div className="border-t border-line px-4 py-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">{d.notebook.pending}</div>
              {openAids.length + openWithdrawals.length === 0 ? (
                <p className="text-sm text-mute">{d.notebook.nothingPending}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {openAids.map((a) => (
                    <Pending
                      key={a.id}
                      href={`/insurance/aids?tab=${a.status}`}
                      icon={<HandHeart className="h-4 w-4" />}
                      label={fmt(d.notebook.aid, { event: a.eventLabel })}
                      sub={dateLabel(d, a.eventDate)}
                      status={d.aids.columns[a.status]}
                    />
                  ))}
                  {openWithdrawals.map((w) => (
                    <Pending
                      key={w.id}
                      href={`/insurance/withdrawals?tab=${w.status}`}
                      icon={<Wallet className="h-4 w-4" />}
                      label={fmt(d.notebook.withdrawal, { a: money(d, w.amount) })}
                      sub={dateLabel(d, w.createdAt)}
                      status={d.withdrawals.columns[w.status]}
                    />
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </section>

      <Link href={`/members/${m.id}`} className="mt-5 inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary hover:underline">
        {d.notebook.full}
        <ArrowRight className="h-4 w-4" />
      </Link>
    </SlideOver>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "bad" | "warn" | "primary" }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-sm text-mute">{label}</dt>
      <dd className={cn("tabular", strong ? "text-lg font-bold" : "font-semibold", tone === "bad" && "text-bad", tone === "warn" && "text-warn", tone === "primary" && "text-primary")}>
        {value}
      </dd>
    </div>
  );
}

function Pending({ href, icon, label, sub, status }: { href: string; icon: React.ReactNode; label: string; sub: string; status: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 rounded-xl bg-primary-soft/50 px-3 py-2 hover:bg-primary-soft">
        <span className="text-primary">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{label}</span>
          <span className="block text-xs text-mute">{sub}</span>
        </span>
        <Badge>{status}</Badge>
      </Link>
    </li>
  );
}
