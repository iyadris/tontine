import { fail } from "../../domain/errors";
import type { Id } from "../../domain/model";
import { monthOf, isoDateOf, type Month } from "../../domain/month";
import type { Clock, IdGenerator, Repositories, UnitOfWork } from "../spi";

export interface WorkflowContext {
  uow: UnitOfWork;
  clock: Clock;
  ids: IdGenerator;
}

export const nowIso = (ctx: WorkflowContext): string => ctx.clock.now().toISOString();
export const currentMonth = (ctx: WorkflowContext): Month => monthOf(ctx.clock.now());
export const today = (ctx: WorkflowContext): string => isoDateOf(ctx.clock.now());

export async function mustGet<T>(promise: Promise<T | null>, entity: string, id: Id): Promise<T> {
  const found = await promise;
  return found ?? fail("NOT_FOUND", { entity, id });
}

export const activeMembers = async (repos: Repositories) =>
  (await repos.members.list()).filter((m) => m.status === "ACTIVE");
