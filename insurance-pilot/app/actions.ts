"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/insurance/domain/errors";
import type { EventStatus, Ledger, MemberStatus } from "@/insurance/domain/model";
import type { HistoryRow, ImportRow } from "@/insurance/application/api";
import { getDict, type Dict } from "@/i18n";
import { dateLabel, fmt, money, monthLabel } from "@/i18n/format";
import { insurance } from "@/server/container";
import { createSessionToken, passwordMatches, SESSION_COOKIE, SESSION_MAX_AGE } from "@/server/session";
import type { ActionResult } from "@/ui/client";
import { safeFrom, withParams } from "@/ui/return-to";

// ---------- Outils (BFF mince : lecture du formulaire, traduction des erreurs) ----------

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => {
  const raw = str(fd, k).replace(/[\s\u00a0\u202f]/g, "");
  return raw === "" ? 0 : Number(raw);
};
/** Champ laissé vide : null, pour reprendre le montant prévu (R91). */
const intOrNull = (fd: FormData, k: string) => (str(fd, k) === "" ? null : int(fd, k));
const ok = (message: string): ActionResult => ({ ok: true, message, at: Date.now() });

/** Message traduit d'une erreur métier : montants formatés, noms de champs traduits. */
function errorMessage(d: Dict, error: DomainError): string {
  const params = Object.fromEntries(
    Object.entries(error.params).map(([k, v]) => {
      if (typeof v === "number") return [k, money(d, v)];
      if (k === "field") return [k, (d.fields as Record<string, string>)[v] ?? v];
      if (k === "month" && /^\d{4}-\d{2}$/.test(String(v))) return [k, monthLabel(d, String(v))];
      if (k === "date") return [k, dateLabel(d, String(v))];
      return [k, v];
    }),
  );
  return fmt(d.errors[error.code], params);
}

async function run(work: () => Promise<string>): Promise<ActionResult> {
  const d = await getDict();
  try {
    const message = await work();
    revalidatePath("/", "layout");
    return ok(message);
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, message: errorMessage(d, error), at: Date.now() };
    console.error(error);
    return { ok: false, message: d.errors.UNKNOWN, at: Date.now() };
  }
}

// ---------- Session et préférences ----------

export async function login(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const d = await getDict();
  const password = process.env.APP_PASSWORD;
  const secret = process.env.APP_SECRET;
  if (!password || !secret) return { ok: false, message: d.login.missingConfig, at: Date.now() };
  if (!(await passwordMatches(str(fd, "password"), password))) return { ok: false, message: d.login.wrong, at: Date.now() };
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function setPreference(fd: FormData) {
  const jar = await cookies();
  const lang = str(fd, "lang");
  const theme = str(fd, "theme");
  const opts = { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax" as const };
  if (lang === "fr" || lang === "en") jar.set("lang", lang, opts);
  if (theme === "light" || theme === "dark") jar.set("theme", theme, opts);
  if (theme === "system") jar.delete("theme");
  revalidatePath("/", "layout");
}

// ---------- Membres ----------

const identityFrom = (fd: FormData) => ({
  firstName: str(fd, "firstName"),
  lastName: str(fd, "lastName"),
  phone: str(fd, "phone") || null,
  email: str(fd, "email") || null,
  diaspora: fd.get("diaspora") === "1",
});

export type IdentityCheck = { fields: Partial<Record<"firstName" | "lastName" | "phone" | "email", string>>; error: string | null };

/** R52 : étape Identité de l'assistant. Les conflits vont sous leur champ ; les erreurs de saisie aussi. */
export async function checkMemberIdentity(input: { firstName: string; lastName: string; phone: string; email: string; exceptId?: string }): Promise<IdentityCheck> {
  const d = await getDict();
  try {
    const conflicts = await (await insurance()).members.checkIdentity({
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone || null,
      email: input.email || null,
      exceptId: input.exceptId,
    });
    const fields: IdentityCheck["fields"] = {};
    for (const c of conflicts) {
      const message = fmt(d.errors[c.code], { name: c.memberName });
      if (c.field === "name") (fields.firstName = message), (fields.lastName = message);
      else fields[c.field] = message;
    }
    return { fields, error: null };
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const message = errorMessage(d, error);
    const field = error.code === "INVALID_PHONE" ? "phone" : error.code === "INVALID_EMAIL" ? "email" : String(error.params.field ?? "");
    if (field === "firstName" || field === "lastName" || field === "phone" || field === "email") return { fields: { [field]: message }, error: null };
    return { fields: {}, error: message };
  }
}

/** R51 à R53, R75 : fin de l'assistant ; revient à l'écran de départ (R79), sinon ouvre la fiche. */
export async function registerMember(_: ActionResult, fd: FormData) {
  let id = "";
  const result = await run(async () => {
    const member = await (await insurance()).members.register({
      ...identityFrom(fd),
      joinedMonth: str(fd, "joinedMonth"),
      openingInsurance: int(fd, "opening"),
      openingFund: int(fd, "openingFund"),
      positionId: str(fd, "positionId") || null,
    });
    id = member.id;
    return (await getDict()).wizard.created;
  });
  const from = safeFrom(str(fd, "from"));
  if (result?.ok) redirect(from ? withParams(from, { flash: "member" }) : `/members/${id}?created=1`);
  return result;
}

// ---------- Association et module Assurance ----------

export async function renameAssociation(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).association.rename(str(fd, "name"));
    return (await getDict()).common.saved;
  });
}

