import { ArrowLeft, BadgeCheck, Briefcase, ChevronDown, PencilLine, Plus, Save, UserPlus } from "lucide-react";
import Link from "next/link";
import { isoDateOf } from "@/insurance/domain/month";
import type { PositionView } from "@/insurance/application/api";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Avatar, Badge, ButtonLink, Card, EmptyState, Field, Input, PageHeader, Select, SlideOver } from "@/ui";
import { assignPosition, createPosition, endAssignment, updatePosition } from "@app/actions";
import { Guide } from "@/ui/guide";
import { safeFrom, withParams } from "@/ui/return-to";
import { setupTips } from "@/ui/setup-tips";

export const dynamic = "force-dynamic";

export default async function PositionsPage({ searchParams }: { searchParams: Promise<{ new?: string; assign?: string; edit?: string; end?: string; from?: string }> }) {
  const sp = await searchParams;
  const from = safeFrom(sp.from);
  const base = withParams("/members/positions", { from });
  const d = await getDict();
  const api = await insurance();
  const setup = await api.association.setup();
  const [positions, members] = await Promise.all([api.positions.list(), api.members.list()]);
  const active = members.filter((m) => m.status === "ACTIVE");
  const today = isoDateOf(new Date());
  const assigning = positions.find((p) => p.id === sp.assign);
  const editing = positions.find((p) => p.id === sp.edit);
  const ending = positions.flatMap((p) => p.holders.map((h) => ({ ...h, label: p.label }))).find((h) => h.id === sp.end);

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
      {positions.length === 0 ? (
        <EmptyState icon={<Briefcase className="h-6 w-6" />} title={d.positions.empty} hint={d.positions.emptyHint} />
      ) : (
        <Card className="divide-y divide-line/70 p-0">
          {positions.map((p) => (
            <PositionRow key={p.id} d={d} p={p} base={base} />
          ))}
        </Card>
      )}

      {assigning && (
        <SlideOver title={d.positions.assign} subtitle={assigning.label} closeHref={base} closeLabel={d.lists.close}>
          <ActionForm action={assignPosition} successHref={base} className="flex flex-col gap-4">
            <input type="hidden" name="positionId" value={assigning.id} />
            <Field label={d.withdrawals.member}>
              <Select id="assign-member" name="memberId" required defaultValue="">
                <option value="" disabled>
                  {d.withdrawals.chooseMember}
                </option>
                {active
                  .filter((m) => !assigning.holders.some((h) => h.memberId === m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label={d.positions.since}>
              <Input id="assign-since" name="startDate" type="date" defaultValue={today} required />
            </Field>
            <SubmitButton>
              <UserPlus className="h-4 w-4" />
              {d.positions.assign}
            </SubmitButton>
          </ActionForm>
        </SlideOver>
      )}

      {ending && (
        <SlideOver title={d.positions.endTitle} subtitle={`${ending.memberName} · ${ending.label}`} closeHref={base} closeLabel={d.lists.close}>
          <ActionForm action={endAssignment} successHref={base} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={ending.id} />
            <Field label={d.positions.endDate}>
              <Input id="end-date" name="endDate" type="date" min={ending.startDate} defaultValue={today} required />
            </Field>
            <SubmitButton variant="danger">{d.positions.end}</SubmitButton>
          </ActionForm>
        </SlideOver>
      )}

      {editing && (
        <SlideOver title={d.positions.edit} subtitle={editing.label} closeHref={base} closeLabel={d.lists.close}>
          <ActionForm action={updatePosition} successHref={base} resetOnSuccess={false} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={editing.id} />
            <Field label={d.positions.label}>
              <Input id="edit-label" name="label" defaultValue={editing.label} required />
            </Field>
            <CanValidate d={d} id="edit-canValidate" defaultChecked={editing.canValidate} />
            <SubmitButton>
              <Save className="h-4 w-4" />
              {d.common.save}
            </SubmitButton>
          </ActionForm>
        </SlideOver>
      )}

      {sp.new === "1" && (
        <SlideOver title={d.positions.create} closeHref={base} closeLabel={d.lists.close}>
          <ActionForm action={createPosition} successHref={base} className="flex flex-col gap-4">
            <Field label={d.positions.label}>
              <Input id="position-label" name="label" placeholder={d.positions.labelPlaceholder} required />
            </Field>
            <CanValidate d={d} id="position-canValidate" />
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

function CanValidate({ d, id, defaultChecked }: { d: Dict; id: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input id={id} type="checkbox" name="canValidate" defaultChecked={defaultChecked} className="mt-0.5 h-5 w-5 flex-none accent-[var(--p)]" />
      <span>
        <span className="font-semibold">{d.positions.canValidate}</span>
        <span className="block text-mute">{d.positions.canValidateHint}</span>
      </span>
    </label>
  );
}

/** R88 : une ligne par poste, le droit de valider toujours visible ; déroulée, ses titulaires et son historique. */
function PositionRow({ d, p, base }: { d: Dict; p: PositionView; base: string }) {
  const past = p.history.filter((a) => !a.current);
  const names = p.holders.slice(0, 2).map((h) => h.memberName).join(", ");
  const more = p.holders.length - 2;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 hover:bg-primary-soft/30 sm:flex-nowrap [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-5 w-5 flex-none -rotate-90 text-mute transition-transform group-open:rotate-0" />
        <div className="min-w-0 basis-[calc(100%-2rem)] sm:flex-1 sm:basis-auto">
          <div className="truncate font-semibold">{p.label}</div>
          <div className="truncate text-xs text-mute">{p.holders.length === 0 ? d.positions.noHolder : more > 0 ? `${names} +${more}` : names}</div>
        </div>
        <span className="ml-8 flex-1 sm:ml-0 sm:flex-none">
          {p.canValidate ? (
            <Badge tone="primary">
              <BadgeCheck className="h-3 w-3" />
              {d.positions.validates}
            </Badge>
          ) : (
            <Badge>{d.positions.noValidate}</Badge>
          )}
        </span>
        <ButtonLink href={withParams(base, { assign: p.id })} scroll={false} variant="soft" className="min-h-9 px-3 text-sm" aria-label={`${d.positions.assign} · ${p.label}`}>
          <UserPlus className="h-4 w-4" />
          <span className="hidden sm:inline">{d.positions.assignShort}</span>
        </ButtonLink>
      </summary>
      <div className="border-t border-line/60 bg-bg/60 px-4 py-2 text-sm sm:pl-12">
        <ul>
          {p.holders.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-1.5">
              <Avatar name={a.memberName} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <Link href={`/members/${a.memberId}`} className="font-semibold hover:text-primary">
                  {a.memberName}
                </Link>
                <div className="text-xs text-mute">{a.endDate ? fmt(d.positions.period, { a: dateLabel(d, a.startDate), b: dateLabel(d, a.endDate) }) : fmt(d.positions.from, { d: dateLabel(d, a.startDate) })}</div>
              </div>
              {!a.endDate && (
                <Link href={withParams(base, { end: a.id })} scroll={false} className="inline-flex min-h-9 items-center font-semibold text-bad hover:underline">
                  {d.positions.end}
                </Link>
              )}
            </li>
          ))}
          {past.map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-x-4 py-1.5 text-mute">
              <span>{a.memberName}</span>
              <span>{a.endDate ? fmt(d.positions.period, { a: dateLabel(d, a.startDate), b: dateLabel(d, a.endDate) }) : fmt(d.positions.future, { d: dateLabel(d, a.startDate) })}</span>
            </li>
          ))}
        </ul>
        <Link href={withParams(base, { edit: p.id })} scroll={false} className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-primary hover:underline">
          <PencilLine className="h-3.5 w-3.5" />
          {d.positions.edit}
        </Link>
      </div>
    </details>
  );
}
