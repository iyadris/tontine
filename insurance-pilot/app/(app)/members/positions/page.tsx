import { ArrowLeft, BadgeCheck, Briefcase, Plus, Save, UserPlus } from "lucide-react";
import Link from "next/link";
import { isoDateOf } from "@/insurance/domain/month";
import { getDict } from "@/i18n";
import { dateLabel, fmt } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Badge, ButtonLink, Card, EmptyState, Field, Input, PageHeader, Select, SlideOver } from "@/ui";
import { assignPosition, createPosition, endAssignment, updatePosition } from "@app/actions";
import { Guide } from "@/ui/guide";
import { safeFrom, withParams } from "@/ui/return-to";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

export default async function PositionsPage({ searchParams }: { searchParams: Promise<{ new?: string; from?: string }> }) {
  const sp = await searchParams;
  const from = safeFrom(sp.from);
  const base = withParams("/members/positions", { from });
  const d = await getDict();
  const api = await insurance();
  const setup = await api.association.setup();
  const [positions, members] = await Promise.all([api.positions.list(), api.members.list()]);
  const active = members.filter((m) => m.status === "ACTIVE");
  const today = isoDateOf(new Date());

  return (
    <>
      <PageHeader
        title={d.positions.title}
        subtitle={d.positions.subtitle}
        actions={
          <>
            {from && (
              <ButtonLink href={from} variant="ghost">
                <ArrowLeft className="h-4 w-4" />
                {d.guide.back}
              </ButtonLink>
            )}
            <ButtonLink href={withParams(base, { new: "1" })} scroll={false}>
              <Plus className="h-4 w-4" />
              {d.lists.newPost}
            </ButtonLink>
          </>
        }
      />
      <Guide d={d} tips={setupTips(d, setup, ["validators"], "/members/positions")} className="mb-5" />
      <div className="grid gap-4 2xl:grid-cols-2">
          {positions.length === 0 ? (
            <EmptyState icon={<Briefcase className="h-6 w-6" />} title={d.positions.empty} hint={d.positions.emptyHint} />
          ) : (
            positions.map((p) => {
              const past = p.history.filter((a) => !a.current);
              return (
                <Card key={p.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold">{p.label}</h2>
                    {p.canValidate && (
                      <Badge tone="primary">
                        <BadgeCheck className="h-3 w-3" />
                        {d.positions.validates}
                      </Badge>
                    )}
                  </div>

                  <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-mute">{d.positions.holders}</h3>
                  {p.holders.length === 0 ? (
                    <p className="text-sm text-mute">{d.positions.noHolder}</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
                      {p.holders.map((a) => (
                        <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                          <Link href={`/members/${a.memberId}`} className="flex items-center gap-3 font-semibold hover:text-primary">
                            <Avatar name={a.memberName} className="h-8 w-8" />
                            <span>
                              {a.memberName}
                              <span className="block text-xs font-normal text-mute">{fmt(d.positions.from, { d: dateLabel(d, a.startDate) })}</span>
                            </span>
                          </Link>
                          <details>
                            <summary className="inline-flex min-h-9 cursor-pointer items-center text-sm font-semibold text-bad">{d.positions.end}</summary>
                            <ActionForm action={endAssignment} className="mt-2 flex items-end gap-2">
                              <input type="hidden" name="id" value={a.id} />
                              <Field label={d.positions.endDate}>
                                <Input id={`end-${a.id}`} name="endDate" type="date" min={a.startDate} defaultValue={today} required />
                              </Field>
                              <SubmitButton variant="danger">{d.positions.end}</SubmitButton>
                            </ActionForm>
                          </details>
                        </li>
                      ))}
                    </ul>
                  )}

                  <ActionForm action={assignPosition} className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
                    <input type="hidden" name="positionId" value={p.id} />
                    <Field label={d.positions.assign}>
                      <Select id={`member-${p.id}`} name="memberId" required defaultValue="">
                        <option value="" disabled>
                          {d.withdrawals.chooseMember}
                        </option>
                        {active.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={d.positions.since}>
                      <Input id={`since-${p.id}`} name="startDate" type="date" defaultValue={today} required />
                    </Field>
                    <SubmitButton variant="soft">
                      <UserPlus className="h-4 w-4" />
                      {d.common.add}
                    </SubmitButton>
                  </ActionForm>

                  <div className="mt-3 flex flex-wrap gap-x-6 border-t border-line pt-2">
                    {past.length > 0 && (
                      <details className="w-full sm:w-auto">
                        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
                          {d.positions.history} ({past.length})
                        </summary>
                        <ul className="mb-2 flex flex-col gap-1 text-sm">
                          {past.map((a) => (
                            <li key={a.id} className="flex justify-between gap-4">
                              <span className="font-medium">{a.memberName}</span>
                              <span className="text-mute">
                                {a.endDate
                                  ? fmt(d.positions.period, { a: dateLabel(d, a.startDate), b: dateLabel(d, a.endDate) })
                                  : fmt(d.positions.future, { d: dateLabel(d, a.startDate) })}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <details className="w-full sm:w-auto">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">{d.positions.edit}</summary>
                      <ActionForm action={updatePosition} className="mb-2 flex flex-col gap-3" resetOnSuccess={false}>
                        <input type="hidden" name="id" value={p.id} />
                        <Field label={d.positions.label}>
                          <Input id={`label-${p.id}`} name="label" defaultValue={p.label} required />
                        </Field>
                        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                          <input id={`cv-${p.id}`} type="checkbox" name="canValidate" defaultChecked={p.canValidate} className="h-5 w-5 accent-[var(--p)]" />
                          {d.positions.canValidate}
                        </label>
                        <SubmitButton variant="ghost" className="border border-line">
                          <Save className="h-4 w-4" />
                          {d.common.save}
                        </SubmitButton>
                      </ActionForm>
                    </details>
                  </div>
                </Card>
              );
            })
          )}
      </div>
      {sp.new === "1" && (
        <SlideOver title={d.positions.create} closeHref={base} closeLabel={d.lists.close}>
          <ActionForm action={createPosition} successHref={base} className="flex flex-col gap-4">
            <Field label={d.positions.label}>
              <Input id="position-label" name="label" placeholder={d.positions.labelPlaceholder} required />
            </Field>
            <label className="flex items-start gap-3 text-sm">
              <input id="position-canValidate" type="checkbox" name="canValidate" className="mt-0.5 h-5 w-5 flex-none accent-[var(--p)]" />
              <span>
                <span className="font-semibold">{d.positions.canValidate}</span>
                <span className="block text-mute">{d.positions.canValidateHint}</span>
              </span>
            </label>
            <SubmitButton>
              <Plus className="h-4 w-4" />
              {d.common.add}
            </SubmitButton>
          </ActionForm>
        </SlideOver>
      )}
    </>
  );
}
