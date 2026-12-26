/**
 * Données de démonstration (fictives) : 6 mois d'historique jusqu'au mois courant.
 * Passe par les ports entrants, comme l'interface : toutes les règles s'appliquent.
 *
 *   DATABASE_URL=file:./demo.db npm run db:seed
 *
 * À lancer sur une base VIDE (refuse sinon).
 */
import { composeLibsqlInsurance } from "../src/insurance/composition";
import { addMonths, monthOf } from "../src/insurance/domain/month";

class StepClock {
  private d = new Date();
  now = () => new Date(this.d);
  at(month: string, day = 5) {
    const [y, m] = month.split("-").map(Number) as [number, number];
    this.d = new Date(y, m - 1, day, 10, 0, 0);
  }
}

async function main() {
  const url = process.env.DATABASE_URL ?? "file:./pilot.db";
  const clock = new StepClock();
  const { apis, client } = await composeLibsqlInsurance({ url, authToken: process.env.DATABASE_AUTH_TOKEN }, clock);
  if ((await apis.members.list()).length > 0) throw new Error(`La base ${url} n'est pas vide : seed annulé.`);

  const now = monthOf(new Date());
  const start = addMonths(now, -5);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(start, i));

  clock.at(start, 1);
  await apis.association.rename("Mutuelle des Amis");
  await apis.config.setupFund({ suggestedMonthly: 2_000 });
  // R24 : postes du bureau ; Trésorier et Commissaire aux comptes valident.
  const post = async (label: string, canValidate = false) => (await apis.positions.create({ label, canValidate })).id;
  const posts = {
    president: await post("Président"),
    treasurer: await post("Trésorier", true),
    auditor: await post("Commissaire aux comptes", true),
    secretary: await post("Secrétaire général"),
    censor: await post("Censeur"),
  };
  const people = [
    ["Amina Ndiaye", "699 000 101", 60_000, 3_000, posts.president],
    ["Paul Tchoua", "699 000 102", 45_000, 2_000, posts.treasurer],
    ["Clarisse Mbarga", "699 000 103", 62_000, 4_000, posts.auditor],
    ["Joseph Kamga", "699 000 104", 30_000, 0, null],
    ["Mireille Fotso", "699 000 105", 58_000, 1_000, posts.secretary],
    ["Ibrahim Bello", "699 000 106", 61_000, 2_000, posts.censor],
    ["Sandrine Ewane", "699 000 107", 55_000, 0, null],
    ["Éric Nana", "699 000 108", 78_000, 5_000, posts.treasurer],
  ] as const;
  const members = await apis.members.importMembers({
    month: start,
    rows: people.map(([name, phone, opening, openingFund, positionId]) => ({
      firstName: name.split(" ")[0]!,
      lastName: name.split(" ").slice(1).join(" "),
      phone,
      email: `${name.split(" ")[0]!.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()}@exemple.cm`,
      openingInsurance: opening,
      openingFund,
      position: positionId ? { positionId, startDate: `${start}-01` } : null,
    })),
  });
  const id = (name: string) => members.find((m) => m.name.startsWith(name))!.id;

  // R67 : plafond 60 000 = 240 000 ÷ 8 + 2 500 + 60 000 ÷ 8 + 20 000.
  const death = await apis.events.create({ label: "Décès d'un parent", amount: 240_000, delayMonths: 4, activeFrom: null, fixedShare: null });
  const birth = await apis.events.create({ label: "Naissance", amount: 0, delayMonths: 1, activeFrom: null, fixedShare: 2_500 });
  await apis.events.create({ label: "Mariage", amount: 60_000, delayMonths: 2, activeFrom: null, fixedShare: null });
  await apis.events.create({ label: "Maladie grave", amount: 0, delayMonths: 3, activeFrom: null, fixedShare: 20_000 });

  // R47, R48 : liste de contrôle complète ; ceux qui sont sous le plafond ouvrent avec l'accord d'un valideur (R50).
  await apis.association.activateInsurance({
    startMonth: start,
    openings: people
      .filter(([, , opening]) => opening < 60_000)
      .map(([name]) => ({
        memberId: id(name),
        amount: 0,
        waiver: { authorizedById: id(name.startsWith("Paul") ? "Clarisse" : "Paul"), reason: "Reprise : solde existant, complété par les cotisations" },
      })),
  });

  // R59, R61 : l'activation a ouvert le premier mois ; chaque début de mois, la trésorière clôture le précédent.
  for (const [i, month] of months.entries()) {
    if (i > 0) {
      clock.at(month, 1);
      await apis.periods.close({ month: months[i - 1]!, validatorId: id("Clarisse") });
      await apis.periods.open(month);
    }
    clock.at(month, 10);
    await apis.contributions.recordMonth({
      month,
      entries: members.map((m, k) => ({
        memberId: m.id,
        insurance: (k + i) % 4 === 0 ? 0 : 5_000 + ((k * 1_000) % 3_000),
        fund: (k + i) % 3 === 0 ? 1_000 : 2_000,
      })),
    });
    if (i === 1) {
      clock.at(month, 18);
      const a = await apis.aids.create({ eventId: birth.id, memberId: id("Mireille"), eventDate: `${month}-14` });
      await apis.aids.validate(a.id, id("Paul"));
      await apis.aids.pay(a.id);
    }
    if (i === 3) {
      clock.at(month, 20);
      const a = await apis.aids.create({ eventId: death.id, memberId: id("Ibrahim"), eventDate: `${month}-17` });
      await apis.aids.validate(a.id, id("Clarisse"));
      await apis.aids.pay(a.id);
      // Un nouvel événement actif le mois suivant : le plafond passe à 70 000.
      await apis.events.create({ label: "Scolarité", amount: 0, delayMonths: 2, activeFrom: `${addMonths(month, 1)}-01`, fixedShare: 10_000 });
    }
  }

  clock.at(now, 12);
  await apis.aids.create({ eventId: death.id, memberId: id("Sandrine"), eventDate: `${now}-08` });
  const pending = await apis.aids.create({ eventId: birth.id, memberId: id("Éric"), eventDate: `${now}-03` });
  await apis.aids.validate(pending.id, id("Clarisse"));
  await apis.contributions.transferFundToInsurance({ memberId: id("Joseph"), amount: 3_000, note: "Force majeure" });

  // R62 : une saisie corrigée par une ligne négative (1 000 F de trop).
  const line = (await apis.contributions.lines(now)).find((l) => l.ledger === "INSURANCE" && l.type === "CONTRIBUTION" && l.amount > 1_000);
  if (line) await apis.contributions.reverse({ ledger: "INSURANCE", movementId: line.movementId, amount: 1_000, reason: "Reçu de 5 000 F, saisi 6 000 F" });

  // R32 : Éric a un excédent ; un retrait est en attente de validation.
  const eric = (await apis.members.list()).find((m) => m.name.startsWith("Éric"))!;
  if (eric.excess > 0) await apis.withdrawals.create({ memberId: eric.id, amount: Math.min(eric.excess, 5_000), note: "Frais de scolarité" });

  // R35 : le montant du mariage passe à 75 000 le mois prochain, en attente de validation.
  const wedding = (await apis.events.list()).find((e) => e.label === "Mariage")!;
  await apis.changes.create({ eventId: wedding.id, effectiveMonth: addMonths(now, 1), amount: 75_000, delayMonths: 2, fixedShare: null, reason: "Voté en assemblée générale" });

  client.close();
  console.log(`Seed terminé sur ${url} : ${members.length} membres, ${months.length} mois d'historique.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
