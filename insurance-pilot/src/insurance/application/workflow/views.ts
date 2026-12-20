import type { AidRequest, FundMovement, InsuranceMovement, Member } from "../../domain/model";
import type { Month } from "../../domain/month";
import { assurableValueAt, fundBalance, insuranceBalance, isAssurable, missingToBeAssurable } from "../../domain/rules";
import type { AidView, MemberView } from "../api";
import type { Repositories } from "../spi";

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

export function toMemberView(
  member: Member,
  insurance: InsuranceMovement[],
  fund: FundMovement[],
  assurableValue: number,
): MemberView {
  const balance = insuranceBalance(insurance);
  return {
    ...member,
    balance,
    fundBalance: fundBalance(fund),
    assurable: isAssurable(balance, assurableValue),
    missing: missingToBeAssurable(balance, assurableValue),
  };
}

export async function loadMemberViews(r: Repositories, month: Month): Promise<MemberView[]> {
  const [members, ins, fund, ceilings, aids] = await Promise.all([
    r.members.list(),
    r.insuranceMovements.list(),
    r.fundMovements.list(),
    r.ceilings.list(),
    r.aids.list(),
  ]);
  const value = assurableValueAt(ceilings, aids, month);
  const insBy = groupBy(ins, (m) => m.memberId);
  const fundBy = groupBy(fund, (m) => m.memberId);
  return members
    .map((m) => toMemberView(m, insBy.get(m.id) ?? [], fundBy.get(m.id) ?? [], value))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadAidViews(r: Repositories, month: Month, aids?: AidRequest[]): Promise<AidView[]> {
  const [list, events, members] = await Promise.all([aids ?? r.aids.list(), r.events.list(), loadMemberViews(r, month)]);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const memberById = new Map(members.map((m) => [m.id, m]));
  return list
    .map((a) => ({
      ...a,
      eventLabel: eventById.get(a.eventId)?.label ?? "?",
      plannedDelayMonths: eventById.get(a.eventId)?.delayMonths ?? a.delayMonths,
      memberName: memberById.get(a.memberId)?.name ?? "?",
      validatorName: a.validatorId ? memberById.get(a.validatorId)?.name ?? "?" : null,
      rejectedByName: a.rejectedById ? memberById.get(a.rejectedById)?.name ?? "?" : null,
      beneficiaryAssurableNow: memberById.get(a.memberId)?.assurable ?? false,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
