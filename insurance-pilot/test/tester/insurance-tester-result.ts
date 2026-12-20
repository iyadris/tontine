import { expect } from "vitest";
import type {
  AidView,
  AssociationSummary,
  DashboardView,
  EventView,
  GridView,
  JournalKind,
  JournalView,
  MemberSummary,
  MemberView,
} from "@/insurance/application/api";
import type { AidStatus, Id } from "@/insurance/domain/model";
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
}

/** Assertions métier chaînables, sur une photo lue par les ports entrants (jamais par les repositories). */
export class InsuranceTesterResult {
  constructor(private readonly s: Snapshot) {}

  private member(name: string): MemberView {
    const m = this.s.members.find((x) => x.name === name);
    expect(m, `membre ${name}`).toBeDefined();
    return m!;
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

  memberRole(name: string, role: MemberView["role"]) {
    expect(this.member(name).role).toBe(role);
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

  eventLocked(label: string, locked = true) {
    const e = this.s.events.find((x) => x.label === label);
    expect(e, `événement ${label}`).toBeDefined();
    expect(e!.locked, `${label} verrouillé`).toBe(locked);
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

  report(expected: Partial<Pick<AssociationSummary, "netBalance" | "negativeMembers" | "monthDeductions" | "deductions12" | "paidAmount12" | "paidCount12" | "assurableMembers" | "activeMembers" | "monthContributions" | "assurabilityRate">>) {
    const picked = Object.fromEntries(Object.keys(expected).map((k) => [k, this.s.association[k as keyof AssociationSummary]]));
    expect(picked).toEqual(expected);
    return this;
  }

  journalTotal(kind: JournalKind, amount: number) {
    expect(this.s.journal.totals[kind], `journal ${kind}`).toBe(amount);
    return this;
  }

  memberMonth(name: string, month: Month, expected: Partial<{ contributions: number; deductions: number; balanceEnd: number; assurable: boolean; fundIn: number; fundBalanceEnd: number; opening: number }>) {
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
