/** Période de Noël : du 1er décembre au 6 janvier inclus (Épiphanie). */
export function isChristmasSeason(date: Date): boolean {
  const month = date.getMonth() + 1;
  return month === 12 || (month === 1 && date.getDate() <= 6);
}
