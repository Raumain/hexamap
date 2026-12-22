---
status: pending
---

# Instruction: Notices tierces et image de production

## Architecture projection

> Tree of the final files. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── ✅ THIRD_PARTY_LICENSES.md
├── ✏️ Dockerfile
├── ✅ packages/spec/src/licences-tierces.spec.ts
├── ✏️ aidd_docs/memory/deployment.md
└── ✏️ aidd_docs/tasks/2026_12/2026_12_22_licences-tierces/phase-1.md
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Ouvrir le worktree sur la branche `audit/issue-216-documenter-licences-tierces`. | L'arbre est propre et la base `audit/wave-4` est présente. | cli |
| Happy path | Lire `THIRD_PARTY_LICENSES.md` et `Dockerfile`. | Les mentions LGPL-3.0-or-later, MPL-2.0 et CC-BY-4.0, la liaison dynamique de libvips et le `COPY` du stade `prod` sont présents. | cli |
| Edge case | Lancer la spec ciblée `bun test packages/spec/src/licences-tierces.spec.ts` dans le conteneur `dev`. | La spec passe sans base PostgreSQL. | cli |
| Teardown | Lancer `bun run lint` et `bun run typecheck` dans le conteneur `dev`, puis vérifier `git status --short`. | Lint et typecheck passent ; l'arbre est propre après commit. | cli |

## Tasks to do

### `1)` Rédiger le fichier de licences et notices

> `THIRD_PARTY_LICENSES.md` documente les licences contraintes et leurs obligations.

1. Créer `THIRD_PARTY_LICENSES.md` à la racine avec les notices LGPL-3.0-or-later (`@img/sharp-libvips-linux-x64@1.3.5`, libvips 8.18.8 et bibliothèques LGPL embarquées listées dans le README amont), MPL-2.0 (`web-push@4.0.0` en production ; `lightningcss@1.33.0` côté build/développement ; `ico-endec@0.1.6` et `postcss-values-parser@6.0.2` côté outillage de développement) et CC-BY-4.0 (`caniuse-lite@1.0.30001832`, dev).
2. Documenter la liaison dynamique conservée : `libvips-cpp.so.8.18.8` reste chargé depuis `/app/node_modules/@img/sharp-libvips-linux-x64/lib`, aucune liaison statique, remplacement de la bibliothèque possible dans l'image ou reconstruction avec une version modifiée ; indiquer les sources amont et les versions.
3. Annexer les textes complets GPL-3.0, LGPL-3.0, MPL-2.0 et CC-BY-4.0 (sources officielles ou fichiers `LICENSE` des paquets).

### `2)` Embarquer les notices dans l'image de production

> Le stade `prod` contient `/app/THIRD_PARTY_LICENSES.md`.

1. Dans le stade `prod` du `Dockerfile`, ajouter `COPY --chown=bun:bun THIRD_PARTY_LICENSES.md ./THIRD_PARTY_LICENSES.md` à côté des autres copies.
2. Conserver inchangée la copie de `/app/prod-node-modules` qui embarque les binaires `@img` de sharp et libvips.

### `3)` Ajouter une spec de non-régression

> La spec échoue si le fichier, une mention obligatoire ou le `COPY` prod disparaît.

1. Créer `packages/spec/src/licences-tierces.spec.ts` avec `bun:test`, en français, lisant `THIRD_PARTY_LICENSES.md` et `Dockerfile` via `path.resolve(import.meta.dir, '..', '..', '..')`.
2. Vérifier la présence des paquets et licences ciblés, la mention de liaison dynamique de libvips et la présence du `COPY` du fichier dans le stade `prod`.

### `4)` Mettre à jour la mémoire de déploiement

> Les agents savent que l'image prod embarque les notices.

1. Ajouter dans `aidd_docs/memory/deployment.md` une mention de `/app/THIRD_PARTY_LICENSES.md` et de son rôle de notices tierces.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `THIRD_PARTY_LICENSES.md` liste `@img/sharp-libvips-linux-x64` (LGPL-3.0-or-later), `web-push` (MPL-2.0) et `caniuse-lite` (CC-BY-4.0), explique la liaison dynamique de libvips et contient les textes de licence. |
| 2 | Le stade `prod` du `Dockerfile` copie `THIRD_PARTY_LICENSES.md` dans `/app` et la copie des binaires `@img` reste présente. |
| 3 | `bun test packages/spec/src/licences-tierces.spec.ts` passe dans le conteneur `dev` et échoue si une mention obligatoire ou le `COPY` manque. |
| 3 | `bun run lint` et `bun run typecheck` passent dans le conteneur `dev`. |
| 4 | `aidd_docs/memory/deployment.md` mentionne le fichier de notices embarqué. |
