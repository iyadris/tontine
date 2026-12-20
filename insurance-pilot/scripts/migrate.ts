/** Applique le schéma sur DATABASE_URL (Turso ou fichier local). Le serveur le fait aussi au démarrage. */
import { createClient } from "@libsql/client";
import { migrate } from "../src/insurance/infra/libsql/libsql-unit-of-work";

const url = process.env.DATABASE_URL ?? "file:./pilot.db";
const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
migrate(client)
  .then(() => console.log(`Schéma appliqué sur ${url}`))
  .finally(() => client.close());
