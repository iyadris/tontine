import { fail } from "../../domain/errors";
import { canValidateOn, type CeilingSource } from "../../domain/rules";
import type { AssociationSettings, Id } from "../../domain/model";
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

/** R67 : tout ce dont dépend le plafond (événements, conditions, statuts datés, membres). */
export async function ceilingSource(r: Repositories): Promise<CeilingSource> {
  const [events, terms, statuses, members] = await Promise.all([r.events.list(), r.eventTerms.list(), r.eventStatuses.list(), r.members.list()]);
  return { events, terms, statuses, members };
}

export const activeMembers = async (repos: Repositories) =>
  (await repos.members.list()).filter((m) => m.status === "ACTIVE");

export async function activeMember(r: Repositories, id: Id) {
  const m = await mustGet(r.members.get(id), "member", id);
  if (m.status !== "ACTIVE") fail("MEMBER_INACTIVE", { name: m.name });
  return m;
}

/**
 * R26 : un valideur est un membre actif qui tient aujourd'hui un poste « peut valider »,
 * et n'est pas le bénéficiaire.
 */
export async function assertValidator(ctx: WorkflowContext, r: Repositories, validatorId: Id, beneficiaryId?: Id) {
  if (beneficiaryId && validatorId === beneficiaryId) fail("VALIDATOR_IS_BENEFICIARY");
  const validator = await activeMember(r, validatorId);
  const [assignments, positions] = await Promise.all([r.assignments.list(), r.positions.list()]);
  if (!canValidateOn(validatorId, assignments, positions, today(ctx))) fail("VALIDATOR_ROLE_NOT_ALLOWED", { name: validator.name });
  return validator;
}

/** R42 : réglages par défaut d'une association qui démarre. */
export const DEFAULT_SETTINGS: AssociationSettings = { name: "", insuranceActive: false, insuranceStartMonth: null, insuranceActivatedAt: null };

export const loadSettings = async (r: Repositories): Promise<AssociationSettings> => (await r.settings.get()) ?? DEFAULT_SETTINGS;
