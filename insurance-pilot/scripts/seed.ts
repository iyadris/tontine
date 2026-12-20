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
  await apis.config.setCeiling({ effectiveMonth: start, amount: 60_000 });
  await apis.config.setupFund({ suggestedMonthly: 2_000 });
  const people = [
    ["Amina Ndiaye", "699 000 101", 60_000],
    ["Paul Tchoua", "699 000 102", 45_000],
    ["Clarisse Mbarga", "699 000 103", 62_000],
    ["Joseph Kamga", "699 000 104", 30_000],
    ["Mireille Fotso", "699 000 105", 58_000],
    ["Ibrahim Bello", "699 000 106", 61_000],
    ["Sandrine Ewane", "699 000 107", 55_000],
    ["Éric Nana", "699 000 108", 64_000],
  ] as const;
  const members = await apis.members.importMembers({
    month: start,
    rows: people.map(([name, phone, opening], i) => ({
      name,
      phone,
      openingInsurance: opening,
      role: (["PRESIDENT", "TREASURER", "AUDITOR", "MEMBER", "SECRETARY_GENERAL", "CENSOR", "MEMBER", "TREASURER"] as const)[i],
    })),
  });
  const id = (name: string) => members.find((m) => m.name.startsWith(name))!.id;

  const death = await apis.events.create({ label: "Décès d'un parent", amount: 120_000, delayMonths: 4, activeFrom: null, fixedShare: null });
  const birth = await apis.events.create({ label: "Naissance", amount: 0, delayMonths: 1, activeFrom: null, fixedShare: 2_500 });
  await apis.events.create({ label: "Mariage", amount: 60_000, delayMonths: 2, activeFrom: null, fixedShare: null });

  for (const [i, month] of months.entries()) {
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
      await apis.config.setCeiling({ effectiveMonth: addMonths(month, 1), amount: 70_000 });
    }
  }

  clock.at(now, 12);
  await apis.aids.create({ eventId: death.id, memberId: id("Sandrine"), eventDate: `${now}-08` });
  const pending = await apis.aids.create({ eventId: birth.id, memberId: id("Éric"), eventDate: `${now}-03` });
  await apis.aids.validate(pending.id, id("Clarisse"));
  await apis.contributions.transferFundToInsurance({ memberId: id("Joseph"), amount: 3_000, note: "Force majeure" });

  client.close();
  console.log(`Seed terminé sur ${url} : ${members.length} membres, ${months.length} mois d'historique.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
