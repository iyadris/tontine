import { fail } from "../../domain/errors";
import type { FundMovement, Id, InsuranceMovement, Ledger, Member, PositionAssignment } from "../../domain/model";
import { assertUnique, identityConflicts, identityOf, type Identity } from "../../domain/identity";
import type { Month } from "../../domain/month";
import { fundBalance, fundNeverNegative, periodsOverlap, remainingOf } from "../../domain/rules";
import { InsuranceValidator } from "../../domain/validator";
import type { ContributionApi, DeletionPreview, EntryLine, HistoryRow, MemberApi, MonthEntry } from "../api";
import type { Repositories } from "../spi";
import { activeMember, assertValidator, currentMonth, loadSettings, mustGet, nowIso, today, type WorkflowContext } from "./context";
import { writeIn } from "./periods";
import { loadMemberViews } from "./views";

function checkMonth(ctx: WorkflowContext, month: Month): void {
  InsuranceValidator.month(month);
  InsuranceValidator.notFuture(month, currentMonth(ctx));
}

interface NewMember {
  identity: Identity;
  joinedMonth: Month;
  openingInsurance: number;
  openingFund?: number;
  diaspora?: boolean;
}

/**
 * R16, R39, R51, R52 : un membre et ses soldes d'ouverture,
 * en mouvements OPENING datés de son mois d'entrée. Un solde sous la valeur assurable
 * ne bloque pas : l'écran l'annonce (R75).
 */
async function createMember(ctx: WorkflowContext, r: Repositories, input: NewMember, { field = "openingInsurance" } = {}): Promise<Member> {
  InsuranceValidator.amount(input.openingInsurance, field, { allowZero: true });
  InsuranceValidator.amount(input.openingFund ?? 0, "openingFund", { allowZero: true });
  assertUnique(input.identity, await r.members.list());
  if ((input.openingFund ?? 0) > 0 && !(await r.fund.get())) fail("FUND_NOT_CREATED");
  const at = nowIso(ctx);
  const member: Member = { id: ctx.ids.next(), ...input.identity, status: "ACTIVE", diaspora: input.diaspora ?? false, joinedMonth: input.joinedMonth, createdAt: at };
  await r.members.save(member);
  if (input.openingInsurance > 0)
    await r.insuranceMovements.add([
      { id: ctx.ids.next(), memberId: member.id, month: member.joinedMonth, at, type: "OPENING", amount: input.openingInsurance, aidId: null, fundMovementId: null, reversesId: null, note: null },
    ]);
  if ((input.openingFund ?? 0) > 0)
    await r.fundMovements.add([{ id: ctx.ids.next(), memberId: member.id, month: member.joinedMonth, at, type: "OPENING", amount: input.openingFund!, reversesId: null, note: null }]);
  return member;
}

/** R25 : pas de chevauchement pour le même membre sur le même poste. */
export async function assignPosition(ctx: WorkflowContext, r: Repositories, input: { positionId: string; memberId: string; startDate: string }) {
  InsuranceValidator.period(input.startDate, null);
  await mustGet(r.positions.get(input.positionId), "position", input.positionId);
  await activeMember(r, input.memberId);
  const others = (await r.assignments.list()).filter((a) => a.memberId === input.memberId && a.positionId === input.positionId);
  if (others.some((a) => periodsOverlap(a, { startDate: input.startDate, endDate: null }))) fail("ASSIGNMENT_OVERLAP");
  const assignment: PositionAssignment = { id: ctx.ids.next(), ...input, endDate: null, createdAt: nowIso(ctx) };
  await r.assignments.save(assignment);
  return assignment;
}

export function memberWorkflow(ctx: WorkflowContext): MemberApi {
  return {
    list: () => ctx.uow.read((r) => loadMemberViews(r, currentMonth(ctx), today(ctx))),

    checkIdentity: ({ exceptId, ...fields }) =>
      ctx.uow.read(async (r) => identityConflicts(identityOf(fields), await r.members.list(), exceptId)),

    register: (input) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, input.joinedMonth);
        const member = await createMember(ctx, r, { identity: identityOf(input), joinedMonth: input.joinedMonth, openingInsurance: input.openingInsurance, openingFund: input.openingFund, diaspora: input.diaspora });
        // R86 : même transaction, donc jamais de membre créé sans le poste choisi.
        if (input.positionId) await assignPosition(ctx, r, { positionId: input.positionId, memberId: member.id, startDate: `${input.joinedMonth}-01` });
        return member;
      }),

    // R39 : reprise d'une association existante, tout ou rien.
    importMembers: ({ month, rows }) =>
      ctx.uow.write(async (r) => {
        checkMonth(ctx, month);
        if (rows.length === 0) fail("NOTHING_TO_RECORD");
        const created: Member[] = [];
        for (const [i, row] of rows.entries()) {
          const identity = identityOf({ firstName: row.firstName, lastName: row.lastName, phone: row.phone, email: row.email ?? null });
          const member = await createMember(
            ctx,
            r,
            { identity, joinedMonth: month, openingInsurance: row.openingInsurance, openingFund: row.openingFund },
            { field: `row ${i + 1}` },
          );
          if (row.position) await assignPosition(ctx, r, { ...row.position, memberId: member.id });
          created.push(member);
        }
        return created;
      }),

    update: (id, input) =>
      ctx.uow.write(async (r) => {
        const m = await mustGet(r.members.get(id), "member", id);
        const identity = identityOf(input);
        assertUnique(identity, await r.members.list(), id);
        const updated = { ...m, ...identity, diaspora: input.diaspora ?? m.diaspora };
        await r.members.save(updated);
        return updated;
      }),

    deletionPreview: (id) => ctx.uow.read((r) => deletionPreview(r, id)),

    // R71 : suppression définitive, nom tapé, confirmée par un valideur (jamais le membre lui-même).
    remove: (id, { validatorId, confirmName }) =>
      ctx.uow.write(async (r) => {
        const preview = await deletionPreview(r, id);
        if (preview.blockedBy) fail("MEMBER_DELETE_BLOCKED", { name: preview.name, reason: preview.blockedBy });
        const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
        if (norm(confirmName) !== norm(preview.name)) fail("DELETE_NAME_MISMATCH", { name: preview.name });
        await assertValidator(ctx, r, validatorId, id);
        await r.members.purge(id);
      }),

    // Désactivation / réactivation : le membre reste dans l'historique.
    setStatus: (id, status) =>
      ctx.uow.write(async (r) => {
        const m = await mustGet(r.members.get(id), "member", id);
        const updated = { ...m, status };
        await r.members.save(updated);
        return updated;
      }),
  };
}

