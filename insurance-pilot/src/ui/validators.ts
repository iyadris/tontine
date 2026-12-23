/** Utilitaire serveur et client : pas de "use client" ici. */
export interface Validator {
  id: string;
  name: string;
  positions: string;
}

/** Les membres qui peuvent valider aujourd'hui, sauf le bénéficiaire. */
export function validatorsFrom(members: { id: string; name: string; canValidate: boolean; positions: { label: string; canValidate: boolean }[] }[], exceptId?: string): Validator[] {
  return members
    .filter((m) => m.canValidate && m.id !== exceptId)
    .map((m) => ({ id: m.id, name: m.name, positions: m.positions.filter((p) => p.canValidate).map((p) => p.label).join(", ") }));
}
