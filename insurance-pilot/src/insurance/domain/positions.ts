/** R86 : le poste proposé d'office à l'enregistrement d'un membre. */
export const MEMBER_POSITION = "Membre";

/** R81 : les postes usuels, proposés d'office pour ne pas avoir à les créer un par un. */
export const DEFAULT_POSITIONS: readonly { label: string; canValidate: boolean }[] = [
  { label: "Président", canValidate: false },
  { label: "Trésorier", canValidate: true },
  { label: "Commissaire aux comptes", canValidate: true },
  { label: "Secrétaire", canValidate: false },
  { label: "Censeur", canValidate: false },
  { label: "Conseiller", canValidate: false },
  { label: MEMBER_POSITION, canValidate: false },
];
