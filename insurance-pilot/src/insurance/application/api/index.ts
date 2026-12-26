import type {
  AidRequest,
  AssociationSettings,
  OpeningWaiver,
  Amount,
  CashFund,
  CeilingVersion,
  Correction,
  EventChangeRequest,
  EventStatus,
  EventTerms,
  Id,
  InsurableEvent,
  Ledger,
  Member,
  MemberStatus,
  Payout,
  PeriodEvent,
  Position,
  PositionAssignment,
  Withdrawal,
} from "../../domain/model";
import type { Month } from "../../domain/month";
import type { IdentityConflict } from "../../domain/identity";
import type { PeriodState } from "../../domain/rules";

export type { IdentityConflict };

/** Ports entrants : ce que l'interface (BFF) a le droit de demander. */

// ---------- Vues ----------

export interface ConfigView {
  currentMonth: Month;
  ceilings: CeilingVersion[];
  currentCeiling: Amount;
  assurableValue: Amount;
  fund: CashFund | null;
}

/** Les champs financiers sont les conditions en vigueur ce mois-ci (R38). */
export interface EventView extends InsurableEvent {
  usableToday: boolean;
  /** Montant versé si la part est fixe, avec les membres actifs d'aujourd'hui (R8). */
  fixedPayoutPreview: Amount | null;
  /** Versions à venir (mois d'effet futur). */
  upcoming: (EventTerms & { effectiveMonth: Month })[];
  /** Historique complet : origine puis versions. */
  history: (EventTerms & { effectiveMonth: Month | null })[];
  pendingChangeId: Id | null;
}

export interface MemberPosition {
  id: Id;
  label: string;
  canValidate: boolean;
}

export interface MemberView extends Member {
  /** R50 : exception d'ouverture, avec le nom de qui l'a autorisée. */
  waiver: (OpeningWaiver & { authorizedByName: string }) | null;
  balance: Amount;
  fundBalance: Amount;
  assurable: boolean;
  missing: Amount;
  /** R31 : au-dessus du plafond du mois. */
  excess: Amount;
  /** Postes tenus aujourd'hui. */
  positions: MemberPosition[];
  /** R26 : peut valider aujourd'hui. */
  canValidate: boolean;
}

export interface AssignmentView extends PositionAssignment {
  memberName: string;
  current: boolean;
}

export interface PositionView extends Position {
  holders: AssignmentView[];
  history: AssignmentView[];
}

export interface WithdrawalView extends Withdrawal {
  memberName: string;
  /** Excédent du membre aujourd'hui. */
  excessNow: Amount;
  validatorName: string | null;
  rejectedByName: string | null;
}

export interface ChangeRequestView extends EventChangeRequest {
  eventLabel: string;
  /** Conditions qui seraient en vigueur au mois d'effet sans cette demande. */
  before: EventTerms;
  /** R36 : null si éligible, sinon le code d'erreur qui bloque. */
  blockedBy: "CHANGE_BACKDATED" | "CHANGE_UNCHANGED" | null;
  validatorName: string | null;
  rejectedByName: string | null;
}

/** R62 : une ligne saisie à la main (ouverture ou cotisation), ou un correctif (montant négatif). */
export interface EntryLine {
  ledger: Ledger;
  movementId: Id;
  memberId: Id;
  memberName: string;
  month: Month;
  type: "OPENING" | "CONTRIBUTION";
  amount: Amount;
  at: string;
  /** Motif d'un correctif. */
  note: string | null;
  /** Ligne corrigée par ce correctif. */
  reversesId: Id | null;
  /** Ce qu'on peut encore retirer de la ligne (0 pour un correctif). */
  remaining: Amount;
}

/** R56 à R60 */
export interface PeriodEventView extends PeriodEvent {
  byName: string | null;
}

export interface PeriodView {
  month: Month;
  status: "OPEN" | "CLOSED";
  events: PeriodEventView[];
}

export interface PeriodsView extends PeriodState {
  currentMonth: Month;
  /** Du plus récent au plus ancien. */
  periods: PeriodView[];
}

export interface PeriodSummary {
  month: Month;
  insurance: Amount;
  fund: Amount;
  lines: number;
  /** Membres actifs attendus ce mois-là. */
  members: number;
  missing: { memberId: Id; name: string }[];
}

