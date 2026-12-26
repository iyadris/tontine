import type {
  AidRequest,
  AssociationSettings,
  OpeningWaiver,
  CashFund,
  CeilingVersion,
  Correction,
  EventChangeRequest,
  EventTermsVersion,
  FundMovement,
  Id,
  InsurableEvent,
  InsuranceMovement,
  Member,
  PeriodEvent,
  Position,
  PositionAssignment,
  Withdrawal,
} from "../../domain/model";
import type { Month } from "../../domain/month";

/** Ports sortants. Les adapters (mémoire, libsql) les implémentent. */

export interface MemberRepository {
  list(): Promise<Member[]>;
  get(id: Id): Promise<Member | null>;
  save(member: Member): Promise<void>;
  /** R71 : supprime le membre et tout ce qui lui appartient (mouvements, aides, retraits, postes, exceptions). */
  purge(id: Id): Promise<void>;
}

export interface PositionRepository {
  list(): Promise<Position[]>;
  get(id: Id): Promise<Position | null>;
  findByLabel(label: string): Promise<Position | null>;
  save(position: Position): Promise<void>;
}

export interface AssignmentRepository {
  list(): Promise<PositionAssignment[]>;
  get(id: Id): Promise<PositionAssignment | null>;
  save(assignment: PositionAssignment): Promise<void>;
}

export interface CeilingRepository {
  list(): Promise<CeilingVersion[]>;
  /** Remplace la version du même mois d'effet s'il en existe une. */
  save(version: CeilingVersion): Promise<void>;
}

export interface InsurableEventRepository {
  list(): Promise<InsurableEvent[]>;
  get(id: Id): Promise<InsurableEvent | null>;
  findByLabel(label: string): Promise<InsurableEvent | null>;
  save(event: InsurableEvent): Promise<void>;
}

export interface EventTermsRepository {
  list(): Promise<EventTermsVersion[]>;
  /** Remplace la version du même événement et du même mois d'effet s'il en existe une. */
  save(version: EventTermsVersion): Promise<void>;
}

export interface EventChangeRequestRepository {
  list(): Promise<EventChangeRequest[]>;
  get(id: Id): Promise<EventChangeRequest | null>;
  save(request: EventChangeRequest): Promise<void>;
}

export interface AidRequestRepository {
  list(): Promise<AidRequest[]>;
  get(id: Id): Promise<AidRequest | null>;
  save(aid: AidRequest): Promise<void>;
}

export interface WithdrawalRepository {
  list(): Promise<Withdrawal[]>;
  get(id: Id): Promise<Withdrawal | null>;
  save(withdrawal: Withdrawal): Promise<void>;
}

export interface MovementFilter {
  memberId?: Id;
  month?: Month;
}

export interface InsuranceMovementRepository {
  list(filter?: MovementFilter): Promise<InsuranceMovement[]>;
  get(id: Id): Promise<InsuranceMovement | null>;
  /** Les mouvements ne se modifient ni ne se suppriment : un correctif est une nouvelle ligne (R62). */
  add(movements: InsuranceMovement[]): Promise<void>;
}

export interface CashFundRepository {
  get(): Promise<CashFund | null>;
  save(fund: CashFund): Promise<void>;
}

export interface FundMovementRepository {
  list(filter?: MovementFilter): Promise<FundMovement[]>;
  get(id: Id): Promise<FundMovement | null>;
  add(movements: FundMovement[]): Promise<void>;
}

/** Historique des corrections d'avant R62, en lecture seule. */
export interface CorrectionRepository {
  list(filter?: { month?: Month }): Promise<Correction[]>;
}

export interface PeriodRepository {
  list(): Promise<PeriodEvent[]>;
  add(event: PeriodEvent): Promise<void>;
}

export interface SettingsRepository {
  /** Null tant que rien n'a été réglé. */
  get(): Promise<AssociationSettings | null>;
  save(settings: AssociationSettings): Promise<void>;
}

export interface OpeningWaiverRepository {
  list(): Promise<OpeningWaiver[]>;
  add(waiver: OpeningWaiver): Promise<void>;
}

export interface Repositories {
  settings: SettingsRepository;
  waivers: OpeningWaiverRepository;
  members: MemberRepository;
  positions: PositionRepository;
  assignments: AssignmentRepository;
  ceilings: CeilingRepository;
  events: InsurableEventRepository;
  eventTerms: EventTermsRepository;
  changeRequests: EventChangeRequestRepository;
  aids: AidRequestRepository;
  withdrawals: WithdrawalRepository;
  insuranceMovements: InsuranceMovementRepository;
  fund: CashFundRepository;
  fundMovements: FundMovementRepository;
  corrections: CorrectionRepository;
  periods: PeriodRepository;
}

/** Toute écriture passe par `write` : tout ou rien (ex. encaissement = N déductions). */
export interface UnitOfWork {
  read<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
  write<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): Id;
}
