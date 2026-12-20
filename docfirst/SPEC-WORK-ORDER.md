# Ordre de renforcement des specs — iyadris-tontine

Pipeline par spec : **`intention.md`** → **`feature.yadra.md`** → `yadra formalize` → `yadra validate --layout --semantic` → `yadra seal`.

Inventaire : [`RETRO-INVENTORY.md`](RETRO-INVENTORY.md). **Avancement prompts :** [`PROMPT-PROGRESS.md`](PROMPT-PROGRESS.md). Conventions : [`../prompts/REWRITE-PRINCIPLES.md`](../prompts/REWRITE-PRINCIPLES.md), stack [`../prompts/platform-root/intention.md`](../prompts/platform-root/intention.md).

---

## Phase 0 — Racine (une fois, avant les modules)

| # | Dossier prompt | Livrable KSL |
|---|----------------|--------------|
| 0.1 | `prompts/platform-root/` | `ksl/root.project.ksl` |
| 0.2 | `prompts/tontine-service/` | `ksl/services/tontine-service/tontine-service.project.ksl` |

Puis : un `module/feature.yadra.md` + `*.module.ksl` par domaine (**7 modules**), **sans** use cases (convention [`../prompts/ksl-levels-convention.md`](../prompts/ksl-levels-convention.md)).

---

## Phase 1 — Module `association` (12 specs)

Tenant, membres, groupes, postes, **vie de réunion** (tours de réception, présences, annonces).

| # | Spec | Chemin prompt |
|---|------|----------------|
| 0.m | *(module KSL)* | `prompts/tontine-service/modules/association/module/` |
| 1 | `association-crud` | `prompts/tontine-service/modules/association/specs/association-crud/` |
| 2 | `member-crud` | `.../association/specs/member-crud/` |
| 3 | `group-management` | `.../association/specs/group-management/` |
| 4 | `poste-management` | `.../association/specs/poste-management/` |
| 5 | `member-poste-assignment` | `.../association/specs/member-poste-assignment/` |
| 5b | `member-photo-import` | `.../association/specs/member-photo-import/` |
| 5c | `member-reconciliation` | `.../association/specs/member-reconciliation/` |
| 5d | `association-publish` | `.../association/specs/association-publish/` |
| 11 | `reception-round` | `.../association/specs/reception-round/` |
| 12 | `meeting-attendance` | `.../association/specs/meeting-attendance/` |
| 13 | `attendance-sheet` | `.../association/specs/attendance-sheet/` |
| 14 | `announcement-feed` | `.../association/specs/announcement-feed/` |
| 6 | `association-configuration` | `prompts/tontine-service/modules/configuration/specs/association-configuration/` *(module `configuration`)* |

---

## Phase 2 — Tontine rotative (4 specs)

**Module** `tontine` : `intention.md` avec prose obligatoire (`CODE-RETRO-METHOD.md`).

| # | Module | Spec | Chemin prompt |
|---|--------|------|----------------|
| 0.m | *(module KSL)* | — | `prompts/tontine-service/modules/tontine/module/` |
| 7 | `tontine` | `tontine-session` | `prompts/tontine-service/modules/tontine/specs/tontine-session/` |
| 8 | `tontine` | `tontine-membership` | `prompts/tontine-service/modules/tontine/specs/tontine-membership/` |
| 9 | `tontine` | `tontine-contribution` | `prompts/tontine-service/modules/tontine/specs/tontine-contribution/` |
| 10 | `tontine` | `tontine-distribution` | `prompts/tontine-service/modules/tontine/specs/tontine-distribution/` |

---

## Phase 3 — Banque (11 specs)

| # | Module | Spec | Note |
|---|--------|------|------|
| 15 | `banking` | `banking-config` | |
| 16 | `banking` | `treasury` | |
| 17 | `banking` | `savings` | |
| 18 | `banking` | `loan-eligibility` | Lire règles dans les services legacy |
| 19 | `banking` | `loan` | **Lourd** — arbitrage `description-fonctionnelle-formalisee.md` §6 vs legacy |
| 20 | `banking` | `bank-payment` | Port notification **service externe** |
| 21 | `banking` | `loan-funding-report` | |
| 22 | `banking` | `savings-interest-distribution` | |
| 23 | `banking` | `loan-interest-distribution` | |
| 24 | `banking` | `member-banking-summary` | |
| 25 | `banking` | `cassation` | Legacy incomplet — cible produit |

Chemins : `prompts/tontine-service/modules/banking/specs/<slug>/`

---

## Phase 4 — Assurance (5 specs)

| # | Module | Spec |
|---|--------|------|
| 26 | `insurance` | `insurance-config` |
| 27 | `insurance` | `insurance-profile` |
| 28 | `insurance` | `insurance-event` |
| 29 | `insurance` | `insurance-event-subscription` |
| 30 | `insurance` | `insurance-report` |

Chemins : `prompts/tontine-service/modules/insurance/specs/<slug>/`

---

## Phase 5 — Événements généraux (1 spec)

| # | Module | Spec |
|---|--------|------|
| 31 | `general-events` | `general-event` |

Chemin : `prompts/tontine-service/modules/general-events/specs/general-event/`

---

## Récap — ordre des modules

1. `association` (12 specs + module KSL : tenant, membres, réunions, annonces)
2. `configuration`
3. `tontine`
4. `banking`
5. `insurance`
6. `general-events`

**Total : 34 specs métier** (+ phase 0). Anciens dossiers `round`, `attendance`, `attendance-sheet`, `announcements` absorbés dans `association`.

---

## Hors liste (pas de spec Yadra dédiée)

| Sujet | Règle |
|-------|--------|
| **Notifications** | Service externe ; port dans les specs qui envoient (`bank-payment`, `insurance-event-subscription`, `attendance-sheet`, …) |
| **Paiements MoMo** | **iyadris-payments** via SPI |
| **Inference (import photo, …)** | **iyadris-inference** HTTP ; contrat `contracts/inference/` + [`integrations/inference-http.md`](integrations/inference-http.md) ; stub jusqu’au service |
| **Filtre générique / `AssociationContextHolder`** | Transverse — trancher au formalize root ou dans `association-crud` / `member-crud` |

---

## Checklist « prêt au formalize » (par spec)

- [ ] `intention.md` dense (legacy + dettes + écart produit si besoin)
- [ ] `feature.yadra.md` : strategies + indication `outputs` (execute + gate pour API)
- [ ] Mentions ports **notification** / **payments** / **inference** si applicable
- [ ] Specs avec validation : codes **`MessageKey`** + strategy **I18n** (voir `cross-cutting/i18n.md`)
- [ ] `yadra formalize` → `validate` → `seal`

---

## Priorité de renforcement (intentions encore légères)

Après le socle (1 → 6), viser en priorité : **`loan`**, **`association-configuration`**, **`tontine-contribution`** (produit), **`reception-round`**, **`cassation`**.

Modèle de densité : `association/specs/member-crud/intention.md`, `association/module/intention.md`, `tontine/specs/tontine-contribution/intention.md`.
