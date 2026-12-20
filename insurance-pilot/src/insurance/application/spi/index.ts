import type {
  AidRequest,
  CashFund,
  CeilingVersion,
  FundMovement,
  Id,
  InsurableEvent,
  InsuranceMovement,
  Member,
} from "../../domain/model";
import type { Month } from "../../domain/month";

/** Ports sortants. Les adapters (mémoire, libsql) les implémentent. */

export interface MemberRepository {
  list(): Promise<Member[]>;
  get(id: Id): Promise<Member | null>;
  save(member: Member): Promise<void>;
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

export interface AidRequestRepository {
  list(): Promise<AidRequest[]>;
  get(id: Id): Promise<AidRequest | null>;
  save(aid: AidRequest): Promise<void>;
}

export interface InsuranceMovementRepository {
  list(filter?: { memberId?: Id; month?: Month }): Promise<InsuranceMovement[]>;
  add(movements: InsuranceMovement[]): Promise<void>;
}

export interface CashFundRepository {
  get(): Promise<CashFund | null>;
  save(fund: CashFund): Promise<void>;
}

export interface FundMovementRepository {
  list(filter?: { memberId?: Id; month?: Month }): Promise<FundMovement[]>;
  add(movements: FundMovement[]): Promise<void>;
}

export interface Repositories {
  members: MemberRepository;
  ceilings: CeilingRepository;
  events: InsurableEventRepository;
  aids: AidRequestRepository;
  insuranceMovements: InsuranceMovementRepository;
  fund: CashFundRepository;
  fundMovements: FundMovementRepository;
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
