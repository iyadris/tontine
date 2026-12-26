import { expect } from "vitest";
import type {
  AidView,
  AssociationSummary,
  ChangeRequestView,
  DashboardView,
  EventView,
  GridView,
  InsuranceModuleView,
  ReadinessKey,
  JournalKind,
  JournalView,
  MemberSummary,
  MemberView,
  PeriodsView,
  PositionView,
  WithdrawalView,
} from "@/insurance/application/api";
import type { AidStatus, ChangeRequestStatus, Id, WithdrawalStatus } from "@/insurance/domain/model";
import type { Month } from "@/insurance/domain/month";

interface Snapshot {
  dashboard: DashboardView;
  members: MemberView[];
  events: EventView[];
  aids: AidView[];
  association: AssociationSummary;
  journal: JournalView;
  memberSummaries: Map<string, MemberSummary>;
  grid: GridView;
  positions: PositionView[];
  withdrawals: WithdrawalView[];
  changes: ChangeRequestView[];
  periods: PeriodsView;
  module: InsuranceModuleView;
}

/** Assertions métier chaînables, sur une photo lue par les ports entrants (jamais par les repositories). */
export class InsuranceTesterResult {
  constructor(private readonly s: Snapshot) {}

  private member(name: string): MemberView {
    const m = this.s.members.find((x) => x.name === name);
    expect(m, `membre ${name}`).toBeDefined();
    return m!;
  }

  // ----- Module Assurance (R47, R48) -----
  insuranceActive(expected = true, startMonth?: Month) {
    expect(this.s.module.settings.insuranceActive, "module Assurance actif").toBe(expected);
    if (startMonth) expect(this.s.module.settings.insuranceStartMonth).toBe(startMonth);
    return this;
  }

  /** Les points de la liste de contrôle, réglés ou non. */
  checklist(expected: Partial<Record<ReadinessKey, boolean>>) {
    const actual = Object.fromEntries(this.s.module.checks.filter((c) => c.key in expected).map((c) => [c.key, c.ok]));
    expect(actual).toEqual(expected);
    return this;
  }

  readyToActivate(expected = true) {
    expect(this.s.module.ready).toBe(expected);
    return this;
  }

  associationName(name: string) {
    expect(this.s.module.settings.name).toBe(name);
    return this;
  }

  // ----- Identité et exception d'ouverture (R50 à R52) -----
  identityOf(name: string, expected: Partial<Pick<MemberView, "firstName" | "lastName" | "phone" | "email">>) {
    expect(this.member(name)).toMatchObject(expected);
    return this;
  }

  waiverOf(name: string, expected: { by: string; reason: string; required: number; opened: number } | null) {
    const w = this.member(name).waiver;
    expect(w ? { by: w.authorizedByName, reason: w.reason, required: w.required, opened: w.opened } : null).toEqual(expected);
    return this;
  }

  assurableValueIs(amount: number) {
    expect(this.s.dashboard.assurableValue, "valeur assurable du mois courant").toBe(amount);
    return this;
  }

  /** Les marches prévues de la valeur assurable (R1, R2). */
  timelineIs(expected: Record<Month, number>) {
    const actual = Object.fromEntries(
      this.s.dashboard.timeline.filter((p) => p.month in expected).map((p) => [p.month, p.value]),
    );
    expect(actual).toEqual(expected);
    return this;
  }

  /** Valeur assurable d'un mois passé, lue dans la grille (R67 : l'historique ne bouge pas). */
  gridValue(month: Month, amount: number) {
    const v = this.s.grid.values.find((x) => x.month === month);
    expect(v?.value, `valeur assurable de ${month}`).toBe(amount);
    return this;
  }

    ceilingIs(amount: number) {
    expect(this.s.dashboard.ceiling).toBe(amount);
    return this;
  }

  balanceOf(name: string, amount: number) {
    expect(this.member(name).balance, `solde assurance de ${name}`).toBe(amount);
    return this;
  }

  fundBalanceOf(name: string, amount: number) {
    expect(this.member(name).fundBalance, `solde fonds de ${name}`).toBe(amount);
    return this;
  }

  assurable(name: string, expected = true) {
    expect(this.member(name).assurable, `${name} assurable`).toBe(expected);
    return this;
  }

  missingFor(name: string, amount: number) {
    expect(this.member(name).missing).toBe(amount);
    return this;
  }

  memberStatus(name: string, status: MemberView["status"]) {
    expect(this.member(name).status).toBe(status);
    return this;
  }

  /** Postes tenus aujourd'hui (R25). */
  positionsOf(name: string, labels: string[]) {
    expect(this.member(name).positions.map((p) => p.label).sort(), `postes de ${name}`).toEqual([...labels].sort());
    return this;
  }

  canValidate(name: string, expected = true) {
    expect(this.member(name).canValidate, `${name} peut valider`).toBe(expected);
    return this;
  }

  holdersOf(post: string, names: string[]) {
    const p = this.s.positions.find((x) => x.label === post);
    expect(p, `poste ${post}`).toBeDefined();
    expect(p!.holders.map((h) => h.memberName).sort()).toEqual([...names].sort());
    return this;
  }

  postHistoryCount(post: string, n: number) {
    expect(this.s.positions.find((x) => x.label === post)?.history).toHaveLength(n);
    return this;
  }

  excessOf(name: string, amount: number) {
    expect(this.member(name).excess, `excédent de ${name}`).toBe(amount);
    return this;
  }

  withdrawal(id: Id, status: WithdrawalStatus) {
    expect(this.s.withdrawals.find((w) => w.id === id)?.status).toBe(status);
    return this;
  }

