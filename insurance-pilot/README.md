# Pilote assurance

Application minimale de gestion de l'**assurance** et du **fonds de caisse** d'une association, pour un seul utilisateur, protégée par un mot de passe fixe.

Spécification : [`../docfirst/product/insurance-pilot.md`](../docfirst/product/insurance-pilot.md) (règles R1 à R23).

## Démarrer en local

```bash
cp .env.example .env.local   # choisir APP_PASSWORD et un APP_SECRET long
npm install
npm run dev                  # http://localhost:3300
```

La base est un fichier SQLite local (`pilot.db`). Le schéma est créé automatiquement au premier appel.

Pour obtenir des données de démonstration (fictives, 6 mois d'historique) dans une base à part :

```bash
DATABASE_URL=file:./demo.db npm run db:seed
DATABASE_URL=file:./demo.db npm run dev
```

## Tests

```bash
npm test          # UT + IT
npm run test:ut   # workflows réels + adapters en mémoire
npm run test:it   # workflows réels + libsql sur un vrai fichier SQLite jetable
```

Les scénarios (INS-01 à INS-21) sont écrits **une seule fois** dans `test/usecase/insurance-use-case.ts`. Les suites UT et IT ne font que fournir leur tester. Aucun mock : l'horloge de test est une vraie implémentation du port `Clock`.

## Déployer sur Vercel avec Turso (offre gratuite)

1. Créer la base Turso :
   ```bash
   turso db create insurance-pilot
   turso db show insurance-pilot --url        # → DATABASE_URL (libsql://…)
   turso db tokens create insurance-pilot     # → DATABASE_AUTH_TOKEN
   ```
2. Sur Vercel, importer le dépôt et mettre **Root Directory** sur `insurance-pilot`.
3. Renseigner les variables d'environnement :

   | Variable | Valeur |
   |---|---|
   | `APP_PASSWORD` | le mot de passe du pilote |
   | `APP_SECRET` | une longue chaîne aléatoire (`openssl rand -hex 32`) |
   | `DATABASE_URL` | l'URL `libsql://…` de Turso |
   | `DATABASE_AUTH_TOKEN` | le jeton Turso |

4. Déployer. Le schéma est appliqué au premier appel. On peut aussi le faire à l'avance avec `npm run db:migrate`, en exportant ces mêmes variables.

⚠️ Sur Vercel, n'utilisez pas `file:` : le disque y est éphémère et les données seraient perdues.

## Architecture (hexagonale stricte)

```
src/insurance/
  domain/          modèle, règles pures (rules.ts), Validator, codes d'erreur — aucune dépendance
  application/
    api/           ports entrants (InsuranceApis) et vues
    spi/           ports sortants : repositories, UnitOfWork, Clock, IdGenerator
    workflow/      cas d'usage
  infra/
    libsql/        adapter SQL explicite + schéma, transactions
    memory/        adapter en mémoire (tests)
    converter/     lignes SQL → domaine
  composition.ts   assemblage
app/               Next.js : écrans + server actions (BFF mince, sans règle métier)
src/i18n/          dictionnaires FR / EN
src/ui/            composants (palette Bleu Azur)
```
