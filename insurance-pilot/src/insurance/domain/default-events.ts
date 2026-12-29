/** R94 : les événements à part fixe usuels, proposés d'office. Délai d'un mois, modifiable par demande (R35). */
export const DEFAULT_EVENTS: readonly { label: string; fixedShare: number; delayMonths: number }[] = [
  { label: "Naissance", fixedShare: 5_000, delayMonths: 1 },
  { label: "Anniversaire", fixedShare: 10_000, delayMonths: 1 },
  { label: "Mariage", fixedShare: 25_000, delayMonths: 1 },
];
