import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it } from "vitest";
import { composeLibsqlInsurance } from "@/insurance/composition";
import { LEGACY_SCHEMA_V1 } from "../fixtures/legacy-schema-v1";

/** La base de production a été créée avec le premier schéma : la migration doit la reprendre sans perte (R27). */
describe("MigrationIT", () => {
  let dir: string | undefined;
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

  async function legacyDb() {
    dir = mkdtempSync(join(tmpdir(), "insurance-mig-"));
    const url = `file:${join(dir, "legacy.db")}`;
    const c = createClient({ url });
    await c.batch(LEGACY_SCHEMA_V1, "write");
    await c.batch(
      [
        "INSERT INTO member VALUES ('m1','Amina  Ndiaye','',  'ACTIVE','TREASURER','2025-11','2025-11-01T10:00:00Z')",
        "INSERT INTO member VALUES ('m2','Paul Tchoua',NULL,'ACTIVE','MEMBER','2025-12','2025-12-01T10:00:00Z')",
        "INSERT INTO member VALUES ('m3','Joseph Kamga',NULL,'ACTIVE','AUDITOR','2025-12','2025-12-01T10:00:00Z')",
        "INSERT INTO member VALUES ('m4','Yves',NULL,'INACTIVE','MEMBER','2025-12','2025-12-01T10:00:00Z')",
        "INSERT INTO insurable_event VALUES ('e1','Décès',20000,3,NULL,'ACTIVE',NULL,'2025-11-01T10:00:00Z')",
        "INSERT INTO aid_request (id,event_id,member_id,event_date,delay_months,status,balance_at_submission,created_at) VALUES ('a1','e1','m2','2025-12-10',3,'PENDING',0,'2025-12-10T10:00:00Z')",
        "INSERT INTO insurance_movement VALUES ('i1','m1','2025-11','2025-11-01T10:00:00Z','OPENING',30000,NULL,NULL,NULL)",
        "INSERT INTO insurance_movement VALUES ('i2','m2','2025-12','2025-12-05T10:00:00Z','CONTRIBUTION',5000,NULL,NULL,NULL)",
        "INSERT INTO cash_fund VALUES (1, 2000, '2025-11-01T10:00:00Z')",
        "INSERT INTO fund_movement VALUES ('f1','m1','2025-11','2025-11-05T10:00:00Z','CONTRIBUTION',2000,NULL)",
      ],
      "write",
    );
    c.close();
    return url;
  }

  it("MIG-01 les anciens postes deviennent des postes datés ; soldes, demandes et fonds sont conservés", async () => {
    const url = await legacyDb();
    // Deux démarrages : la migration est rejouable sans doublon.
    (await composeLibsqlInsurance({ url })).client.close();
    const { apis, client } = await composeLibsqlInsurance({ url });

    const positions = await apis.positions.list();
    expect(positions.map((p) => [p.label, p.canValidate, p.history.map((h) => `${h.memberName}@${h.startDate}`)])).toEqual([
      ["Commissaire aux comptes", true, ["Kamga Joseph@2025-12-01"]],
      ["Trésorier", true, ["Ndiaye Amina@2025-11-01"]],
    ]);
    const members = await apis.members.list();
    expect(members.map((m) => [m.firstName, m.lastName, m.balance, m.fundBalance, m.canValidate])).toEqual([
      ["Joseph", "Kamga", 0, 0, true],
      ["Amina", "Ndiaye", 30_000, 2_000, true],
      ["Paul", "Tchoua", 5_000, 0, false],
      ["Yves", "", 0, 0, false],
    ]);
    // R63 : le dernier mois qui a des cotisations devient le mois ouvert ; on y corrige par ligne négative.
    expect(await apis.periods.state()).toMatchObject({ open: "2025-12", closed: [], first: false });
    const fix = await apis.contributions.reverse({ ledger: "INSURANCE", movementId: "i2", amount: 1_000, reason: "reprise" });
    expect([fix.amount, fix.reversesId]).toEqual([-1_000, "i2"]);
    const aids = await apis.aids.list();
    expect(aids.map((a) => [a.id, a.origin, a.status, a.delayMonths])).toEqual([["a1", "REQUEST", "PENDING", 3]]);

    // Les nouveaux types de mouvement sont acceptés par la base reconstruite.
    await apis.config.setCeiling({ effectiveMonth: new Date().toISOString().slice(0, 7), amount: 10_000 });
    const w = await apis.withdrawals.create({ memberId: "m1", amount: 5_000, note: null });
    await apis.withdrawals.validate(w.id, "m3");
    await apis.withdrawals.pay(w.id);
    // R75 : une ouverture sous la valeur assurable passe, sans exception.
    await apis.members.register({
      firstName: "Clarisse",
      lastName: "Mbarga",
      phone: "699 000 103",
      email: null,
      joinedMonth: "2025-12",
      openingInsurance: 0,
      openingFund: 1_000,
    });
    expect((await apis.members.list()).find((m) => m.id === "m1")!.balance).toBe(25_000);
    expect((await apis.members.list()).find((m) => m.id === "m2")!.balance).toBe(4_000);
    expect((await apis.members.list()).find((m) => m.name === "Mbarga Clarisse")!.fundBalance).toBe(1_000);
    // R90 à R93 : nouvelles colonnes et nouveau type de mouvement sur une ancienne base.
    expect((await apis.members.list()).every((m) => m.diaspora === false)).toBe(true);
    expect((await apis.config.get()).currentPenalty).toBe(0);
    expect(String((await client.execute("SELECT sql FROM sqlite_master WHERE name = 'insurance_movement'")).rows[0]!.sql)).toContain("PENALTY");
    client.close();
  });
});
