import { fail, type DomainErrorCode } from "./errors";
import type { Id, Member } from "./model";

/** R51, R52 : identité d'un membre et règles d'unicité. Aucune dépendance. */

export interface IdentityInput {
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
}

export interface Identity {
  firstName: string;
  lastName: string;
  name: string;
  phone: string | null;
  email: string | null;
}

const spaces = (v: string) => v.trim().replace(/\s+/g, " ");

/** Clé de comparaison d'un nom : sans accents, sans majuscules, espaces réduits. */
export const nameKey = (firstName: string, lastName: string): string =>
  spaces(`${firstName} ${lastName}`)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Téléphone normalisé : chiffres seulement, `+` gardé en tête (`00` en tête équivaut à `+`). Null si invalide. */
export function normalizePhone(raw: string): string | null {
  let v = raw.trim().replace(/[\s.\-()/]/g, "");
  if (v.startsWith("00")) v = `+${v.slice(2)}`;
  if (!/^\+?\d{8,15}$/.test(v)) return null;
  return v;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const displayName = (firstName: string, lastName: string) => spaces(`${firstName} ${lastName}`);

/** Valide et normalise une identité. `phoneRequired` : faux pour la reprise (R52). */
export function identityOf(input: IdentityInput, { phoneRequired = true } = {}): Identity {
  const firstName = spaces(input.firstName ?? "");
  const lastName = spaces(input.lastName ?? "");
  if (!firstName) fail("REQUIRED_FIELD", { field: "firstName" });
  if (!lastName) fail("REQUIRED_FIELD", { field: "lastName" });
  const rawPhone = (input.phone ?? "").trim();
  if (!rawPhone && phoneRequired) fail("REQUIRED_FIELD", { field: "phone" });
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  if (rawPhone && !phone) fail("INVALID_PHONE", { phone: rawPhone });
  const rawEmail = (input.email ?? "").trim().toLowerCase();
  if (rawEmail && !EMAIL.test(rawEmail)) fail("INVALID_EMAIL", { email: rawEmail });
  return { firstName, lastName, name: displayName(firstName, lastName), phone, email: rawEmail || null };
}

export interface IdentityConflict {
  code: Extract<DomainErrorCode, "MEMBER_NAME_TAKEN" | "PHONE_TAKEN" | "EMAIL_TAKEN">;
  field: "name" | "phone" | "email";
  /** Le membre qui porte déjà la valeur. */
  memberName: string;
}

/** R52 : conflits avec les membres existants (inactifs compris), en ignorant `exceptId`. */
export function identityConflicts(identity: Identity, members: Pick<Member, "id" | "firstName" | "lastName" | "name" | "phone" | "email">[], exceptId?: Id): IdentityConflict[] {
  const others = members.filter((m) => m.id !== exceptId);
  const key = nameKey(identity.firstName, identity.lastName);
  const conflicts: IdentityConflict[] = [];
  const sameName = others.find((m) => nameKey(m.firstName, m.lastName) === key);
  if (sameName) conflicts.push({ code: "MEMBER_NAME_TAKEN", field: "name", memberName: sameName.name });
  const samePhone = identity.phone ? others.find((m) => m.phone !== null && normalizePhone(m.phone) === identity.phone) : undefined;
  if (samePhone) conflicts.push({ code: "PHONE_TAKEN", field: "phone", memberName: samePhone.name });
  const sameEmail = identity.email ? others.find((m) => m.email === identity.email) : undefined;
  if (sameEmail) conflicts.push({ code: "EMAIL_TAKEN", field: "email", memberName: sameEmail.name });
  return conflicts;
}

export function assertUnique(identity: Identity, members: Parameters<typeof identityConflicts>[1], exceptId?: Id): void {
  const [first] = identityConflicts(identity, members, exceptId);
  if (first) fail(first.code, { name: first.memberName });
}
