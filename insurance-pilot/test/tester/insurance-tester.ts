import { expect } from "vitest";
import type { InsuranceApis } from "@/insurance/application/api";
import type { Clock } from "@/insurance/application/spi";
import { DomainError, type DomainErrorCode } from "@/insurance/domain/errors";
import type { AidStatus, EventStatus, Id, MemberRole } from "@/insurance/domain/model";
import type { Month } from "@/insurance/domain/month";
import { InsuranceTesterResult } from "./insurance-tester-result";

/** Horloge réglable : une vraie implémentation du port Clock, pas un mock. */
export class SettableClock implements Clock {
  private current = new Date(2026, 0, 15, 10, 0, 0);
  now = () => new Date(this.current);
  set(isoDate: string) {
    const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
    this.current = new Date(y, m - 1, d, 10, 0, 0);
  }
}

export interface EventSpec {
  amount: number;
  delay: number;
  fixedShare?: number | null;
  activeFrom?: string | null;
}

/**
 * Le « comment » des scénarios. Les UseCase parlent métier (noms de membres,
 * libellés) ; le tester traduit en appels sur les ports entrants.
 */
export abstract class InsuranceTester {
  protected abstract apis: InsuranceApis;
  protected readonly clock = new SettableClock();
  private names = new Map<string, Id>();
  private labels = new Map<string, Id>();

  abstract clear(): Promise<void>;

  protected resetAliases() {
    this.names.clear();
    this.labels.clear();
    this.clock.set("2026-01-15");
  }

  id(name: string): Id {
    const id = this.names.get(name);
    if (!id) throw new Error(`Membre inconnu dans le scénario : ${name}`);
    return id;
  }

  eventId(label: string): Id {
    const id = this.labels.get(label);
    if (!id) throw new Error(`Événement inconnu dans le scénario : ${label}`);
    return id;
  }

  // ----- Temps -----
  today(isoDate: string) {
    this.clock.set(isoDate);
    return this;
  }

  // ----- Configuration -----
  async ceiling(effectiveMonth: Month, amount: number) {
    await this.apis.config.setCeiling({ effectiveMonth, amount });
  }

  async fund(suggestedMonthly: number) {
    await this.apis.config.setupFund({ suggestedMonthly });
  }

  // ----- Membres -----
  async member(name: string, opts: { opening?: number; joinedMonth?: Month; role?: MemberRole } = {}) {
    const m = await this.apis.members.add({
      name,
      phone: null,
      role: opts.role,
      joinedMonth: opts.joinedMonth ?? "2026-01",
      openingInsurance: opts.opening ?? 0,
    });
    this.names.set(name, m.id);
    return m.id;
  }

  async members(names: string[], opening = 0) {
    for (const n of names) await this.member(n, { opening });
  }

  /** Attribue des postes (trésorier, commissaire aux comptes…). */
  async roles(roles: Record<string, MemberRole>) {
    for (const [name, role] of Object.entries(roles)) {
      await this.apis.members.update(this.id(name), { name, phone: null, role });
    }
  }

  async importMembers(month: Month, rows: { name: string; opening: number; role?: MemberRole }[]) {
    const created = await this.apis.members.importMembers({
      month,
      rows: rows.map((r) => ({ name: r.name, phone: null, role: r.role, openingInsurance: r.opening })),
    });
    for (const m of created) this.names.set(m.name, m.id);
  }

  async deactivate(name: string) {
    await this.apis.members.setStatus(this.id(name), "INACTIVE");
  }

  // ----- Événements -----
  async event(label: string, spec: EventSpec) {
    const e = await this.apis.events.create({
      label,
      amount: spec.amount,
      delayMonths: spec.delay,
      activeFrom: spec.activeFrom ?? null,
      fixedShare: spec.fixedShare ?? null,
    });
    this.labels.set(label, e.id);
    return e.id;
  }

  async updateEvent(label: string, patch: Partial<EventSpec> & { label?: string }) {
    const current = (await this.apis.events.list()).find((e) => e.id === this.eventId(label))!;
    await this.apis.events.update(current.id, {
      label: patch.label ?? current.label,
      amount: patch.amount ?? current.amount,
      delayMonths: patch.delay ?? current.delayMonths,
      activeFrom: patch.activeFrom === undefined ? current.activeFrom : patch.activeFrom,
      fixedShare: patch.fixedShare === undefined ? current.fixedShare : patch.fixedShare,
    });
    if (patch.label) this.labels.set(patch.label, current.id);
  }

  async eventStatus(label: string, status: EventStatus) {
    await this.apis.events.setStatus(this.eventId(label), status);
  }

  // ----- Cotisations et fonds -----
  async contribute(month: Month, name: string, amounts: { insurance?: number; fund?: number }) {
    await this.apis.contributions.recordMonth({
      month,
      entries: [{ memberId: this.id(name), insurance: amounts.insurance ?? 0, fund: amounts.fund ?? 0 }],
    });
  }

  async transferFund(name: string, amount: number) {
    await this.apis.contributions.transferFundToInsurance({ memberId: this.id(name), amount, note: "force majeure" });
  }

  // ----- Demandes d'aide -----
  async requestAid(label: string, beneficiary: string, eventDate = this.isoToday(), delay?: { months: number; confirmed: boolean }) {
    const aid = await this.apis.aids.create({
      eventId: this.eventId(label),
      memberId: this.id(beneficiary),
      eventDate,
      delayMonths: delay?.months,
      delayChangeConfirmed: delay?.confirmed,
    });
    return aid.id;
  }

  async validateAid(aidId: Id, validator: string) {
    await this.apis.aids.validate(aidId, this.id(validator));
  }

  async rejectAid(aidId: Id, by: string, reason: string) {
    await this.apis.aids.reject(aidId, { rejectedById: this.id(by), reason });
  }

  async payAid(aidId: Id) {
    await this.apis.aids.pay(aidId);
  }

  /** Demande + validation + encaissement en une fois (pour préparer un GIVEN). */
  async paidAid(label: string, beneficiary: string, validator: string) {
    const id = await this.requestAid(label, beneficiary);
    await this.validateAid(id, validator);
    await this.payAid(id);
    return id;
  }

  // ----- Erreurs -----
  async expectError(code: DomainErrorCode, action: () => Promise<unknown>) {
    const error = await action().then(
      () => null,
      (e: unknown) => e,
    );
    expect(error, `attendu ${code}`).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
  }

  // ----- Résultat -----
  async result(month?: Month): Promise<InsuranceTesterResult> {
    const dashboard = await this.apis.reports.dashboard();
    const reportMonth = month ?? dashboard.month;
    const [members, events, aids, association, journal] = await Promise.all([
      this.apis.members.list(),
      this.apis.events.list(),
      this.apis.aids.list(),
      this.apis.reports.association(reportMonth),
      this.apis.reports.journal(reportMonth),
    ]);
    const memberSummaries = new Map(
      await Promise.all(members.map(async (m) => [m.name, await this.apis.reports.member(m.id, reportMonth)] as const)),
    );
    const grid = await this.apis.reports.grid({ from: "2026-01", to: reportMonth });
    return new InsuranceTesterResult({ dashboard, members, events, aids, association, journal, memberSummaries, grid });
  }

  async aidStatus(aidId: Id): Promise<AidStatus> {
    return (await this.apis.aids.list()).find((a) => a.id === aidId)!.status;
  }

  private isoToday() {
    const d = this.clock.now();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
}
