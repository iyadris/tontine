import { ArrowLeft, History } from "lucide-react";
import { addMonths, isoDateOf, monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton, AmountInput } from "@/ui/client";
import { ButtonLink, Card, CardTitle, Field, Input, PageHeader, pickTab, Segmented, Select } from "@/ui";
import { importAid } from "@app/actions";
import { HistoryImport, MembersImport } from "./csv-import";

export const dynamic = "force-dynamic";

const tabs = ["members", "history", "aids"] as const;

export default async function TakeoverPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const tab = pickTab((await searchParams).tab, tabs);
  const d = await getDict();
  const api = await insurance();
  const [positions, members, events, aids] = await Promise.all([api.positions.list(), api.members.list(), api.events.list(), api.aids.list()]);
  const month = monthOf(new Date());
  const active = members.filter((m) => m.status === "ACTIVE");
  const imported = aids.filter((a) => a.origin === "IMPORTED");

  return (
    <>
      <PageHeader
        title={d.import.title}
        subtitle={d.import.subtitle}
        actions={
          <ButtonLink href="/members" variant="ghost">
            <ArrowLeft className="h-4 w-4" />
            {d.nav.members}
          </ButtonLink>
        }
      />
      <div className="mb-4">
        <Segmented items={tabs.map((t) => ({ href: `/members/import?tab=${t}`, label: d.import.tabs[t], active: t === tab }))} />
      </div>

      {tab === "members" && (
        <Card>
          {positions.length === 0 && (
            <p className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-primary-soft px-4 py-3 text-sm text-primary-strong">
              {d.import.postsFirst}
              <ButtonLink href="/members/positions" variant="soft" className="min-h-9">
                {d.nav.positions}
              </ButtonLink>
            </p>
          )}
          <MembersImport d={d} month={month} posts={positions.map((p) => ({ id: p.id, label: p.label }))} />
        </Card>
      )}

      {tab === "history" && (
        <Card>
          <HistoryImport d={d} members={members.map((m) => ({ id: m.id, name: m.name, firstName: m.firstName, lastName: m.lastName }))} />
        </Card>
      )}

      {tab === "aids" && (
        <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
          <Card className="h-fit">
            <CardTitle hint={d.import.aidsHint}>{d.import.tabs.aids}</CardTitle>
            <ActionForm action={importAid} className="flex flex-col gap-4">
              <Field label={d.aids.event}>
                <Select id="ia-event" name="eventId" required defaultValue="">
                  <option value="" disabled>
                    {d.changes.chooseEvent}
                  </option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={d.aids.beneficiary}>
                <Select id="ia-member" name="memberId" required defaultValue="">
                  <option value="" disabled>
                    {d.withdrawals.chooseMember}
                  </option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={d.aids.eventDate}>
                  <Input id="ia-date" name="eventDate" type="date" max={isoDateOf(new Date())} required />
                </Field>
                <Field label={d.import.paidMonth}>
                  <Input id="ia-month" name="paidMonth" type="month" max={month} defaultValue={addMonths(month, -1)} required />
                </Field>
                <Field label={`${d.events.delay} (${d.common.months})`}>
                  <Input id="ia-delay" name="delayMonths" type="number" min={0} step={1} required />
                </Field>
                <Field label={d.import.share}>
                  <AmountInput id="ia-share" name="sharePerMember" required />
                </Field>
                <Field label={d.import.paidAmount}>
                  <AmountInput id="ia-paid" name="paidAmount" required />
                </Field>
                <Field label={d.import.activeMembers}>
                  <Input id="ia-active" name="activeMembers" type="number" min={1} defaultValue={active.length || ""} required />
                </Field>
              </div>
              <SubmitButton>
                <History className="h-4 w-4" />
                {d.import.aidSubmit}
              </SubmitButton>
            </ActionForm>
          </Card>
          <section>
            <h2 className="mb-3 text-[17px] font-bold">{d.import.imported}</h2>
            {imported.length === 0 ? (
              <p className="text-sm text-mute">{d.import.noImported}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {imported.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card px-4 py-3">
                    <div>
                      <div className="font-semibold">
                        {a.eventLabel} · {a.memberName}
                      </div>
                      <div className="text-sm text-mute">
                        {dateLabel(d, a.eventDate)} · {monthLabel(d, a.payout!.paidMonth)} · {fmt(d.import.until, { m: monthLabel(d, addMonths(a.payout!.endMonth, -1)) })}
                      </div>
                    </div>
                    <div className="tabular text-right text-sm">
                      <div className="font-bold">−{money(d, a.payout!.sharePerMember)}</div>
                      <div className="text-mute">{money(d, a.payout!.paidAmount)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
