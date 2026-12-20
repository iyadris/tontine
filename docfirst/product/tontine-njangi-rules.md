# Tontine njangi — règles produit (module `tontine`)

Extension de [`tontine.md`](tontine.md). Arbitrage **produit acté** pour les specs KSL du module `tontine` (remplace / complète le legacy « mois + catch-up » lorsque documenté dans `intention.md`).

## Session : périodicité et séances

Une **session** n’est pas forcément mensuelle. Périodicités supportées :

| Valeur | Sens |
|--------|------|
| `DAILY` | Journalière |
| `WEEKLY` | Hebdomadaire |
| `MONTHLY` | Mensuelle |
| `BIWEEKLY` | Bi-mensuelle (toutes les 2 semaines) |
| `QUARTERLY` | Trimestrielle |
| `ANNUAL` | Annuelle |

Le découpage temporel s’appelle **séance** (ou **tour de séance**), indexée `sessionRound` / `roundIndex` — **pas** uniquement `monthNumber`. L’UI parle de « tour suivant » / séance ouverte, pas toujours de « mois ».

Chaque session définit aussi le **mode de désignation des bénéficiaires** (enum `BeneficiarySelectionMode` ou nom équivalent — **à figer au formalize** `tontine-session`, figé à la création de la session) :

| Mode (produit) | Placeholder code KSL (provisoire) | Comportement |
|----------------|-----------------------------------|----------------|
| **Tirage au sort** | `RANDOM_DRAW` (ex. — pas `QQ`, raccourci brouillon abandonné) | Le système tire le ou les **bouffeurs** ; montant à recevoir dérivé des cotisations encaissées de la séance |
| **Vente aux enchères** | `AUCTION` (ex. — pas `PP`) | Enchères ; le **reliquat** alimente le **fonds propre de la session** pour financer les derniers tours et **réduire** le nombre de séances prévues — estimations (ex. moyenne 15k/séance → gain de 2 séances) |

> Les libellés UI (français / langue association) et le nom exact de l’enum seront **décidés au formalize** ; seuls les **deux comportements** ci-dessus sont actés produit.

## Adhésion en cours de session (plus de « rattrapage » cash)

**Règle produit :** un membre qui rejoint une session **déjà démarrée** ne paie **pas** un lump-sum de cotisations arriérées.

À la place :

1. Il sera servi à **son tour** par les autres (logique njangi).
2. Le système maintient pour chaque **instance** d’adhésion (ex. `Toto1`, `Pierre2`) :
   - **Avoir** dans la session (soldes, créances, dettes logiques).
   - **Pour qui a-t-il déjà cotisé** (graphe membre-instance → bénéficiaire-instance / tour).
   - Éligibilité **bouffe** (a-t-il déjà été bénéficiaire sur cette instance).

Exemple de grille (séance courante) :

| Instance | Cotisé pour la séance ? | Bouffe (bénéficiaire) |
|----------|-------------------------|------------------------|
| Toto1 | Oui (30k) | — |
| Jean | Oui | — |
| Pierre1 | Non | Oui (déjà bouffeur) |
| Pierre2 | Non | Non |

Le suffixe `1`, `2` = **instances** du même membre (`numberOfInstances`).

**Legacy** : `calculateCatchUpAmount` / `recordCatchUpPayment` → **hors cible produit** ; remplacé par moteur **avoir + cotisations pour autrui**.

## Cotisations — cas A, B, C

### A — Ouverture séance « formulaire complet »

À la connexion, le membre voit un **formulaire multi-rubriques** (toutes caisses ouvertes pour la séance) :

- Session tontine A — `Toto1` : 10k, `Toto2` : 20k  
- Session tontine B — …  
- Assurance — reste dû (ex. 24k)  
- Collation — …

À la **soumission**, chaque ligne alimente la spec / module concerné (tontine, insurance, …) avec **réplication** des écritures nécessaires (lien paiement ↔ obligations).

### B — Contribution directe

Le membre ne paie **que** une rubrique (ex. tontine A uniquement) sans passer par le formulaire complet.

### C — Déséquilibre et réconciliation

Le membre envoie plus sur une rubrique et **oublie** une autre (ex. tontine A non payée). Le trésorier ou le système doit **réconcilier** un mouvement (référence Mobile Money, montant) vers les bonnes obligations — spec dédiée ou sous-capability de `tontine-contribution` + orchestration transverse.

Statuts entrée : **envoyé / encaissé / lu** (`tontine.md`). Un paiement **encaissé** doit se répercuter **partout** où il a été affecté.

## Distribution

- **1 à N bouffeurs** par séance.
- Mode **tirage au sort** : sélection + affichage montant à recevoir selon cotisations encaissées.
- Mode **enchères** : fonds session + **projections** de raccourcissement du nombre de séances.

## Paiements sortants (avis d’architecture)

| Besoin | Où |
|--------|-----|
| Initier paiement vers **mobileMoney 1 ou 2** au choix du bénéficiaire | Port `BeneficiaryPayoutSpi` → **iyadris-payments** ; choix du numéro = donnée membre (`association`) |
| Payer cotisations (tontine + autres rubriques) depuis l’app avec répercussion | Orchestration + payments ; module `tontine` enregistre **affectation**, payments exécute le rail |

Ne pas implémenter le PSP dans le module tontine.

## Configuration association vs session

Le legacy **`TontineConfiguration`** (embed dans `AssociationConfiguration`) mélange plafonds association et paramètres **par session** (`sessionDurationMonths`, `standardContributionAmount`, etc.) sans être utilisé par le runtime tontine.

**Réécriture :**

| Niveau | Contenu |
|--------|---------|
| **`association-configuration`** | Politique njangi **réduite** : module activé, `maxSimultaneousSessions`, `maxInstancesPerMember` ; éventuels **defaults UI** non autoritaires |
| **`tontine-session`** | Périodicité, nombre de séances, montants, mode tirage/enchères, cycle de vie |
| **`tontine-distribution`** | Reliquats opérationnels, fonds session (enchères), règles de reste en fin de séance |

Pas de double vérité : un champ figurant sur `TontineSession` ne doit pas être recopié obligatoirement dans la configuration association.

## Specs futures (candidats)

| Slug | Rôle |
|------|------|
| `contribution-reconciliation` | Cas C — affecter / réaffecter paiements |
| `session-ledger` ou agrégats dans membership | Avoirs, cotisé-pour-qui, bouffe |
| `multi-rubric-payment-form` | Cas A — orchestration (peut vivre au niveau service + configuration) |

Formalize v1 peut commencer sur les 4 specs existantes avec ces règles en **non-régression** documentée dans chaque `intention.md`.
