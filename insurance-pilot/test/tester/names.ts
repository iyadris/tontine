/** Les scénarios disent « Prénom Nom » ; l'application affiche « Nom Prénom » (R95). */
export const shown = (name: string): string => {
  const [first = "", ...rest] = name.trim().split(/\s+/);
  return [...rest, first].join(" ");
};
