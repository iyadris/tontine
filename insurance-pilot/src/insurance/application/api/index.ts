import type {
  AidRequest,
  Amount,
  CashFund,
  CeilingVersion,
  EventStatus,
  Id,
  InsurableEvent,
  Member,
  MemberRole,
  MemberStatus,
  Payout,
} from "../../domain/model";
import type { Month } from "../../domain/month";

/** Ports entrants : ce que l'interface (BFF) a le droit de demander. */

// ---------- Vues ----------

export interface ConfigView {
  currentMonth: Month;
  ceilings: CeilingVersion[];
  currentCeiling: Amount;
  assurableValue: Amount;
  fund: CashFund | null;
}

export interface EventView extends InsurableEvent {
  locked: boolean;
  usableToday: boolean;
  /** Montant versé si la part est fixe, avec les membres actifs d'aujourd'hui (R8). */
  fixedPayoutPreview: Amount | null;
}

export interface MemberView extends Member {
  balance: Amount;
  fundBalance: Amount;
  assurable: boolean;
  missing: Amount;
}

export interface AidView extends AidRequest {
  eventLabel: string;
  /** Délai prévu par l'événement (pour signaler un délai revu). */
  plannedDelayMonths: number;
  memberName: string;
  validatorName: string | null;
  rejectedByName: string | null;
  /** Le bénéficiaire est-il assurable maintenant ? (pour valider) */
  beneficiaryAssurableNow: boolean;
}

export interface TimelinePoint {
  month: Month;
  ceiling: Amount;
  value: Amount;
}

export interface InProgressAid {
  aidId: Id;
  eventLabel: string;
  memberName: string;
  sharePerMember: Amount;
  paidMonth: Month;
  endMonth: Month;
}

export interface DashboardView {
  month: Month;
  ceiling: Amount;
  assurableValue: Amount;
  timeline: TimelinePoint[];
  inProgress: InProgressAid[];
  activeMembers: number;
  assurableMembers: number;
  pendingCount: number;
  validatedCount: number;
  fundTotal: Amount;
  insuranceTotal: Amount;
  monthContributions: Amount;
  monthFund: Amount;
}

export interface AssociationSummary {
  month: Month;
  ceiling: Amount;
  assurableValue: Amount;
  inProgress: InProgressAid[];
  activeMembers: number;
  assurableMembers: number;
  assurabilityRate: number;
  monthContributions: Amount;
  monthDeductions: Amount;
  contributions12: Amount;
  deductions12: Amount;
  /** Somme de tous les soldes, négatifs compris. */
  netBalance: Amount;
  negativeMembers: number;
  byStatus: Record<AidRequest["status"], number>;
  paidAmount12: Amount;
  paidCount12: number;
  rejectedCount12: number;
  history12: { month: Month; contributions: Amount; deductions: Amount; aidsPaid: Amount; value: Amount }[];
}

export interface MemberMonthLine {
  month: Month;
  opening: Amount;
  contributions: Amount;
  fromFund: Amount;
  deductions: Amount;
  balanceEnd: Amount;
  assurableValue: Amount;
  assurable: boolean;
  fundIn: Amount;
  fundOut: Amount;
  fundBalanceEnd: Amount;
}

export interface MemberSummary {
  member: MemberView;
  month: Month;
  assurableValue: Amount;
  totalContributions: Amount;
  totalDeductions: Amount;
  lines: MemberMonthLine[];
  aids: AidView[];
  suggestedFund: Amount | null;
}

export interface GridCell {
  month: Month;
  insurance: Amount;
  fund: Amount;
  deductions: Amount;
  balance: Amount;
  assurable: boolean;
  member: boolean;
}

export interface GridView {
  months: Month[];
  values: TimelinePoint[];
  suggestedFund: Amount | null;
  rows: { member: Member; cells: GridCell[] }[];
}

export type JournalKind = "OPENING" | "CONTRIBUTION" | "DEDUCTION" | "FROM_FUND" | "FUND_IN" | "FUND_OUT" | "AID_PAID";

export interface JournalEntry {
  at: string;
  kind: JournalKind;
  memberName: string;
  amount: Amount;
  note: string | null;
}

export interface JournalView {
  month: Month;
  entries: JournalEntry[];
  totals: Record<JournalKind, Amount>;
  assurableValue: Amount;
}

// ---------- Commandes ----------

export interface EventInput {
  label: string;
  amount: Amount;
  delayMonths: number;
  activeFrom: string | null;
  fixedShare: Amount | null;
}

export interface ImportRow {
  name: string;
  phone: string | null;
  role?: MemberRole;
  openingInsurance: Amount;
}

export interface MonthEntry {
  memberId: Id;
  insurance: Amount;
  fund: Amount;
}

// ---------- Ports ----------

export interface InsuranceConfigApi {
  get(): Promise<ConfigView>;
  setCeiling(input: { effectiveMonth: Month; amount: Amount }): Promise<CeilingVersion>;
  setupFund(input: { suggestedMonthly: Amount }): Promise<CashFund>;
}

export interface InsurableEventApi {
  list(): Promise<EventView[]>;
  create(input: EventInput): Promise<InsurableEvent>;
  update(id: Id, input: EventInput): Promise<InsurableEvent>;
  setStatus(id: Id, status: EventStatus): Promise<InsurableEvent>;
}

export interface MemberApi {
  list(): Promise<MemberView[]>;
  add(input: { name: string; phone: string | null; role?: MemberRole; joinedMonth: Month; openingInsurance: Amount }): Promise<Member>;
  importMembers(input: { month: Month; rows: ImportRow[] }): Promise<Member[]>;
  update(id: Id, input: { name: string; phone: string | null; role: MemberRole }): Promise<Member>;
  setStatus(id: Id, status: MemberStatus): Promise<Member>;
}

export interface ContributionApi {
  recordMonth(input: { month: Month; entries: MonthEntry[] }): Promise<{ insurance: number; fund: number }>;
  transferFundToInsurance(input: { memberId: Id; amount: Amount; note: string | null }): Promise<void>;
}

export interface AidRequestApi {
  list(): Promise<AidView[]>;
  /**
   * `delayMonths` absent = délai prévu par l'événement. Un autre délai exige
   * `delayChangeConfirmed` (R11b).
   */
  create(input: { eventId: Id; memberId: Id; eventDate: string; delayMonths?: number; delayChangeConfirmed?: boolean }): Promise<AidRequest>;
  validate(id: Id, validatorId: Id): Promise<AidRequest>;
  reject(id: Id, input: { rejectedById: Id; reason: string }): Promise<AidRequest>;
  previewPayout(id: Id): Promise<Payout>;
  pay(id: Id): Promise<AidRequest>;
}

export interface InsuranceReportApi {
  dashboard(): Promise<DashboardView>;
  association(month: Month): Promise<AssociationSummary>;
  member(memberId: Id, month: Month): Promise<MemberSummary>;
  grid(input: { from: Month; to: Month }): Promise<GridView>;
  journal(month: Month): Promise<JournalView>;
}

export interface InsuranceApis {
  config: InsuranceConfigApi;
  events: InsurableEventApi;
  members: MemberApi;
  contributions: ContributionApi;
  aids: AidRequestApi;
  reports: InsuranceReportApi;
}
