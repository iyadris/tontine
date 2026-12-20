import { afterAll, beforeEach, describe, it } from "vitest";
import type { InsuranceTester } from "../tester/insurance-tester";

/**
 * Le QUOI : tous les scénarios, écrits une seule fois.
 * Les suites UT et IT n'ajoutent aucun test : elles fournissent seulement le tester.
 */
export function insuranceUseCase(suite: string, makeTester: () => InsuranceTester & { close?: () => Promise<void> }) {
  describe(suite, () => {
    const tester = makeTester();
    beforeEach(() => tester.clear());
    afterAll(() => tester.close?.());

    const tenMembers = ["Amina", "Paul", "Clarisse", "Joseph", "Mireille", "Ibrahim", "Sandrine", "Eric", "Nadia", "Yves"];

    // ---------- Valeur assurable ----------

    it("INS-01 la valeur assurable remonte aide par aide, à la fin du délai de chacune (R1, R2)", async () => {
      // GIVEN un plafond de 100k et 10 membres à 100k chacun
      await tester.ceiling("2026-01", 100_000);
      await tester.members(tenMembers, 100_000);
      await tester.roles({ Paul: "TREASURER", Amina: "AUDITOR" });
      await tester.event("a", { amount: 200_000, delay: 3 });
      await tester.event("b", { amount: 100_000, delay: 1 });
      await tester.event("c", { amount: 500_000, delay: 5 });

      // WHEN les trois aides sont encaissées au mois 0 (parts : 20k, 10k, 50k)
      await tester.paidAid("a", "Amina", "Paul");
      await tester.paidAid("b", "Paul", "Amina");
      await tester.paidAid("c", "Clarisse", "Amina");

      // THEN 20k au mois 0, 30k au mois 1, 50k au mois 3, 100k au mois 5
      (await tester.result()).assurableValueIs(20_000).timelineIs({
        "2026-01": 20_000,
        "2026-02": 30_000,
        "2026-03": 30_000,
        "2026-04": 50_000,
        "2026-05": 50_000,
        "2026-06": 100_000,
      });
    });

    it("INS-02 la valeur se recalcule à la lecture quand le temps passe, sans tâche planifiée (R3)", async () => {
      // GIVEN une aide encaissée en janvier avec un délai de 2 mois
      await tester.ceiling("2026-01", 50_000);
      await tester.members(["Amina", "Paul"], 50_000);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 20_000, delay: 2 });
      await tester.paidAid("Décès", "Amina", "Paul");

      // WHEN on se place en mars
      tester.today("2026-03-02");

      // THEN la valeur est revenue au plafond
      (await tester.result()).assurableValueIs(50_000);
    });

    it("INS-03 un membre est assurable si son solde atteint la valeur assurable (R4)", async () => {
      // GIVEN
      await tester.ceiling("2026-01", 30_000);
      await tester.member("Amina", { opening: 30_000 });
      await tester.member("Paul", { opening: 12_000 });

      // THEN
      (await tester.result()).assurable("Amina").assurable("Paul", false).missingFor("Paul", 18_000).missingFor("Amina", 0);
    });

    // ---------- Plafond ----------

    it("INS-04 un nouveau plafond s'applique à partir du mois choisi sans toucher aux aides en cours (R5, R6)", async () => {
      // GIVEN une aide de part 20k encaissée en janvier, délai 3
      await tester.ceiling("2026-01", 100_000);
      await tester.members(tenMembers, 100_000);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("a", { amount: 200_000, delay: 3 });
      const aid = await tester.paidAid("a", "Amina", "Paul");

      // WHEN le plafond passe à 120k à partir de mars
      await tester.ceiling("2026-03", 120_000);

      // THEN la part reste 20k et ne compte que jusqu'en mars
      (await tester.result())
        .payout(aid, { share: 20_000, paid: 200_000, activeMembers: 10, endMonth: "2026-04" })
        .timelineIs({ "2026-01": 80_000, "2026-02": 80_000, "2026-03": 100_000, "2026-04": 120_000 });
    });

    it("INS-05 on ne peut pas antidater un changement de plafond (R5)", async () => {
      tester.today("2026-04-10");
      await tester.expectError("CEILING_BACKDATED", () => tester.ceiling("2026-03", 90_000));
    });

    // ---------- Événements assurables ----------

    it("INS-06 le libellé d'un événement est unique (R7)", async () => {
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      await tester.expectError("EVENT_LABEL_TAKEN", () => tester.event("décès", { amount: 50_000, delay: 2 }));
    });

    it("INS-07 avec une part fixe, le bénéficiaire reçoit part × membres actifs (R8)", async () => {
      // GIVEN 4 membres actifs et un événement à part fixe de 5 000
      await tester.ceiling("2026-01", 10_000);
      await tester.members(["Amina", "Paul", "Clarisse", "Joseph"], 10_000);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Naissance", { amount: 1, delay: 1, fixedShare: 5_000 });
      (await tester.result()).fixedPayoutPreview("Naissance", 20_000);

      // WHEN l'aide est encaissée
      const aid = await tester.paidAid("Naissance", "Amina", "Paul");

      // THEN
      (await tester.result()).payout(aid, { share: 5_000, paid: 20_000, activeMembers: 4 }).balanceOf("Joseph", 5_000);
    });

    it("INS-08 un événement avec une demande ouverte est verrouillé ; seul le libellé change (R10)", async () => {
      // GIVEN une demande en attente
      await tester.members(["Amina", "Paul"]);
      await tester.event("Mariage", { amount: 40_000, delay: 2 });
      await tester.requestAid("Mariage", "Amina");

      // WHEN / THEN
      await tester.expectError("EVENT_LOCKED", () => tester.updateEvent("Mariage", { amount: 60_000 }));
      await tester.updateEvent("Mariage", { label: "Mariage civil" });
      (await tester.result()).eventLocked("Mariage civil").eventAmount("Mariage civil", 40_000);
    });

    it("INS-09 le verrou tombe à la fin du délai de l'aide encaissée (R10)", async () => {
      // GIVEN une aide encaissée en janvier, délai 2
      await tester.members(["Amina", "Paul"]);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Mariage", { amount: 40_000, delay: 2 });
      await tester.paidAid("Mariage", "Amina", "Paul");
      (await tester.result()).eventLocked("Mariage");

      // WHEN on arrive en mars
      tester.today("2026-03-01");

      // THEN on peut le modifier
      await tester.updateEvent("Mariage", { amount: 60_000 });
      (await tester.result()).eventLocked("Mariage", false).eventAmount("Mariage", 60_000);
    });

    it("INS-10 modifier le montant après coup ne change pas une aide déjà encaissée (R15)", async () => {
      // GIVEN une aide encaissée (délai 0 : pas de verrou)
      await tester.members(["Amina", "Paul"]);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Collation", { amount: 10_000, delay: 0 });
      const aid = await tester.paidAid("Collation", "Amina", "Paul");

      // WHEN le montant de l'événement double
      await tester.updateEvent("Collation", { amount: 20_000 });

      // THEN la photo reste celle de l'encaissement
      (await tester.result()).payout(aid, { share: 5_000, paid: 10_000, activeMembers: 2 }).balanceOf("Paul", -5_000);
    });

    // ---------- Demandes d'aide ----------

    it("INS-11 une demande exige un événement utilisable à la date de l'événement (R9, R11)", async () => {
      await tester.members(["Amina"]);
      await tester.event("Décès", { amount: 100_000, delay: 6, activeFrom: "2026-03-01" });
      await tester.expectError("EVENT_NOT_USABLE", () => tester.requestAid("Décès", "Amina", "2026-02-28"));
      await tester.eventStatus("Décès", "INACTIVE");
      await tester.expectError("EVENT_NOT_USABLE", () => tester.requestAid("Décès", "Amina", "2026-03-05"));
    });

    it("INS-12 on ne valide pas la demande d'un membre non assurable (R12)", async () => {
      await tester.ceiling("2026-01", 50_000);
      await tester.member("Amina", { opening: 20_000 });
      await tester.member("Paul", { opening: 50_000 });
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      const aid = await tester.requestAid("Décès", "Amina");
      await tester.expectError("MEMBER_NOT_ASSURABLE", () => tester.validateAid(aid, "Paul"));
    });

    it("INS-13 le valideur est noté et ne peut pas être le bénéficiaire (R12)", async () => {
      // GIVEN
      await tester.members(["Amina", "Paul"]);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      const aid = await tester.requestAid("Décès", "Amina");

      // WHEN / THEN
      await tester.expectError("VALIDATOR_IS_BENEFICIARY", () => tester.validateAid(aid, "Amina"));
      await tester.validateAid(aid, "Paul");
      (await tester.result()).aid(aid, "VALIDATED").validatorOf(aid, "Paul");
    });

    it("INS-14 une demande rejetée ne peut plus être validée ni encaissée (R13)", async () => {
      await tester.members(["Amina", "Paul"]);
      await tester.roles({ Paul: "AUDITOR" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      const aid = await tester.requestAid("Décès", "Amina");
      await tester.rejectAid(aid, "Paul", "Pièces manquantes");
      await tester.expectError("AID_ALREADY_REJECTED", () => tester.validateAid(aid, "Paul"));
      await tester.expectError("AID_NOT_VALIDATED", () => tester.payAid(aid));
      (await tester.result()).aid(aid, "REJECTED");
    });

    it("INS-15 l'encaissement déduit la part arrondie au franc supérieur à chaque membre actif, bénéficiaire compris (R14)", async () => {
      // GIVEN 3 actifs, 1 inactif
      await tester.members(["Amina", "Paul", "Clarisse", "Joseph"]);
      await tester.deactivate("Joseph");
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });

      // WHEN
      const aid = await tester.paidAid("Décès", "Amina", "Paul");

      // THEN 100 000 / 3 = 33 334 ; les soldes peuvent être négatifs ; l'inactif n'est pas touché
      (await tester.result())
        .aid(aid, "PAID")
        .payout(aid, { share: 33_334, paid: 100_000, activeMembers: 3 })
        .balanceOf("Amina", -33_334)
        .balanceOf("Clarisse", -33_334)
        .balanceOf("Joseph", 0);
    });

    it("INS-16 une aide ne s'encaisse qu'une fois (R14)", async () => {
      await tester.members(["Amina", "Paul"]);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 10_000, delay: 1 });
      const aid = await tester.paidAid("Décès", "Amina", "Paul");
      await tester.expectError("AID_ALREADY_PAID", () => tester.payAid(aid));
    });

    // ---------- Membres et cotisations ----------

    it("INS-17 l'import crée les membres avec leur montant d'ouverture au mois choisi (R16)", async () => {
      // GIVEN on est en mars
      tester.today("2026-03-10");
      await tester.ceiling("2026-03", 25_000);

      // WHEN on importe pour février
      await tester.importMembers("2026-02", [
        { name: "Amina", opening: 30_000 },
        { name: "Paul", opening: 10_000 },
      ]);

      // THEN
      (await tester.result())
        .memberCount(2)
        .memberJoined("Amina", "2026-02")
        .memberMonth("Amina", "2026-02", { opening: 30_000, balanceEnd: 30_000 })
        .gridCell("Paul", "2026-01", { member: false })
        .gridCell("Paul", "2026-02", { insurance: 10_000, member: true })
        .assurable("Amina")
        .assurable("Paul", false);
      await tester.expectError("FUTURE_MONTH", () => tester.importMembers("2026-04", [{ name: "Eric", opening: 0 }]));
    });

    it("INS-18 les cotisations mensuelles libres alimentent l'historique assurance et fonds (R17, R19)", async () => {
      // GIVEN
      await tester.ceiling("2026-01", 10_000);
      tester.today("2026-02-20");
      await tester.fund(2_000);
      await tester.members(["Amina"]);

      // WHEN
      await tester.contribute("2026-01", "Amina", { insurance: 6_000, fund: 2_000 });
      await tester.contribute("2026-02", "Amina", { insurance: 5_000, fund: 1_500 });

      // THEN
      (await tester.result())
        .balanceOf("Amina", 11_000)
        .fundBalanceOf("Amina", 3_500)
        .memberMonth("Amina", "2026-01", { contributions: 6_000, balanceEnd: 6_000, assurable: false, fundIn: 2_000 })
        .memberMonth("Amina", "2026-02", { contributions: 5_000, balanceEnd: 11_000, assurable: true, fundBalanceEnd: 3_500 })
        .gridCell("Amina", "2026-02", { insurance: 5_000, fund: 1_500, balance: 11_000, assurable: true })
        .journalTotal("CONTRIBUTION", 5_000)
        .journalTotal("FUND_IN", 1_500);
    });

    it("INS-19 on ne verse au fonds de caisse qu'après sa création (R18)", async () => {
      await tester.members(["Amina"]);
      await tester.expectError("FUND_NOT_CREATED", () => tester.contribute("2026-01", "Amina", { fund: 1_000 }));
    });

    // ---------- Fonds de caisse ----------

    it("INS-20 en force majeure, le fonds paie l'assurance du membre, sans jamais passer en négatif (R21)", async () => {
      // GIVEN Amina a 4 000 au fonds et un solde assurance négatif
      await tester.fund(2_000);
      await tester.members(["Amina", "Paul"]);
      await tester.contribute("2026-01", "Amina", { fund: 4_000 });
      await tester.roles({ Amina: "AUDITOR" });
      await tester.event("Décès", { amount: 10_000, delay: 1 });
      await tester.paidAid("Décès", "Paul", "Amina");

      // WHEN on transfère 3 000 du fonds vers l'assurance
      await tester.transferFund("Amina", 3_000);

      // THEN
      (await tester.result()).fundBalanceOf("Amina", 1_000).balanceOf("Amina", -2_000).journalTotal("FUND_OUT", 3_000).journalTotal("FROM_FUND", 3_000);
      await tester.expectError("FUND_INSUFFICIENT", () => tester.transferFund("Amina", 1_001));
    });

    // ---------- Rapports ----------

    it("INS-21 le rapport compte les vraies déductions, les montants versés et les soldes négatifs (R22)", async () => {
      // GIVEN
      await tester.ceiling("2026-01", 10_000);
      await tester.member("Amina", { opening: 10_000 });
      await tester.member("Paul", { opening: 30_000 });
      await tester.member("Clarisse", { opening: 0 });
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 30_000, delay: 2 });
      await tester.contribute("2026-01", "Clarisse", { insurance: 10_000 });

      // WHEN
      await tester.paidAid("Décès", "Amina", "Paul");

      // THEN chacun perd 10 000 ; valeur 0 ; solde net = 0 + 20 000 + 0
      (await tester.result())
        .assurableValueIs(0)
        .report({
          monthDeductions: 30_000,
          deductions12: 30_000,
          paidAmount12: 30_000,
          paidCount12: 1,
          netBalance: 20_000,
          negativeMembers: 0,
          monthContributions: 10_000,
          activeMembers: 3,
          assurableMembers: 3,
          assurabilityRate: 100,
        })
        .journalTotal("DEDUCTION", 30_000)
        .journalTotal("AID_PAID", 30_000);
    });
    // ---------- Rôles (R12) ----------

    it("INS-22 seuls un trésorier ou un commissaire aux comptes peuvent valider ou rejeter une demande (R12)", async () => {
      // GIVEN Paul est président, Clarisse simple membre
      await tester.members(["Amina", "Paul", "Clarisse"]);
      await tester.roles({ Paul: "PRESIDENT" });
      await tester.event("Décès", { amount: 30_000, delay: 2 });
      const aid = await tester.requestAid("Décès", "Amina");

      // WHEN / THEN
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateAid(aid, "Paul"));
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateAid(aid, "Clarisse"));
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.rejectAid(aid, "Clarisse", "Non"));
      (await tester.result()).aid(aid, "PENDING");
    });

    it("INS-23 plusieurs membres peuvent occuper le même poste ; chacun peut valider (R12)", async () => {
      // GIVEN deux trésoriers et un commissaire aux comptes
      await tester.members(["Amina", "Paul", "Clarisse", "Joseph"]);
      await tester.roles({ Paul: "TREASURER", Clarisse: "TREASURER", Joseph: "AUDITOR" });
      await tester.event("Naissance", { amount: 8_000, delay: 1 });

      // WHEN
      const a1 = await tester.requestAid("Naissance", "Amina");
      const a2 = await tester.requestAid("Naissance", "Paul");
      const a3 = await tester.requestAid("Naissance", "Joseph");
      await tester.validateAid(a1, "Clarisse");
      await tester.validateAid(a2, "Clarisse");
      await tester.validateAid(a3, "Paul");

      // THEN
      (await tester.result()).validatorOf(a1, "Clarisse").validatorOf(a2, "Clarisse").validatorOf(a3, "Paul").memberRole("Joseph", "AUDITOR");
    });

    it("INS-24 un trésorier bénéficiaire ne valide pas sa propre demande (R12)", async () => {
      await tester.members(["Amina", "Paul"]);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 30_000, delay: 2 });
      const aid = await tester.requestAid("Décès", "Paul");
      await tester.expectError("VALIDATOR_IS_BENEFICIARY", () => tester.validateAid(aid, "Paul"));
    });

    it("INS-25 l'import et l'ajout fixent le poste, « membre » par défaut", async () => {
      await tester.importMembers("2026-01", [
        { name: "Amina", opening: 0, role: "AUDITOR" },
        { name: "Paul", opening: 0 },
      ]);
      await tester.member("Clarisse", { role: "SECRETARY_GENERAL" });
      (await tester.result()).memberRole("Amina", "AUDITOR").memberRole("Paul", "MEMBER").memberRole("Clarisse", "SECRETARY_GENERAL");
    });
    // ---------- Délai revu par demande (R11b) ----------

    it("INS-26 sans choix, la demande reprend le délai prévu par l'événement (R11b)", async () => {
      await tester.members(["Amina", "Paul"]);
      await tester.event("Décès", { amount: 20_000, delay: 4 });
      const aid = await tester.requestAid("Décès", "Amina");
      (await tester.result()).aidDelay(aid, 4, 4);
    });

    it("INS-27 un autre délai exige une confirmation (R11b)", async () => {
      await tester.members(["Amina", "Paul"]);
      await tester.event("Décès", { amount: 20_000, delay: 4 });
      await tester.expectError("DELAY_CHANGE_NOT_CONFIRMED", () => tester.requestAid("Décès", "Amina", "2026-01-15", { months: 6, confirmed: false }));
      await tester.expectError("INVALID_DELAY", () => tester.requestAid("Décès", "Amina", "2026-01-15", { months: -1, confirmed: true }));
    });

    it("INS-28 le délai revu et confirmé fixe la durée de la baisse, sans changer l'événement (R1, R11b)", async () => {
      // GIVEN plafond 50k, 2 membres, événement prévu sur 4 mois
      await tester.ceiling("2026-01", 50_000);
      await tester.members(["Amina", "Paul"], 50_000);
      await tester.roles({ Paul: "TREASURER" });
      await tester.event("Décès", { amount: 20_000, delay: 4 });

      // WHEN la demande est faite sur 2 mois seulement, puis encaissée
      const aid = await tester.requestAid("Décès", "Amina", "2026-01-15", { months: 2, confirmed: true });
      await tester.validateAid(aid, "Paul");
      await tester.payAid(aid);

      // THEN la part (10k) ne compte que janvier et février
      tester.today("2026-03-10");
      await tester.updateEvent("Décès", { amount: 25_000 });
      (await tester.result())
        .aidDelay(aid, 2, 4)
        .payout(aid, { share: 10_000, paid: 20_000, activeMembers: 2, endMonth: "2026-03" })
        .assurableValueIs(50_000)
        .eventLocked("Décès", false);
    });
  });
}
