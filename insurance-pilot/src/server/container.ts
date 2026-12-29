import type { InsuranceApis } from "@/insurance/application/api";
import { composeLibsqlInsurance } from "@/insurance/composition";

/**
 * Racine de composition côté serveur : une seule connexion par instance,
 * schéma appliqué au premier appel. Fichier local en dev, Turso en prod.
 */
let ready: Promise<InsuranceApis> | null = null;

export function insurance(): Promise<InsuranceApis> {
  ready ??= composeLibsqlInsurance({
    url: process.env.DATABASE_URL ?? "file:./pilot.db",
    authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  })
    .then(async ({ apis }) => {
      await apis.positions.installDefaults();
      await apis.events.installDefaults();
      return apis;
    })
    .catch((error) => {
      ready = null;
      throw error;
    });
  return ready;
}
