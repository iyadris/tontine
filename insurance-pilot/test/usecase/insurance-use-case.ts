import { afterAll, beforeEach, describe, expect, it } from "vitest";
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

    const tenMembers = ["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga", "Joseph Kamga", "Mireille Fotso", "Ibrahim Bello", "Sandrine Ewane", "Eric Nana", "Nadia Talla", "Yves Ekane"];

    // ---------- Valeur assurable ----------

    it("INS-01 la valeur assurable remonte aide par aide, à la fin du délai de chacune (R1, R2)", async () => {
      // GIVEN un plafond de 100k et 10 membres à 100k chacun
      await tester.ceiling("2026-01", 100_000);
      await tester.members(tenMembers, 100_000);
      await tester.roles({ "Paul Tchoua": "TREASURER", "Amina Ndiaye": "AUDITOR" });
      await tester.event("a", { amount: 200_000, delay: 3 });
      await tester.event("b", { amount: 100_000, delay: 1 });
      await tester.event("c", { amount: 500_000, delay: 5 });

      // WHEN les trois aides sont encaissées au mois 0 (parts : 20k, 10k, 50k)
      await tester.paidAid("a", "Amina Ndiaye", "Paul Tchoua");
      await tester.paidAid("b", "Paul Tchoua", "Amina Ndiaye");
      await tester.paidAid("c", "Clarisse Mbarga", "Amina Ndiaye");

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
      await tester.members(["Amina Ndiaye", "Paul Tchoua"], 50_000);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 20_000, delay: 2 });
      await tester.paidAid("Décès", "Amina Ndiaye", "Paul Tchoua");

      // WHEN on se place en mars
      tester.today("2026-03-02");

      // THEN la valeur est revenue au plafond
      (await tester.result()).assurableValueIs(50_000);
    });

    it("INS-03 un membre est assurable si son solde atteint la valeur assurable (R4)", async () => {
      // GIVEN
      await tester.ceiling("2026-01", 30_000);
      await tester.member("Amina Ndiaye", { opening: 30_000 });
      await tester.member("Paul Tchoua", { opening: 12_000 });

      // THEN
      (await tester.result()).assurable("Amina Ndiaye").assurable("Paul Tchoua", false).missingFor("Paul Tchoua", 18_000).missingFor("Amina Ndiaye", 0);
    });

    // ---------- Plafond ----------

    it("INS-04 un nouveau plafond s'applique à partir du mois choisi sans toucher aux aides en cours (R5, R6)", async () => {
      // GIVEN une aide de part 20k encaissée en janvier, délai 3
      await tester.ceiling("2026-01", 100_000);
      await tester.members(tenMembers, 100_000);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("a", { amount: 200_000, delay: 3 });
      const aid = await tester.paidAid("a", "Amina Ndiaye", "Paul Tchoua");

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
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga", "Joseph Kamga"], 10_000);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Naissance", { amount: 1, delay: 1, fixedShare: 5_000 });
      (await tester.result()).fixedPayoutPreview("Naissance", 20_000);

      // WHEN l'aide est encaissée
      const aid = await tester.paidAid("Naissance", "Amina Ndiaye", "Paul Tchoua");

      // THEN
      (await tester.result()).payout(aid, { share: 5_000, paid: 20_000, activeMembers: 4 }).balanceOf("Joseph Kamga", 5_000);
    });

    it("INS-08 montant, délai et part ne se modifient que par une demande ; le libellé se modifie directement (R35)", async () => {
      // GIVEN une demande d'aide en attente sur « Mariage »
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Mariage", { amount: 40_000, delay: 2 });
      await tester.requestAid("Mariage", "Amina Ndiaye");

      // WHEN on renomme, et on demande un nouveau montant pour ce mois-ci
      await tester.updateEvent("Mariage", { label: "Mariage civil" });
      const change = await tester.requestChange("Mariage civil", "2026-01", { amount: 60_000 }, "Hausse votée en AG");

      // THEN rien ne change tant que la demande n'est pas appliquée
      (await tester.result()).change(change, "PENDING").eventAmount("Mariage civil", 40_000);
      await tester.applyChange(change, "Paul Tchoua");
      (await tester.result()).change(change, "APPLIED").eventTerms("Mariage civil", { amount: 60_000, delay: 2 });
    });

    it("INS-09 une demande appliquée vaut à partir de son mois d'effet ; avant, les anciennes conditions restent (R37, R38)", async () => {
      // GIVEN
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Mariage", { amount: 40_000, delay: 2 });

      // WHEN on passe à 60 000 sur 3 mois à partir de mars
      await tester.changeEvent("Mariage", "2026-03", { amount: 60_000, delay: 3 }, "Paul Tchoua");

      // THEN en janvier, rien ne change ; une aide pour un événement de février garde 40 000 et 2 mois
      (await tester.result()).eventTerms("Mariage", { amount: 40_000, delay: 2 }).upcomingTerms("Mariage", ["2026-03"]);
      const feb = await tester.requestAid("Mariage", "Amina Ndiaye", "2026-01-20");
      (await tester.result()).aidDelay(feb, 2, 2);

      // THEN en mars, les nouvelles conditions s'appliquent
      tester.today("2026-03-02");
      const mar = await tester.requestAid("Mariage", "Amina Ndiaye", "2026-03-01");
      (await tester.result()).eventTerms("Mariage", { amount: 60_000, delay: 3 }).aidDelay(mar, 3, 3).upcomingTerms("Mariage", []);
    });

    it("INS-10 une modification appliquée ne change pas une aide déjà encaissée (R15)", async () => {
      // GIVEN une aide encaissée
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Collation", { amount: 10_000, delay: 0 });
      const aid = await tester.paidAid("Collation", "Amina Ndiaye", "Paul Tchoua");

      // WHEN le montant double à partir de ce mois
      await tester.changeEvent("Collation", "2026-01", { amount: 20_000 }, "Paul Tchoua");

      // THEN la photo reste celle de l'encaissement
      (await tester.result()).payout(aid, { share: 5_000, paid: 10_000, activeMembers: 2 }).balanceOf("Paul Tchoua", -5_000).eventAmount("Collation", 20_000);
    });

    // ---------- Demandes d'aide ----------

    it("INS-11 une demande exige un événement utilisable dès le premier jour de son mois (R9, R11, R83)", async () => {
      await tester.members(["Amina Ndiaye"]);
      await tester.event("Décès", { amount: 100_000, delay: 6, activeFrom: "2026-03" });
      await tester.expectError("EVENT_NOT_USABLE", () => tester.requestAid("Décès", "Amina Ndiaye", "2026-02-28"));
      await tester.requestAid("Décès", "Amina Ndiaye", "2026-03-01");
      await tester.eventStatus("Décès", "INACTIVE");
      await tester.expectError("EVENT_NOT_USABLE", () => tester.requestAid("Décès", "Amina Ndiaye", "2026-03-05"));
    });

    it("INS-12 on ne valide pas la demande d'un membre non assurable (R12)", async () => {
      await tester.ceiling("2026-01", 50_000);
      await tester.member("Amina Ndiaye", { opening: 20_000 });
      await tester.member("Paul Tchoua", { opening: 50_000 });
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");
      await tester.expectError("MEMBER_NOT_ASSURABLE", () => tester.validateAid(aid, "Paul Tchoua"));
    });

    it("INS-13 le valideur est noté et ne peut pas être le bénéficiaire (R12)", async () => {
      // GIVEN
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");

      // WHEN / THEN
      await tester.expectError("VALIDATOR_IS_BENEFICIARY", () => tester.validateAid(aid, "Amina Ndiaye"));
      await tester.validateAid(aid, "Paul Tchoua");
      (await tester.result()).aid(aid, "VALIDATED").validatorOf(aid, "Paul Tchoua");
    });

    it("INS-14 une demande rejetée ne peut plus être validée ni encaissée (R13)", async () => {
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "AUDITOR" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");
      await tester.rejectAid(aid, "Paul Tchoua", "Pièces manquantes");
      await tester.expectError("AID_ALREADY_REJECTED", () => tester.validateAid(aid, "Paul Tchoua"));
      await tester.expectError("AID_NOT_VALIDATED", () => tester.payAid(aid));
      (await tester.result()).aid(aid, "REJECTED");
    });

    it("INS-15 l'encaissement déduit la part arrondie au franc supérieur à chaque membre actif, bénéficiaire compris (R14)", async () => {
      // GIVEN 3 actifs, 1 inactif
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga", "Joseph Kamga"]);
      await tester.deactivate("Joseph Kamga");
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });

      // WHEN
      const aid = await tester.paidAid("Décès", "Amina Ndiaye", "Paul Tchoua");

      // THEN 100 000 / 3 = 33 334 ; les soldes peuvent être négatifs ; l'inactif n'est pas touché
      (await tester.result())
        .aid(aid, "PAID")
        .payout(aid, { share: 33_334, paid: 100_000, activeMembers: 3 })
        .balanceOf("Amina Ndiaye", -33_334)
        .balanceOf("Clarisse Mbarga", -33_334)
        .balanceOf("Joseph Kamga", 0);
    });

    it("INS-16 une aide ne s'encaisse qu'une fois (R14)", async () => {
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 10_000, delay: 1 });
      const aid = await tester.paidAid("Décès", "Amina Ndiaye", "Paul Tchoua");
      await tester.expectError("AID_ALREADY_PAID", () => tester.payAid(aid));
    });

    // ---------- Membres et cotisations ----------

    it("INS-17 l'import crée les membres avec leur montant d'ouverture au mois choisi (R16)", async () => {
      // GIVEN on est en mars
      tester.today("2026-03-10");
      await tester.ceiling("2026-03", 25_000);

      // WHEN on importe pour février
      await tester.importMembers("2026-02", [
        { name: "Amina Ndiaye", opening: 30_000 },
        { name: "Paul Tchoua", opening: 10_000 },
      ]);

      // THEN
      (await tester.result())
        .memberCount(2)
        .memberJoined("Amina Ndiaye", "2026-02")
        .memberMonth("Amina Ndiaye", "2026-02", { opening: 30_000, balanceEnd: 30_000 })
        .gridCell("Paul Tchoua", "2026-01", { member: false })
        .gridCell("Paul Tchoua", "2026-02", { insurance: 10_000, member: true })
        .assurable("Amina Ndiaye")
        .assurable("Paul Tchoua", false);
      await tester.expectError("FUTURE_MONTH", () => tester.importMembers("2026-04", [{ name: "Eric Nana", opening: 0 }]));
    });

    it("INS-18 les cotisations mensuelles libres alimentent l'historique assurance et fonds (R17, R19)", async () => {
      // GIVEN
      await tester.ceiling("2026-01", 10_000);
      tester.today("2026-02-20");
      await tester.fund(2_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.openPeriod("2026-01");

      // WHEN janvier, clôture, puis février
      await tester.contribute("2026-01", "Amina Ndiaye", { insurance: 6_000, fund: 2_000 });
      await tester.closePeriod("2026-01", "Paul Tchoua");
      await tester.openPeriod("2026-02");
      await tester.contribute("2026-02", "Amina Ndiaye", { insurance: 5_000, fund: 1_500 });

      // THEN
      (await tester.result())
        .balanceOf("Amina Ndiaye", 11_000)
        .fundBalanceOf("Amina Ndiaye", 3_500)
        .memberMonth("Amina Ndiaye", "2026-01", { contributions: 6_000, balanceEnd: 6_000, assurable: false, fundIn: 2_000 })
        .memberMonth("Amina Ndiaye", "2026-02", { contributions: 5_000, balanceEnd: 11_000, assurable: true, fundBalanceEnd: 3_500 })
        .gridCell("Amina Ndiaye", "2026-02", { insurance: 5_000, fund: 1_500, balance: 11_000, assurable: true })
        .journalTotal("CONTRIBUTION", 5_000)
        .journalTotal("FUND_IN", 1_500);
    });

    it("INS-19 on ne verse au fonds de caisse qu'après sa création (R18)", async () => {
      await tester.members(["Amina Ndiaye"]);
      await tester.openPeriod("2026-01");
      await tester.expectError("FUND_NOT_CREATED", () => tester.contribute("2026-01", "Amina Ndiaye", { fund: 1_000 }));
    });

    // ---------- Fonds de caisse ----------

    it("INS-20 en force majeure, le fonds paie l'assurance du membre, sans jamais passer en négatif (R21)", async () => {
      // GIVEN Amina a 4 000 au fonds et un solde assurance négatif
      await tester.fund(2_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Amina Ndiaye", { fund: 4_000 });
      await tester.roles({ "Amina Ndiaye": "AUDITOR" });
      await tester.event("Décès", { amount: 10_000, delay: 1 });
      await tester.paidAid("Décès", "Paul Tchoua", "Amina Ndiaye");

      // WHEN on transfère 3 000 du fonds vers l'assurance
      await tester.transferFund("Amina Ndiaye", 3_000);

      // THEN
      (await tester.result()).fundBalanceOf("Amina Ndiaye", 1_000).balanceOf("Amina Ndiaye", -2_000).journalTotal("FUND_OUT", 3_000).journalTotal("FROM_FUND", 3_000);
      await tester.expectError("FUND_INSUFFICIENT", () => tester.transferFund("Amina Ndiaye", 1_001));
    });

    // ---------- Rapports ----------

    it("INS-21 le rapport compte les vraies déductions, les montants versés et les soldes négatifs (R22)", async () => {
      // GIVEN
      await tester.ceiling("2026-01", 10_000);
      await tester.member("Amina Ndiaye", { opening: 10_000 });
      await tester.member("Paul Tchoua", { opening: 30_000 });
      await tester.member("Clarisse Mbarga", { opening: 0 });
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 30_000, delay: 2 });
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Clarisse Mbarga", { insurance: 10_000 });

      // WHEN
      await tester.paidAid("Décès", "Amina Ndiaye", "Paul Tchoua");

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
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga"]);
      await tester.roles({ "Paul Tchoua": "PRESIDENT" });
      await tester.event("Décès", { amount: 30_000, delay: 2 });
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");

      // WHEN / THEN
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateAid(aid, "Paul Tchoua"));
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateAid(aid, "Clarisse Mbarga"));
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.rejectAid(aid, "Clarisse Mbarga", "Non"));
      (await tester.result()).aid(aid, "PENDING");
    });

    it("INS-23 plusieurs membres peuvent occuper le même poste ; chacun peut valider (R12)", async () => {
      // GIVEN deux trésoriers et un commissaire aux comptes
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga", "Joseph Kamga"]);
      await tester.roles({ "Paul Tchoua": "TREASURER", "Clarisse Mbarga": "TREASURER", "Joseph Kamga": "AUDITOR" });
      await tester.event("Naissance", { amount: 8_000, delay: 1 });

      // WHEN
      const a1 = await tester.requestAid("Naissance", "Amina Ndiaye");
      const a2 = await tester.requestAid("Naissance", "Paul Tchoua");
      const a3 = await tester.requestAid("Naissance", "Joseph Kamga");
      await tester.validateAid(a1, "Clarisse Mbarga");
      await tester.validateAid(a2, "Clarisse Mbarga");
      await tester.validateAid(a3, "Paul Tchoua");

      // THEN
      (await tester.result()).validatorOf(a1, "Clarisse Mbarga").validatorOf(a2, "Clarisse Mbarga").validatorOf(a3, "Paul Tchoua").positionsOf("Joseph Kamga", ["Commissaire aux comptes"]);
    });

    it("INS-24 un trésorier bénéficiaire ne valide pas sa propre demande (R12)", async () => {
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 30_000, delay: 2 });
      const aid = await tester.requestAid("Décès", "Paul Tchoua");
      await tester.expectError("VALIDATOR_IS_BENEFICIARY", () => tester.validateAid(aid, "Paul Tchoua"));
    });

    it("INS-25 ajouter quelqu'un en fait un membre sans poste ; l'import peut affecter un poste daté (R24, R39)", async () => {
      // GIVEN
      tester.today("2026-03-10");
      await tester.post("Commissaire aux comptes", true);

      // WHEN
      await tester.importMembers("2026-02", [
        { name: "Amina Ndiaye", opening: 0, post: "Commissaire aux comptes", since: "2025-06-01" },
        { name: "Paul Tchoua", opening: 0 },
      ]);
      await tester.member("Clarisse Mbarga");

      // THEN
      (await tester.result())
        .positionsOf("Amina Ndiaye", ["Commissaire aux comptes"])
        .canValidate("Amina Ndiaye")
        .positionsOf("Paul Tchoua", [])
        .positionsOf("Clarisse Mbarga", [])
        .canValidate("Clarisse Mbarga", false);
    });
    // ---------- Délai revu par demande (R11b) ----------

    it("INS-26 sans choix, la demande reprend le délai prévu par l'événement (R11b)", async () => {
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.event("Décès", { amount: 20_000, delay: 4 });
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");
      (await tester.result()).aidDelay(aid, 4, 4);
    });

    it("INS-27 un autre délai exige une confirmation (R11b)", async () => {
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.event("Décès", { amount: 20_000, delay: 4 });
      await tester.expectError("DELAY_CHANGE_NOT_CONFIRMED", () => tester.requestAid("Décès", "Amina Ndiaye", "2026-01-15", { months: 6, confirmed: false }));
      await tester.expectError("INVALID_DELAY", () => tester.requestAid("Décès", "Amina Ndiaye", "2026-01-15", { months: -1, confirmed: true }));
    });

    it("INS-28 le délai revu et confirmé fixe la durée de la baisse, sans changer l'événement (R1, R11b)", async () => {
      // GIVEN plafond 50k, 2 membres, événement prévu sur 4 mois
      await tester.ceiling("2026-01", 50_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua"], 50_000);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 20_000, delay: 4 });

      // WHEN la demande est faite sur 2 mois seulement, puis encaissée
      const aid = await tester.requestAid("Décès", "Amina Ndiaye", "2026-01-15", { months: 2, confirmed: true });
      await tester.validateAid(aid, "Paul Tchoua");
      await tester.payAid(aid);

      // THEN la part (10k) ne compte que janvier et février
      tester.today("2026-03-10");
      (await tester.result())
        .aidDelay(aid, 2, 4)
        .payout(aid, { share: 10_000, paid: 20_000, activeMembers: 2, endMonth: "2026-03" })
        .assurableValueIs(50_000)
        .eventTerms("Décès", { delay: 4 });
    });

    // ---------- Postes du bureau (R24 à R27) ----------

    it("INS-29 seul un poste « peut valider » donne le droit de valider (R24, R26)", async () => {
      // GIVEN Paul est président (sans droit de validation)
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.post("Président");
      await tester.assign("Paul Tchoua", "Président");
      await tester.event("Décès", { amount: 10_000, delay: 1 });
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateAid(aid, "Paul Tchoua"));

      // WHEN le poste reçoit le droit de valider
      await tester.updatePost("Président", { canValidate: true });

      // THEN
      await tester.validateAid(aid, "Paul Tchoua");
      (await tester.result()).aid(aid, "VALIDATED").canValidate("Paul Tchoua").holdersOf("Président", ["Paul Tchoua"]);
    });

    it("INS-30 après la date de fin de son poste, un membre ne valide plus ; l'historique reste (R25, R26)", async () => {
      // GIVEN Paul trésorier du 1er au 31 janvier
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.post("Trésorier", true);
      const a = await tester.assign("Paul Tchoua", "Trésorier", "2026-01-01");
      await tester.endAssignment(a, "2026-01-31");
      await tester.event("Décès", { amount: 10_000, delay: 1 });

      // WHEN on est le 1er février
      tester.today("2026-02-01");
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");

      // THEN
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateAid(aid, "Paul Tchoua"));
      (await tester.result()).canValidate("Paul Tchoua", false).holdersOf("Trésorier", []).postHistoryCount("Trésorier", 1);
    });

    it("INS-31 pas de chevauchement sur un même poste, pas de fin avant le début, libellé unique (R24, R25)", async () => {
      await tester.members(["Paul Tchoua"]);
      await tester.post("Trésorier", true);
      await tester.expectError("POSITION_LABEL_TAKEN", () => tester.post("trésorier"));
      const a = await tester.assign("Paul Tchoua", "Trésorier", "2026-01-01");
      await tester.expectError("ASSIGNMENT_OVERLAP", () => tester.assign("Paul Tchoua", "Trésorier", "2026-03-01"));
      await tester.expectError("INVALID_PERIOD", () => tester.endAssignment(a, "2025-12-31"));
      await tester.endAssignment(a, "2026-02-28");
      await tester.expectError("ASSIGNMENT_ENDED", () => tester.endAssignment(a, "2026-03-31"));
      await tester.assign("Paul Tchoua", "Trésorier", "2026-03-01");
      (await tester.result()).postHistoryCount("Trésorier", 2);
    });

    it("INS-32 un membre tient plusieurs postes ; une affectation future ne compte pas encore (R25)", async () => {
      await tester.members(["Amina Ndiaye"]);
      await tester.post("Président");
      await tester.post("Commissaire aux comptes", true);
      await tester.assign("Amina Ndiaye", "Président", "2026-01-01");
      await tester.assign("Amina Ndiaye", "Commissaire aux comptes", "2026-02-01");
      (await tester.result()).positionsOf("Amina Ndiaye", ["Président"]).canValidate("Amina Ndiaye", false);
      tester.today("2026-02-01");
      (await tester.result()).positionsOf("Amina Ndiaye", ["Président", "Commissaire aux comptes"]).canValidate("Amina Ndiaye");
    });

    it("INS-33 un membre inactif ne valide pas et ne reçoit pas de poste (R25, R26)", async () => {
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 10_000, delay: 1 });
      const aid = await tester.requestAid("Décès", "Amina Ndiaye");
      await tester.deactivate("Paul Tchoua");
      await tester.deactivate("Clarisse Mbarga");
      await tester.expectError("MEMBER_INACTIVE", () => tester.validateAid(aid, "Paul Tchoua"));
      await tester.expectError("MEMBER_INACTIVE", () => tester.assign("Clarisse Mbarga", "Trésorier"));
      (await tester.result()).canValidate("Paul Tchoua", false);
    });

    // ---------- Correctifs de saisie (R30, R62) ----------

    it("INS-34 un correctif est une ligne négative liée à la ligne corrigée, avec son motif (R62)", async () => {
      // GIVEN 6 000 saisis au lieu de 5 000
      await tester.ceiling("2026-01", 5_000);
      await tester.members(["Amina Ndiaye"]);
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Amina Ndiaye", { insurance: 6_000 });

      // WHEN
      await tester.reverse("Amina Ndiaye", "2026-01", "INSURANCE", 1_000, "faute de frappe");

      // THEN la ligne d'origine reste, le correctif la suit
      (await tester.result()).balanceOf("Amina Ndiaye", 5_000).memberMonth("Amina Ndiaye", "2026-01", { contributions: 5_000 });
      const [line, fix] = await tester.entryLines("2026-01");
      expect([line!.amount, line!.remaining, line!.reversesId]).toEqual([6_000, 5_000, null]);
      expect([fix!.amount, fix!.remaining, fix!.reversesId, fix!.note]).toEqual([-1_000, 0, line!.movementId, "faute de frappe"]);
    });

    it("INS-35 motif obligatoire ; on ne retire pas plus que ce qui reste ; un correctif ne se corrige pas (R62)", async () => {
      await tester.fund(2_000);
      await tester.members(["Amina Ndiaye"]);
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Amina Ndiaye", { insurance: 3_000, fund: 2_000 });
      await tester.expectError("REQUIRED_FIELD", () => tester.reverse("Amina Ndiaye", "2026-01", "FUND", 1_000, "  "));
      await tester.expectError("CORRECTION_EXCEEDS", () => tester.reverse("Amina Ndiaye", "2026-01", "FUND", 2_001));

      // WHEN on retire toute la ligne saisie sur le mauvais membre
      const fix = await tester.reverse("Amina Ndiaye", "2026-01", "FUND", 2_000, "saisi sur le mauvais membre");

      // THEN
      (await tester.result()).fundBalanceOf("Amina Ndiaye", 0).balanceOf("Amina Ndiaye", 3_000);
      await tester.expectError("CORRECTION_EXCEEDS", () => tester.reverse("Amina Ndiaye", "2026-01", "FUND", 1));
      await tester.expectError("MOVEMENT_NOT_CORRECTABLE", () => tester.reverseMovement("FUND", fix.movementId, 1));
    });

    it("INS-36 un correctif ne peut pas rendre le fonds d'un membre négatif (R30)", async () => {
      // GIVEN 4 000 au fonds, dont 3 000 transférés en force majeure
      await tester.fund(2_000);
      await tester.members(["Amina Ndiaye"]);
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Amina Ndiaye", { fund: 4_000 });
      await tester.transferFund("Amina Ndiaye", 3_000);

      // WHEN / THEN
      await tester.expectError("CORRECTION_FUND_NEGATIVE", () => tester.reverse("Amina Ndiaye", "2026-01", "FUND", 2_000));
      await tester.reverse("Amina Ndiaye", "2026-01", "FUND", 1_000);
      (await tester.result()).fundBalanceOf("Amina Ndiaye", 0);
    });

    it("INS-37 seules les lignes saisies à la main se corrigent ; on ne cotise pas avant son mois d'entrée (R29, R30)", async () => {
      // GIVEN une ouverture, une cotisation et une déduction d'aide en janvier
      await tester.ceiling("2026-01", 1_000);
      await tester.member("Amina Ndiaye", { opening: 10_000 });
      await tester.member("Paul Tchoua", { opening: 10_000 });
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Amina Ndiaye", { insurance: 2_000 });
      await tester.event("Décès", { amount: 2_000, delay: 1 });
      await tester.paidAid("Décès", "Amina Ndiaye", "Paul Tchoua");

      // THEN les déductions ne sont pas proposées ; l'ouverture se corrige
      const lines = await tester.entryLines("2026-01");
      expect(lines.map((l) => `${l.memberName}:${l.type}`)).toEqual(["Ndiaye Amina:OPENING", "Ndiaye Amina:CONTRIBUTION", "Tchoua Paul:OPENING"]);
      await tester.reverse("Amina Ndiaye", "2026-01", "INSURANCE", 2_000, "solde de départ revu", "OPENING");
      (await tester.result()).balanceOf("Amina Ndiaye", 9_000);

      // AND un membre entré en février ne cotise pas en janvier
      tester.today("2026-02-10");
      await tester.member("Clarisse Mbarga", { joinedMonth: "2026-02" });
      await tester.expectError("CONTRIBUTION_BEFORE_JOIN", () => tester.contribute("2026-01", "Clarisse Mbarga", { insurance: 1_000 }));
    });

    // ---------- Retrait d'excédent (R31 à R34) ----------

    it("INS-38 l'excédent est ce qui dépasse le plafond du mois (R31)", async () => {
      await tester.ceiling("2026-01", 50_000);
      await tester.member("Amina Ndiaye", { opening: 65_000 });
      await tester.member("Paul Tchoua", { opening: 40_000 });
      (await tester.result()).excessOf("Amina Ndiaye", 15_000).excessOf("Paul Tchoua", 0);
    });

    it("INS-39 un retrait validé puis décaissé baisse le solde et reste dans l'historique (R32 à R34)", async () => {
      // GIVEN Amina a 15 000 au-dessus du plafond
      await tester.ceiling("2026-01", 50_000);
      await tester.member("Amina Ndiaye", { opening: 65_000 });
      await tester.member("Paul Tchoua", { opening: 50_000 });
      await tester.roles({ "Paul Tchoua": "TREASURER" });

      // WHEN
      const w = await tester.requestWithdrawal("Amina Ndiaye", 10_000, "Rentrée scolaire");
      await tester.validateWithdrawal(w, "Paul Tchoua");
      await tester.payWithdrawal(w);

      // THEN
      (await tester.result())
        .withdrawal(w, "PAID")
        .withdrawalValidator(w, "Paul Tchoua")
        .balanceOf("Amina Ndiaye", 55_000)
        .excessOf("Amina Ndiaye", 5_000)
        .assurable("Amina Ndiaye")
        .memberMonth("Amina Ndiaye", "2026-01", { withdrawals: 10_000, balanceEnd: 55_000 })
        .journalTotal("WITHDRAWAL", 10_000)
        .report({ withdrawals12: 10_000 });
    });

    it("INS-40 on ne retire pas plus que l'excédent, retraits en cours compris (R32)", async () => {
      await tester.ceiling("2026-01", 50_000);
      await tester.member("Amina Ndiaye", { opening: 65_000 });
      await tester.expectError("WITHDRAWAL_EXCEEDS_EXCESS", () => tester.requestWithdrawal("Amina Ndiaye", 15_001));
      await tester.requestWithdrawal("Amina Ndiaye", 10_000);
      await tester.expectError("WITHDRAWAL_EXCEEDS_EXCESS", () => tester.requestWithdrawal("Amina Ndiaye", 6_000));
      await tester.requestWithdrawal("Amina Ndiaye", 5_000);
    });

    it("INS-41 au décaissement l'excédent est revérifié ; valideur autorisé, jamais le bénéficiaire (R26, R33)", async () => {
      // GIVEN un retrait de 10 000 sur 15 000 d'excédent
      await tester.ceiling("2026-01", 50_000);
      await tester.member("Amina Ndiaye", { opening: 65_000 });
      await tester.member("Paul Tchoua", { opening: 50_000 });
      await tester.member("Clarisse Mbarga", { opening: 50_000 });
      await tester.roles({ "Paul Tchoua": "TREASURER", "Amina Ndiaye": "AUDITOR" });
      const w = await tester.requestWithdrawal("Amina Ndiaye", 10_000);
      await tester.expectError("REQUEST_NOT_VALIDATED", () => tester.payWithdrawal(w));
      await tester.expectError("VALIDATOR_IS_BENEFICIARY", () => tester.validateWithdrawal(w, "Amina Ndiaye"));
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateWithdrawal(w, "Clarisse Mbarga"));
      await tester.validateWithdrawal(w, "Paul Tchoua");

      // WHEN le plafond monte à 60 000 ce mois-ci : l'excédent tombe à 5 000
      await tester.ceiling("2026-01", 60_000);

      // THEN
      await tester.expectError("WITHDRAWAL_EXCEEDS_EXCESS", () => tester.payWithdrawal(w));
      await tester.rejectWithdrawal(w, "Paul Tchoua", "Plafond relevé");
      await tester.expectError("REQUEST_CLOSED", () => tester.payWithdrawal(w));
      (await tester.result()).withdrawal(w, "REJECTED").balanceOf("Amina Ndiaye", 65_000);
    });

    // ---------- Modification d'un événement (R35 à R38) ----------

    it("INS-42 une demande de modification : pas antidatée, change quelque chose, une seule à la fois (R36)", async () => {
      tester.today("2026-03-10");
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      await tester.expectError("CHANGE_BACKDATED", () => tester.requestChange("Décès", "2026-02", { amount: 120_000 }));
      await tester.expectError("CHANGE_UNCHANGED", () => tester.requestChange("Décès", "2026-04", { amount: 100_000 }));
      await tester.requestChange("Décès", "2026-04", { amount: 120_000 });
      await tester.expectError("CHANGE_ALREADY_PENDING", () => tester.requestChange("Décès", "2026-05", { delay: 4 }));
    });

    it("INS-43 une demande dont le mois d'effet est passé n'est plus éligible : on ne peut que la rejeter (R36, R37)", async () => {
      // GIVEN une demande pour janvier, restée en attente
      await tester.members(["Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Décès", { amount: 100_000, delay: 6 });
      const q = await tester.requestChange("Décès", "2026-01", { amount: 120_000 });

      // WHEN on arrive en février
      tester.today("2026-02-03");

      // THEN
      (await tester.result()).changeBlockedBy(q, "CHANGE_BACKDATED");
      await tester.expectError("CHANGE_BACKDATED", () => tester.applyChange(q, "Paul Tchoua"));
      await tester.rejectChange(q, "Paul Tchoua", "Trop tard, à refaire pour mars");
      (await tester.result()).change(q, "REJECTED").eventAmount("Décès", 100_000);
    });

    it("INS-44 seul un valideur applique une demande ; passer en part fixe (R8, R26, R37)", async () => {
      // GIVEN
      await tester.ceiling("2026-01", 10_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga"], 10_000);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.event("Naissance", { amount: 9_000, delay: 1 });
      const q = await tester.requestChange("Naissance", "2026-01", { fixedShare: 2_000 });

      // WHEN
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.applyChange(q, "Clarisse Mbarga"));
      await tester.applyChange(q, "Paul Tchoua");
      const aid = await tester.paidAid("Naissance", "Amina Ndiaye", "Paul Tchoua");

      // THEN 2 000 × 3 membres actifs
      (await tester.result()).eventTerms("Naissance", { amount: 0, fixedShare: 2_000 }).payout(aid, { share: 2_000, paid: 6_000, activeMembers: 3 });
      await tester.expectError("REQUEST_CLOSED", () => tester.applyChange(q, "Paul Tchoua"));
    });

    // ---------- Reprise d'une association existante (R39 à R41) ----------

    it("INS-45 l'import reprend les soldes assurance et fonds ; le fonds doit exister (R39)", async () => {
      await tester.expectError("FUND_NOT_CREATED", () => tester.importMembers("2026-01", [{ name: "Amina Ndiaye", opening: 10_000, openingFund: 4_000 }]));
      await tester.fund(2_000);
      await tester.importMembers("2026-01", [
        { name: "Amina Ndiaye", opening: 10_000, openingFund: 4_000 },
        { name: "Paul Tchoua", opening: 7_000 },
      ]);
      (await tester.result())
        .memberCount(2)
        .balanceOf("Amina Ndiaye", 10_000)
        .fundBalanceOf("Amina Ndiaye", 4_000)
        .fundBalanceOf("Paul Tchoua", 0)
        .memberMonth("Amina Ndiaye", "2026-01", { opening: 10_000, fundIn: 4_000, fundBalanceEnd: 4_000 })
        .journalTotal("FUND_OPENING", 4_000);
    });

    it("INS-46 l'historique des cotisations s'importe en une fois, jamais avant le mois d'entrée (R40)", async () => {
      // GIVEN deux membres repris en octobre 2025
      await tester.fund(1_000);
      await tester.importMembers("2025-10", [
        { name: "Amina Ndiaye", opening: 20_000 },
        { name: "Paul Tchoua", opening: 0 },
      ]);

      // WHEN une ligne est avant le mois d'entrée : rien n'est enregistré
      await tester.expectError("CONTRIBUTION_BEFORE_JOIN", () =>
        tester.importHistory([
          { name: "Amina Ndiaye", month: "2025-10", insurance: 5_000 },
          { name: "Paul Tchoua", month: "2025-09", insurance: 5_000 },
        ]),
      );
      (await tester.result()).balanceOf("Amina Ndiaye", 20_000);

      // WHEN l'historique est correct
      await tester.importHistory([
        { name: "Amina Ndiaye", month: "2025-10", insurance: 5_000, fund: 1_000 },
        { name: "Amina Ndiaye", month: "2025-11", insurance: 5_000, fund: 1_000 },
        { name: "Paul Tchoua", month: "2025-12", insurance: 8_000 },
      ]);

      // THEN
      (await tester.result()).balanceOf("Amina Ndiaye", 30_000).fundBalanceOf("Amina Ndiaye", 2_000).balanceOf("Paul Tchoua", 8_000);
    });

    it("INS-47 une aide en cours reprise baisse la valeur assurable sans déduire personne (R41)", async () => {
      // GIVEN plafond 50 000, deux membres
      await tester.ceiling("2026-01", 50_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua"], 50_000);
      await tester.event("Décès", { amount: 20_000, delay: 3 });

      // WHEN on reprend une aide versée en décembre 2025 : part 10 000 sur 3 mois
      const aid = await tester.importAid("Décès", "Amina Ndiaye", { paidMonth: "2025-12", delay: 3, share: 10_000, paid: 20_000, activeMembers: 2 });

      // THEN elle compte jusqu'en février ; les soldes ne bougent pas
      (await tester.result())
        .aid(aid, "PAID")
        .aidOrigin(aid, "IMPORTED")
        .assurableValueIs(40_000)
        .timelineIs({ "2026-01": 40_000, "2026-02": 40_000, "2026-03": 50_000 })
        .balanceOf("Amina Ndiaye", 50_000)
        .balanceOf("Paul Tchoua", 50_000);
      await tester.expectError("FUTURE_MONTH", () => tester.importAid("Décès", "Paul Tchoua", { paidMonth: "2026-02", delay: 1, share: 1_000, paid: 2_000, activeMembers: 2 }));
    });

    // ---------- Identité des membres (R51, R52) ----------

    it("INS-48 un membre a un prénom et un nom obligatoires, un téléphone et un email facultatifs, normalisés (R51, R76)", async () => {
      // WHEN
      await tester.member("Amina Ndiaye", { phone: " 699 00-01.01 ", email: " Amina.Ndiaye@Mail.com " });
      await tester.member("Paul  Tchoua", { phone: "0033 6 12 34 56 78" });

      // THEN
      (await tester.result())
        .identityOf("Amina Ndiaye", { firstName: "Amina", lastName: "Ndiaye", phone: "699000101", email: "amina.ndiaye@mail.com" })
        .identityOf("Paul Tchoua", { firstName: "Paul", lastName: "Tchoua", phone: "+33612345678", email: null });
      await tester.expectError("REQUIRED_FIELD", () => tester.member("Joseph"));
      await tester.expectError("INVALID_PHONE", () => tester.member("Joseph Kamga", { phone: "69-ab" }));
      await tester.expectError("INVALID_EMAIL", () => tester.member("Joseph Kamga", { email: "joseph@" }));
      await tester.member("Joseph Kamga", { phone: null });
      await tester.member("Yves Ekane", { phone: "  " });
      (await tester.result()).memberCount(4).identityOf("Joseph Kamga", { phone: null }).identityOf("Yves Ekane", { phone: null });
    });

    it("INS-49 prénom + nom, téléphone et email sont uniques, inactifs compris (R52)", async () => {
      // GIVEN Amina, désactivée ensuite, et Joseph au numéro international
      await tester.member("Amina Ndiaye", { phone: "699 000 101", email: "amina@mail.com" });
      await tester.member("Joseph Kamga", { phone: "+237 699 000 999" });
      await tester.deactivate("Amina Ndiaye");

      // WHEN / THEN : accents, majuscules et espaces ne font pas une autre personne
      await tester.expectError("MEMBER_NAME_TAKEN", () => tester.member("amína   NDIAYE"));
      await tester.expectError("PHONE_TAKEN", () => tester.member("Paul Tchoua", { phone: "699.000.101" }));
      await tester.expectError("PHONE_TAKEN", () => tester.member("Paul Tchoua", { phone: "00237 699 000 999" }));
      await tester.expectError("EMAIL_TAKEN", () => tester.member("Paul Tchoua", { email: "AMINA@mail.com" }));

      // L'étape Identité de l'assistant voit tous les conflits d'un coup, et ignore le membre lui-même
      expect((await tester.checkIdentity("Amina Ndiaye", { phone: "699000101", email: "amina@mail.com" })).map((c) => c.code)).toEqual([
        "MEMBER_NAME_TAKEN",
        "PHONE_TAKEN",
        "EMAIL_TAKEN",
      ]);
      expect(await tester.checkIdentity("Amina Ndiaye", { phone: "699000101", email: "amina@mail.com", except: "Amina Ndiaye" })).toEqual([]);

      // Une modification respecte aussi l'unicité
      await tester.member("Paul Tchoua");
      await tester.expectError("MEMBER_NAME_TAKEN", () => tester.updateMember("Paul Tchoua", { name: "Joseph Kamga" }));
      await tester.updateMember("Paul Tchoua", { email: "paul@mail.com" });
      (await tester.result()).memberCount(3).identityOf("Paul Tchoua", { email: "paul@mail.com" });
    });

    it("INS-50 la reprise applique l'unicité dans le fichier et avec l'existant ; téléphone facultatif (R52)", async () => {
      // GIVEN
      await tester.member("Amina Ndiaye", { phone: "699000101" });

      // WHEN / THEN : tout ou rien
      await tester.expectError("MEMBER_NAME_TAKEN", () =>
        tester.importMembers("2026-01", [
          { name: "Paul Tchoua", opening: 0 },
          { name: "PAUL tchoua", opening: 0 },
        ]),
      );
      await tester.expectError("PHONE_TAKEN", () => tester.importMembers("2026-01", [{ name: "Paul Tchoua", opening: 0, phone: "699 000 101" }]));
      (await tester.result()).memberCount(1);

      await tester.importMembers("2026-01", [{ name: "Paul Tchoua", opening: 0 }, { name: "Clarisse Mbarga", opening: 0, email: "clarisse@mail.com" }]);
      (await tester.result()).memberCount(3).identityOf("Paul Tchoua", { phone: null });
    });

    it("INS-59 les postes usuels sont là d'office, une seule fois, et jamais par-dessus ceux de l'association (R81)", async () => {
      // WHEN l'application démarre deux fois sur une base neuve
      await tester.installDefaultPositions();
      await tester.installDefaultPositions();

      // THEN le trésorier, le commissaire et les simples membres peuvent valider
      expect((await tester.positions()).map((p) => [p.label, p.canValidate])).toEqual([
        ["Commissaire aux comptes", true],
        ["Membre", true],
        ["Trésorier", true],
        ["Censeur", false],
        ["Conseiller", false],
        ["Président", false],
        ["Secrétaire", false],
      ]);
    });

    it("INS-60 une association qui a déjà ses postes les garde tels quels (R81)", async () => {
      await tester.post("Doyen", true);
      await tester.installDefaultPositions();
      expect((await tester.positions()).map((p) => p.label)).toEqual(["Doyen"]);
    });

    it("INS-61 un membre tient dès son mois d'entrée le poste choisi à l'enregistrement (R86)", async () => {
      // GIVEN un poste ordinaire et un poste qui valide
      await tester.post("Membre");
      await tester.post("Trésorier", true);

      // WHEN on enregistre un membre dans chacun
      await tester.member("Amina Ndiaye", { post: "Membre" });
      await tester.member("Paul Tchoua", { post: "Trésorier", joinedMonth: "2025-11" });

      // THEN chacun tient son poste, et le trésorier peut valider tout de suite
      expect((await tester.positions()).map((p) => [p.label, p.holders.map((h) => [h.memberName, h.startDate])])).toEqual([
        ["Trésorier", [["Tchoua Paul", "2025-11-01"]]],
        ["Membre", [["Ndiaye Amina", "2026-01-01"]]],
      ]);
      (await tester.result()).setupIs({ members: 2, validators: 1 });
    });

    // ---------- Module Assurance sans activation (R72 à R75) ----------

    it("INS-51 l'état des lieux suit ce qui est en place, sans rien exiger (R73)", async () => {
      // GIVEN rien
      (await tester.result()).setupIs({ members: 0, events: 0, fund: false, ceiling: 0, validators: 0, openMonth: "2026-01", currentMonth: "2026-01" });

      // WHEN on règle les choses dans n'importe quel ordre
      await tester.ceiling("2026-01", 50_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.event("Décès", { amount: 20_000, delay: 3 });
      await tester.fund(2_000);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.openPeriod("2026-01");

      // THEN
      (await tester.result()).setupIs({ members: 2, events: 1, fund: true, ceiling: 50_000, validators: 1, openMonth: "2026-01" });
    });

    it("INS-52 sans plafond, la valeur assurable vaut 0 et l'assurance fonctionne quand même (R72, R74)", async () => {
      // GIVEN des membres, un mois ouvert, aucun plafond ni poste
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.openPeriod("2026-01");

      // WHEN on saisit tout de suite
      await tester.contribute("2026-01", "Amina Ndiaye", { insurance: 5_000 });

      // THEN la valeur assurable est 0 : chacun est assurable, rien n'est bloqué
      (await tester.result()).assurableValueIs(0).balanceOf("Amina Ndiaye", 5_000).assurable("Paul Tchoua", true);

      // AND valider sans valideur échoue au moment voulu, avec un message qui guide
      await tester.ceiling("2026-01", 3_000);
      const w = await tester.requestWithdrawal("Amina Ndiaye", 1_000);
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.validateWithdrawal(w, "Paul Tchoua"));
    });

    it("INS-53 un nouveau membre peut ouvrir sous la valeur assurable : il est seulement signalé non assurable (R75)", async () => {
      // GIVEN valeur assurable 50 000
      await tester.ceiling("2026-01", 50_000);

      // WHEN
      await tester.member("Joseph Kamga", { opening: 30_000 });
      await tester.member("Yves Ekane", { opening: 50_000 });

      // THEN
      (await tester.result())
        .memberCount(2)
        .balanceOf("Joseph Kamga", 30_000)
        .waiverOf("Joseph Kamga", null)
        .assurable("Joseph Kamga", false)
        .assurable("Yves Ekane", true);
    });

    it("INS-54 l'association porte un nom (R46)", async () => {
      await tester.expectError("REQUIRED_FIELD", () => tester.renameAssociation("  "));
      await tester.renameAssociation("Mutuelle des Amis");
      (await tester.result()).associationName("Mutuelle des Amis");
    });

    // ---------- Périodes de saisie (R56 à R61) ----------

    it("INS-55 il y a toujours un mois ouvert : le mois en cours, ou un départ au choix, puis le suivant à chaque clôture (R56, R57, R58, R77)", async () => {
      // GIVEN
      tester.today("2026-03-10");
      await tester.fund(1_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      (await tester.result()).periods({ open: "2026-03", closed: [], started: false });
      await tester.expectError("FUTURE_MONTH", () => tester.openPeriod("2026-04"));

      // WHEN on choisit de commencer en janvier
      await tester.openPeriod("2026-01");

      // THEN on ne saisit qu'en janvier, et on n'ouvre rien d'autre
      await tester.expectError("PERIOD_NOT_OPEN", () => tester.contribute("2026-02", "Amina Ndiaye", { insurance: 1_000 }));
      await tester.expectError("PERIOD_ALREADY_OPEN", () => tester.openPeriod("2026-02"));
      await tester.contribute("2026-01", "Amina Ndiaye", { insurance: 1_000 });
      (await tester.result()).periods({ open: "2026-01", closed: [], started: true });

      // AND la clôture ouvre février, et lui seul
      await tester.closePeriod("2026-01", "Paul Tchoua");
      await tester.expectError("PERIOD_NOT_OPEN", () => tester.contribute("2026-01", "Amina Ndiaye", { insurance: 1_000 }));
      await tester.expectError("PERIOD_NOT_NEXT", () => tester.openPeriod("2026-03"));
      (await tester.result()).periods({ open: "2026-02", closed: ["2026-01"], started: false });
      await tester.contribute("2026-02", "Amina Ndiaye", { insurance: 1_000 });
      (await tester.result()).periods({ open: "2026-02", started: true });
    });

    it("INS-57 un mois ouvert d'office reste ouvert dès sa première saisie ; clôturer le mois en cours ouvre le suivant, un seul mois d'avance (R77)", async () => {
      // GIVEN rien n'a commencé : le mois ouvert suit le calendrier
      await tester.members(["Amina Ndiaye", "Paul Tchoua"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      (await tester.result()).periods({ open: "2026-01", started: false });
      tester.today("2026-02-10");
      (await tester.result()).periods({ open: "2026-02", started: false });

      // WHEN une première saisie THEN février reste ouvert, même en mars
      await tester.contribute("2026-02", "Amina Ndiaye", { insurance: 1_000 });
      tester.today("2026-03-02");
      (await tester.result()).periods({ open: "2026-02", started: true }).periodTrail("2026-02", ["OPEN"]);

      // WHEN on clôture février puis mars, avant la fin de mars
      await tester.closePeriod("2026-02", "Paul Tchoua");
      await tester.closePeriod("2026-03", "Paul Tchoua");

      // THEN avril est ouvert et reçoit des cotisations, comptées dans le solde ; mais il ne se clôture pas encore
      await tester.contribute("2026-04", "Amina Ndiaye", { insurance: 2_000 });
      (await tester.result()).periods({ open: "2026-04", closed: ["2026-02", "2026-03"], started: true }).balanceOf("Amina Ndiaye", 3_000);
      await tester.expectError("FUTURE_MONTH", () => tester.closePeriod("2026-04", "Paul Tchoua"));
      await tester.expectError("PERIOD_NOT_OPEN", () => tester.contribute("2026-05", "Amina Ndiaye", { insurance: 1_000 }));
    });

    it("INS-56 un valideur clôture après le récapitulatif du mois ; rouvrir exige un valideur et un motif (R59, R60)", async () => {
      // GIVEN janvier ouvert, Amina a payé, Clarisse non
      await tester.fund(1_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga"]);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Amina Ndiaye", { insurance: 5_000, fund: 1_000 });
      await tester.contribute("2026-01", "Paul Tchoua", { insurance: 4_000 });
      await tester.reverse("Paul Tchoua", "2026-01", "INSURANCE", 500, "trop saisi");

      // THEN le récapitulatif compte net et nomme qui n'a rien versé
      expect(await tester.periodSummary("2026-01")).toEqual({
        month: "2026-01",
        insurance: 8_500,
        fund: 1_000,
        lines: 4,
        members: 3,
        missing: [{ memberId: expect.any(String), name: "Mbarga Clarisse" }],
      });

      // WHEN seul un valideur clôture
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.closePeriod("2026-01", "Amina Ndiaye"));
      await tester.closePeriod("2026-01", "Paul Tchoua");

      // THEN un mois clôturé ne se corrige plus, sauf réouverture
      await tester.expectError("PERIOD_NOT_OPEN", () => tester.reverse("Amina Ndiaye", "2026-01", "INSURANCE", 1_000));
      await tester.expectError("PERIOD_NOT_CLOSED", () => tester.reopenPeriod("2025-12", "Paul Tchoua"));
      await tester.expectError("REQUIRED_FIELD", () => tester.reopenPeriod("2026-01", "Paul Tchoua", " "));
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.reopenPeriod("2026-01", "Clarisse Mbarga"));
      await tester.reopenPeriod("2026-01", "Paul Tchoua", "Clarisse a payé en retard");
      await tester.contribute("2026-01", "Clarisse Mbarga", { insurance: 3_000 });
      await tester.closePeriod("2026-01", "Paul Tchoua");
      (await tester.result())
        .periods({ open: "2026-02", closed: ["2026-01"], started: false })
        .periodTrail("2026-01", ["OPEN", "CLOSE Tchoua Paul", "REOPEN Tchoua Paul Clarisse a payé en retard", "CLOSE Tchoua Paul"]);
      tester.today("2026-02-05");
      await tester.contribute("2026-02", "Amina Ndiaye", { insurance: 1_000 });
      await tester.expectError("PERIOD_ALREADY_OPEN", () => tester.reopenPeriod("2026-01", "Paul Tchoua"));
    });

    // ---------- Suppression définitive (R71) ----------

    it("INS-58 un membre se supprime définitivement avec tout son historique, nom tapé et valideur ; jamais s'il a validé pour un autre ou reçu une aide encaissée (R71)", async () => {
      // GIVEN Joseph a cotisé et a une demande d'aide en attente ; Amina a reçu une aide encaissée, validée par Paul
      await tester.ceiling("2026-01", 10_000);
      await tester.members(["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga", "Joseph Kamga"], 10_000);
      await tester.roles({ "Paul Tchoua": "TREASURER", "Clarisse Mbarga": "AUDITOR" });
      await tester.event("Décès", { amount: 40_000, delay: 1 });
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Joseph Kamga", { insurance: 2_000 });
      await tester.requestAid("Décès", "Joseph Kamga");
      await tester.paidAid("Décès", "Amina Ndiaye", "Paul Tchoua");
      expect(await tester.deletionPreview("Joseph Kamga")).toMatchObject({ blockedBy: null, counts: { insurance: 3, aids: 1 } });

      // WHEN / THEN : mauvais nom, le membre lui-même, un non-valideur
      await tester.expectError("DELETE_NAME_MISMATCH", () => tester.deleteMember("Joseph Kamga", "Clarisse Mbarga", "Joseph"));
      await tester.expectError("VALIDATOR_IS_BENEFICIARY", () => tester.deleteMember("Joseph Kamga", "Joseph Kamga"));
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.deleteMember("Joseph Kamga", "Amina Ndiaye"));

      // WHEN Clarisse confirme (accents et espaces ignorés)
      await tester.deleteMember("Joseph Kamga", "Clarisse Mbarga", "  kamga   JOSEPH ");
      const after = await tester.result();
      after.memberCount(3);
      expect(after.aidsCount()).toBe(1);

      // THEN Amina (aide encaissée) et Paul (a validé pour Amina) ne se suppriment pas
      expect((await tester.deletionPreview("Amina Ndiaye")).blockedBy).toBe("PAID_AID_BENEFICIARY");
      expect((await tester.deletionPreview("Paul Tchoua")).blockedBy).toBe("VALIDATED_FOR_OTHERS");
      await tester.expectError("MEMBER_DELETE_BLOCKED", () => tester.deleteMember("Amina Ndiaye", "Clarisse Mbarga"));
    });

    // ---------- Transport, sanctions et absents (R90 à R93) ----------

    const team = ["Amina Ndiaye", "Paul Tchoua", "Clarisse Mbarga", "Joseph Kamga"];
    /** Quatre membres, un trésorier, et les montants de l'association : transport 15k, sanction 25k. */
    const givenAssociation = async () => {
      await tester.ceiling("2026-01", 500_000, { transport: 15_000, penalty: 25_000 });
      await tester.members(team, 500_000);
      await tester.roles({ "Paul Tchoua": "TREASURER" });
    };

    it("INS-62 le transport s'ajoute à l'aide et tous les membres le remboursent (R90)", async () => {
      // GIVEN une aide de 600 000 et un transport de 15 000 fixé par l'association
      await givenAssociation();
      await tester.event("Aide parent", { amount: 600_000, delay: 6 });

      // WHEN
      const aid = await tester.paidAid("Aide parent", "Amina Ndiaye", "Paul Tchoua");

      // THEN 615 000 versés, part = 615 000 ÷ 4 arrondie au franc supérieur, qui baisse la valeur assurable
      (await tester.result())
        .payout(aid, { share: 153_750, paid: 615_000, activeMembers: 4 })
        .balanceOf("Amina Ndiaye", 346_250)
        .balanceOf("Joseph Kamga", 346_250)
        .assurableValueIs(346_250);
    });

    it("INS-63 un événement à part fixe n'a ni transport ni sanction (R90)", async () => {
      await givenAssociation();
      await tester.event("Naissance", { amount: 0, delay: 1, fixedShare: 5_000, transport: 9_000, penalty: 9_000 });
      const aid = await tester.paidAid("Naissance", "Amina Ndiaye", "Paul Tchoua");
      (await tester.result()).payout(aid, { share: 5_000, paid: 20_000, activeMembers: 4 }).aidExtras(aid, { transport: 0, penalty: 0 }).attendance(aid, "NONE");
      await tester.expectError("ATTENDANCE_NOT_APPLICABLE", () => tester.confirmAbsents(aid, ["Joseph Kamga"], "Paul Tchoua"));
    });

    it("INS-64 le montant le plus précis l'emporte : demande, puis événement, puis association (R91)", async () => {
      await givenAssociation();
      await tester.event("Aide parent", { amount: 600_000, delay: 6 });
      await tester.event("Décès", { amount: 400_000, delay: 6, penalty: 40_000 });

      const usual = await tester.requestAid("Aide parent", "Amina Ndiaye");
      const byEvent = await tester.requestAid("Décès", "Amina Ndiaye");
      const byRequest = await tester.requestAid("Décès", "Amina Ndiaye", undefined, undefined, { transport: 0, penalty: 10_000 });

      (await tester.result())
        .aidExtras(usual, { transport: 15_000, penalty: 25_000 })
        .aidExtras(byEvent, { transport: 15_000, penalty: 40_000 })
        .aidExtras(byRequest, { transport: 0, penalty: 10_000 });
    });

    it("INS-65 les montants de l'association changent à partir d'un mois ; ceux d'un événement aussi, par demande de modification (R91)", async () => {
      // GIVEN
      await givenAssociation();
      await tester.event("Aide parent", { amount: 600_000, delay: 6 });
      await tester.event("Décès", { amount: 400_000, delay: 6, penalty: 40_000 });

      // WHEN l'association passe à 20k et 30k en mars, et la sanction de « Décès » à 50k en février
      await tester.ceiling("2026-03", 500_000, { transport: 20_000, penalty: 30_000 });
      await tester.changeEvent("Décès", "2026-02", { penalty: 50_000 }, "Paul Tchoua");

      // THEN chaque aide suit le mois de son événement
      const jan = await tester.requestAid("Aide parent", "Amina Ndiaye", "2026-01-31");
      const mar = await tester.requestAid("Aide parent", "Amina Ndiaye", "2026-03-01");
      const deathJan = await tester.requestAid("Décès", "Amina Ndiaye", "2026-01-31");
      const deathFeb = await tester.requestAid("Décès", "Amina Ndiaye", "2026-02-07");
      (await tester.result())
        .aidExtras(jan, { transport: 15_000, penalty: 25_000 })
        .aidExtras(mar, { transport: 20_000, penalty: 30_000 })
        .aidExtras(deathJan, { transport: 15_000, penalty: 40_000 })
        .aidExtras(deathFeb, { transport: 15_000, penalty: 50_000 });

      // AND réévaluer le plafond seul garde les montants en vigueur
      await tester.ceiling("2026-04", 600_000);
      const apr = await tester.requestAid("Aide parent", "Amina Ndiaye", "2026-04-04");
      (await tester.result()).aidExtras(apr, { transport: 20_000, penalty: 30_000 });
    });

    it("INS-66 les absents se confirment à partir de la veille ; la sanction sort de leur compte et reste à l'association (R92)", async () => {
      // GIVEN une aide encaissée le jeudi 15, pour un événement le samedi 17
      await givenAssociation();
      await tester.event("Aide parent", { amount: 600_000, delay: 6 });
      const aid = await tester.paidAid("Aide parent", "Amina Ndiaye", "Paul Tchoua", "2026-01-17");
      (await tester.result()).attendance(aid, "SOON");
      await tester.expectError("ATTENDANCE_TOO_EARLY", () => tester.confirmAbsents(aid, ["Joseph Kamga"], "Paul Tchoua"));

      // WHEN le vendredi 16, le trésorier confirme un absent ; le bénéficiaire n'est jamais dans la liste
      tester.today("2026-01-16");
      (await tester.result()).attendance(aid, "OPEN");
      expect(await tester.attendanceNames(aid)).toEqual(["Kamga Joseph", "Mbarga Clarisse", "Tchoua Paul"]);
      await tester.expectError("VALIDATOR_ROLE_NOT_ALLOWED", () => tester.confirmAbsents(aid, ["Joseph Kamga"], "Clarisse Mbarga"));
      await tester.confirmAbsents(aid, ["Joseph Kamga"], "Paul Tchoua");

      // THEN seul Joseph paie 25 000 de plus ; l'aide versée, les parts et la valeur assurable ne bougent pas
      (await tester.result())
        .attendance(aid, "DONE", ["Joseph Kamga"])
        .payout(aid, { share: 153_750, paid: 615_000, activeMembers: 4 })
        .balanceOf("Joseph Kamga", 321_250)
        .balanceOf("Clarisse Mbarga", 346_250)
        .assurableValueIs(346_250)
        .memberMonth("Joseph Kamga", "2026-01", { deductions: 153_750, penalties: 25_000, balanceEnd: 321_250 })
        .report({ penalties12: 25_000 })
        .journalTotal("PENALTY", 25_000);
    });

    it("INS-67 un membre de la diaspora est proposé absent, sauf indication contraire (R93)", async () => {
      // GIVEN Clarisse vit à l'étranger, Joseph aussi mais il a prévenu qu'il venait
      await givenAssociation();
      await tester.updateMember("Clarisse Mbarga", { diaspora: true });
      await tester.updateMember("Joseph Kamga", { diaspora: true });
      await tester.event("Aide parent", { amount: 600_000, delay: 6 });
      const aid = await tester.paidAid("Aide parent", "Amina Ndiaye", "Paul Tchoua");

      // THEN les deux sont proposés, rien n'est encore retiré
      expect(await tester.proposedAbsents(aid)).toEqual(["Kamga Joseph", "Mbarga Clarisse"]);
      (await tester.result()).balanceOf("Clarisse Mbarga", 346_250);

      // WHEN on ne garde que Clarisse
      await tester.confirmAbsents(aid, ["Clarisse Mbarga"], "Paul Tchoua");
      (await tester.result()).balanceOf("Clarisse Mbarga", 321_250).balanceOf("Joseph Kamga", 346_250);
    });

    it("INS-68 refaire la liste des absents corrige par une ligne inverse, sans rien effacer (R92)", async () => {
      await givenAssociation();
      await tester.event("Aide parent", { amount: 600_000, delay: 6 });
      const aid = await tester.paidAid("Aide parent", "Amina Ndiaye", "Paul Tchoua");
      await tester.confirmAbsents(aid, ["Joseph Kamga"], "Paul Tchoua");

      // WHEN c'était Clarisse, pas Joseph
      await tester.confirmAbsents(aid, ["Clarisse Mbarga"], "Paul Tchoua");
      (await tester.result()).attendance(aid, "DONE", ["Clarisse Mbarga"]).balanceOf("Joseph Kamga", 346_250).balanceOf("Clarisse Mbarga", 321_250).report({ penalties12: 25_000 }).journalTotal("PENALTY", 25_000);

      // THEN confirmer deux fois la même liste ne sanctionne pas deux fois, et Joseph peut redevenir absent
      await tester.confirmAbsents(aid, ["Clarisse Mbarga"], "Paul Tchoua");
      await tester.confirmAbsents(aid, ["Clarisse Mbarga", "Joseph Kamga"], "Paul Tchoua");
      (await tester.result()).attendance(aid, "DONE", ["Joseph Kamga", "Clarisse Mbarga"]).balanceOf("Joseph Kamga", 321_250).balanceOf("Clarisse Mbarga", 321_250);
    });

    it("INS-69 une fois l'aide encaissée, sa sanction ne change plus (R14, R92)", async () => {
      await givenAssociation();
      await tester.event("Aide parent", { amount: 600_000, delay: 6 });
      const aid = await tester.paidAid("Aide parent", "Amina Ndiaye", "Paul Tchoua");
      await tester.ceiling("2026-01", 500_000, { transport: 50_000, penalty: 90_000 });
      await tester.confirmAbsents(aid, ["Joseph Kamga"], "Paul Tchoua");
      (await tester.result()).aidExtras(aid, { transport: 15_000, penalty: 25_000 }).balanceOf("Joseph Kamga", 321_250);
    });

    it("INS-70 les événements usuels sont là d'office, une seule fois, et jamais par-dessus ceux de l'association (R94)", async () => {
      // WHEN l'application démarre deux fois sur une base neuve
      await tester.installDefaultEvents();
      await tester.installDefaultEvents();
      expect((await tester.events()).map((e) => [e.label, e.amount, e.fixedShare, e.delayMonths, e.usableToday])).toEqual([
        ["Aide au Parent", 600_000, null, 3, true],
        ["Anniversaire", 0, 10_000, 3, true],
        ["Mariage", 0, 25_000, 3, true],
        ["Naissance", 0, 5_000, 3, true],
      ]);
    });

    it("INS-71 une association qui a déjà un événement garde sa liste telle quelle (R94)", async () => {
      await tester.event("Décès", { amount: 400_000, delay: 6 });
      await tester.installDefaultEvents();
      expect((await tester.events()).map((e) => e.label)).toEqual(["Décès"]);
    });

    // ---------- Retours du testeur : noms, excédents, cumul du fonds (R95) ----------

    it("INS-72 les membres s'affichent « Nom Prénom » et se rangent par nom de famille (R95)", async () => {
      await tester.members(["Amina Tchoua", "Zoé Bello", "Paul Kamga", "Aline Kamga"]);
      expect((await tester.memberNames())).toEqual(["Bello Zoé", "Kamga Aline", "Kamga Paul", "Tchoua Amina"]);
    });

    it("INS-73 le fonds se cumule mois après mois, transferts déduits (R95)", async () => {
      // GIVEN 2 000 à l'ouverture en janvier, puis 1 000 en janvier et 3 000 en février
      await tester.fund(1_000);
      await tester.member("Amina Ndiaye", { openingFund: 2_000 });
      await tester.member("Paul Tchoua");
      await tester.roles({ "Paul Tchoua": "TREASURER" });
      await tester.openPeriod("2026-01");
      await tester.contribute("2026-01", "Amina Ndiaye", { fund: 1_000 });
      tester.today("2026-02-10");
      await tester.closePeriod("2026-01", "Paul Tchoua");
      await tester.contribute("2026-02", "Amina Ndiaye", { fund: 3_000 });
      (await tester.result("2026-02")).gridCell("Amina Ndiaye", "2026-01", { fundBalance: 3_000 }).gridCell("Amina Ndiaye", "2026-02", { fund: 3_000, fundBalance: 6_000 });

      // WHEN 2 500 passent à l'assurance
      await tester.transferFund("Amina Ndiaye", 2_500);
      (await tester.result("2026-02")).gridCell("Amina Ndiaye", "2026-01", { fundBalance: 3_000 }).gridCell("Amina Ndiaye", "2026-02", { fund: 3_000, fundBalance: 3_500 });
    });

    // ---------- Fiches (R98, R99) ----------

    it("INS-74 la situation d'un mois suit le plafond de ce mois-là, pas celui d'aujourd'hui (R99)", async () => {
      // GIVEN un plafond de 100 000 en janvier, porté à 150 000 en février
      await tester.ceiling("2026-01", 100_000);
      await tester.ceiling("2026-02", 150_000);
      await tester.member("Amina Ndiaye", { opening: 120_000 });
      await tester.member("Paul Tchoua", { opening: 100_000 });

      // THEN Amina passe d'un excédent à un manque, Paul d'à jour à un manque
      tester.today("2026-02-10");
      (await tester.result("2026-02"))
        .gridCell("Amina Ndiaye", "2026-01", { situation: { kind: "EXCESS", amount: 20_000 } })
        .gridCell("Amina Ndiaye", "2026-02", { situation: { kind: "MISSING", amount: 30_000 } })
        .gridCell("Paul Tchoua", "2026-01", { situation: { kind: "OK", amount: 0 } })
        .gridCell("Paul Tchoua", "2026-02", { situation: { kind: "MISSING", amount: 50_000 } });
    });

    it("INS-75 sans plafond, ni à jour ni excédent (R99)", async () => {
      await tester.member("Amina Ndiaye", { opening: 5_000 });
      (await tester.result("2026-01")).gridCell("Amina Ndiaye", "2026-01", { situation: { kind: "NONE", amount: 0 } });
    });

    it("INS-76 un transfert se lit des deux côtés de la fiche : sorti du fonds, entré à l'assurance (R98)", async () => {
      await tester.fund(1_000);
      await tester.member("Amina Ndiaye", { openingFund: 4_000 });
      await tester.transferFund("Amina Ndiaye", 2_500);
      (await tester.result("2026-01")).gridCell("Amina Ndiaye", "2026-01", { insurance: 2_500, balance: 2_500, fund: 4_000, fundOut: 2_500, fundBalance: 1_500 });
    });

    it("INS-77 les montants courts sont un choix de l'association, non par défaut (R101)", async () => {
      await tester.renameAssociation("Mutuelle des Amis");
      expect(await tester.settings()).toEqual({ name: "Mutuelle des Amis", shortAmounts: false });
      await tester.shortAmounts(true);
      // Renommer ne perd pas le réglage, et inversement.
      await tester.renameAssociation("Les Amis");
      expect(await tester.settings()).toEqual({ name: "Les Amis", shortAmounts: true });
      await tester.shortAmounts(false);
      expect(await tester.settings()).toEqual({ name: "Les Amis", shortAmounts: false });
    });
  });
}
