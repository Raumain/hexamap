---
status: done
---

# Instruction: Vitrine : retrait de la section Médailles

## Architecture projection

```txt
.
├── apps/web/src/routes/players.$playerId.tsx      ✏️ modify  (supprime MedalsSheet + mention SEO)
├── apps/web/src/content/player-profile.ts         ✏️ modify  (retire les libellés Médailles)
├── apps/web/src/content/account.ts                ✏️ modify  (description de vitrine sans médailles)
├── packages/e2e/tests/vitrine.spec.ts             ✏️ modify  (absence Médailles, badges conservés)
├── DESIGN_SYSTEM.md                               ✏️ modify  (§8 vitrine sans Médailles)
├── .docs/01-architecture.md                       ✏️ modify  (§4.5 vitrine)
├── .docs/03-active-task.md                        ✏️ modify  (statut)
├── .docs/08-journal.md                            ✏️ modify  (entrée de session)
└── .docs/INDEX.md                                 ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Joueur public ayant des `achievements` techniques (ex. `FIRST_SCRATCH`) et des badges de concours ; ouvrir `/players/:id` | La page n'affiche plus de section « Médailles » ni de clé technique brute ; la section « Badges de concours » reste affichée avec ses libellés | browser |
| Happy path | Vérifier l'ordre restant de la vitrine | En-tête, cartes épinglées, bio, compteurs, meilleur tableau, badges de concours et contrôle ami restent dans le nouvel ordre ; `ol > li` du meilleur tableau reste à 4 | browser |
| Edge case | Joueur sans médaille/badge ; vitrine privée | Aucun titre « Médailles » vide n'apparaît ; la vitrine privée reste 404 sans fuite | browser |
| Teardown | Supprimer les badges/achievements de fixture | Base et vitrine de test rendues à l'état initial | system |

## Tasks to do

### `1)` Retirer l'affichage des médailles

> Faire disparaître la liste de clés techniques de la vitrine.

1. Dans `apps/web/src/routes/players.$playerId.tsx`, supprimer le rendu et le composant `MedalsSheet` ; retirer son usage dans la page sans toucher à `BadgesSheet` ni au contrôle ami, et retirer « médailles » de la description SEO `publicHead` de la vitrine.
2. Dans `apps/web/src/content/player-profile.ts`, supprimer `medalsTitle` et `medalsEmpty` devenus inutiles et vérifier qu'aucun autre fichier ne les importe ; dans `apps/web/src/content/account.ts`, retirer « vos médailles » de la description de la vitrine affichée sur `/compte`.
3. Ne modifier ni `playerSchema` ni les services API : les champs `achievements`/`badges`, l'export de compte et l'endpoint `/api/v1/achievements` restent compatibles ; mettre à jour uniquement les tests d'affichage.

### `2)` Tester l'absence des médailles et la non-régression

> Vérifier que les badges légitimes restent visibles et que la vitrine ne fuit rien.

1. Étendre `packages/e2e/tests/vitrine.spec.ts` : vérifier l'absence du titre « Médailles » et des clés techniques brutes, la présence de « Badges de concours » lorsqu'il y en a, et le maintien du comptage `ol > li` = 4 / budget des planches.
2. Rejouer `packages/e2e/tests/vitrine.spec.ts`, `albums.spec.ts`, `account.spec.ts`, `mobile.spec.ts`, `design-system.spec.ts`, les specs ciblées (`profile`, `achievements`, `account`), ainsi que lint/typecheck/docs:check dans Docker.
3. Vérifier qu'aucun import ou libellé orphelin ne subsiste (knip/lint) et que le parcours vitrine à 390/320 px reste sans débordement.

### `3)` Documenter la phase

> Mettre à jour la description de la vitrine et le journal.

1. Mettre à jour `DESIGN_SYSTEM.md` §8, `.docs/01-architecture.md` §4.5, `.docs/03-active-task.md` et `.docs/08-journal.md`.
2. Régénérer `.docs/INDEX.md` via `bun run docs:index` et vérifier `docs:check` et le budget de contexte.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | La section Médailles, ses libellés et les mentions « médailles » de la vitrine et de `/compte` ont disparu ; les Badges de concours restent rendus avec leurs libellés et les API `achievements`/`badges` sont inchangées. |
| 2 | Un test E2E vérifie l'absence de « Médailles » et de clés techniques brutes sans casser les suites vitrine/albums/account/mobile/design-system ni le comptage `ol > li` = 4. |
| 3 | La documentation et le journal décrivent le retrait ; `docs:check` est vert et le budget de contexte respecté. |
