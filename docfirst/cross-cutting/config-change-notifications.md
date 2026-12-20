# Changement de configuration — événements et notification

## Principe

Les paramètres d’association (`AssociationConfiguration` et sous-blocs) ne sont pas uniquement administratifs : certains changements **impactent** ce que vivent les membres (nouveau taux prêt, nouvelle rémunération épargne, règles de financement, etc.). Le backend **doit** :

1. Appliquer la **nouvelle politique** aux **opérations futures** (approbation prêt, prochaine distribution, prochain financement).
2. **Ne pas modifier rétroactivement** les contrats figés (`Loan` déjà approuvé, sauf use case dédié).
3. Après une mise à jour réussie, si un champ « impact membre » change → **émettre un événement sortant** (`OutboundEventSpi` / file Mongo) pour le **service notification externe**.

Pas d’appel WhatsApp, SMS ou push depuis le domaine tontine.

## Pattern technique

- Aligné sur `association-publish` : `OutboundEventSpi.enqueue(...)`.
- Échec enqueue **n’annule pas** la transaction de persistance config.
- Worker ou service notification consomme et cible les audiences.

## Specs concernées (v1)

| Spec | Événement type | Déclencheur |
|------|----------------|-------------|
| `banking-config` | `BankingPolicyUpdatedEvent` | Patch `BankingConfiguration` |
| `association-configuration` | Déléguer banque à la règle ci-dessus ; autres sous-blocs : événements dédiés à formaliser (assurance, tontine policy réduite, etc.) |

## Audiences (extensibles)

- `ALL_MEMBERS`
- `ACTIVE_BORROWERS` (prêt non soldé)
- `BUREAU` (groupe ou rôle à figer en KSL)
- `GROUP:<id>` (groupes association)

Ajustements produit ultérieurs sans casser le contrat : liste `changes[]` versionnée.

## Hors périmètre

- Contenu rédactionnel des messages (templates notification-service).
- Recalcul automatique des prêts en cours lors d’un changement de taux (interdit par défaut).
