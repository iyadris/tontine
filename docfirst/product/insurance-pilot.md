# Pilote assurance — spécification

> Statut : **validée** (2026-12-20).
> Source métier : le code legacy `IdeaProjects/tontine/tontine-app` (module `insurance`), corrigé par les décisions prises avec le porteur.
> Les prompts Yadra de ce dépôt **ne sont pas** une source.

## 1. Objectif

Une application web minimale qui gère l'**assurance** et le **fonds de caisse** d'une seule association, pour **un seul utilisateur**. C'est un pilote : elle doit être soignée, ne rien coûter et se déployer sur Vercel.

Hors périmètre : comptes utilisateurs, JWT, IAM, notifications, paiements Mobile Money, autres modules de la tontine.

## 2. Choix techniques

| Sujet | Choix |
|---|---|
| Application | Next.js 15 (App Router), React 19, TypeScript strict |
| Interface | Tailwind 4, Radix (style shadcn), lucide-react, police Plus Jakarta Sans |
| Palette | **Bleu Azur** (§9), en clair et en sombre |
| Langues | FR + EN, avec un sélecteur. Les textes sont dans des dictionnaires typés, aucune chaîne en dur dans les écrans |
| Données | SQLite via **Turso** (offre gratuite) en production, un fichier `.db` local en développement, client `@libsql/client`, SQL explicite sans ORM |
| Accès | Un mot de passe fixe (`APP_PASSWORD`) et un cookie signé HMAC (`APP_SECRET`), vérifiés dans le `middleware` |
| Hébergement | Vercel (offre Hobby) |
| Tests | Vitest, façon FluentCaseTest, sans aucun mock (§8) |
| Montants | Entiers en **FCFA** (pas de centimes) |

## 3. Architecture (hexagonale stricte, version TypeScript)

```
src/
  insurance/
    domain/          # modèle, règles pures, Validator ; ne dépend de rien (ni Next, ni libsql)
    application/
      api/           # ports entrants : InsuranceConfigApi, InsurableEventApi, AidRequestApi,
                     #   MemberApi, ContributionApi, CashFundApi, InsuranceReportApi
      spi/           # ports sortants : *Repository, Clock
      workflow/      # implémentations des Api (cas d'usage)
    infra/
      libsql/        # adapters SPI en SQL explicite, avec les migrations
      memory/        # adapters SPI en mémoire (tests, démo)
      converter/     # domaine <-> vues (DTO d'écran)
  ui/                # design system : tokens, composants
  i18n/              # dictionnaires fr.ts / en.ts
app/                 # routes, server actions : BFF mince, sans aucune règle métier
```

- Le domaine et l'application ne connaissent ni Next ni SQL.
- Le temps passe par un port `Clock`, pour pouvoir tester « dans 3 mois ».
- On ne crée pas de composant vide : un `Validator` seulement là où il y a des règles, un `Converter` seulement là où il y a une frontière.

## 4. Modèle de domaine

Un **mois** se note `YYYY-MM`.

