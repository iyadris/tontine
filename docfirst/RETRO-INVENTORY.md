# Rétro-ingénierie — `tontine-app` → prompts Yadra

Source code : `IdeaProjects/tontine/tontine-app/src/main/java/com/iyadriss/tontine/`.

Chaque ligne = une capability à formaliser en `*.spec.ksl`. Dossier prompt : `prompts/tontine-service/modules/<module>/specs/<slug>/`.

## Dettes hexagonales à corriger à la réécriture

| Dette | Exemple legacy |
|-------|----------------|
| Port `*Api` qui importe des DTO REST | `MemberApi` → `MemberDto` |
| Port qui importe entité domaine | `RoundApi.createRound(Round)` |
| Service sans port | `GroupService`, `PosteService` |
| Config REST renvoie entité config | `BankingRestController.getBankingConfig()` |
| i18n dans le domaine | `I18nMessageService`, `ValidationUtils` + `FieldError` Spring → [`cross-cutting/i18n.md`](cross-cutting/i18n.md) |

Voir [`../prompts/REWRITE-PRINCIPLES.md`](../prompts/REWRITE-PRINCIPLES.md).

## Modules et specs

### `association` (tenant + membres — module unique)

| Spec | Port / code | Entités |
|------|-------------|---------|
| `association-crud` | `AssociationApi`, `AssociationRestController` | `Association`, `subdomain` |
| `member-crud` | `MemberApi`, `MemberRestController` | `Member`, `MemberStatus` |
| `group-management` | `GroupService`, `GroupRestController` | `Group` |
| `poste-management` | `PosteService`, `PosteRestController` | `Poste`, `PosteHistory` |
| `member-poste-assignment` | `MemberPosteAssignmentService`, `MemberAssignmentRestController` | assignations |
| `member-photo-import` | **nouveau** — `iyadris-inference` HTTP, `contracts/inference/tontine.member-import.v1.json`, multi-media | import roster |
| `member-reconciliation` | **nouveau** — job quotidien | mobileMoney 1/2, WhatsApp, nom/prénom |
| `association-publish` | **nouveau** — checklist + file Mongo | publication → notification externe |
| `reception-round` | `RoundApi`, `RoundRestController` | `Round`, `MemberRound`, `RoundStatus` — **réception sociale**, dates selon fréquence session |
| `meeting-attendance` | `AttendanceApi`, `AttendanceRestController` | `Attendance`, `MeetingSession`, `AttendanceSummary` — fiche membre : présence / en ligne / amendes |
| `attendance-sheet` | `AttendanceSheetApi`, `AttendanceSheetRestController` | `AttendanceSheet`, `AttendanceEntry` — lié `roundId` |
| `announcement-feed` | `AnnouncementApi`, `AnnouncementRestController` | `Announcement`, `UserAnnouncement` — producteurs round / feuille |

Contexte multi-association : `AssociationContextFilter`, `AssociationContextHolder`, `SubdomainMapper` — voir `prompts/.../association/module/intention.md`. Architecture : [`docs/association-module-architecture-flow.html`](../docs/association-module-architecture-flow.html).

### `configuration`

| Spec | Port / code | Entités |
|------|-------------|---------|
| `association-configuration` | `ConfigurationApi`, `ConfigurationRestController` | `AssociationConfiguration` (+ sous-configs ; **embed tontine réduit** → politique njangi, détail sur `TontineSession` — cf. `tontine-njangi-rules.md`) |

### `tontine`

| Spec | Port / code | Entités |
|------|-------------|---------|
| `tontine-session` | `TontineSessionApi`, `TontineRestController` | `TontineSession`, `TontineSessionStatus` |
| `tontine-membership` | `TontineMembershipApi` | `TontineMembership`, `MembershipStatus`, `RegistrationType` |
| `tontine-contribution` | `TontineContributionApi` | `TontineContribution`, `ContributionPayment`, `ContributionStatus`, `ContributionType` |
| `tontine-distribution` | `TontineDistributionApi` | `TontineDistribution`, `DistributionAllocation`, `DistributionStatus` |

### `banking`

| Spec | Port / code | Entités |
|------|-------------|---------|
| `banking-config` | `BankingConfigApi` | `BankingConfiguration` |
| `treasury` | `TreasuryApi` | `AssociationTreasury`, `TreasuryMovement`, `TreasuryMovementType` |
| `savings` | `SavingsApi` | `SavingsProfile`, `SavingsMovement` |
| `loan` | `LoanApi` | `Loan`, `LoanStatus`, `LoanFundingSource` |
| `bank-payment` | `BankPaymentApi` | `BankPayment`, `PaymentStatus`, `PaymentMethod` |
| `loan-eligibility` | `LoanEligibilityApi` | règles admissibilité |
| `savings-interest-distribution` | `SavingsInterestDistributionApi` | répartition intérêts épargne |
| `loan-interest-distribution` | `LoanInterestDistributionApi` | répartition intérêts prêts |
| `member-banking-summary` | `MemberBankingSummaryApi` | synthèse membre |
| `loan-funding-report` | `LoanFundingSourceReportApi` | rapport sources |
| `cassation` | validators + SPI (service incomplet) | `CassationSession`, `CassationWithdrawal` |

### `insurance`

| Spec | Port / code | Entités |
|------|-------------|---------|
| `insurance-config` | `InsuranceConfigApi` | `AssociationInsuranceConfig` |
| `insurance-profile` | `InsuranceProfileApi` | `InsuranceProfile`, `InsuranceProfileMovement` |
| `insurance-event` | `InsuranceEventApi` | `InsuranceEvent`, `InsuranceEventType` |
| `insurance-event-subscription` | `InsuranceEventSubscriptionApi` | `InsuranceEventSubscription`, `SubscriptionStatus` |
| `insurance-report` | `InsuranceReportApi`, `InsuranceReportRestController` | rapports mensuels |

### `general-events`

| Spec | Port / code | Entités |
|------|-------------|---------|
| `general-event` | `GeneralEventApi`, `GeneralRestController` | `GeneralEvent`, `GeneralEventContribution`, types DRINK / ANNIVERSARY / BABYBORN |

## Hors `domain/api` mais présent

| Module | Code | Réécriture |
|--------|------|------------|
| Notifications | `TontineNotificationSpi`, `notification-lib` (legacy) | **Service externe** ; port sortant uniquement dans `app/` — pas de spec Yadra dédiée dans les 31 capabilities |
| Filtre générique | `common-lib` / `GenericFilterService` |
| Contexte association | `AssociationContextHolder` |

## Vision produit

`docfirst/product/tontine.md` — arbitrage humain après specs code. Pas de branche prompts marketing séparée.
