/**
 * R79 : on revient où l'on était. L'écran de départ voyage dans `from` ; seule une adresse
 * interne est acceptée (jamais un autre site).
 */
export function safeFrom(value: string | null | undefined): string | undefined {
  return value && value.length < 1000 && /^\/(?![/\\])[^\\\s]*$/.test(value) ? value : undefined;
}

/** Ajoute ou remplace des paramètres d'une adresse interne. */
export function withParams(href: string, params: Record<string, string | undefined>): string {
  const [path = "/", query = ""] = href.split("?");
  const q = new URLSearchParams(query);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
