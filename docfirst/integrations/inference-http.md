# Intégration — `iyadris-inference` (HTTP)

Service **externe**, développé hors repo **iyadris-tontine**. Tontine ne partage **aucune** base avec inference.

Référence produit : spec `member-photo-import`, contrat sortie versionné [`../../contracts/inference/tontine.member-import.v1.json`](../../contracts/inference/tontine.member-import.v1.json).

## Règles

| Règle | Détail |
|-------|--------|
| Pas de LLM dans `app/` | Pas de clé modèle, pas de prompt dans le domaine |
| Contrat sortie | Fichier git `contracts/inference/*.json` → envoyé **inline** à chaque appel |
| Médias | **1 à N** entrées dans `input.media[]` (URL objet, pas de BD partagée) |
| Métier | Skip import si ni nom ni prénom = **tontine uniquement** |

## Endpoint (cible inference)

```http
POST /v1/inferences
Authorization: Bearer <service-jwt>
Content-Type: application/json
X-Correlation-Id: <uuid>
X-Caller-Service: tontine-service
```

### Corps — import roster (multi-documents)

```json
{
  "capability": "interpret.member-roster",
  "version": "1",
  "input": {
    "locale": "fr-CM",
    "hints": {
      "layout": "handwritten_list"
    },
    "media": [
      {
        "ref": "page-1",
        "kind": "image",
        "contentType": "image/jpeg",
        "url": "https://storage.example/assoc/7f3a/imports/42-page-1.jpg"
      },
      {
        "ref": "page-2",
        "kind": "image",
        "contentType": "image/jpeg",
        "url": "https://storage.example/assoc/7f3a/imports/42-page-2.jpg"
      }
    ]
  },
  "outputRequest": {
    "profileId": "tontine.member-import.v1",
    "profileInline": { }
  },
  "context": {
    "tenantId": "association-7f3a",
    "subjectId": "import-session-42",
    "tags": {
      "associationId": "7f3a",
      "feature": "member-photo-import"
    }
  },
  "options": {
    "timeoutMs": 120000,
    "idempotencyKey": "import-session-42"
  }
}
```

`outputRequest.profileInline` : contenu **intégral** du fichier `contracts/inference/tontine.member-import.v1.json` (l’adapter le charge au runtime).

### Réponse (succès, mode `multiMedia.mode: merge`)

```json
{
  "inferenceId": "inf_…",
  "capability": "interpret.member-roster",
  "version": "1",
  "status": "SUCCEEDED",
  "output": {
    "rows": [
      {
        "firstName": "Marie",
        "lastName": "Ngo",
        "phoneNumbers": ["677123456"]
      }
    ]
  },
  "warnings": [
    {
      "code": "LOW_CONFIDENCE",
      "scope": "media",
      "mediaRef": "page-2",
      "rowIndex": 0
    }
  ],
  "usage": {
    "profileId": "tontine.member-import.v1",
    "mediaCount": 2,
    "latencyMs": 5200
  }
}
```

## Côté tontine (T2)

| Élément | Chemin / rôle |
|---------|----------------|
| SPI | `domain/spi/RosterInterpretationSpi.kt` |
| Adapter | `infrastructure/secondary/inference/IyadrisInferenceHttpAdapter.kt` |
| Config | `iyadris.inference.base-url`, profil par défaut = `tontine.member-import.v1` |
| Tests | Mock HTTP (WireMock) + réponses alignées sur ce doc ; **stub SPI** si inference indisponible |

## Avant disponibilité inference

- Implémenter adapter contre ce contrat.
- Tests d’intégration avec mock.
- Pas de dépendance au repo **iyadris-inference** dans le build tontine.

OpenAPI définitif du service inference : à publier dans **iyadris-inference** plus tard ; ce document reste la **référence consommateur** tontine v1.
