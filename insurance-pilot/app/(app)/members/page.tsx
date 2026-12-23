import { ChevronRight, Search, Upload, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { monthOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Badge, ButtonLink, Card, CardTitle, EmptyState, Field, Input, PageHeader, Table, td, th } from "@/ui";
import { addMember } from "../../actions";

export const dynamic = "force-dynamic";

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; inactive?: string }> }) {
  const { q = "", inactive } = await searchParams;
  const d = await getDict();
  const api = await insurance();
  const [all, config] = await Promise.all([api.members.list(), api.config.get()]);
  const hasFund = config.fund !== null;
  const query = q.trim().toLowerCase();
  const members = all.filter((m) => (inactive || m.status === "ACTIVE") && (!query || m.name.toLowerCase().includes(query) || (m.phone ?? "").includes(query)));
  const month = monthOf(new Date());

  return (
    <>
      <PageHeader
        title={d.members.title}
        subtitle={d.members.subtitle}
        actions={
          <ButtonLink href="/members/import" variant="soft">
            <Upload className="h-4 w-4" />
            {d.members.takeover}
          </ButtonLink>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <form className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-60 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
              <Input id="q" name="q" defaultValue={q} placeholder={d.members.search} className="pl-9" />
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
              <input id="inactive" type="checkbox" name="inactive" value="1" defaultChecked={!!inactive} className="h-4 w-4 accent-[var(--p)]" />
              {d.members.showInactive}
            </label>
            <button className="sr-only">{d.common.open}</button>
          </form>

          {all.length === 0 ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title={d.members.empty} hint={d.members.emptyHint} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th className={th}>{d.common.member}</th>
                  <th className={`${th} text-right`}>{d.members.balance}</th>
                  <th className={`${th} hidden text-right sm:table-cell`}>{d.members.fundBalance}</th>
                  <th className={th}>{d.common.status}</th>
                  <th className={`${th} hidden sm:table-cell`} />
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-primary-soft/40">
                    <td className={td}>
                      <Link href={`/members/${m.id}`} className="flex items-center gap-3">
                        <Avatar name={m.name} />
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                            {m.name}
                            {m.positions.map((p) => (
                              <Badge key={p.id} tone="primary">
                                {p.label}
                              </Badge>
                            ))}
                          </div>
                          <div className="text-xs text-mute">{m.phone ?? monthLabel(d, m.joinedMonth)}</div>
                        </div>
                      </Link>
                    </td>
                    <td className={`${td} tabular text-right font-semibold ${m.balance < 0 ? "text-bad" : ""}`}>{money(d, m.balance)}</td>
                    <td className={`${td} tabular hidden text-right text-mute sm:table-cell`}>{money(d, m.fundBalance)}</td>
                    <td className={td}>
                      {m.status === "INACTIVE" ? (
                        <Badge>{d.common.inactive}</Badge>
                      ) : m.assurable ? (
                        <span className="flex flex-wrap gap-1">
                          <Badge tone="ok">{d.members.assurable}</Badge>
                          {m.excess > 0 && <Badge tone="primary">{fmt(d.members.excess, { a: money(d, m.excess) })}</Badge>}
                        </span>
                      ) : (
                        <Badge tone="warn">{fmt(d.members.missing, { a: money(d, m.missing) })}</Badge>
                      )}
                    </td>
                    <td className={`${td} hidden w-10 sm:table-cell`}>
                      <Link href={`/members/${m.id}`} aria-label={d.members.detail} className="grid h-9 w-9 place-items-center rounded-lg text-mute hover:bg-primary-soft">
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>

        <Card className="h-fit">
          <CardTitle>{d.members.add}</CardTitle>
          <ActionForm action={addMember} className="flex flex-col gap-4">
            <Field label={d.common.name}>
              <Input id="name" name="name" required />
            </Field>
            <Field label={`${d.common.phone} (${d.common.optional})`}>
              <Input id="phone" name="phone" type="tel" />
            </Field>
            <Field label={d.members.joinedMonth}>
              <Input id="joinedMonth" name="joinedMonth" type="month" defaultValue={month} max={month} required />
            </Field>
            <Field label={d.members.opening} hint={d.members.openingHint}>
              <Input id="opening" name="opening" inputMode="numeric" placeholder="0" />
            </Field>
            {hasFund && (
              <Field label={d.members.openingFund} hint={d.members.openingFundHint}>
                <Input id="openingFund" name="openingFund" inputMode="numeric" placeholder="0" />
              </Field>
            )}
            <SubmitButton>
              <UserPlus className="h-4 w-4" />
              {d.common.add}
            </SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