  withdrawalValidator(id: Id, name: string) {
    expect(this.s.withdrawals.find((w) => w.id === id)?.validatorName).toBe(name);
    return this;
  }

  change(id: Id, status: ChangeRequestStatus) {
    expect(this.s.changes.find((q) => q.id === id)?.status).toBe(status);
    return this;
  }

  changeBlockedBy(id: Id, code: ChangeRequestView["blockedBy"]) {
    expect(this.s.changes.find((q) => q.id === id)?.blockedBy).toBe(code);
    return this;
  }

  /** Conditions en vigueur ce mois-ci (R37). */
  eventTerms(label: string, expected: { amount?: number; delay?: number; fixedShare?: number | null }) {
    const e = this.s.events.find((x) => x.label === label);
    expect(e, `événement ${label}`).toBeDefined();
    const actual = { amount: e!.amount, delay: e!.delayMonths, fixedShare: e!.fixedShare };
    expect(Object.fromEntries(Object.keys(expected).map((k) => [k, actual[k as keyof typeof actual]]))).toEqual(expected);
    return this;
  }

  upcomingTerms(label: string, months: string[]) {
    expect(this.s.events.find((x) => x.label === label)?.upcoming.map((u) => u.effectiveMonth)).toEqual(months);
    return this;
  }

  // ----- Périodes (R56 à R61) -----
  /** Le mois ouvert, les mois clôturés, et le mois qu'on peut ouvrir ensuite. */
  periods(expected: { open: Month | null; closed?: Month[]; next?: Month | null }) {
    const { open, closed, next } = this.s.periods;
    expect({ open, ...(expected.closed ? { closed } : {}), ...(expected.next !== undefined ? { next } : {}) }).toEqual(expected);
    return this;
  }

  /** Qui a fait quoi sur un mois, dans l'ordre. */
  periodTrail(month: Month, expected: string[]) {
    const p = this.s.periods.periods.find((x) => x.month === month);
    expect(p?.events.map((e) => [e.action, e.byName, e.reason].filter(Boolean).join(" "))).toEqual(expected);
    return this;
  }

  aidOrigin(aidId: Id, origin: AidView["origin"]) {
    expect(this.s.aids.find((a) => a.id === aidId)?.origin).toBe(origin);
    return this;
  }

  memberJoined(name: string, month: Month) {
    expect(this.member(name).joinedMonth).toBe(month);
    return this;
  }

  memberCount(n: number) {
    expect(this.s.members).toHaveLength(n);
    return this;
  }

  eventAmount(label: string, amount: number) {
    expect(this.s.events.find((x) => x.label === label)!.amount).toBe(amount);
    return this;
  }

  fixedPayoutPreview(label: string, amount: number) {
    expect(this.s.events.find((x) => x.label === label)!.fixedPayoutPreview).toBe(amount);
    return this;
  }

  aid(aidId: Id, status: AidStatus) {
    expect(this.s.aids.find((a) => a.id === aidId)?.status).toBe(status);
    return this;
  }

  payout(aidId: Id, expected: { share: number; paid: number; activeMembers: number; endMonth?: Month }) {
    const p = this.s.aids.find((a) => a.id === aidId)?.payout;
    expect(p, "photo d'encaissement").toBeTruthy();
    expect({ share: p!.sharePerMember, paid: p!.paidAmount, activeMembers: p!.activeMembers, ...(expected.endMonth ? { endMonth: p!.endMonth } : {}) }).toEqual(expected);
    return this;
  }

  aidDelay(aidId: Id, chosen: number, planned: number) {
    const a = this.s.aids.find((x) => x.id === aidId);
    expect({ chosen: a?.delayMonths, planned: a?.plannedDelayMonths }).toEqual({ chosen, planned });
    return this;
  }

  validatorOf(aidId: Id, name: string) {
    expect(this.s.aids.find((a) => a.id === aidId)?.validatorName).toBe(name);
    return this;
  }

  report(expected: Partial<Pick<AssociationSummary, "withdrawals12" | "netBalance" | "negativeMembers" | "monthDeductions" | "deductions12" | "paidAmount12" | "paidCount12" | "assurableMembers" | "activeMembers" | "monthContributions" | "assurabilityRate">>) {
    const picked = Object.fromEntries(Object.keys(expected).map((k) => [k, this.s.association[k as keyof AssociationSummary]]));
    expect(picked).toEqual(expected);
    return this;
  }

  journalTotal(kind: JournalKind, amount: number) {
    expect(this.s.journal.totals[kind], `journal ${kind}`).toBe(amount);
    return this;
  }

  memberMonth(name: string, month: Month, expected: Partial<{ contributions: number; deductions: number; withdrawals: number; balanceEnd: number; assurable: boolean; fundIn: number; fundBalanceEnd: number; opening: number }>) {
    const line = this.s.memberSummaries.get(name)?.lines.find((l) => l.month === month);
    expect(line, `${name} ${month}`).toBeDefined();
    const picked = Object.fromEntries(Object.keys(expected).map((k) => [k, line![k as keyof typeof line]]));
    expect(picked).toEqual(expected);
    return this;
  }

  gridCell(name: string, month: Month, expected: Partial<{ insurance: number; fund: number; balance: number; assurable: boolean; member: boolean }>) {
    const row = this.s.grid.rows.find((r) => r.member.name === name);
    const cell = row?.cells.find((c) => c.month === month);
    expect(cell, `grille ${name} ${month}`).toBeDefined();
    const picked = Object.fromEntries(Object.keys(expected).map((k) => [k, cell![k as keyof typeof cell]]));
    expect(picked).toEqual(expected);
    return this;
  }
}
