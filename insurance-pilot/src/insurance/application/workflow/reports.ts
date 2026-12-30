import type { AidRequest, FundMovement, InsuranceMovement, Member } from "../../domain/model";
import { addMonths, monthOfIsoDate, monthRange, type Month } from "../../domain/month";
import {
  aidsInProgress,
  assurableTimeline,
  assurableValueAt,
  attendanceState,
  ceilingAt,
  fundBalance,
  insuranceBalance,
  isAssurable,
  signedInsurance,
  situationOf,
} from "../../domain/rules";
import type {
  AssociationSummary,
  InProgressAid,
  InsuranceReportApi,
  JournalEntry,
  JournalKind,
  MemberMonthLine,
} from "../api";
import type { Repositories } from "../spi";
import { holdsOn } from "../../domain/rules";
import { currentMonth, mustGet, today, type WorkflowContext } from "./context";
import { groupBy, loadAidViews, loadMemberViews, loadWithdrawalViews } from "./views";

const sumOf = <T>(items: T[], pick: (t: T) => number) => items.reduce((s, t) => s + pick(t), 0);
const ofType = (list: InsuranceMovement[], type: InsuranceMovement["type"], month?: Month) =>
  sumOf(list.filter((m) => m.type === type && (!month || m.month === month)), (m) => m.amount);
const fundOfType = (list: FundMovement[], type: FundMovement["type"], month?: Month) =>
  sumOf(list.filter((m) => m.type === type && (!month || m.month === month)), (m) => m.amount);

async function loadAll(r: Repositories) {
  const [members, ceilings, aids, events, ins, fund, cashFund, withdrawals, changes] = await Promise.all([
    r.members.list(),
    r.ceilings.list(),
    r.aids.list(),
    r.events.list(),
    r.insuranceMovements.list(),
    r.fundMovements.list(),
    r.fund.get(),
    r.withdrawals.list(),
    r.changeRequests.list(),
  ]);
  return { members, ceilings, aids, events, ins, fund, cashFund, withdrawals, changes };
}

/** Entrées du fonds : ouverture comprise. */
const fundIn = (list: FundMovement[], month?: Month) => fundOfType(list, "CONTRIBUTION", month) + fundOfType(list, "OPENING", month);

function inProgress(aids: AidRequest[], month: Month, events: { id: string; label: string }[], members: Member[]): InProgressAid[] {
  const label = new Map(events.map((e) => [e.id, e.label]));
  const name = new Map(members.map((m) => [m.id, m.name]));
  return aidsInProgress(aids, month)
    .map((a) => ({
      aidId: a.id,
      eventLabel: label.get(a.eventId) ?? "?",
      memberName: name.get(a.memberId) ?? "?",
      sharePerMember: a.payout!.sharePerMember,
      paidMonth: a.payout!.paidMonth,
      endMonth: a.payout!.endMonth,
    }))
    .sort((a, b) => a.endMonth.localeCompare(b.endMonth));
}

