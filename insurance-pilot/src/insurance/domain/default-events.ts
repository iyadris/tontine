/** R94 : les événements usuels, proposés d'office. Délai de trois mois, modifiable par demande (R35). */
export const DEFAULT_EVENTS: readonly { label: string; amount: number; fixedShare: number | null; delayMonths: number }[] = [
  { label: "Naissance", amount: 0, fixedShare: 5_000, delayMonths: 3 },
  { label: "Anniversaire", amount: 0, fixedShare: 10_000, delayMonths: 3 },
  { label: "Mariage", amount: 0, fixedShare: 25_000, delayMonths: 3 },
  // Transport et pénalité : ceux de l'association (R91).
  { label: "Aide au Parent", amount: 600_000, fixedShare: null, delayMonths: 3 },
];
