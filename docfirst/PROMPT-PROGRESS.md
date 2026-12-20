# Avancement prompts — iyadris-tontine

Dernière mise à jour : reprise après consolidation module **association** (12 specs) et relecture française des intentions.

## Fait

| Élément | Statut |
|---------|--------|
| 34 specs : `intention.md` + `feature.yadra.md` + `root.md` | OK |
| 7× `modules/<domain>/module/` (`intention`, `feature.yadra`, `root`) | OK (configuration, banking, insurance, general-events **ajoutés** ici) |
| Chemins `root.md` association (anciens `members/`, `round/`, etc.) | Corrigés |
| `tontine-service/feature.yadra.md` | 7 modules, plus d’anciens `round` / `attendance` |
| Regroupement réunion → `association` | OK (`RETRO-INVENTORY`, `SPEC-WORK-ORDER`) |
| Style `intention.md` | `CODE-RETRO-METHOD.md` § Style rédactionnel |

## Pas encore fait

| Élément | Prochaine action |
|---------|------------------|
| Phase 0 KSL | `yadra formalize` `platform-root/`, `tontine-service/` → `ksl/*.project.ksl` |
| Modules KSL | `formalize` chaque `modules/*/module/` |
| Specs association (ordre) | Voir ci-dessous — renforcer `feature.yadra` puis formalize |
| `docs/association-module-architecture-flow.html` | Ajouter flux round → feuille → annonce (optionnel) |
| Stratégie **I18n** sur toutes les specs avec validation | Propager depuis `member-crud` |

## Ordre de travail recommandé (association)

Aligné sur [`association/module/intention.md`](../prompts/tontine-service/modules/association/module/intention.md) § Formalize :

1. `association/module/`
2. `association-crud` → `group-management` → `member-crud`
3. `member-photo-import` → `member-reconciliation` → `association-publish`
4. `poste-management` → `member-poste-assignment`
5. `reception-round` → `meeting-attendance` → `attendance-sheet` → `announcement-feed`
6. `configuration/module/` → `association-configuration`
7. Module `tontine` (déjà documenté produit njangi) puis specs 7–10

## Densité cible `feature.yadra.md`

Pour chaque spec avant formalize : port cible T2, strategies, ports externes (payments / inference / notification) si applicable, renvoi dettes `RETRO-INVENTORY.md`.

Modèles : `association-crud/feature.yadra.md`, `member-crud/feature.yadra.md`.