export function insuranceReportWorkflow(ctx: WorkflowContext): InsuranceReportApi {
  return {
    dashboard: () =>
      ctx.uow.read(async (r) => {
        const month = currentMonth(ctx);
        const d = await loadAll(r);
        const views = await loadMemberViews(r, month, today(ctx));
        const active = views.filter((m) => m.status === "ACTIVE");
        return {
          month,
          ceiling: ceilingAt(d.ceilings, month),
          assurableValue: assurableValueAt(d.ceilings, d.aids, month),
          timeline: assurableTimeline(d.ceilings, d.aids, month, 12),
          inProgress: inProgress(d.aids, month, d.events, d.members),
          activeMembers: active.length,
          assurableMembers: active.filter((m) => m.assurable).length,
          pendingCount: d.aids.filter((a) => a.status === "PENDING").length,
          validatedCount: d.aids.filter((a) => a.status === "VALIDATED").length,
          openWithdrawals: d.withdrawals.filter((w) => w.status === "PENDING" || w.status === "VALIDATED").length,
          pendingChanges: d.changes.filter((q) => q.status === "PENDING").length,
          attendanceToConfirm: d.aids.filter((a) => attendanceState(a, today(ctx)) === "OPEN").length,
          fundTotal: fundBalance(d.fund),
          insuranceTotal: insuranceBalance(d.ins),
          monthContributions: ofType(d.ins, "CONTRIBUTION", month),
          monthFund: fundOfType(d.fund, "CONTRIBUTION", month),
        };
      }),

    // R22 : calculs réels (déductions, montants versés, solde net avec négatifs).
    association: (month) =>
      ctx.uow.read(async (r): Promise<AssociationSummary> => {
        const d = await loadAll(r);
        const value = assurableValueAt(d.ceilings, d.aids, month);
        const insBy = groupBy(d.ins, (m) => m.memberId);
        const active = d.members.filter((m) => m.status === "ACTIVE");
        const balances = d.members.map((m) => insuranceBalance(insBy.get(m.id) ?? [], month));
        const assurable = active.filter((m) => isAssurable(insuranceBalance(insBy.get(m.id) ?? [], month), value)).length;
        const window = monthRange(addMonths(month, -11), month);
        const inWindow = (m: Month) => m >= window[0]! && m <= month;
        const paid12 = d.aids.filter((a) => a.status === "PAID" && a.payout && inWindow(a.payout.paidMonth));
        const byStatus = { PENDING: 0, VALIDATED: 0, PAID: 0, REJECTED: 0 };
        for (const a of d.aids) byStatus[a.status]++;
        return {
          month,
          ceiling: ceilingAt(d.ceilings, month),
          assurableValue: value,
          inProgress: inProgress(d.aids, month, d.events, d.members),
          activeMembers: active.length,
          assurableMembers: assurable,
          assurabilityRate: active.length ? Math.round((assurable * 1000) / active.length) / 10 : 0,
          monthContributions: ofType(d.ins, "CONTRIBUTION", month),
          monthDeductions: ofType(d.ins, "DEDUCTION", month),
          contributions12: sumOf(d.ins.filter((m) => m.type === "CONTRIBUTION" && inWindow(m.month)), (m) => m.amount),
          deductions12: sumOf(d.ins.filter((m) => m.type === "DEDUCTION" && inWindow(m.month)), (m) => m.amount),
          withdrawals12: sumOf(d.ins.filter((m) => m.type === "WITHDRAWAL" && inWindow(m.month)), (m) => m.amount),
          penalties12: sumOf(d.ins.filter((m) => m.type === "PENALTY" && inWindow(m.month)), (m) => m.amount),
          netBalance: sumOf(balances, (b) => b),
          negativeMembers: balances.filter((b) => b < 0).length,
          byStatus,
          paidAmount12: sumOf(paid12, (a) => a.payout!.paidAmount),
          paidCount12: paid12.length,
          rejectedCount12: d.aids.filter((a) => a.status === "REJECTED" && a.rejectedAt && inWindow(monthOfIsoDate(a.rejectedAt))).length,
          history12: window.map((m) => ({
            month: m,
            contributions: ofType(d.ins, "CONTRIBUTION", m),
            deductions: ofType(d.ins, "DEDUCTION", m),
            aidsPaid: sumOf(d.aids.filter((a) => a.payout?.paidMonth === m), (a) => a.payout!.paidAmount),
            value: assurableValueAt(d.ceilings, d.aids, m),
          })),
        };
      }),

    // R23
    member: (memberId, month) =>
      ctx.uow.read(async (r) => {
        const d = await loadAll(r);
        const views = await loadMemberViews(r, currentMonth(ctx), today(ctx));
        const member = await mustGet(Promise.resolve(views.find((m) => m.id === memberId) ?? null), "member", memberId);
        const ins = d.ins.filter((m) => m.memberId === memberId);
        const fund = d.fund.filter((m) => m.memberId === memberId);
        const first = [member.joinedMonth, ...ins.map((m) => m.month), ...fund.map((m) => m.month)].sort()[0]!;
        const lines: MemberMonthLine[] = monthRange(first, month).map((m) => {
          const balanceEnd = insuranceBalance(ins, m);
          const value = assurableValueAt(d.ceilings, d.aids, m);
          return {
            month: m,
            opening: ofType(ins, "OPENING", m),
            contributions: ofType(ins, "CONTRIBUTION", m),
            fromFund: ofType(ins, "FROM_FUND", m),
            deductions: ofType(ins, "DEDUCTION", m),
            withdrawals: ofType(ins, "WITHDRAWAL", m),
            penalties: ofType(ins, "PENALTY", m),
            balanceEnd,
            assurableValue: value,
            assurable: isAssurable(balanceEnd, value),
            fundIn: fundIn(fund, m),
            fundOut: fundOfType(fund, "TO_INSURANCE", m),
            fundBalanceEnd: fundBalance(fund, m),
          };
        });
        const aids = await loadAidViews(r, currentMonth(ctx), today(ctx), d.aids.filter((a) => a.memberId === memberId));
        const withdrawals = await loadWithdrawalViews(r, currentMonth(ctx), today(ctx), d.withdrawals.filter((w) => w.memberId === memberId));
        const [assignments, positions] = await Promise.all([r.assignments.list(), r.positions.list()]);
        const label = new Map(positions.map((p) => [p.id, p.label]));
        return {
          withdrawals,
          assignments: assignments
            .filter((a) => a.memberId === memberId)
            .map((a) => ({ ...a, memberName: member.name, current: holdsOn(a, today(ctx)), positionLabel: label.get(a.positionId) ?? "?" }))
            .sort((a, b) => b.startDate.localeCompare(a.startDate)),
          member,
          month,
          assurableValue: assurableValueAt(d.ceilings, d.aids, month),
          totalContributions: ofType(ins, "CONTRIBUTION") + ofType(ins, "FROM_FUND"),
          totalDeductions: ofType(ins, "DEDUCTION"),
          lines: lines.reverse(),
          aids,
          suggestedFund: d.cashFund?.suggestedMonthly ?? null,
        };
      }),

    grid: ({ from, to }) =>
      ctx.uow.read(async (r) => {
        const d = await loadAll(r);
        const months = monthRange(from, to);
        const values = months.map((m) => ({ month: m, ceiling: ceilingAt(d.ceilings, m), value: assurableValueAt(d.ceilings, d.aids, m) }));
        const insBy = groupBy(d.ins, (m) => m.memberId);
        const fundBy = groupBy(d.fund, (m) => m.memberId);
        const rows = [...d.members]
          .sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === "ACTIVE" ? -1 : 1))
          .map((member) => {
            const ins = insBy.get(member.id) ?? [];
            const fund = fundBy.get(member.id) ?? [];
            return {
              member,
              cells: values.map(({ month, value, ceiling }) => {
                const balance = insuranceBalance(ins, month);
                return {
                  month,
                  insurance: ofType(ins, "CONTRIBUTION", month) + ofType(ins, "FROM_FUND", month) + ofType(ins, "OPENING", month),
                  fund: fundIn(fund, month),
                  fundBalance: fundBalance(fund, month),
                  fundOut: fundOfType(fund, "TO_INSURANCE", month),
                  deductions: ofType(ins, "DEDUCTION", month) + ofType(ins, "WITHDRAWAL", month) + ofType(ins, "PENALTY", month),
                  withdrawals: ofType(ins, "WITHDRAWAL", month),
                  penalties: ofType(ins, "PENALTY", month),
                  balance,
                  assurable: isAssurable(balance, value),
                  situation: situationOf(balance, value, ceiling),
                  member: month >= member.joinedMonth,
                };
              }),
            };
          });
        return { months, values, suggestedFund: d.cashFund?.suggestedMonthly ?? null, rows };
      }),

    journal: (month) =>
      ctx.uow.read(async (r) => {
        const d = await loadAll(r);
        const name = new Map(d.members.map((m) => [m.id, m.name]));
        const label = new Map(d.events.map((e) => [e.id, e.label]));
        const entries: JournalEntry[] = [
          ...d.ins
            .filter((m) => m.month === month)
            .map((m) => ({
              at: m.at,
              kind: m.type as JournalKind,
              memberId: m.memberId,
              memberName: name.get(m.memberId) ?? "?",
              amount: signedInsurance(m),
              note: m.note,
            })),
          ...d.fund
            .filter((m) => m.month === month)
            .map((m) => ({
              at: m.at,
              kind: (m.type === "CONTRIBUTION" ? "FUND_IN" : m.type === "OPENING" ? "FUND_OPENING" : "FUND_OUT") as JournalKind,
              memberId: m.memberId,
              memberName: name.get(m.memberId) ?? "?",
              amount: m.type === "TO_INSURANCE" ? -m.amount : m.amount,
              note: m.note,
            })),
          ...d.aids
            .filter((a) => a.origin === "REQUEST" && a.payout?.paidMonth === month)
            .map((a) => ({
              at: a.payout!.paidAt,
              kind: "AID_PAID" as JournalKind,
              memberId: a.memberId,
              memberName: name.get(a.memberId) ?? "?",
              amount: a.payout!.paidAmount,
              note: label.get(a.eventId) ?? null,
            })),
        ].sort((a, b) => b.at.localeCompare(a.at));
        const totals = { OPENING: 0, CONTRIBUTION: 0, DEDUCTION: 0, FROM_FUND: 0, WITHDRAWAL: 0, PENALTY: 0, FUND_OPENING: 0, FUND_IN: 0, FUND_OUT: 0, AID_PAID: 0 };
        // Un correctif (signe inverse) diminue le total de son type.
        for (const e of entries) totals[e.kind] += e.amount;
        for (const k of Object.keys(totals) as JournalKind[]) totals[k] = Math.abs(totals[k]);
        const corrections = (await r.corrections.list({ month })).map((c) => ({ ...c, memberName: name.get(c.memberId) ?? "?" })).sort((a, b) => b.at.localeCompare(a.at));
        return { month, entries, totals, assurableValue: assurableValueAt(d.ceilings, d.aids, month), corrections };
      }),
  };
}
