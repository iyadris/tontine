import { BookOpen, ChevronRight, Mail, Phone, Search, Upload, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { getDict } from "@/i18n";
import { fmt, monthLabel, phoneLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { Avatar, Badge, ButtonLink, EmptyState, Input, PageHeader, Segmented, Table, Toolbar, pickTab, td, th } from "@/ui";
import { Notebook } from "./notebook";
import { Guide } from "@/ui/guide";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

const STATUSES = ["active", "inactive", "all"] as const;

/** R44, R54 : la liste, ses filtres, et les actions au-dessus. */
export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; carnet?: string }> }) {
  const sp = await searchParams;
  const q = sp.q ?? "";
  const status = pickTab(sp.status, STATUSES);
  const d = await getDict();
  const api = await insurance();
  const [all, setup] = await Promise.all([api.members.list(), api.association.setup()]);
  const carnet = sp.carnet ? all.find((m) => m.id === sp.carnet) : undefined;
  const [aids, withdrawals, dashboard] = carnet ? await Promise.all([api.aids.list(), api.withdrawals.list(), api.reports.dashboard()]) : [[], [], null];
  const query = q.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  const members = all.filter(
    (m) =>
      (status === "all" || (status === "active" ? m.status === "ACTIVE" : m.status === "INACTIVE")) &&
      (!query || m.name.toLowerCase().includes(query) || (m.email ?? "").includes(query) || (digits.length > 2 && (m.phone ?? "").includes(digits))),
  );
  const href = (s: string) => `/members?status=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const here = href(status);

  return (
    <>
      <PageHeader
        title={d.members.title}
        subtitle={d.members.subtitle}
        actions={
          <>
            <ButtonLink href="/members/import" variant="ghost" className="border border-line">
              <Upload className="h-4 w-4" />
              {d.members.takeover}
            </ButtonLink>
            <ButtonLink href="/members/new">
              <UserPlus className="h-4 w-4" />
              {d.lists.newMember}
            </ButtonLink>
          </>
        }
      />
      <Guide d={d} tips={setupTips(d, setup, ["members", "validators"])} className="mb-5" />

      {all.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={d.members.empty}
          hint={d.members.emptyHint}
          action={
            <ButtonLink href="/members/new" className="mt-2">
              <UserPlus className="h-4 w-4" />
              {d.lists.newMember}
            </ButtonLink>
          }
        />
      ) : (
        <>
          <Toolbar right={fmt(d.lists.count, { n: members.length })}>
            <form className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" />
              <input type="hidden" name="status" value={status} />
              <Input id="q" name="q" defaultValue={q} placeholder={d.members.search} className="pl-9" />
            </form>
            <Segmented
              items={STATUSES.map((s) => ({
                href: href(s),
                label: s === "active" ? d.lists.activeOnly : s === "inactive" ? d.lists.inactiveOnly : d.lists.all,
                active: s === status,
              }))}
            />
          </Toolbar>
          <Table>
            <thead>
              <tr>
                <th className={th}>{d.common.member}</th>
                <th className={`${th} hidden md:table-cell`}>{d.wizard.phone}</th>
                <th className={`${th} hidden lg:table-cell`}>{d.members.joinedMonth}</th>
                <th className={th}>{d.common.status}</th>
                <th className={`${th} w-0`} />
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
                          {m.diaspora && <Badge>{d.members.diaspora}</Badge>}
                          {m.positions.map((p) => (
                            <Badge key={p.id} tone="primary">
                              {p.label}
                            </Badge>
                          ))}
                        </div>
                        {m.email && (
                          <div className="flex items-center gap-1 text-xs text-mute">
                            <Mail className="h-3 w-3" />
                            {m.email}
                          </div>
                        )}
                      </div>
                    </Link>
                  </td>
                  <td className={`${td} tabular hidden whitespace-nowrap text-sm md:table-cell`}>
                    {m.phone ? (
                      <span className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-mute" />
                        {phoneLabel(m.phone)}
                      </span>
                    ) : (
                      <span className="text-mute">—</span>
                    )}
                  </td>
                  <td className={`${td} hidden text-sm text-mute lg:table-cell`}>{monthLabel(d, m.joinedMonth)}</td>
                  <td className={td}>{m.status === "INACTIVE" ? <Badge>{d.common.inactive}</Badge> : <Badge tone="ok">{d.common.active}</Badge>}</td>
                  <td className={td}>
                    <div className="flex items-center justify-end gap-1">
                      <ButtonLink href={`${here}&carnet=${m.id}`} scroll={false} variant="soft" className="min-h-9 px-3 text-sm">
                        <BookOpen className="h-4 w-4" />
                        <span className="hidden sm:inline">{d.notebook.open}</span>
                      </ButtonLink>
                      <Link href={`/members/${m.id}`} aria-label={d.members.detail} className="hidden h-9 w-9 place-items-center rounded-lg text-mute hover:bg-primary-soft sm:grid">
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
      {carnet && (
        <Notebook d={d} m={carnet} assurableValue={dashboard?.assurableValue ?? 0} aids={aids} withdrawals={withdrawals} closeHref={here} />
      )}
    </>
  );
}