export interface CorrectionView extends Correction {
  memberName: string;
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
  openWithdrawals: number;
  pendingChanges: number;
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
  withdrawals12: Amount;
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
  withdrawals: Amount;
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
  withdrawals: WithdrawalView[];
  assignments: (AssignmentView & { positionLabel: string })[];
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

export type JournalKind =
  | "OPENING"
  | "CONTRIBUTION"
  | "DEDUCTION"
  | "FROM_FUND"
  | "WITHDRAWAL"
  | "FUND_OPENING"
  | "FUND_IN"
  | "FUND_OUT"
  | "AID_PAID";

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
  corrections: CorrectionView[];
}

/** R47 : un point de la liste de contrôle. */
export type ReadinessKey = "MEMBERS" | "EVENT" | "FUND" | "CEILING" | "VALIDATORS";

export interface ReadinessCheck {
  key: ReadinessKey;
  ok: boolean;
  current: number;
  required: number;
}

export interface OpeningCandidate {
  memberId: Id;
  name: string;
  joinedMonth: Month;
  /** Solde assurance déjà là (reprise). */
  balance: Amount;
}

export interface InsuranceModuleView {
  settings: AssociationSettings;
  checks: ReadinessCheck[];
  /** Points 1 à 5 réunis : on peut passer à l'étape des montants d'ouverture. */
  ready: boolean;
  /** Membres actifs, pour l'étape des montants d'ouverture (R48). */
  candidates: OpeningCandidate[];
  currentMonth: Month;
}

// ---------- Commandes ----------

/** R51 */
export interface IdentityFields {
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
}

/** R50 */
export interface WaiverInput {
  authorizedById: Id;
  reason: string;
}

export interface RegisterMemberInput extends IdentityFields {
  joinedMonth: Month;
  openingInsurance: Amount;
  openingFund?: Amount;
  waiver?: WaiverInput | null;
}

/** R48 : montant d'ouverture d'un membre à l'activation. */
export interface ActivationOpening {
  memberId: Id;
  /** Ajouté au solde déjà présent. */
  amount: Amount;
  waiver?: WaiverInput | null;
}

export interface EventInput {
  label: string;
  amount: Amount;
  delayMonths: number;
  activeFrom: string | null;
  fixedShare: Amount | null;
}

/** R39 : une ligne de reprise. */
export interface ImportRow {
  firstName: string;
  lastName: string;
  phone: string | null;
  email?: string | null;
  openingInsurance: Amount;
  openingFund?: Amount;
  position?: { positionId: Id; startDate: string } | null;
}

/** R40 : une ligne d'historique. */
export interface HistoryRow {
  memberId: Id;
  month: Month;
  insurance: Amount;
  fund: Amount;
}

/** R41 : une aide en cours reprise. */
export interface ImportedAidInput {
  eventId: Id;
  memberId: Id;
  eventDate: string;
  paidMonth: Month;
  delayMonths: number;
  sharePerMember: Amount;
  paidAmount: Amount;
  activeMembers: number;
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
  /** R35 : seuls le libellé et la date d'activation se modifient directement. */
  update(id: Id, input: { label: string; activeFrom: string | null }): Promise<InsurableEvent>;
  setStatus(id: Id, status: EventStatus): Promise<InsurableEvent>;
}

/** R35 à R37 */
export interface EventChangeApi {
  list(): Promise<ChangeRequestView[]>;
  create(input: EventTerms & { eventId: Id; effectiveMonth: Month; reason: string | null }): Promise<EventChangeRequest>;
  apply(id: Id, validatorId: Id): Promise<EventChangeRequest>;
  reject(id: Id, input: { rejectedById: Id; reason: string }): Promise<EventChangeRequest>;
}