/**
 * R71 : on refuse si le membre a validé ou rejeté pour un autre (aides, retraits, modifications,
 * périodes, exceptions), ou s'il a reçu une aide encaissée (les autres ont été déduits pour lui).
 */
async function deletionPreview(r: Repositories, id: string): Promise<DeletionPreview> {
  const m = await mustGet(r.members.get(id), "member", id);
  const [ins, fund, aids, withdrawals, assignments, changes, periods, waivers] = await Promise.all([
    r.insuranceMovements.list({ memberId: id }),
    r.fundMovements.list({ memberId: id }),
    r.aids.list(),
    r.withdrawals.list(),
    r.assignments.list(),
    r.changeRequests.list(),
    r.periods.list(),
    r.waivers.list(),
  ]);
  const actedFor = (x: { memberId: string; validatorId: string | null; rejectedById: string | null }) => x.memberId !== id && (x.validatorId === id || x.rejectedById === id);
  const validated =
    aids.some(actedFor) ||
    aids.some((a) => a.attendance?.validatorId === id) ||
    withdrawals.some(actedFor) ||
    changes.some((q) => q.validatorId === id || q.rejectedById === id) ||
    periods.some((p) => p.byId === id) ||
    waivers.some((w) => w.authorizedById === id && w.memberId !== id);
  const paidAid = aids.some((a) => a.memberId === id && a.status === "PAID");
  return {
    memberId: id,
    name: m.name,
    counts: {
      insurance: ins.length,
      fund: fund.length,
      aids: aids.filter((a) => a.memberId === id).length,
      withdrawals: withdrawals.filter((w) => w.memberId === id).length,
      positions: assignments.filter((a) => a.memberId === id).length,
    },
    blockedBy: validated ? "VALIDATED_FOR_OTHERS" : paidAid ? "PAID_AID_BENEFICIARY" : null,
  };
}

/** R17, R19, R30 : montants libres, jamais avant le mois d'entrée. */
async function recordEntries(ctx: WorkflowContext, r: Repositories, rows: (MonthEntry & { month: Month })[]) {
  const lines = rows.filter((e) => e.insurance > 0 || e.fund > 0);
  if (lines.length === 0) fail("NOTHING_TO_RECORD");
  if (lines.some((e) => e.fund > 0) && !(await r.fund.get())) fail("FUND_NOT_CREATED");
  const at = nowIso(ctx);
  const ins: InsuranceMovement[] = [];
  const fm: FundMovement[] = [];
  for (const e of lines) {
    const member = await activeMember(r, e.memberId);
    if (e.month < member.joinedMonth) fail("CONTRIBUTION_BEFORE_JOIN", { name: member.name, month: member.joinedMonth });
    InsuranceValidator.amount(e.insurance, "insurance", { allowZero: true });
    InsuranceValidator.amount(e.fund, "fund", { allowZero: true });
    if (e.insurance > 0)
      ins.push({ id: ctx.ids.next(), memberId: e.memberId, month: e.month, at, type: "CONTRIBUTION", amount: e.insurance, aidId: null, fundMovementId: null, reversesId: null, note: null });
    if (e.fund > 0) fm.push({ id: ctx.ids.next(), memberId: e.memberId, month: e.month, at, type: "CONTRIBUTION", amount: e.fund, reversesId: null, note: null });
  }
  await r.insuranceMovements.add(ins);
  await r.fundMovements.add(fm);
  return { insurance: ins.length, fund: fm.length };
}

const isHandLine = (type: string): type is EntryLine["type"] => type === "OPENING" || type === "CONTRIBUTION";

