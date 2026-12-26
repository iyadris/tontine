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
  InsurableEvent,
  InsuranceMovement,
  Member,
  PeriodEvent,
  Position,
  PositionAssignment,
  Withdrawal,
} from "../../domain/model";
import type { MovementFilter, Repositories, UnitOfWork } from "../../application/spi";

interface State {
  settings: AssociationSettings | null;
  waivers: OpeningWaiver[];
  members: Member[];
  positions: Position[];
  assignments: PositionAssignment[];
  ceilings: CeilingVersion[];
  events: InsurableEvent[];
  eventTerms: EventTermsVersion[];
  changeRequests: EventChangeRequest[];
  aids: AidRequest[];
  withdrawals: Withdrawal[];
  insuranceMovements: InsuranceMovement[];
  fund: CashFund | null;
  fundMovements: FundMovement[];
  corrections: Correction[];
  periods: PeriodEvent[];
}

const empty = (): State => ({
  settings: null,
  waivers: [],
  members: [],
  positions: [],
  assignments: [],
  ceilings: [],
  events: [],
  eventTerms: [],
  changeRequests: [],
  aids: [],
  withdrawals: [],
  insuranceMovements: [],
  fund: null,
  fundMovements: [],
  corrections: [],
  periods: [],
});
const copy = <T>(v: T): T => structuredClone(v);

function upsert<T extends { id: string }>(list: T[], item: T) {
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = copy(item);
  else list.push(copy(item));
}

const byFilter = (filter?: MovementFilter) => (m: { memberId: string; month: string }) =>
  (!filter?.memberId || m.memberId === filter.memberId) && (!filter?.month || m.month === filter.month);

/** Le même ordre que libsql (`ORDER BY at`), pour que UT et IT voient les mêmes listes. */
const byAt = <T extends { at: string }>(list: T[]) => [...list].sort((a, b) => a.at.localeCompare(b.at));

function entity<T extends { id: string }>(list: () => T[]) {
  return {
    list: async () => copy(list()),
    get: async (id: string) => copy(list().find((x) => x.id === id) ?? null),
    save: async (x: T) => upsert(list(), x),
  };
}

function movements<T extends { id: string; memberId: string; month: string; at: string; amount: number }>(s: State, key: "insuranceMovements" | "fundMovements") {
  const list = () => s[key] as unknown as T[];
  return {
    list: async (f?: MovementFilter) => copy(byAt(list().filter(byFilter(f)))),
    get: async (id: string) => copy(list().find((m) => m.id === id) ?? null),
    add: async (ms: T[]) => void list().push(...copy(ms)),
  };
}

function repositories(s: State): Repositories {
  return {
    settings: {
      get: async () => copy(s.settings),
      save: async (v) => void (s.settings = copy(v)),
    },
    waivers: {
      list: async () => copy(s.waivers),
      add: async (w) => void s.waivers.push(copy(w)),
    },
    members: {
      ...entity(() => s.members),
      purge: async (id) => {
        s.insuranceMovements = s.insuranceMovements.filter((m) => m.memberId !== id);
        s.fundMovements = s.fundMovements.filter((m) => m.memberId !== id);
        s.corrections = s.corrections.filter((c) => c.memberId !== id);
        s.withdrawals = s.withdrawals.filter((w) => w.memberId !== id);
        s.aids = s.aids.filter((a) => a.memberId !== id);
        s.assignments = s.assignments.filter((a) => a.memberId !== id);
        s.waivers = s.waivers.filter((w) => w.memberId !== id);
        s.members = s.members.filter((m) => m.id !== id);
      },
    },
    positions: {
      ...entity(() => s.positions),
      findByLabel: async (label) => copy(s.positions.find((p) => p.label.toLowerCase() === label.toLowerCase()) ?? null),
    },
    assignments: entity(() => s.assignments),
    ceilings: {
      list: async () => copy(s.ceilings),
      save: async (v) => {
        s.ceilings = s.ceilings.filter((x) => x.effectiveMonth !== v.effectiveMonth);
        s.ceilings.push(copy(v));
      },
    },
    events: {
      ...entity(() => s.events),
      findByLabel: async (label) => copy(s.events.find((e) => e.label.toLowerCase() === label.toLowerCase()) ?? null),
    },
    eventTerms: {
      list: async () => copy(s.eventTerms),
      save: async (v) => {
        s.eventTerms = s.eventTerms.filter((x) => !(x.eventId === v.eventId && x.effectiveMonth === v.effectiveMonth));
        s.eventTerms.push(copy(v));
      },
    },
    changeRequests: entity(() => s.changeRequests),
    aids: entity(() => s.aids),
    withdrawals: entity(() => s.withdrawals),
    insuranceMovements: movements<InsuranceMovement>(s, "insuranceMovements"),
    fund: {
      get: async () => copy(s.fund),
      save: async (f) => void (s.fund = copy(f)),
    },
    fundMovements: movements<FundMovement>(s, "fundMovements"),
    corrections: {
      list: async (f) => copy(s.corrections.filter((c) => !f?.month || c.month === f.month)),
    },
    periods: {
      list: async () => copy(byAt(s.periods)),
      add: async (e) => void s.periods.push(copy(e)),
    },
  };
}

/** Adapter SPI en mémoire : même contrat transactionnel que libsql (tout ou rien). */
export class MemoryUnitOfWork implements UnitOfWork {
  private state: State = empty();

  read<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return work(repositories(this.state));
  }

  async write<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    const draft = copy(this.state);
    const result = await work(repositories(draft));
    this.state = draft;
    return result;
  }

  clear(): void {
    this.state = empty();
  }
}
