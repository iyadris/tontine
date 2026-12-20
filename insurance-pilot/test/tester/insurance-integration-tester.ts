import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@libsql/client";
import type { InsuranceApis } from "@/insurance/application/api";
import { composeLibsqlInsurance } from "@/insurance/composition";
import { InsuranceTester } from "./insurance-tester";

/**
 * IT : vrais adapters libsql sur un vrai fichier SQLite jetable, assemblés par la
 * même composition que l'application (schéma, SQL, transactions réels).
 */
export class InsuranceIntegrationTester extends InsuranceTester {
  protected apis!: InsuranceApis;
  private client?: Client;
  private dir?: string;

  async clear() {
    await this.close();
    this.dir = mkdtempSync(join(tmpdir(), "insurance-it-"));
    const { apis, client } = await composeLibsqlInsurance({ url: `file:${join(this.dir, "it.db")}` }, this.clock);
    this.apis = apis;
    this.client = client;
    this.resetAliases();
  }

  async close() {
    this.client?.close();
    if (this.dir) rmSync(this.dir, { recursive: true, force: true });
    this.client = undefined;
    this.dir = undefined;
  }
}
