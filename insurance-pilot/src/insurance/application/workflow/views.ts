import type { AidRequest, FundMovement, InsuranceMovement, Member, OpeningWaiver, Position, PositionAssignment, Withdrawal } from "../../domain/model";
import type { Month } from "../../domain/month";
import {
  assurableValueAt,
  ceilingAt,
  excessOf,
  fundBalance,
  insuranceBalance,
  isAssurable,
  missingToBeAssurable,
  positionsOn,
  termsAt,
} from "../../domain/rules";
import type { AidView, MemberView, WithdrawalView } from "../api";
import type { Repositories } from "../spi";
import { ceilingSource } from "./context";

export function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = map.get(k);
    if (list) list.push(it);
    else map.set(k, [it]);
  }
  return map;
}

export interface MemberContext {
  assurableValue: number;
  ceiling: number;
  assignments: PositionAssignment[];
  positions: Position[];
  /** `YYYY-MM-DD` : date des postes affichés. */
  today: string;
  waivers?: OpeningWaiver[];
  names?: Map<string, string>;
}

export function toMemberView(member: Member, insurance: InsuranceMovement[], fund: FundMovement[], c: MemberContext): MemberView {
  const balance = insuranceBalance(insurance);
  const positions = positionsOn(member.id, c.assignments, c.positions, c.today).map((p) => ({ id: p.id, label: p.label, canValidate: p.canValidate }));
  const waiver = c.waivers?.find((w) => w.memberId === member.id) ?? null;
  return {
    ...member,
    waiver: waiver ? { ...waiver, authorizedByName: c.names?.get(waiver.authorizedById) ?? "?" } : null,
    balance,
    fundBalance: fundBalance(fund),
    assurable: isAssurable(balance, c.assurableValue),
    missing: missingToBeAssurable(balance, c.assurableValue),
    excess: excessOf(balance, c.ceiling),
    positions,
    canValidate: member.status === "ACTIVE" && positions.some((p) => p.canValidate),
  };
}

export async function loadMemberViews(r: Repositories, month: Month, today: string): Promise<MemberView[]> {
  const [members, ins, fund, ceilings, aids, assignments, positions, waivers] = await Promise.all([
    r.members.list(),
    r.insuranceMovements.list(),
    r.fundMovements.list(),
    ceilingSource(r),
    r.aids.list(),
    r.assignments.list(),
    r.positions.list(),
    r.waivers.list(),
  ]);
  const c: MemberContext = {
    waivers,
    names: new Map(members.map((m) => [m.id, m.name])),
    assurableValue: assurableValueAt(ceilings, aids, month),
    ceiling: ceilingAt(ceilings, month),
    assignments,
    positions,
    today,
  };
  const insBy = groupBy(ins, (m) => m.memberId);
  const fundBy = groupBy(fund, (m) => m.memberId);
  return members
    .map((m) => toMemberView(m, insBy.get(m.id) ?? [], fundBy.get(m.id) ?? [], c))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadAidViews(r: Repositories, month: Month, today: string, aids?: AidRequest[]): Promise<AidView[]> {
  const [list, events, terms, members] = await Promise.all([
    aids ?? r.aids.list(),
    r.events.list(),
    r.eventTerms.list(),
    loadMemberViews(r, month, today),
  ]);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const memberById = new Map(members.map((m) => [m.id, m]));
  return list
    .map((a) => {
      const event = eventById.get(a.eventId);
      return {
        ...a,
        eventLabel: event?.label ?? "?",
        // R38 : délai prévu par les conditions en vigueur au mois de l'événement.
        plannedDelayMonths: event ? termsAt(event, terms, a.eventDate.slice(0, 7)).delayMonths : a.delayMonths,
        memberName: memberById.get(a.memberId)?.name ?? "?",
        validatorName: a.validatorId ? memberById.get(a.validatorId)?.name ?? "?" : null,
        rejectedByName: a.rejectedById ? memberById.get(a.rejectedById)?.name ?? "?" : null,
        beneficiaryAssurableNow: memberById.get(a.memberId)?.assurable ?? false,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function loadWithdrawalViews(r: Repositories, month: Month, today: string, list?: Withdrawal[]): Promise<WithdrawalView[]> {
  const [withdrawals, members] = await Promise.all([list ?? r.withdrawals.list(), loadMemberViews(r, month, today)]);
  const byId = new Map(members.map((m) => [m.id, m]));
  return withdrawals
    .map((w) => ({
      ...w,
      memberName: byId.get(w.memberId)?.name ?? "?",
      excessNow: byId.get(w.memberId)?.excess ?? 0,
      validatorName: w.validatorId ? byId.get(w.validatorId)?.name ?? "?" : null,
      rejectedByName: w.rejectedById ? byId.get(w.rejectedById)?.name ?? "?" : null,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