| Entité | Champs principaux |
|---|---|
| **Member** | id, nom, téléphone, statut `ACTIVE`/`INACTIVE`, **poste**, mois d'entrée |
| **CeilingVersion** (historique du plafond) | mois d'effet, montant |
| **InsurableEvent** | id, libellé (unique), montant de l'aide, délai en mois, actif à partir du, statut `ACTIVE`/`INACTIVE`, part fixe (facultative) |
| **AidRequest** (demande d'aide) | id, événement, bénéficiaire, date de l'événement, **délai retenu**, statut, solde du bénéficiaire à la soumission, valideur (membre), date de validation, motif de rejet, et à l'encaissement une **photo figée** : part par membre, nombre de membres actifs, montant versé, mois d'encaissement, mois de fin |
| **InsuranceMovement** (journal assurance) | id, membre, mois, date, type `OPENING`/`CONTRIBUTION`/`DEDUCTION`/`FROM_FUND`, montant, solde après, demande liée, note |
| **CashFund** (un seul) | montant mensuel suggéré, date de création |
| **FundMovement** (journal fonds) | id, membre, mois, date, type `CONTRIBUTION`/`TO_INSURANCE`, montant, mouvement assurance lié, note |

Le **solde assurance** d'un membre est la somme de son journal, et le solde après chaque mouvement est conservé. Même principe pour le **solde fonds**.

Postes d'un membre (fixes, sans historique ni date) : `MEMBER` (membre, par défaut), `PRESIDENT`, `TREASURER` (trésorier), `SECRETARY_GENERAL`, `AUDITOR` (commissaire aux comptes), `CENSOR` (censeur). Plusieurs membres peuvent occuper le même poste.

Statuts d'une demande d'aide : `PENDING` → `VALIDATED` → `PAID` (encaissée), ou `REJECTED`.

## 5. Règles métier

### Valeur assurable

- **R1.** Valeur assurable du mois *m* = **plafond en vigueur en *m*** − **somme des parts par membre** des aides encaissées encore dans leur délai.
  Une aide encaissée au mois *e*, avec un délai *d*, compte pour les mois *e* à *e + d − 1*.
- **R2.** Exemple de référence (scénario de test), avec un plafond de 100k et trois aides encaissées au mois 0 :

  | Aide | Part par membre | Délai |
  |---|---|---|
  | a | 20k | 3 mois |
  | b | 10k | 1 mois |
  | c | 50k | 5 mois |

  La valeur assurable vaut alors **20k** au mois 0, **30k** au mois 1, **50k** aux mois 3 et 4, et **100k** au mois 5.
- **R3.** La valeur se **calcule à la lecture** : aucune tâche planifiée.
- **R4.** Un membre est **assurable** si son solde assurance est au moins égal à la valeur assurable du moment. Le manque à combler vaut `max(0, valeur − solde)`.

### Plafond

- **R5.** Le plafond se modifie **à partir d'un mois choisi**, jamais antérieur au mois courant, et l'historique est conservé.
- **R6.** Il ne change **jamais** les aides en cours : leurs parts sont figées depuis l'encaissement.

### Événements assurables

- **R7.** Un événement se configure avec un libellé unique, un montant supérieur à 0, un délai en mois entiers (0 ou plus), une date d'activation facultative et un statut.
- **R8.** **Option « part fixe »** : on saisit une part par membre. Le montant versé au bénéficiaire devient alors `part × nombre de membres actifs`, et le formulaire l'affiche.
- **R9.** Un événement est utilisable à une date s'il est `ACTIVE` et que cette date tombe le jour d'activation ou après.
- **R10.** Un événement est **verrouillé** (montant, délai et part non modifiables) tant qu'une de ses aides est encaissée et encore dans son délai, ou qu'une de ses demandes est `PENDING` ou `VALIDATED`. Seuls le libellé et le statut restent modifiables.

### Demandes d'aide

- **R11.** Créer une demande exige un événement utilisable à la date de l'événement et un bénéficiaire actif. Son solde est relevé à ce moment-là.
- **R11b.** À la création de la demande, le délai **prévu par l'événement** est proposé. On peut en choisir un autre (nombre entier de mois, 0 ou plus) pour cette aide seulement, à condition de **confirmer explicitement** (« Je confirme un délai de X mois au lieu des Y prévus »). Le délai retenu est enregistré avec la demande et fixe le mois de fin à l'encaissement (R1). L'événement garde son délai prévu.
- **R12.** **Valider** exige que la demande ne soit ni `PAID` ni `REJECTED`, que le bénéficiaire soit **assurable** au moment de la validation, et qu'on choisisse un **membre valideur** actif dont le poste est **trésorier** ou **commissaire aux comptes**. Le valideur ne peut pas être le bénéficiaire. L'écran demande une **confirmation explicite** qui affiche le nom du valideur.
- **R13.** **Rejeter** exige que la demande ne soit pas `PAID`, et qu'on indique un motif et le membre qui rejette. Ce membre doit lui aussi être trésorier ou commissaire aux comptes.
- **R14.** **Encaisser** exige une demande `VALIDATED`. On fige alors la photo de l'aide :
  - en mode normal, part = `montant ÷ membres actifs`, arrondie au franc supérieur ;
  - en mode part fixe, montant versé = `part × membres actifs`.

  On crée une `DEDUCTION` de la part pour **chaque membre actif**, bénéficiaire compris ; le solde peut devenir négatif. La valeur assurable baisse ensuite selon R1.
- **R15.** Modifier plus tard le montant de l'événement ne change aucune aide déjà encaissée.

### Membres et cotisations d'assurance

- **R16.** On ajoute un membre à la main ou par **import** (CSV : nom, téléphone, montant assurable d'ouverture, poste facultatif). Le poste se modifie depuis la fiche du membre. L'import se fait pour un **mois choisi** : chaque ligne crée un mouvement `OPENING` daté de ce mois.
- **R17.** Les cotisations d'assurance sont des **montants libres**, saisis pour un membre et un mois.

### Fonds de caisse

- **R18.** Il n'y a **qu'un seul** fonds, créé avec un **montant mensuel suggéré**.
- **R19.** Les membres versent chaque mois ce qu'ils veulent, sans plafond ni obligation. L'écran compare simplement le versé au suggéré.
- **R20.** Un nouveau membre verse le suggéré **à partir de son mois d'entrée**, sans rattrapage.
- **R21.** Le fonds n'a **aucun effet** sur l'assurance, sauf en **force majeure** : on transfère un montant du fonds d'un membre vers son assurance. Le transfert crée une sortie `TO_INSURANCE` dans le fonds et une entrée `FROM_FUND` dans l'assurance. C'est une **simple trace** : rien n'est réclamé au membre ensuite.

### Rapports

- **R22.** **Synthèse de l'association** (mois choisi et 12 derniers mois) :
  - plafond et valeur assurable, avec la liste des aides en cours et leur mois de fin ;
  - nombre de membres et nombre d'assurables, avec le taux ;
  - total des cotisations, total **réel** des déductions, solde net **réel** (les soldes négatifs comptent) ;
  - demandes par statut, montants **réellement** versés.
- **R23.** **Synthèse par membre** : solde, assurable ou non, manque à combler, cotisations et déductions du mois et cumulées, demandes, fonds de caisse.

## 6. Écrans

| Écran | Contenu |
|---|---|
| Connexion | Écran partagé en deux : un visuel, et le champ du mot de passe |
| Tableau de bord | Valeur assurable du mois et son évolution prévue (les marches de R2), assurables / total, demandes à traiter, solde du fonds |
| Membres | Liste, recherche, filtre actifs/inactifs, postes en badge ; « Nouveau membre » (assistant) ; bouton « Carnet » : panneau par rubrique, pour l'instant Assurance (statut, solde, valeur assurable, excédent ou manque, demandes en cours) |
| Fiche membre | Assurance mois par mois (avec les retraits), postes datés, demandes d'aide, retraits d'excédent, fonds de caisse, transfert de force majeure |
| Saisie du mois | Statut du mois (ouvert, clôturé, hors période) ; totaux ; une ligne par membre, déroulable : ses lignes et, sous chacune, ses correctifs ; « Nouvelle saisie » par membre et « Corriger » par ligne, en panneau ; montants formatés à la frappe ; lecture seule hors du mois ouvert (R56 à R62) |
| Périodes | Mois ouvert ; ouvrir la première période ou le mois suivant ; clôturer (récapitulatif puis valideur) ; rouvrir (valideur et motif) ; historique de chaque mois (R56 à R60) |
| Historique : grille | Membres × mois (versé, solde, assurable en couleur), et la valeur assurable de chaque mois |
| Historique : journal | Un mois donné : tout ce qui s'est passé (retraits et ouvertures du fonds compris), avec les totaux et les corrections |
| Événements assurables (module Assurance) | Un seul tableau : chaque événement avec ses conditions, son statut et, sur sa ligne, la modification en attente (avant → après, « Traiter » : appliquer ou rejeter) ; « Nouvel événement » et « Demander une modification » au-dessus ; onglet « Demandes traitées » (R35 à R37, R65) |
| Demandes d'aide | Onglets `PENDING` / `VALIDATED` / `PAID` / `REJECTED` ; valider (valideur autorisé, confirmation avec son nom), rejeter, encaisser (avec un aperçu de la photo avant de confirmer) ; badge « Reprise » pour les aides importées |
| Fonds de caisse | Montant suggéré, versements du mois, solde par membre |
| Rapports | Association, et membre |
| Retraits d'excédent | Demande : seuls les membres avec un excédent libre, en cartes ; au choix, solde, plafond et excédent libre, montant prérempli, dépassement bloqué (R64) ; onglets par statut, valider, décaisser, rejeter (R31 à R34) |
| Postes du bureau | Postes (« peut valider »), titulaires datés, affecter, terminer, historique (R24 à R26) |
| Reprise des données | Onglets : membres et soldes (CSV avec poste et date), historique des cotisations (CSV), aides en cours (R39 à R41) |
| Configuration | Historique du plafond et ajout d'une nouvelle version, montant suggéré du fonds |

La navigation est rangée en quatre groupes : Suivi, Opérations, Demandes, Paramètres.

Le logo porte un petit bonnet de Noël du 1er décembre au 6 janvier inclus ; il disparaît seul ensuite.

Sur tous les écrans : sélecteur FR/EN, mode clair/sombre, mise en page adaptée au mobile, et des états vides, de chargement et d'erreur dessinés.

## 7. Écarts volontaires avec le legacy

| Legacy | Pilote |
|---|---|
| Une seule `nextUpdateDate`, écrasée à chaque encaissement : la valeur revient entièrement à la base | Chaque aide a sa propre baisse et sa propre durée (R1) |
| Retour à la base par une tâche planifiée | Calcul à la lecture (R3) |
| Une seule valeur de base, modifiable sans historique | Plafond versionné par mois, sans effet sur les aides en cours (R5, R6) |
| Part recalculée à partir du montant courant de l'événement | Photo figée à l'encaissement (R14, R15) |
| Pas d'option part fixe | Option part fixe (R8) |
| Validation par des groupes, avec notifications | L'utilisateur valide en choisissant le membre valideur (R12) |
| Types fixes `GENERAL`, `DRINK`, `ANNIVERSARY`, `BABYBORN` | Libellé libre, configuré à l'écran (R7) |
| Rapport : `totalDeductions` et `allocatedAmount` toujours à 0, `netBalance` ignore les soldes négatifs | Calculs réels (R22) |
| Pas de fonds de caisse | Fonds de caisse (R18 à R21) |
| Pas d'import avec un montant d'ouverture | Import pour un mois choisi (R16) |

## 8. Stratégie de test (façon FluentCaseTest, sans mock)

- `InsuranceUseCase` est une classe **abstraite** qui contient tous les scénarios, chacun en Given/When/Then. Les noms de test sont des phrases.
- `InsuranceUseCaseUT` : `tester = new InsuranceUnitTester()`, avec les vrais workflows, les adapters en mémoire et un `Clock` contrôlé.
- `InsuranceUseCaseIT` : `tester = new InsuranceIntegrationTester()`, avec les vrais adapters libsql sur une base SQLite jetable, appelés à travers les server actions et les routes.
- `InsuranceTesterResult` fournit les assertions métier chaînables, par exemple `.assurableValueIs(30_000).memberIsAssurable("amina")`.
- Le nombre de tests UT doit être égal au nombre de tests IT, et égal au nombre de scénarios.
- Scénarios minimum : R2 (les marches), R6, R8, R10, R12 (membre non assurable refusé, poste du valideur), R14 (déduction pour tous, solde négatif), R15, R16, R21, R22.

## 9. Palette Bleu Azur

| Rôle | Clair | Sombre |
|---|---|---|
| Primaire | `#0B7BEA` | `#3D9BFF` |
| Primaire foncé | `#0760B8` | `#A8D3FF` |
| Primaire clair | `#E5F2FF` | `#102A47` |
| Accent | `#7CC4FF` | `#7CC4FF` |
| Fond | `#F3F8FE` | `#0A1828` |
| Carte | `#FFFFFF` | `#0F2136` |
| Menu | `#E5F2FF` | `#0D1E32` |
| Texte | `#0E2238` | `#E4EEF9` |
| OK / Payé | `#16A34A` | `#4ADE80` |
| Attention / Reste dû | `#C2410C` | `#FB923C` |
| Danger / Sinistre | `#E5484D` | `#FF6B6F` |

Page de référence : https://claude.ai/artifact/7H5DrgNrUwtV6e38L93ZBR

## 10. Décisions complémentaires

Confirmées le 2026-12-20 :

1. La **part** s'arrondit au franc supérieur, pour que la somme des parts couvre l'aide. Le legacy, lui, arrondit au plus proche avec 2 décimales.
2. Le **bénéficiaire** subit lui aussi la déduction, comme dans le legacy.
3. Le **valideur** ne peut pas être le bénéficiaire, et doit être trésorier ou commissaire aux comptes (décidé le 2026-12-20). Même règle pour le rejet.
4. On ne **supprime** jamais un membre : on le passe en `INACTIVE`, et on peut le réactiver. Un membre inactif ne cotise plus et ne subit plus de déduction.

5. On ne peut pas **antidater** un changement de plafond.
6. Le **solde du fonds** d'un membre ne peut jamais devenir négatif (transfert de force majeure plafonné au solde).
7. Le **compte assurance** d'un membre, lui, **peut** être négatif (déductions R14).

## 11. Retours du premier test (décidés le 2026-12-23)

> Ces règles **remplacent** R10, et la partie « poste » de R12, R13 et R16.

### Postes du bureau

- **R24.** Les **postes** se créent librement sur une page dédiée : libellé unique, et une case **« peut valider »**. Ajouter quelqu'un dans l'application en fait seulement un **membre** : le poste ne se choisit plus à l'ajout.
- **R25.** Une **affectation** relie un membre actif à un poste, avec une **date de début** et, plus tard, une **date de fin** (incluse, jamais avant le début). Un membre peut tenir plusieurs postes ; un poste peut avoir plusieurs titulaires. Deux affectations du même membre au même poste ne se chevauchent pas. L'historique est conservé.
- **R26.** Un **valideur** (aide, retrait, modification d'événement) est un membre actif qui tient, **à la date du jour**, un poste « peut valider ». Il ne peut pas être le bénéficiaire. L'écran demande toujours une confirmation qui affiche son nom.
- **R27.** Reprise des anciennes bases : chaque ancien poste fixe devient un poste (Trésorier et Commissaire aux comptes « peuvent valider »), et chaque membre qui l'occupait y est affecté depuis le 1er jour de son mois d'entrée.

### Corrections de saisie

- **R28.** *(Remplacée par R62 le 2026-12-25.)* Une ligne saisie à la main se corrigeait ou se supprimait en changeant son montant, avec un motif.
- **R29.** Les corrections faites selon R28 restent visibles en historique (ancien montant, nouveau montant, motif, date). Les lignes créées par l'application (déductions d'aide, transferts, retraits) ne se corrigent pas.
- **R30.** Une correction du fonds ne peut pas rendre le fonds d'un membre négatif, à aucun mois. On ne cotise pas avant son mois d'entrée.

### Retrait d'excédent

- **R31.** L'**excédent** d'un membre = `max(0, solde assurance − plafond du mois)`.
- **R32.** L'utilisateur saisit une **demande de retrait** pour un membre : montant > 0, au plus l'excédent moins les retraits déjà en cours pour ce membre.
- **R33.** La demande est **validée** par un valideur (R26), puis **décaissée** : un mouvement `WITHDRAWAL` diminue le compte assurance. À chaque étape, on revérifie que le montant ne dépasse pas l'excédent du moment : un retrait ne fait jamais passer le solde sous le plafond. Elle peut être rejetée avec un motif.
- **R34.** Tous les retraits restent visibles (historique), et apparaissent dans le journal du mois et la fiche du membre.

### Modification d'un événement assurable

- **R35.** Le montant, le délai et la part fixe d'un événement ne se modifient plus directement : on crée une **demande de modification** qui s'applique **à partir d'un mois choisi** (le mois courant ou un mois futur). Le libellé, la date d'activation et le statut restent modifiables directement. **R10 (verrou) est supprimée.**
- **R36.** Une demande est **éligible** si son mois d'effet n'est pas passé, si elle change vraiment quelque chose, et s'il n'y a pas déjà une demande en attente pour cet événement.
- **R37.** Un menu liste les demandes de modification. Un valideur (R26) **applique** une demande éligible : une nouvelle version des conditions de l'événement entre en vigueur au mois d'effet (même principe que le plafond, historique conservé). Il peut aussi la rejeter avec un motif.
- **R38.** Une aide suit les conditions **en vigueur au mois de la date de l'événement** (délai proposé et montant). Les aides déjà encaissées gardent leur photo (R15).

### Reprise d'une association existante

- **R39.** L'import des membres se fait pour un **mois de démarrage** et prend, par ligne : nom, téléphone, **solde assurance**, **solde fonds**, **poste** et **date de prise de poste** (facultatifs). Le solde fonds devient un mouvement `OPENING` du fonds.
- **R40.** L'**historique des cotisations** des mois passés s'importe (membre, mois, assurance, fonds), à partir du mois d'entrée de chaque membre.
- **R41.** Les **aides en cours** se reprennent : événement, bénéficiaire, date, mois d'encaissement, délai, part par membre et montant versé. Elles comptent dans la valeur assurable (R1) mais **ne créent aucune déduction** : les soldes d'ouverture en tiennent déjà compte.

## 12. Modules et enregistrement des membres (décidés le 2026-12-25)

L'application prépare le terrain d'une plateforme d'association : les membres ne dépendent plus de l'assurance, qui devient un module à activer.

### Modules

- **R42.** Après la connexion, un **lanceur** présente trois cartes : **Membres**, **Assurance**, **Configuration**. Un sélecteur de module dans l'en-tête permet de passer de l'un à l'autre. Chaque module a son propre menu latéral, court.
- **R43.** L'en-tête suit le modèle d'une application standard : logo, sélecteur de module, nom de l'association, langue, thème, menu du compte (déconnexion). Identité Iyadris, palette Bleu Azur.
- **R44.** Le module **Membres** regroupe : la liste des membres, la fiche membre, les postes du bureau, le fonds de caisse, la reprise des données.
- **R45.** *(Remplacée par R72 le 2026-12-28.)* Le module **Assurance** regroupe : tableau de bord, saisie du mois, demandes d'aide, retraits d'excédent, modifications d'événements, historique, rapports. Tant qu'il n'est pas actif, ses écrans renvoient vers son activation.
- **R46.** Le module **Configuration** regroupe : le nom de l'association, le fonds de caisse, l'activation de l'assurance et son plafond, les événements assurables.

### Activation du module Assurance

- **R47.** *(Remplacée par R72 le 2026-12-28.)* L'activation se fait dans Configuration, avec une liste de contrôle. Chaque point manquant renvoie vers l'écran qui le règle. Tous les points sont obligatoires :
  1. au moins **2 membres actifs** ;
  2. au moins **1 événement assurable actif** ;
  3. le **fonds de caisse** est créé ;
  4. un **plafond** est en vigueur au mois de démarrage ;
  5. au moins **2 valideurs** : des membres actifs qui tiennent aujourd'hui un poste « peut valider » (R26 interdit de valider sa propre demande) ;
  6. un **mois de démarrage** choisi (jamais dans le futur) ;
  7. un **montant d'ouverture** pour chaque membre actif (R49), ou une exception autorisée (R50).
- **R48.** *(Remplacée par R72 le 2026-12-28.)* Les membres créés avant l'activation n'ont pas d'étape Assurance. Leur montant d'ouverture se saisit à l'activation, en une fois, daté du mois de démarrage (ou de leur mois d'entrée s'il est plus tard). L'activation est tout ou rien et ne se fait qu'une fois.

### Enregistrement d'un membre

- **R49.** *(Remplacée par R75 le 2026-12-28.)* Une fois l'assurance active, un nouveau membre ouvre son compte avec **au moins la valeur assurable** du mois d'entrée : il est assurable dès son arrivée.
- **R50.** *(Remplacée par R75 le 2026-12-28.)* **Exception** : un solde d'ouverture plus bas est accepté seulement si un valideur (R26) l'autorise. On choisit le valideur, on donne un motif, on confirme avec son nom. L'exception est tracée sur la fiche du membre.
- **R51.** *(Téléphone facultatif depuis R76.)* Un membre a un **prénom** et un **nom** (obligatoires), un **téléphone** (obligatoire) et un **email** (facultatif).
- **R52.** **Unicité**, contrôlée à la saisie et à l'enregistrement :
  - prénom + nom, sans tenir compte des majuscules, des accents ni des espaces en trop ;
  - téléphone, sans tenir compte des espaces, points et tirets (`00` en tête équivaut à `+`) ;
  - email, sans tenir compte des majuscules.
  Les membres inactifs comptent aussi. La reprise des données applique les mêmes règles, à l'intérieur du fichier comme avec les membres existants ; le téléphone y reste facultatif.
- **R53.** L'ajout d'un membre se fait dans un **assistant en étapes** : Identité → Assurance (si le module est actif) → Fonds de caisse (si le fonds existe) → Récapitulatif. Les erreurs d'unicité s'affichent dès l'étape Identité.

### Formulaires

- **R54.** Les écrans de liste ont leurs actions au-dessus de la liste (« Nouveau membre », « Nouvel événement », « Nouveau poste », « Nouvelle demande »…). La création s'ouvre dans un panneau latéral, ou dans un assistant quand elle a plusieurs étapes. Elle n'est plus posée à côté de la liste.

### Reprise d'une base existante

- **R55.** *(Remplacée par R72 le 2026-12-28.)* Une base qui contient déjà des mouvements d'assurance est considérée comme **active**, avec pour mois de démarrage le plus ancien mois de ses mouvements. Le nom existant d'un membre est découpé : le premier mot devient le prénom, le reste le nom (vide s'il n'y a qu'un mot ; à compléter depuis la fiche).

## 13. Saisie, correctifs et périodes (décidés le 2026-12-25)

### Périodes de saisie

- **R56.** Les saisies se font par **période mensuelle**, commune à **tous les modules** (assurance, fonds de caisse, et les modules à venir). **Un seul mois est ouvert à la fois.**
- **R57.** *(Complétée par R77 le 2026-12-28.)* La **première** fois, on ouvre le mois de son choix, au plus tard le mois en cours. Ensuite, on ne peut ouvrir que le **mois qui suit le dernier mois clôturé**, jamais dans le futur, et jamais tant qu'un autre mois est ouvert.
- **R58.** Les cotisations, les versements au fonds et les correctifs ne se saisissent **que dans le mois ouvert**. Les autres mois restent consultables en lecture seule. La reprise des données (R39 à R41) n'est pas concernée.
- **R59.** **Clôturer** le mois ouvert : on voit d'abord un récapitulatif (total assurance, total fonds, nombre de lignes, membres attendus sans aucune saisie), puis un **valideur** (R26) clôture, avec une confirmation à son nom. C'est tracé.
- **R60.** *(Complétée par R77 le 2026-12-28.)* **Rouvrir** un mois clôturé n'est possible que si aucun mois n'est ouvert, par un **valideur** et avec un **motif**. C'est tracé. Le mois se clôture ensuite comme les autres.
- **R61.** *(Remplacée par R72 le 2026-12-28.)* Activer l'Assurance (R47) : le mois de démarrage est **le mois ouvert** ; s'il n'y en a pas, l'activation **ouvre** le mois de démarrage (selon R57).

### Correctifs

- **R62.** Une ligne saisie ne se modifie plus et ne se supprime plus. Pour la rattraper, on ajoute un **correctif** : une **ligne négative**, liée à la ligne corrigée, dans le même mois (le mois ouvert), avec un **motif obligatoire**. On ne retire pas plus que ce qui reste de la ligne ; un correctif ne se corrige pas ; R30 s'applique (le fonds d'un membre ne passe jamais en négatif). Un oubli se rattrape par une nouvelle saisie.

### Reprise d'une base existante

- **R63.** Une base qui a déjà des cotisations prend pour **mois ouvert le dernier mois** qui en contient. Les mois d'avant ne sont plus saisissables ; la reprise des données (R40) reste possible.

## 14. Retraits, événements et contrôles de saisie (décidés le 2026-12-25)

- **R64.** Nouvelle demande de retrait : seuls les membres qui ont un **excédent libre** sont proposés, en cartes. L'excédent libre est l'excédent du mois (R31) moins les retraits déjà en cours du membre (R32). Au choix d'un membre, on voit son solde, le plafond et son excédent libre. Le montant est prérempli avec tout l'excédent libre, il reste modifiable, avec un bouton « Tout ». Un montant au-dessus est refusé avant l'envoi, et toujours par le serveur.
- **R65.** Les événements assurables et leurs demandes de modification sont **un seul écran du module Assurance**. « Modifications » disparaît du menu, et Configuration › Événements aussi. La création d'un événement reste directe, sans valideur : seule la modification des conditions passe par une demande validée (R35, R36). Avant l'activation, l'événement se crée depuis la liste de contrôle de l'activation (R47). Les anciennes adresses renvoient vers le nouvel écran.
- **R66.** Les listes déroulantes et les champs date et mois sont des **contrôles maison**, au style de l'application et identiques sur tous les navigateurs. Les listes de plus de 7 choix ont une recherche. Les dates s'ouvrent sur un calendrier, les mois sur une grille de 12 mois. Les bornes (mois minimum ou maximum) y sont grisées.

## 15. Plafond d'assurance, menu et historique (décidés le 2026-12-25)

- **R67.** Le **plafond d'assurance** est un montant fixé à la main (R5). On peut le **réévaluer à tout moment**, avec un **mois d'effet** choisi, jamais passé.
  - Les événements ne composent pas le plafond. La **valeur assurable** vaut le plafond moins la somme des parts des aides encore dans leur délai (R1).
  - Le formulaire de réévaluation montre les aides en cours, avec leur part et leur dernier mois, ainsi que la valeur assurable mois par mois, avant et après. Les parts des aides en cours restent figées (R6).
  - L'écran a son entrée dans le module Assurance. Avant l'activation, le plafond se définit depuis Configuration › Module Assurance.
- **R68.** Ordre du menu Assurance : Tableau de bord · Plafond d'assurance · Événements assurables · Saisie du mois · Retraits d'excédent · Demandes d'aide · Historique · Rapports.
- **R69.** Dans la Saisie du mois, chaque membre affiche son **solde assurance** : **vert** avec la mention « à jour » s'il atteint la valeur assurable en cours, **rouge** sinon, avec le manque. Le montant saisi dans le mois reste affiché à côté, sans couleur.
- **R70.** La grille de l'Historique montre une **fenêtre de 6 mois**. Par défaut, elle se termine au mois ouvert. Les flèches la décalent d'un mois.


## 16. Suppression définitive d'un membre (décidée le 2026-12-25)

- **R71.** Un membre peut être **supprimé définitivement**, avec tout son historique : mouvements assurance et fonds, correctifs, retraits, demandes d'aide, positions et dérogations.
  - La suppression est **refusée** si le membre a validé ou rejeté une opération pour un autre membre, s'il a autorisé la dérogation d'un autre membre, ou s'il a reçu une aide payée. Dans ces cas, on le désactive.
  - Pour confirmer, il faut **taper le nom du membre** et choisir un **valideur** (président, trésorier ou commissaire aux comptes, autre que le membre). La case de confirmation reste obligatoire.
  - La zone se trouve dans l'onglet Identité de la fiche membre. Elle indique ce qui sera effacé.

## 17. Une application qui guide au lieu de bloquer (décidée le 2026-12-28)

Retour du testeur : la liste d'activation bloquait l'accès à l'Assurance et imposait membres et postes avant tout.

- **R72.** Le module Assurance n'a **plus d'activation** : il est ouvert d'emblée. Plus de liste de contrôle, plus d'étape « Montants d'ouverture ». Configuration › Module Assurance disparaît ; son ancienne adresse mène au Plafond d'assurance. Les soldes de départ s'entrent à l'inscription ou par la Saisie du mois.
- **R73.** L'application **guide sans bloquer**. Chaque écran affiche un conseil seulement quand il manque quelque chose, avec un lien vers l'écran qui le règle, et le conseil disparaît une fois le point réglé. Par exemple :
  - membres : 0, on invite à en créer ; 1, on suggère d'en ajouter un autre ; à partir de 2, plus rien ;
  - valideurs : 0, on invite à affecter un membre à un poste qui a le droit de valider ; dès qu'il y en a 1, plus rien (R84) ;
  - plafond non défini, aucun événement assurable, aucun mois ouvert, pas de fonds de caisse.
  L'accueil regroupe ces conseils sous « Pour bien démarrer ». Les postes ne sont demandés qu'au moment de valider : le choix du valideur renvoie alors vers les Postes du bureau.
- **R74.** Sans plafond défini, le plafond **vaut 0**. La valeur assurable vaut donc 0, et un avertissement le signale sans rien bloquer.
- **R75.** À l'inscription, le solde assurance d'ouverture est **facultatif**. S'il est sous la valeur assurable, un avertissement l'indique (le membre sera affiché non assurable), mais l'inscription passe : il n'y a plus d'exception à faire autoriser. Les exceptions déjà enregistrées restent affichées sur la fiche.
- **R76.** Le **téléphone** d'un membre est **facultatif**. Il reste unique quand il est renseigné.

## 18. Ergonomie de la saisie (décidée le 2026-12-28)

- **R77.** Il y a **toujours un mois ouvert**.
  - Au départ, c'est le **mois en cours**. Tant que rien n'est saisi, on peut choisir de commencer par un mois plus ancien.
  - **Clôturer un mois ouvre le suivant**, même s'il n'a pas encore commencé : on peut alors y saisir des cotisations d'avance. Un mois pas encore commencé ne se clôture pas, donc l'avance ne dépasse jamais un mois.
  - Un mois ouvert d'office suit le calendrier. Dès sa première saisie, il reste ouvert jusqu'à sa clôture.
  - On peut **rouvrir** un mois clôturé tant que le mois ouvert n'a rien reçu.
- **R78.** Les conseils (R73) tiennent sur **une ligne discrète** : le plus utile est affiché, les autres se déplient (« +2 »). Un écran ne dit jamais deux fois la même chose.
- **R79.** Quand un écran envoie ailleurs pour régler un point (membre, plafond, événement, poste, fonds, clôture), on **revient où l'on était** une fois l'action faite, avec un mot de confirmation.
- **R80.** La Saisie du mois s'adapte à la situation :
  - sans membre, elle propose seulement d'en enregistrer un ;
  - « Nouveau membre » est au bas de la liste ; le membre entre dans le mois affiché ;
  - « Clôturer » apparaît dès qu'une saisie existe ;
  - la navigation s'arrête au premier mois utile ; hors du mois ouvert, une ligne indique la lecture seule et le mois ouvert.

## 19. Moins d'étapes au départ, erreurs de saisie claires (décidée le 2026-12-28)

- **R81.** Les **postes usuels existent d'office** : Président, Trésorier, Commissaire aux comptes, Secrétaire, Censeur, Conseiller, Membre. Le **Trésorier**, le **Commissaire aux comptes** et le **Membre** peuvent valider. Ils sont créés au démarrage seulement si l'association n'a aucun poste ; ils restent modifiables, et les postes déjà créés ne sont jamais touchés.
- **R82.** Une **erreur de saisie s'affiche sous le champ**, au style de l'application et dans sa langue, jamais dans une bulle du navigateur. Elle dit quoi corriger et disparaît dès que la saisie est bonne. Dans « Corriger une ligne », un montant supérieur au reste de la ligne est signalé pendant la frappe, avec le maximum possible.
- **R83.** Un événement assurable est « **Actif à partir de** » un **mois**, plus un jour : il est utilisable dès le 1er de ce mois. Une date déjà enregistrée compte pour son mois.
- **R84.** Le conseil sur la validation dit d'**affecter un membre à un poste qui a le droit de valider**. Un seul valideur suffit : plus aucun conseil ensuite. Il apparaît une seule fois par demande en attente, et pas en plus en haut de l'écran.
- **R85.** Tant que le plafond n'est pas défini, le panneau « Nouvelle saisie » le signale aussi, sans bloquer. Le lien ramène à cette saisie.
- **R86.** À l'**enregistrement d'un membre**, on choisit aussi son **poste**, avec « **Membre** » par défaut. Il le tient dès le 1er de son mois d'entrée ; l'écran signale si ce poste peut valider les demandes. Si l'association n'a pas de poste « Membre », le choix par défaut est « Aucun poste ».
- **R87.** Les conseils et avertissements s'affichent sur un **fond jaune pâle**, le même partout : conseils (R73, R78), exception d'ouverture, modification en attente, délai modifié, membres sans saisie à la clôture, alertes d'import. La simple mention « lecture seule » reste sans fond.
- **R88.** Les **postes du bureau** s'affichent en **liste** : une ligne par poste, avec ses titulaires en résumé et la mention « Peut valider » ou « Ne valide pas » toujours visible. La ligne se déroule pour voir les membres, leurs dates et les anciens titulaires. Affecter, terminer et modifier s'ouvrent dans le panneau latéral.
- **R89.** La **valeur assurable du mois en cours** est rappelée sur une petite ligne grise, sous le titre, dans Événements assurables, Saisie du mois, Retraits d'excédent et Demandes d'aide : la valeur, puis le plafond et ce que les aides en cours retirent. Elle mène au Plafond d'assurance. Sans plafond défini, seul le conseil (R74) s'affiche.

## 20. Transport des accompagnants, pénalités et absents (décidée le 2026-12-29)

- **R90.** Deux **types d'événement**. L'**aide au bénéficiaire** (décès, aide au parent…) verse un montant, auquel s'ajoute le **transport des accompagnants**. Le total est remboursé par **tous** les membres actifs : part = (aide + transport) ÷ membres actifs, arrondie au franc supérieur. Exemple : 600 000 + 15 000 = 615 000 F. La **part fixe** (naissance, mariage, anniversaire…) reste inchangée : ni transport, ni pénalité.
- **R91.** Le transport et la **pénalité par absent** se fixent à **trois niveaux** ; le plus précis l'emporte : la demande d'aide, puis l'événement, puis l'association. Un champ vide reprend le niveau au-dessus ; 0 veut dire « aucun ». Les montants de l'association se définissent avec le plafond, à partir d'un mois (en cours ou futur). Ceux d'un événement changent par demande de modification (R35). C'est le mois de l'événement qui compte. À l'encaissement, les montants sont figés.
- **R92.** Pour une aide encaissée, un valideur autre que le bénéficiaire **confirme les absents à partir de la veille** de l'événement (le vendredi pour un samedi). La pénalité sort du compte assurance de chaque absent et reste à **l'association** : ni l'aide versée, ni la part des autres, ni la valeur assurable ne changent. La liste peut être refaite : une pénalité en trop est annulée par une ligne inverse, rien n'est effacé. Le bénéficiaire n'est jamais dans la liste. Le total des pénalités figure dans les rapports.
- **R93.** Un membre peut être marqué **diaspora** (non par défaut), à l'enregistrement ou sur sa fiche. Il est alors **proposé absent** ; on le décoche s'il était présent. Rien n'est retiré tant que la liste n'est pas confirmée.
- **R94.** Les **événements usuels existent d'office**, avec un délai de trois mois : Naissance (5 000 F), Anniversaire (10 000 F) et Mariage (25 000 F) en part fixe par membre, et Aide au Parent (600 000 F) en aide au bénéficiaire, avec le transport et la pénalité de l'association. Ils sont créés au démarrage seulement si l'association n'a aucun événement ; ils se modifient ensuite comme les autres (R35).

## 21. Fiche de saisie et fonds de caisse à part (décidée le 2026-12-30)

Retours du testeur, puis proposition acceptée.

- **R95.** Sur la saisie, on voit pour chaque membre **ce qui manque ou l'excédent**. L'excédent est la même notion que pour les retraits (R31) : ce qui dépasse le plafond. On voit aussi le **cumul** de son fonds de caisse : tout ce qu'il a versé, moins les transferts vers son assurance. Les membres s'affichent « **Nom Prénom** » et se rangent par nom de famille, partout ; les membres déjà enregistrés suivent sans reprise. L'import de l'historique accepte les deux ordres.
- **R96.** La **fiche de saisie** est un module à part, commun à tous les autres. Elle réunit, pour chaque membre et chaque mois, ce qu'il verse à chaque module : aujourd'hui l'assurance et le fonds de caisse. Chaque module y tient dans **une seule colonne** : le montant saisi ce mois d'abord, puis, dessous, le solde et la situation, ou le cumul. Chaque nouveau module (tontine, banque…) y ajoutera sa rubrique. Les règles des périodes (R56 à R61) ne changent pas.
- **R97.** Le **fonds de caisse** est un module à part : vue d'ensemble, historique mensuel avec cumul, réglages. Il n'apparaît plus dans le tableau de bord ni dans l'historique de l'assurance. Le transfert pour force majeure reste sur la fiche du membre. Les anciennes adresses mènent aux nouvelles.

**Plus tard, pas construit** : fiche remplie par le membre lui-même sur mobile ; fiche remplie à la main puis scannée.

## 22. Fiches à consulter et à imprimer (décidée le 2026-12-30)

- **R98.** Chaque module a sa fiche, **toujours nommée en entier** (« Fiche d'assurance », « Fiche du fonds de caisse »), qui remplace son historique : tous les membres, **au mois** (versé, prélevé, solde, situation) ou **à l'année** (janvier à décembre, un seul chiffre par case). Un clic sur un mois ouvre son détail. Le journal de l'assurance reste la troisième vue. La **fiche générale** d'un membre réunit tous les modules, au mois avec le détail des opérations, ou à l'année avec **deux colonnes au plus par module** : pour l'assurance, une seule, versé, prélevé, solde et situation **l'un sous l'autre** ; pour le fonds une seule aussi, versé, transféré et cumul l'un sous l'autre. La saisie s'appelle « Fiche de saisie générale ».
- **R99.** La **situation** d'un mois se calcule avec la valeur assurable et le plafond **de ce mois-là** : excédent (au-dessus du plafond, bleu), à jour (vert), manque (orange), solde négatif (rouge, avec ce qui manque). Sans plafond ce mois-là, pas de situation, sauf solde négatif. La couleur n'est jamais seule : mention au mois, signe et légende à l'année. Le fonds de caisse n'a pas de situation : versé, transféré, cumul.
- **R100.** Toute fiche **s'imprime** en A4 (ou s'enregistre en PDF depuis la fenêtre d'impression), sans les menus, avec l'association, la période et la date : portrait, sauf les fiches annuelles d'un module (paysage). Les fiches de tous les membres s'impriment d'un coup, une page par membre.
- **R101.** L'association peut choisir, dans la configuration, de **raccourcir les grands montants** : non par défaut. À partir de 1 000 F : 1 000 F s'affiche « 1k F », 12 345 F « 12,345k F », 1 500 000 F « 1,5M F » ; sous 1 000 F rien ne change. Jamais d'arrondi. Le réglage se change à tout moment et s'applique aussitôt. Cela vaut partout, impressions comprises ; la saisie et les montants enregistrés ne changent pas.
- **R102.** Avant de créer un événement, d'en demander la modification ou de demander une aide, un bandeau **rouge** dit combien **chacun des membres actifs à ce jour** paiera (« au moins » s'il y a une pénalité), et combien paiera **chaque absent** : sa part plus la pénalité. C'est une estimation : la part définitive se calcule à l'encaissement, avec les membres actifs à ce moment (R90).
