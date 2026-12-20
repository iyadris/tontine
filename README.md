# iyadris-tontine

Réécriture de l’application tontine par **Yadra** (T1 → KSL scellé → T2 → code).

| Dossier | Rôle |
|---------|------|
| [`docfirst/`](docfirst/) | Sources doc-first (produit + legacy) |
| [`prompts/`](prompts/) | Dossiers `feature.yadra.md` → `yadra formalize` → `ksl/` |
| `ksl/` | Livrables KSL (après formalize) |
| `root/` ou `app/` | `PROJECT_HOME` — code T2 (à créer) |

Remote : [github.com/iyadris/tontine](https://github.com/iyadris/tontine)

**Legacy (référence doc-first, ne pas cible T2)** : `IdeaProjects/tontine/tontine-app` — specs tirées du **code** (`docfirst/CODE-RETRO-METHOD.md`).  
`description-fonctionnelle-formalisee.md` = contrôle croisé seulement.

Stack cible (prompts) : **Maven**, **Kotlin strict**, **Spring Boot 4.2.x**, **MongoDB** — voir [`prompts/platform-root/`](prompts/platform-root/).

```bash
yadra project add iyadris-tontine \
  --ksl-project-home "$PWD" \
  --project-home "$PWD/app"
yadra project use iyadris-tontine
eval "$(yadra project export)"
```
