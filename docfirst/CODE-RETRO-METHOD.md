# Méthode rétro — code avant doc

Pour chaque `prompts/.../specs/<slug>/` :

1. **Lire** `*Api` (contrat actuel — noter dettes : DTO dans port, entité exposée).
2. **Lire** `*Service` / workflow (enchaînements, `AssociationContextHolder`, transactions reactives).
3. **Lire** `*Validator`, exceptions domaine.
4. **Lire** `*RestController` (routes, validation Jakarta, filtre générique).
5. **Lire** modèle + `*RepositorySpi` + impl Mongo (index composés `associationId`).
6. **Comparer** avec `description-fonctionnelle-formalisee.md` : si la doc dit X et le code Y, **la spec KSL décrit Y** + note d’écart dans `intention.md`.
7. **Comparer** avec `tontine.md` : si tu veux un jour simplifier, c’est **ta** décision documentée — pas un dossier prompt parallèle.

Le `feature.yadra.md` résume le périmètre ; le **détail use case** vient du code, alimenté par `yadra formalize` à partir d’un `intention.md` assez riche.

## Structure obligatoire de `intention.md`

Chaque `intention.md` doit commencer par une section **`## Description`** : **2 à 6 paragraphes** en français, texte littéral (pas seulement des listes à puces). Y expliquer **pourquoi** la capability existe, **qui** l’utilise, **ce qu’elle fait** et **ce qu’elle exclut**. Sans ce texte, le KSL généré manque de sens produit.

Ensuite : périmètre, legacy (table fichiers), cible packages T2, arbitrages, dettes — selon le module.

## Style rédactionnel (`intention.md`)

- **Français soutenu** : phrases complètes, registre professionnel ; éviter le style télégraphique et les anglicismes superflus en prose (préférer par exemple *diffusée* à *dispatchée*, *saisie groupée* à *bulk*, *espace personnel* à *self-service*).
- En prose : *capacité métier* plutôt que *capability* ; conserver les slugs techniques (`reception-round`, identifiants de code) tels quels.
- **Relecture systématique** : orthographe, accords, homophones (*présence* / *présent*), cohérence des termes métier (*tour de réception* ≠ distribution du pot).
- Apostrophe typographique et élisions : l’association, d’annonce, n’est pas, etc.
