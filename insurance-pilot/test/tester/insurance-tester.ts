import { expect } from "vitest";
import { shown } from "./names";
import type { InsuranceApis } from "@/insurance/application/api";
import type { Clock } from "@/insurance/application/spi";
import { DomainError, type DomainErrorCode } from "@/insurance/domain/errors";
import type { AidStatus, EventStatus, Id, Ledger } from "@/insurance/domain/model";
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

/** Anciens postes fixes, gardés comme raccourcis de scénario : chacun devient un poste libre (R24, R27). */
export type RoleAlias = "PRESIDENT" | "TREASURER" | "SECRETARY_GENERAL" | "AUDITOR" | "CENSOR";
export const ROLE_LABELS: Record<RoleAlias, { label: string; canValidate: boolean }> = {
  PRESIDENT: { label: "Président", canValidate: false },
  TREASURER: { label: "Trésorier", canValidate: true },
  SECRETARY_GENERAL: { label: "Secrétaire général", canValidate: false },
  AUDITOR: { label: "Commissaire aux comptes", canValidate: true },
  CENSOR: { label: "Censeur", canValidate: false },
};

export interface EventSpec {
  amount: number;
  delay: number;
  fixedShare?: number | null;
  activeFrom?: string | null;
  transport?: number | null;
  penalty?: number | null;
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
  private posts = new Map<string, Id>();

  abstract clear(): Promise<void>;

