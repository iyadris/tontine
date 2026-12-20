import type {
  AidRequest,
  CashFund,
  CeilingVersion,
  FundMovement,
  InsurableEvent,
  InsuranceMovement,
  Member,
} from "../../domain/model";
import type { Month } from "../../domain/month";
import type { Repositories, UnitOfWork } from "../../application/spi";

interface State {
  members: Member[];
  ceilings: CeilingVersion[];
  events: InsurableEvent[];
  aids: AidRequest[];
  insuranceMovements: InsuranceMovement[];
  fund: CashFund | null;
  fundMovements: FundMovement[];
}

const empty = (): State => ({ members: [], ceilings: [], events: [], aids: [], insuranceMovements: [], fund: null, fundMovements: [] });
const copy = <T>(v: T): T => structuredClone(v);

function upsert<T extends { id: string }>(list: T[], item: T) {
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = copy(item);
  else list.push(copy(item));
}

const byFilter =
  (filter?: { memberId?: string; month?: Month }) =>
  (m: { memberId: string; month: Month }) =>
    (!filter?.memberId || m.memberId === filter.memberId) && (!filter?.month || m.month === filter.month);

function repositories(s: State): Repositories {
  return {
    members: {
      list: async () => copy(s.members),
      get: async (id) => copy(s.members.find((m) => m.id === id) ?? null),
      save: async (m) => upsert(s.members, m),
    },
    ceilings: {
      list: async () => copy(s.ceilings),
      save: async (v) => {
        s.ceilings = s.ceilings.filter((x) => x.effectiveMonth !== v.effectiveMonth);
        s.ceilings.push(copy(v));
      },
    },
    events: {
      list: async () => copy(s.events),
      get: async (id) => copy(s.events.find((e) => e.id === id) ?? null),
      findByLabel: async (label) => copy(s.events.find((e) => e.label.toLowerCase() === label.toLowerCase()) ?? null),
      save: async (e) => upsert(s.events, e),
    },
    aids: {
      list: async () => copy(s.aids),
      get: async (id) => copy(s.aids.find((a) => a.id === id) ?? null),
      save: async (a) => upsert(s.aids, a),
    },
    insuranceMovements: {
      list: async (f) => copy(s.insuranceMovements.filter(byFilter(f))),
      add: async (ms) => void s.insuranceMovements.push(...copy(ms)),
    },
    fund: {
      get: async () => copy(s.fund),
      save: async (f) => void (s.fund = copy(f)),
    },
    fundMovements: {
      list: async (f) => copy(s.fundMovements.filter(byFilter(f))),
      add: async (ms) => void s.fundMovements.push(...copy(ms)),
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