function entryLines<T extends InsuranceMovement | FundMovement>(ledger: Ledger, list: T[], name: Map<Id, string>): EntryLine[] {
  return list
    .filter((m) => isHandLine(m.type))
    .map((m) => ({
      ledger,
      movementId: m.id,
      memberId: m.memberId,
      memberName: name.get(m.memberId) ?? "?",
      month: m.month,
      type: m.type as EntryLine["type"],
      amount: m.amount,
      at: m.at,
      note: m.note,
      reversesId: m.reversesId,
      remaining: m.reversesId ? 0 : remainingOf(m, list),
    }));
}

export function contributionWorkflow(ctx: WorkflowContext): ContributionApi {
  return {
    // R58, R77 : seulement dans le mois ouvert (au plus un mois d'avance, après une clôture).
    recordMonth: ({ month, entries }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.month(month);
        await writeIn(ctx, r, month);
        return recordEntries(ctx, r, entries.map((e) => ({ ...e, month })));
      }),

    // R40 : reprise de l'historique, hors périodes.
    importHistory: ({ rows }) =>
      ctx.uow.write((r) => {
        for (const row of rows) checkMonth(ctx, row.month);
        return recordEntries(ctx, r, rows as HistoryRow[]);
      }),

    // R21 : force majeure, simple trace ; le fonds ne passe jamais en négatif.
    transferFundToInsurance: ({ memberId, amount, note }) =>
      ctx.uow.write(async (r) => {
        InsuranceValidator.amount(amount, "amount");
        const member = await mustGet(r.members.get(memberId), "member", memberId);
        const available = fundBalance(await r.fundMovements.list({ memberId }));
        if (amount > available) fail("FUND_INSUFFICIENT", { available, name: member.name });
        const month = currentMonth(ctx);
        const at = nowIso(ctx);
        const fundMovementId = ctx.ids.next();
        await r.fundMovements.add([{ id: fundMovementId, memberId, month, at, type: "TO_INSURANCE", amount, reversesId: null, note: note?.trim() || null }]);
        await r.insuranceMovements.add([
          { id: ctx.ids.next(), memberId, month, at, type: "FROM_FUND", amount, aidId: null, fundMovementId, reversesId: null, note: note?.trim() || null },
        ]);
      }),

    lines: (month) =>
      ctx.uow.read(async (r) => {
        const [ins, fund, members] = await Promise.all([r.insuranceMovements.list({ month }), r.fundMovements.list({ month }), r.members.list()]);
        const name = new Map(members.map((m) => [m.id, m.name]));
        const lines = [...entryLines("INSURANCE", ins, name), ...entryLines("FUND", fund, name)];
        return lines.sort((a, b) => a.memberName.localeCompare(b.memberName) || a.at.localeCompare(b.at) || a.ledger.localeCompare(b.ledger));
      }),

    // R62 : on ne modifie pas une ligne, on ajoute une ligne négative liée, dans le mois ouvert.
    reverse: ({ ledger, movementId, amount, reason }) =>
      ctx.uow.write(async (r) => {
        const why = InsuranceValidator.required(reason, "reason");
        InsuranceValidator.amount(amount, "amount");
        const repo = ledger === "INSURANCE" ? r.insuranceMovements : r.fundMovements;
        const line = await mustGet<InsuranceMovement | FundMovement>(repo.get(movementId), "movement", movementId);
        if (!isHandLine(line.type) || line.reversesId) fail("MOVEMENT_NOT_CORRECTABLE");
        await writeIn(ctx, r, line.month);
        const siblings = (await repo.list({ memberId: line.memberId, month: line.month })) as (InsuranceMovement | FundMovement)[];
        const remaining = remainingOf(line, siblings);
        if (amount > remaining) fail("CORRECTION_EXCEEDS", { remaining });
        const base = { id: ctx.ids.next(), memberId: line.memberId, month: line.month, at: nowIso(ctx), type: line.type, amount: -amount, reversesId: line.id, note: why };
        if (ledger === "INSURANCE") await r.insuranceMovements.add([{ ...(base as InsuranceMovement), aidId: null, fundMovementId: null }]);
        else {
          await r.fundMovements.add([base as FundMovement]);
          if (!fundNeverNegative(await r.fundMovements.list({ memberId: line.memberId }))) {
            const member = await mustGet(r.members.get(line.memberId), "member", line.memberId);
            fail("CORRECTION_FUND_NEGATIVE", { name: member.name });
          }
        }
        const [after, members] = await Promise.all([repo.list({ memberId: line.memberId, month: line.month }), r.members.list()]);
        return entryLines(ledger, after as (InsuranceMovement | FundMovement)[], new Map(members.map((m) => [m.id, m.name]))).find((l) => l.movementId === base.id)!;
      }),

    corrections: (month) =>
      ctx.uow.read(async (r) => {
        const [list, members] = await Promise.all([r.corrections.list(month ? { month } : undefined), r.members.list()]);
        const name = new Map(members.map((m) => [m.id, m.name]));
        return list.map((c) => ({ ...c, memberName: name.get(c.memberId) ?? "?" })).sort((a, b) => b.at.localeCompare(a.at));
      }),
  };
}
