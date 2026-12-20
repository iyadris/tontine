import { createClient, type Client } from "@libsql/client";
import type { InsuranceApis } from "./application/api";
import type { Clock, IdGenerator, UnitOfWork } from "./application/spi";
import { insuranceApis } from "./application/workflow";
import { LibsqlUnitOfWork, migrate } from "./infra/libsql/libsql-unit-of-work";

export const systemClock: Clock = { now: () => new Date() };
export const uuidIds: IdGenerator = { next: () => crypto.randomUUID() };

export function composeInsurance(uow: UnitOfWork, clock: Clock = systemClock, ids: IdGenerator = uuidIds): InsuranceApis {
  return insuranceApis({ uow, clock, ids });
}

export interface LibsqlConfig {
  url: string;
  authToken?: string;
}

/** Ouvre la base, applique le schéma, et assemble les ports sur libsql. */
export async function composeLibsqlInsurance(config: LibsqlConfig, clock?: Clock): Promise<{ apis: InsuranceApis; client: Client }> {
  const client = createClient({ url: config.url, authToken: config.authToken });
  await migrate(client);
  return { apis: composeInsurance(new LibsqlUnitOfWork(client), clock), client };
}
