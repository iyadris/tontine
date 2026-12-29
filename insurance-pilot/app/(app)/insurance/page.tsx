import { HandCoins, PiggyBank, Plus, ShieldCheck, Users, WalletCards } from "lucide-react";
import { addMonths } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Badge, ButtonLink, Card, CardTitle, PageHeader, Stat } from "@/ui";
import { Guide } from "@/ui/guide";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const d = await getDict();
  const setup = await (await insurance()).association.setup();
  const v = await (await insurance()).reports.dashboard();
  const max = Math.max(1, ...v.timeline.map((p) => p.ceiling), ...v.timeline.map((p) => p.value));

  return (
    <>
      <PageHeader
        title={d.dashboard.title}
        subtitle={monthLabel(d, v.month)}
        actions={
          <>
            <ButtonLink href="/insurance/entries" variant="soft">
              <WalletCards className="h-4 w-4" />
              {d.nav.entries}
            </ButtonLink>
            <ButtonLink href="/insurance/aids">
              <Plus className="h-4 w-4" />
              {d.aids.create}
            </ButtonLink>
          </>
        }
      />
      <Guide d={d} tips={setupTips(d, setup, ["ceiling", "members", "events", "validators"], "/insurance")} className="mb-5" />
      {v.attendanceToConfirm > 0 && (
        <Guide d={d} tips={[{ tone: "warn", text: fmt(d.attendance.todo, { n: v.attendanceToConfirm }), href: "/insurance/aids?tab=PAID", cta: d.attendance.cta }]} className="mb-5" />
      )}


      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          tone="hero"
          icon={<ShieldCheck className="h-4 w-4" />}
          label={d.dashboard.assurableValue}
          value={money(d, v.assurableValue)}
          detail={`${d.dashboard.ofCeiling} ${money(d, v.ceiling)}`}
        />
        <Stat
          icon={<Users className="h-4 w-4" />}
          label={d.dashboard.assurableMembers}
          value={`${v.assurableMembers} / ${v.activeMembers}`}
          detail={`${d.dashboard.insuranceTotal} : ${money(d, v.insuranceTotal)}`}
        />
        <Stat
          icon={<HandCoins className="h-4 w-4" />}
          label={d.dashboard.pending}
          value={v.pendingCount + v.validatedCount + v.openWithdrawals + v.pendingChanges}
          detail={
            <>
              {fmt(d.dashboard.pendingDetail, { p: v.pendingCount, v: v.validatedCount })}
              {v.openWithdrawals + v.pendingChanges > 0 && <span className="block">{fmt(d.dashboard.otherRequests, { w: v.openWithdrawals, c: v.pendingChanges })}</span>}
            </>
          }
        />
        <Stat
          icon={<PiggyBank className="h-4 w-4" />}
          label={d.dashboard.fund}
          value={money(d, v.fundTotal)}
          detail={`${d.dashboard.thisMonth} : +${money(d, v.monthFund)}`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardTitle hint={d.dashboard.timelineHint}>{d.dashboard.timeline}</CardTitle>
          <div className="flex h-64 items-end gap-1.5 sm:gap-2" role="img" aria-label={d.dashboard.timeline}>
            {v.timeline.map((p, i) => {
              const h = (p.value / max) * 100;
              const c = (p.ceiling / max) * 100;
              const changed = i > 0 && p.value !== v.timeline[i - 1]!.value;
              return (
                <div key={p.month} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                  <div className="relative flex w-full flex-1 items-end">
                    <div className="absolute inset-x-0 rounded-t-lg border border-dashed border-primary/35" style={{ height: `${c}%` }} />
                    <div
                      className={`relative w-full rounded-t-lg ${i === 0 ? "bg-primary" : "bg-accent"}`}
                      style={{ height: `${Math.max(h, 1.5)}%` }}
                      title={`${monthLabel(d, p.month)} : ${money(d, p.value)}`}
                    />
                    {(i === 0 || changed) && (
                      <span className="tabular absolute left-1/2 hidden -translate-x-1/2 whitespace-nowrap text-[11px] font-bold text-primary-strong sm:block" style={{ bottom: `calc(${Math.max(h, 1.5)}% + 4px)` }}>
                        {Math.round(p.value / 1000)}k
                      </span>
                    )}
                  </div>
                  <span className="mt-2 text-[11px] text-mute">{monthLabel(d, p.month, "short").split(" ")[0]}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <CardTitle>{d.dashboard.inProgress}</CardTitle>
          {v.inProgress.length === 0 ? (
            <p className="text-sm text-mute">{d.dashboard.inProgressEmpty}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {v.inProgress.map((a) => (
                <li key={a.aidId} className="flex items-center justify-between gap-3 rounded-xl bg-primary-soft/60 px-3 py-2.5">
                  <div>
                    <div className="font-semibold">{a.eventLabel}</div>
                    <div className="text-sm text-mute">
                      {a.memberName} · {fmt(d.dashboard.endsIn, { m: monthLabel(d, addMonths(a.endMonth, -1)) })}
                    </div>
                  </div>
                  <Badge tone="primary">
                    −{money(d, a.sharePerMember)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
            <div>
              <div className="text-mute">{d.dashboard.contributions}</div>
              <div className="tabular text-lg font-bold">{money(d, v.monthContributions)}</div>
            </div>
            <div>
              <div className="text-mute">{d.dashboard.fundIn}</div>
              <div className="tabular text-lg font-bold">{money(d, v.monthFund)}</div>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}