/** R101 */
export async function setShortAmounts(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).association.setShortAmounts(str(fd, "shortAmounts") === "1");
    return (await getDict()).common.saved;
  });
}

export async function importMembers(_: ActionResult, fd: FormData) {
  return run(async () => {
    const rows = JSON.parse(str(fd, "rows") || "[]") as ImportRow[];
    const created = await (await insurance()).members.importMembers({ month: str(fd, "month"), rows });
    return fmt((await getDict()).import.done, { n: created.length });
  });
}

export async function updateMember(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).members.update(str(fd, "id"), identityFrom(fd));
    return (await getDict()).common.saved;
  });
}

export async function deleteMember(_: ActionResult, fd: FormData) {
  if (!fd.get("confirm")) return { ok: false, message: (await getDict()).aids.confirmRequired, at: Date.now() };
  const result = await run(async () => {
    await (await insurance()).members.remove(str(fd, "id"), { validatorId: str(fd, "validatorId"), confirmName: str(fd, "confirmName") });
    return (await getDict()).deletion.done;
  });
  // La fiche n'existe plus : on quitte la page côté serveur avant qu'elle ne se re-rende en 404.
  if (result?.ok) redirect("/members");
  return result;
}

export async function setMemberStatus(fd: FormData) {
  await (await insurance()).members.setStatus(str(fd, "id"), str(fd, "status") as MemberStatus);
  revalidatePath("/", "layout");
}

// ---------- Cotisations et fonds ----------

export async function recordMonth(_: ActionResult, fd: FormData) {
  return run(async () => {
    const ids = fd.getAll("memberId").map(String);
    const result = await (await insurance()).contributions.recordMonth({
      month: str(fd, "month"),
      entries: ids.map((id) => ({ memberId: id, insurance: int(fd, `ins_${id}`), fund: int(fd, `fund_${id}`) })),
    });
    return fmt((await getDict()).entries.recorded, { i: result.insurance, f: result.fund });
  });
}

export async function transferFund(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).contributions.transferFundToInsurance({
      memberId: str(fd, "memberId"),
      amount: int(fd, "amount"),
      note: str(fd, "note") || null,
    });
    return (await getDict()).member.transferred;
  });
}

// ---------- Configuration ----------

export async function setCeiling(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).config.setCeiling({
      effectiveMonth: str(fd, "effectiveMonth"),
      amount: int(fd, "amount"),
      transport: int(fd, "transport"),
      penalty: int(fd, "penalty"),
    });
    return (await getDict()).common.saved;
  });
}

export async function setupFund(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).config.setupFund({ suggestedMonthly: int(fd, "suggestedMonthly") });
    return (await getDict()).common.saved;
  });
}

// ---------- Événements assurables ----------

