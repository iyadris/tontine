import { Banknote, Inbox, Plus, Wallet } from "lucide-react";
import type { WithdrawalView } from "@/insurance/application/api";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money } from "@/i18n/format";
import { insurance } from "@/server/container";
import { ActionForm, SubmitButton } from "@/ui/client";
import { WithdrawalForm } from "./withdrawal-form";
import { ButtonLink, EmptyState, PageHeader, pickTab, SlideOver, StatusTabs } from "@/ui";
import { RejectForm, ValidatorForm } from "@/ui/validator-form";
import { validatorsFrom, type Validator } from "@/ui/validators";
import { createWithdrawal, payWithdrawal, rejectWithdrawal, validateWithdrawal } from "@app/actions";
import { AssurableValue } from "@/ui/assurable-value";
import { Guide } from "@/ui/guide";
import { setupTips } from "@/ui/setup-tips";
import { Validated } from "@/ui/validated";

export const dynamic = "force-dynamic";

const columns = ["PENDING", "VALIDATED", "PAID", "REJECTED"] as const;

export default async function WithdrawalsPage({ searchParams }: { searchParams: Promise<{ tab?: string; member?: string; new?: string }> }) {
  const sp = await searchParams;
  const tab = pickTab(sp.tab, columns);
  const d = await getDict();
  const api = await insurance();
  const setup = await api.association.setup();
  const [withdrawals, members, config] = await Promise.all([api.withdrawals.list(), api.members.list(), api.config.get()]);
  const active = members.filter((m) => m.status === "ACTIVE");
  // R32 : l'excédent libre retire les retraits déjà en cours du membre.
  const reserved = (id: string) => withdrawals.filter((w) => w.memberId === id && (w.status === "PENDING" || w.status === "VALIDATED")).reduce((s, w) => s + w.amount, 0);
  const withExcess = active
    .map((m) => ({ id: m.id, name: m.name, balance: m.balance, available: Math.max(0, m.excess - reserved(m.id)) }))
    .filter((m) => m.available > 0)
    .sort((a, b) => b.available - a.available);
  const validators = validatorsFrom(active);
  const list = withdrawals.filter((w) => w.status === tab);

  return (
    <>
      <PageHeader
        title={d.withdrawals.title}
        subtitle={d.withdrawals.subtitle}
        actions={
          <ButtonLink href={`/insurance/withdrawals?tab=${tab}&new=1`} scroll={false}>
            <Plus className="h-4 w-4" />
            {d.lists.newWithdrawal}
          </ButtonLink>
        }
      />
      <AssurableValue d={d} config={config} />
      <Guide d={d} tips={setupTips(d, setup, withdrawals.some((w) => w.status === "PENDING") ? [] : ["validators"], "/insurance/withdrawals")} className="mb-5" />
      <div>

        <div className="flex min-w-0 flex-col gap-4">
          <StatusTabs
            label={d.withdrawals.title}
            current={tab}
            href={(k) => `/insurance/withdrawals?tab=${k}`}
            items={columns.map((s) => ({ key: s, label: d.withdrawals.columns[s], count: withdrawals.filter((w) => w.status === s).length }))}
          />
          {list.length === 0 ? (
            <EmptyState icon={withdrawals.length === 0 ? <Wallet className="h-6 w-6" /> : <Inbox className="h-6 w-6" />} title={d.withdrawals.emptyTab} />
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {list.map((w) => (
                <WithdrawalCard key={w.id} d={d} w={w} validators={validators} />
              ))}
            </div>
          )}
        </div>
      </div>
      {(sp.new === "1" || sp.member) && (
        <SlideOver title={d.withdrawals.create} closeHref={`/insurance/withdrawals?tab=${tab}`} closeLabel={d.lists.close}>
          {withExcess.length === 0 ? (
            <p className="text-sm text-mute">{fmt(d.withdrawals.noExcess, { c: money(d, config.currentCeiling) })}</p>
          ) : (
            <WithdrawalForm d={d} action={createWithdrawal} members={withExcess} ceiling={config.currentCeiling} initialId={sp.member} successHref="/insurance/withdrawals?tab=PENDING" />
          )}
        </SlideOver>
      )}
    </>
  );
}

function WithdrawalCard({ d, w, validators }: { d: Dict; w: WithdrawalView; validators: Validator[] }) {
  return (
    <article className="rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgba(14,34,56,.05)]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-bold">{w.memberName}</div>
          <div className="text-xs text-mute">
            {fmt(d.withdrawals.requestedOn, { d: dateLabel(d, w.createdAt) })}
            {w.note && ` · ${w.note}`}
          </div>
        </div>
        <div className="tabular text-lg font-extrabold">{money(d, w.amount)}</div>
      </div>
      {(w.status === "PENDING" || w.status === "VALIDATED") && (
        <div className={`mt-1 text-xs ${w.amount > w.excessNow ? "font-semibold text-bad" : "text-mute"}`}>{fmt(d.withdrawals.excessNow, { a: money(d, w.excessNow) })}</div>
      )}

      {w.status === "PENDING" && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          <ValidatorForm
            d={d}
            action={validateWithdrawal}
            id={w.id}
            validators={validators.filter((v) => v.id !== w.memberId)}
            confirmPrefix={d.withdrawals.confirmValidate}
            submitLabel={d.aids.validate}
          />
          <RejectForm d={d} action={rejectWithdrawal} id={w.id} validators={validators} />
        </div>
      )}

      {w.status === "VALIDATED" && (
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
          <div className="text-xs text-mute">
            {d.aids.validator} : <span className="font-semibold text-ink">{w.validatorName}</span>
          </div>
          <ActionForm action={payWithdrawal} className="flex flex-col gap-2">
            <input type="hidden" name="id" value={w.id} />
            <p className="rounded-lg bg-primary-soft px-3 py-2 text-xs leading-relaxed text-primary-strong">
              {fmt(d.withdrawals.payPreview, { a: money(d, w.amount), name: w.memberName, e: money(d, w.excessNow) })}
            </p>
            <Validated>
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input id={`confirm-pay-${w.id}`} type="checkbox" required className="h-4 w-4 accent-[var(--p)]" />
                {d.withdrawals.confirmPay}
              </label>
            </Validated>
            <SubmitButton>
              <Banknote className="h-4 w-4" />
              {d.withdrawals.pay}
            </SubmitButton>
          </ActionForm>
          <RejectForm d={d} action={rejectWithdrawal} id={w.id} validators={validators} />
        </div>
      )}

      {w.status === "PAID" && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-ok">
          {fmt(d.withdrawals.paid, { d: dateLabel(d, w.paidAt!) })}
          <span className="block text-mute">
            {d.aids.validator} : {w.validatorName}
          </span>
        </p>
      )}

      {w.status === "REJECTED" && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-mute">
          {d.aids.rejectedBy} {w.rejectedByName} : <span className="text-bad">{w.rejectionReason}</span>
        </p>
      )}
    </article>
  );
}