  protected resetAliases() {
    this.names.clear();
    this.labels.clear();
    this.posts.clear();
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
  async ceiling(effectiveMonth: Month, amount: number, extras: { transport?: number; penalty?: number } = {}) {
    await this.apis.config.setCeiling({ effectiveMonth, amount, ...extras });
  }

  async fund(suggestedMonthly: number) {
    await this.apis.config.setupFund({ suggestedMonthly });
  }

  // ----- Association (R46, R73) -----
  async renameAssociation(name: string) {
    await this.apis.association.rename(name);
  }

  async shortAmounts(on: boolean) {
    await this.apis.association.setShortAmounts(on);
  }

  async settings() {
    return this.apis.association.get();
  }

  async setup() {
    return this.apis.association.setup();
  }

  // ----- Membres -----
  private phones = 0;

  /** « Prénom Nom » : le premier mot est le prénom, le reste le nom (R51). Téléphone unique généré. */
  static split(name: string) {
    const [firstName = "", ...rest] = name.trim().split(/\s+/);
    return { firstName, lastName: rest.join(" ") };
  }

  nextPhone() {
    this.phones += 1;
    return `69${String(this.phones).padStart(7, "0")}`;
  }

  async member(
    name: string,
    opts: { opening?: number; diaspora?: boolean; post?: string; openingFund?: number; joinedMonth?: Month; phone?: string | null; email?: string | null } = {},
  ) {
    const m = await this.apis.members.register({
      ...InsuranceTester.split(name),
      phone: opts.phone === undefined ? this.nextPhone() : opts.phone,
      email: opts.email ?? null,
      joinedMonth: opts.joinedMonth ?? "2026-01",
      openingInsurance: opts.opening ?? 0,
      openingFund: opts.openingFund,
      diaspora: opts.diaspora,
      positionId: opts.post ? this.postId(opts.post) : null,
    });
    this.names.set(m.name, m.id);
    if (m.name !== name) this.names.set(name, m.id);
    return m.id;
  }

  async checkIdentity(name: string, fields: { phone?: string | null; email?: string | null; except?: string } = {}) {
    return this.apis.members.checkIdentity({
      ...InsuranceTester.split(name),
      phone: fields.phone ?? this.nextPhone(),
      email: fields.email ?? null,
      exceptId: fields.except ? this.id(fields.except) : undefined,
    });
  }

  async members(names: string[], opening = 0) {
    for (const n of names) await this.member(n, { opening });
  }

  async updateMember(name: string, patch: { name?: string; phone?: string | null; email?: string | null; diaspora?: boolean }) {
    const current = (await this.apis.members.list()).find((m) => m.id === this.id(name))!;
    await this.apis.members.update(this.id(name), {
      ...(patch.name ? InsuranceTester.split(patch.name) : { firstName: current.firstName, lastName: current.lastName }),
      phone: patch.phone === undefined ? current.phone : patch.phone,
      email: patch.email === undefined ? current.email : patch.email,
      diaspora: patch.diaspora,
    });
    if (patch.name) this.names.set(patch.name, this.id(name));
  }

  async importMembers(month: Month, rows: { name: string; opening: number; openingFund?: number; post?: string; since?: string; phone?: string | null; email?: string | null }[]) {
    const created = await this.apis.members.importMembers({
      month,
      rows: rows.map((r) => ({
        ...InsuranceTester.split(r.name),
        phone: r.phone ?? null,
        email: r.email ?? null,
        openingInsurance: r.opening,
        openingFund: r.openingFund,
        position: r.post ? { positionId: this.postId(r.post), startDate: r.since ?? `${month}-01` } : null,
      })),
    });
    for (const m of created) this.names.set(`${m.firstName} ${m.lastName}`.trim(), m.id);
  }

  // ----- Postes (R24 à R26) -----
  postId(label: string): Id {
    const id = this.posts.get(label);
    if (!id) throw new Error(`Poste inconnu dans le scénario : ${label}`);
    return id;
  }

  async post(label: string, canValidate = false) {
    const p = await this.apis.positions.create({ label, canValidate });
    this.posts.set(label, p.id);
    return p.id;
  }

  async installDefaultPositions() {
    await this.apis.positions.installDefaults();
  }

  async installDefaultEvents() {
    await this.apis.events.installDefaults();
  }

  async memberNames() {
    return (await this.apis.members.list()).map((m) => m.name);
  }

  async events() {
    return this.apis.events.list();
  }

  async positions() {
    return this.apis.positions.list();
  }

  async updatePost(label: string, patch: { label?: string; canValidate?: boolean }) {
    const current = (await this.apis.positions.list()).find((p) => p.id === this.postId(label))!;
    await this.apis.positions.update(current.id, { label: patch.label ?? current.label, canValidate: patch.canValidate ?? current.canValidate });
    if (patch.label) this.posts.set(patch.label, current.id);
  }

  async assign(name: string, post: string, startDate = this.isoToday()) {
    const a = await this.apis.positions.assign({ positionId: this.postId(post), memberId: this.id(name), startDate });
    return a.id;
  }

  async endAssignment(assignmentId: Id, endDate: string) {
    await this.apis.positions.end(assignmentId, endDate);
  }

  /** Raccourci : affecte aujourd'hui des postes usuels (Trésorier, Commissaire aux comptes…), créés au besoin. */
  async roles(roles: Record<string, RoleAlias>) {
    for (const [name, role] of Object.entries(roles)) {
      const { label, canValidate } = ROLE_LABELS[role];
      if (!this.posts.has(label)) await this.post(label, canValidate);
      await this.assign(name, label);
    }
  }

  /** R71 : suppression définitive, nom tapé (par défaut le bon) et valideur. */
  async deleteMember(name: string, validator: string, confirmName = shown(name)) {
    await this.apis.members.remove(this.id(name), { validatorId: this.id(validator), confirmName });
  }

  async deletionPreview(name: string) {
    return this.apis.members.deletionPreview(this.id(name));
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
      transport: spec.transport,
      penalty: spec.penalty,
    });
    this.labels.set(label, e.id);
    return e.id;
  }

  /** R35 : seuls le libellé et la date d'activation se modifient directement. */
  async updateEvent(label: string, patch: { label?: string; activeFrom?: string | null }) {
    const current = (await this.apis.events.list()).find((e) => e.id === this.eventId(label))!;
    await this.apis.events.update(current.id, {
      label: patch.label ?? current.label,
      activeFrom: patch.activeFrom === undefined ? current.activeFrom : patch.activeFrom,
    });
    if (patch.label) this.labels.set(patch.label, current.id);
  }

  /** R35 : demande de modification des conditions, à partir d'un mois. */
  async requestChange(label: string, effectiveMonth: Month, patch: Partial<Pick<EventSpec, "amount" | "delay" | "fixedShare" | "transport" | "penalty">>, reason: string | null = null) {
    const current = (await this.apis.events.list()).find((e) => e.id === this.eventId(label))!;
    const q = await this.apis.changes.create({
      eventId: current.id,
      effectiveMonth,
      amount: patch.amount ?? current.amount,
      delayMonths: patch.delay ?? current.delayMonths,
      fixedShare: patch.fixedShare === undefined ? current.fixedShare : patch.fixedShare,
      transport: patch.transport === undefined ? current.transport : patch.transport,
      penalty: patch.penalty === undefined ? current.penalty : patch.penalty,
      reason,
    });
    return q.id;
  }

  async applyChange(changeId: Id, validator: string) {
    await this.apis.changes.apply(changeId, this.id(validator));
  }

  async rejectChange(changeId: Id, by: string, reason: string) {
    await this.apis.changes.reject(changeId, { rejectedById: this.id(by), reason });
  }

  /** Demande + application en une fois. */
  async changeEvent(label: string, effectiveMonth: Month, patch: Partial<Pick<EventSpec, "amount" | "delay" | "fixedShare" | "transport" | "penalty">>, validator: string) {
    const id = await this.requestChange(label, effectiveMonth, patch);
    await this.applyChange(id, validator);
    return id;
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

  async importHistory(rows: { name: string; month: Month; insurance?: number; fund?: number }[]) {
    await this.apis.contributions.importHistory({
      rows: rows.map((r) => ({ memberId: this.id(r.name), month: r.month, insurance: r.insurance ?? 0, fund: r.fund ?? 0 })),
    });
  }

  /** R62 : retire `amount` de la dernière ligne saisie à la main pour ce membre, ce mois, ce registre. */
  async reverse(name: string, month: Month, ledger: Ledger, amount: number, reason = "erreur de saisie", type: "CONTRIBUTION" | "OPENING" = "CONTRIBUTION") {
    const line = (await this.apis.contributions.lines(month))
      .filter((l) => l.memberId === this.id(name) && l.ledger === ledger && l.type === type && !l.reversesId)
      .at(-1);
    if (!line) throw new Error(`Aucune ligne ${ledger} ${type} pour ${name} en ${month}`);
    return this.apis.contributions.reverse({ ledger, movementId: line.movementId, amount, reason });
  }

  /** Pour les cas d'erreur : vise un mouvement par son id (ex. un correctif, une déduction). */
  async reverseMovement(ledger: Ledger, movementId: Id, amount: number, reason = "erreur") {
    return this.apis.contributions.reverse({ ledger, movementId, amount, reason });
  }

  async entryLines(month: Month) {
    return this.apis.contributions.lines(month);
  }

  // ----- Périodes de saisie (R56 à R61) -----
  async openPeriod(month: Month) {
    await this.apis.periods.open(month);
  }

  async closePeriod(month: Month, validator: string) {
    await this.apis.periods.close({ month, validatorId: this.id(validator) });
  }

  async reopenPeriod(month: Month, validator: string, reason = "oubli d'une cotisation") {
    await this.apis.periods.reopen({ month, validatorId: this.id(validator), reason });
  }

  async periodSummary(month: Month) {
    return this.apis.periods.summary(month);
  }

  // ----- Retraits d'excédent (R31 à R34) -----
  async requestWithdrawal(name: string, amount: number, note: string | null = null) {
    const w = await this.apis.withdrawals.create({ memberId: this.id(name), amount, note });
    return w.id;
  }

  async validateWithdrawal(id: Id, validator: string) {
    await this.apis.withdrawals.validate(id, this.id(validator));
  }

  async rejectWithdrawal(id: Id, by: string, reason: string) {
    await this.apis.withdrawals.reject(id, { rejectedById: this.id(by), reason });
  }

  async payWithdrawal(id: Id) {
    await this.apis.withdrawals.pay(id);
  }

  // ----- Demandes d'aide -----
  async requestAid(label: string, beneficiary: string, eventDate = this.isoToday(), delay?: { months: number; confirmed: boolean }, extras: { transport?: number; penalty?: number } = {}) {
    const aid = await this.apis.aids.create({
      eventId: this.eventId(label),
      memberId: this.id(beneficiary),
      eventDate,
      delayMonths: delay?.months,
      delayChangeConfirmed: delay?.confirmed,
      ...extras,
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

  // ----- Absents (R92, R93) -----
  /** Noms proposés absents (ou confirmés, une fois le pointage fait). */
  async proposedAbsents(aidId: Id) {
    return (await this.apis.aids.attendance(aidId)).rows.filter((r) => r.absent).map((r) => r.name);
  }

  async attendanceNames(aidId: Id) {
    return (await this.apis.aids.attendance(aidId)).rows.map((r) => r.name);
  }

  async confirmAbsents(aidId: Id, names: string[], validator: string) {
    await this.apis.aids.recordAttendance(aidId, { absentIds: names.map((n) => this.id(n)), validatorId: this.id(validator) });
  }

  /** R41 : aide en cours reprise d'avant l'application. */
  async importAid(label: string, beneficiary: string, spec: { paidMonth: Month; delay: number; share: number; paid: number; activeMembers: number; eventDate?: string }) {
    const aid = await this.apis.aids.importInProgress({
      eventId: this.eventId(label),
      memberId: this.id(beneficiary),
      eventDate: spec.eventDate ?? `${spec.paidMonth}-01`,
      paidMonth: spec.paidMonth,
      delayMonths: spec.delay,
      sharePerMember: spec.share,
      paidAmount: spec.paid,
      activeMembers: spec.activeMembers,
    });
    return aid.id;
  }

  /** Demande + validation + encaissement en une fois (pour préparer un GIVEN). */
  async paidAid(label: string, beneficiary: string, validator: string, eventDate?: string) {
    const id = await this.requestAid(label, beneficiary, eventDate);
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
    const [members, events, aids, association, journal, positions, withdrawals, changes, periods, setup] = await Promise.all([
      this.apis.members.list(),
      this.apis.events.list(),
      this.apis.aids.list(),
      this.apis.reports.association(reportMonth),
      this.apis.reports.journal(reportMonth),
      this.apis.positions.list(),
      this.apis.withdrawals.list(),
      this.apis.changes.list(),
      this.apis.periods.state(),
      this.apis.association.setup(),
    ]);
    const memberSummaries = new Map(
      await Promise.all(members.map(async (m) => [m.name, await this.apis.reports.member(m.id, reportMonth)] as const)),
    );
    const grid = await this.apis.reports.grid({ from: "2026-01", to: reportMonth });
    return new InsuranceTesterResult({ dashboard, members, events, aids, association, journal, memberSummaries, grid, positions, withdrawals, changes, periods, setup, settings: await this.apis.association.get() });
  }

  async aidStatus(aidId: Id): Promise<AidStatus> {
    return (await this.apis.aids.list()).find((a) => a.id === aidId)!.status;
  }

  private isoToday() {
    const d = this.clock.now();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
}