const eventInput = (fd: FormData) => ({
  label: str(fd, "label"),
  amount: fd.get("useFixed") ? 0 : int(fd, "amount"),
  delayMonths: int(fd, "delayMonths"),
  activeFrom: str(fd, "activeFrom") || null,
  fixedShare: fd.get("useFixed") ? int(fd, "fixedShare") : null,
  transport: fd.get("useFixed") ? null : intOrNull(fd, "transport"),
  penalty: fd.get("useFixed") ? null : intOrNull(fd, "penalty"),
});

export async function createEvent(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).events.create(eventInput(fd));
    return (await getDict()).common.saved;
  });
}

export async function updateEvent(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).events.update(str(fd, "id"), { label: str(fd, "label"), activeFrom: str(fd, "activeFrom") || null });
    return (await getDict()).common.saved;
  });
}

// ---------- Modifications d'événements (R35 à R37) ----------

export async function createChange(_: ActionResult, fd: FormData) {
  return run(async () => {
    const terms = eventInput(fd);
    await (await insurance()).changes.create({
      eventId: str(fd, "eventId"),
      effectiveMonth: str(fd, "effectiveMonth"),
      amount: terms.amount,
      delayMonths: terms.delayMonths,
      fixedShare: terms.fixedShare,
      transport: terms.transport,
      penalty: terms.penalty,
      reason: str(fd, "reason") || null,
    });
    return (await getDict()).common.saved;
  });
}

export async function applyChange(_: ActionResult, fd: FormData) {
  if (!fd.get("confirm")) return { ok: false, message: (await getDict()).aids.confirmRequired, at: Date.now() };
  return run(async () => {
    await (await insurance()).changes.apply(str(fd, "id"), str(fd, "validatorId"));
    return (await getDict()).common.saved;
  });
}

export async function rejectChange(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).changes.reject(str(fd, "id"), { rejectedById: str(fd, "rejectedById"), reason: str(fd, "reason") });
    return (await getDict()).common.saved;
  });
}

// ---------- Postes (R24, R25) ----------

export async function createPosition(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).positions.create({ label: str(fd, "label"), canValidate: fd.get("canValidate") === "on" });
    return (await getDict()).common.saved;
  });
}

export async function updatePosition(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).positions.update(str(fd, "id"), { label: str(fd, "label"), canValidate: fd.get("canValidate") === "on" });
    return (await getDict()).common.saved;
  });
}

export async function assignPosition(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).positions.assign({ positionId: str(fd, "positionId"), memberId: str(fd, "memberId"), startDate: str(fd, "startDate") });
    return (await getDict()).common.saved;
  });
}

export async function endAssignment(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).positions.end(str(fd, "id"), str(fd, "endDate"));
    return (await getDict()).common.saved;
  });
}

// ---------- Retraits d'excédent (R31 à R34) ----------

export async function createWithdrawal(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).withdrawals.create({ memberId: str(fd, "memberId"), amount: int(fd, "amount"), note: str(fd, "note") || null });
    return (await getDict()).common.saved;
  });
}

export async function validateWithdrawal(_: ActionResult, fd: FormData) {
  if (!fd.get("confirm")) return { ok: false, message: (await getDict()).aids.confirmRequired, at: Date.now() };
  return run(async () => {
    await (await insurance()).withdrawals.validate(str(fd, "id"), str(fd, "validatorId"));
    return (await getDict()).common.saved;
  });
}

export async function rejectWithdrawal(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).withdrawals.reject(str(fd, "id"), { rejectedById: str(fd, "rejectedById"), reason: str(fd, "reason") });
    return (await getDict()).common.saved;
  });
}

export async function payWithdrawal(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).withdrawals.pay(str(fd, "id"));
    return (await getDict()).common.saved;
  });
}

// ---------- Corrections et reprise (R28, R40, R41) ----------

// R62 : correctif = ligne négative liée à la ligne corrigée.
export async function reverseLine(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).contributions.reverse({
      ledger: str(fd, "ledger") as Ledger,
      movementId: str(fd, "movementId"),
      amount: int(fd, "amount"),
      reason: str(fd, "reason"),
    });
    return (await getDict()).entries.corrected;
  });
}

// ---------- Périodes de saisie (R56 à R61) ----------

/** L'écran change dès que le mois ouvert change : on quitte le formulaire côté serveur, avant qu'il ne disparaisse (R79). */
function backFromPeriods(result: ActionResult, fd: FormData, flash: string): ActionResult {
  if (result?.ok) redirect(withParams(safeFrom(str(fd, "from")) ?? "/settings/periods", { flash }));
  return result;
}