export interface MemberApi {
  list(): Promise<MemberView[]>;
  /** R52 : conflits d'unicité, pour l'étape Identité de l'assistant (ne lève pas d'erreur d'unicité). */
  checkIdentity(input: IdentityFields & { exceptId?: Id }): Promise<IdentityConflict[]>;
  /** R49 à R53 */
  register(input: RegisterMemberInput): Promise<Member>;
  importMembers(input: { month: Month; rows: ImportRow[] }): Promise<Member[]>;
  update(id: Id, input: IdentityFields): Promise<Member>;
  setStatus(id: Id, status: MemberStatus): Promise<Member>;
  /** R71 : ce que la suppression définitive emporterait, et ce qui l'empêche. */
  deletionPreview(id: Id): Promise<DeletionPreview>;
  /** R71 : suppression définitive, nom tapé et confirmée par un valideur. */
  remove(id: Id, input: { validatorId: Id; confirmName: string }): Promise<void>;
}

export type DeletionBlock = "VALIDATED_FOR_OTHERS" | "PAID_AID_BENEFICIARY";

export interface DeletionPreview {
  memberId: Id;
  name: string;
  counts: { insurance: number; fund: number; aids: number; withdrawals: number; positions: number };
  blockedBy: DeletionBlock | null;
}

/** R24, R25 */
export interface PositionApi {
  list(): Promise<PositionView[]>;
  create(input: { label: string; canValidate: boolean }): Promise<Position>;
  update(id: Id, input: { label: string; canValidate: boolean }): Promise<Position>;
  assign(input: { positionId: Id; memberId: Id; startDate: string }): Promise<PositionAssignment>;
  end(assignmentId: Id, endDate: string): Promise<PositionAssignment>;
}

export interface ContributionApi {
  recordMonth(input: { month: Month; entries: MonthEntry[] }): Promise<{ insurance: number; fund: number }>;
  /** R40 : tout ou rien. */
  importHistory(input: { rows: HistoryRow[] }): Promise<{ insurance: number; fund: number }>;
  transferFundToInsurance(input: { memberId: Id; amount: Amount; note: string | null }): Promise<void>;
  /** Lignes saisies à la main pour un mois, correctifs compris. */
  lines(month: Month): Promise<EntryLine[]>;
  /** R62 : retire tout ou partie d'une ligne du mois ouvert par une ligne négative. */
  reverse(input: { ledger: Ledger; movementId: Id; amount: Amount; reason: string }): Promise<EntryLine>;
  /** Corrections d'avant R62 (historique). */
  corrections(month?: Month): Promise<CorrectionView[]>;
}

/** R56 à R60 */
export interface PeriodApi {
  state(): Promise<PeriodsView>;
  open(month: Month): Promise<PeriodEvent>;
  summary(month: Month): Promise<PeriodSummary>;
  close(input: { month: Month; validatorId: Id }): Promise<PeriodEvent>;
  reopen(input: { month: Month; validatorId: Id; reason: string }): Promise<PeriodEvent>;
}

/** R31 à R34 */
export interface WithdrawalApi {
  list(): Promise<WithdrawalView[]>;
  create(input: { memberId: Id; amount: Amount; note: string | null }): Promise<Withdrawal>;
  validate(id: Id, validatorId: Id): Promise<Withdrawal>;
  reject(id: Id, input: { rejectedById: Id; reason: string }): Promise<Withdrawal>;
  pay(id: Id): Promise<Withdrawal>;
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
  /** R41 */
  importInProgress(input: ImportedAidInput): Promise<AidRequest>;
}

export interface InsuranceReportApi {
  dashboard(): Promise<DashboardView>;
  association(month: Month): Promise<AssociationSummary>;
  member(memberId: Id, month: Month): Promise<MemberSummary>;
  grid(input: { from: Month; to: Month }): Promise<GridView>;
  journal(month: Month): Promise<JournalView>;
}

/** R42 à R48 */
export interface AssociationApi {
  get(): Promise<AssociationSettings>;
  rename(name: string): Promise<AssociationSettings>;
  insuranceModule(): Promise<InsuranceModuleView>;
  activateInsurance(input: { startMonth: Month; openings: ActivationOpening[] }): Promise<AssociationSettings>;
}

export interface InsuranceApis {
  association: AssociationApi;
  periods: PeriodApi;
  config: InsuranceConfigApi;
  events: InsurableEventApi;
  changes: EventChangeApi;
  members: MemberApi;
  positions: PositionApi;
  contributions: ContributionApi;
  aids: AidRequestApi;
  withdrawals: WithdrawalApi;
  reports: InsuranceReportApi;
}