export async function openPeriod(_: ActionResult, fd: FormData) {
  const result = await run(async () => {
    await (await insurance()).periods.open(str(fd, "month"));
    return (await getDict()).flash.started;
  });
  return backFromPeriods(result, fd, "started");
}

export async function closePeriod(_: ActionResult, fd: FormData) {
  if (!fd.get("confirm")) return { ok: false, message: (await getDict()).aids.confirmRequired, at: Date.now() };
  const result = await run(async () => {
    await (await insurance()).periods.close({ month: str(fd, "id"), validatorId: str(fd, "validatorId") });
    return (await getDict()).flash.closed;
  });
  return backFromPeriods(result, fd, "closed");
}

export async function reopenPeriod(_: ActionResult, fd: FormData) {
  if (!fd.get("confirm")) return { ok: false, message: (await getDict()).aids.confirmRequired, at: Date.now() };
  const result = await run(async () => {
    await (await insurance()).periods.reopen({ month: str(fd, "id"), validatorId: str(fd, "validatorId"), reason: str(fd, "reason") });
    return (await getDict()).flash.reopened;
  });
  return backFromPeriods(result, fd, "reopened");
}

export async function importHistory(_: ActionResult, fd: FormData) {
  return run(async () => {
    const rows = JSON.parse(str(fd, "rows") || "[]") as HistoryRow[];
    const r = await (await insurance()).contributions.importHistory({ rows });
    return fmt((await getDict()).import.historyDone, { i: r.insurance, f: r.fund });
  });
}

export async function importAid(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).aids.importInProgress({
      eventId: str(fd, "eventId"),
      memberId: str(fd, "memberId"),
      eventDate: str(fd, "eventDate"),
      paidMonth: str(fd, "paidMonth"),
      delayMonths: int(fd, "delayMonths"),
      sharePerMember: int(fd, "sharePerMember"),
      paidAmount: int(fd, "paidAmount"),
      activeMembers: int(fd, "activeMembers"),
    });
    return (await getDict()).common.saved;
  });
}

export async function setEventStatus(fd: FormData) {
  await (await insurance()).events.setStatus(str(fd, "id"), str(fd, "status") as EventStatus);
  revalidatePath("/", "layout");
}

// ---------- Demandes d'aide ----------

export async function createAid(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).aids.create({
      eventId: str(fd, "eventId"),
      memberId: str(fd, "memberId"),
      eventDate: str(fd, "eventDate"),
      delayMonths: str(fd, "delayMonths") === "" ? undefined : Number(str(fd, "delayMonths")),
      delayChangeConfirmed: fd.get("delayChangeConfirmed") === "1",
      transport: intOrNull(fd, "transport"),
      penalty: intOrNull(fd, "penalty"),
    });
    return (await getDict()).common.saved;
  });
}

export async function validateAid(_: ActionResult, fd: FormData) {
  if (!fd.get("confirm")) return { ok: false, message: (await getDict()).aids.confirmRequired, at: Date.now() };
  return run(async () => {
    await (await insurance()).aids.validate(str(fd, "id"), str(fd, "validatorId"));
    return (await getDict()).common.saved;
  });
}

export async function rejectAid(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).aids.reject(str(fd, "id"), { rejectedById: str(fd, "rejectedById"), reason: str(fd, "reason") });
    return (await getDict()).common.saved;
  });
}

export async function payAid(_: ActionResult, fd: FormData) {
  return run(async () => {
    await (await insurance()).aids.pay(str(fd, "id"));
    return (await getDict()).common.saved;
  });
}

/** R92 : la liste complète des absents ; la refaire corrige la précédente. */
export async function recordAttendance(_: ActionResult, fd: FormData) {
  if (!fd.get("confirm")) return { ok: false, message: (await getDict()).aids.confirmRequired, at: Date.now() };
  return run(async () => {
    await (await insurance()).aids.recordAttendance(str(fd, "id"), { absentIds: fd.getAll("absentId").map(String), validatorId: str(fd, "validatorId") });
    return (await getDict()).attendance.saved;
  });
}
