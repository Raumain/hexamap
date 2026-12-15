---
status: pending
---

# Instruction: Récompenses de complétion département et région

## Architecture projection

```txt
.
├── packages/db/migrations/0035_completion_rewards.ts     ✅ create  (table + game_config)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0035)
├── packages/db/src/schema.ts                             ✏️ modify  (type completion_rewards)
├── packages/shared/src/completion-rewards.ts             ✅ create  (barèmes, clés, types)
├── packages/shared/src/notifications.ts                  ✏️ modify  (kind COMPLETION_REWARD famille REWARD)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter completion-rewards)
├── apps/api/src/services/config.ts                       ✏️ modify  (clés COMPLETION_*)
├── apps/api/src/services/completion-rewards.ts           ✅ create  (calcul de complétude, réclamation)
├── apps/api/src/services/atlas.ts                        ✏️ modify  (réutiliser le calcul owned/total si besoin)
├── apps/api/src/routes/completion-rewards.ts             ✅ create  (GET /completion/rewards, POST claim)
├── apps/api/src/app.ts                                   ✏️ modify  (monter les routes)
├── apps/web/src/routes/atlas.tsx                         ✏️ modify  (section Récompenses de complétion)
├── apps/web/src/content/completion.ts                    ✅ create  (libellés français)
├── apps/web/src/lib/completion.ts                        ✅ create  (requêtes TanStack Query)
├── packages/spec/src/completion-rewards.spec.ts          ✅ create  (domaine + API)
├── packages/e2e/tests/completion-rewards.spec.ts         ✅ create  (rendu et réclamation)
├── .docs/02-database.md                                  ✏️ modify  (§4.20 table completion_rewards)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 section de récompenses)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Créer un joueur, deux départements de test avec 2 communes chacun (référentiel minimal), activer `COMPLETION_REWARDS_ENABLED`, posséder les 2 communes du premier département | `GET /api/v1/completion/rewards` expose le département 1 comme éligible avec 50 écus ; le département 2 n'apparaît pas | api |
| Happy path | Réclamer les récompenses | Le département complet est crédité de 50 écus avec ledger `COMPLETION_REWARD:DEPARTEMENT:<code>` ; une ligne `completion_rewards` est créée ; `GET` ne le propose plus | api |
| Edge case | Rappeler la réclamation, ou posséder deux exemplaires de la même commune | Un seul crédit ; les doublons de cartes ne comptent pas deux fois ; aucun erreur d'idempotence | api |
| Edge case | Compléter tous les départements d'une région de test (une seule région à un département) | La récompense région (250 écus) devient éligible et se réclame séparément de la récompense département | api |
| Edge case | Désactiver `COMPLETION_REWARDS_ENABLED` | `GET` renvoie `{ enabled: false, eligible: [], claimed: [] }` ; `POST` répond `503 COMPLETION_REWARDS_DISABLED` sans écriture | api |
| Edge case | Une carte posée dans un tableau ou vendue ne change pas la possession distincte | La complétude reste vraie si le joueur possède encore au moins une carte de chaque commune ; elle devient fausse si une commune n'est plus possédée | api |
| Teardown | Supprimer le joueur et les références de test | Base rendue à son état antérieur | system |
| Happy path (navigateur) | Ouvrir `/atlas` avec un joueur ayant un département complet non réclamé | La section « Récompenses de complétion » liste le département, le bouton réclame 50 écus et met à jour la bourse | browser |

## Wireframe

```txt
Section dans /atlas — 390 px
┌──────────────────────────────────────────────┐
│ (1) Carte de France / progression existante   │
├──────────────────────────────────────────────┤
│ (2) « Récompenses de complétion »             │
│  ┌────────────────────────────────────────┐  │
│  │ (3) Département 01 · Ain — 50 écus     │  │
│  │     [Réclamer]                          │  │
│  ├────────────────────────────────────────┤  │
│  │ (3) Région ... — 250 écus  [Réclamer]  │  │
│  └────────────────────────────────────────┘  │
│ (4) Historique replié : 3 départements récompensés │
└──────────────────────────────────────────────┘
```

1. Zone Atlas existante inchangée.
2. Bloc dédié aux récompenses de complétion.
3. Ligne de récompense : type, code/libellé, montant, bouton d'état.
4. Résumé des récompenses déjà réclamées, replié par défaut.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/completion-rewards.ts` : types `CompletionRewardKind = 'DEPARTEMENT' | 'REGION'`, libellés/formatage, clé de notification `COMPLETION_REWARD`.
2. Étendre `packages/shared/src/notifications.ts` avec `COMPLETION_REWARD` dans la famille `REWARD` ; exporter depuis `index.ts`.
3. Écrire les cas rouges de `packages/spec/src/completion-rewards.spec.ts` : complétude par département, par région, idempotence, doublons de cartes, désactivation.

### `2)` Migration 0035 et service

1. Documenter dans `.docs/02-database.md` §4.20 `completion_rewards(user_id text not null references "user"(id) on delete cascade, kind text not null check (kind in ('DEPARTEMENT','REGION')), code text not null, reward_ecus integer not null check (reward_ecus >= 0), claimed_at timestamptz not null default now(), primary key (user_id, kind, code))` et les clés `game_config` `COMPLETION_REWARDS_ENABLED`, `COMPLETION_DEPARTMENT_ECUS` (50), `COMPLETION_REGION_ECUS` (250).
2. Créer `packages/db/migrations/0035_completion_rewards.ts`, enregistrer dans `migrator.ts`, typer dans `schema.ts`.
3. Créer `apps/api/src/services/completion-rewards.ts` : calcul des départements complets à partir des `user_cards` distinctes (`category = 'COMMUNE'`) et du référentiel `ref_communes`/`ref_departements`, calcul des régions complètes (tous leurs départements complets ou toutes leurs communes distinctes possédées — choisir le calcul déjà utilisé par `services/atlas.ts` et le tester), `getCompletionRewards(exec, userId)` et `claimCompletionRewards(exec, userId)` transactionnel avec verrou utilisateur, insertions `on conflict do nothing returning`, crédit `currency_ledger` `COMPLETION_REWARD:<kind>:<code>` et notification `COMPLETION_REWARD`.
4. Lire les clés dans `apps/api/src/services/config.ts` avec la lecture stricte existante.

### `3)` Routes et interface

1. Créer `apps/api/src/routes/completion-rewards.ts` : `GET /api/v1/completion/rewards` (état, éligibles, réclamées), `POST /api/v1/completion/rewards/claim` (réclame toutes les éligibles en une transaction, renvoie le total et la liste), schémas TypeBox, erreur `503 COMPLETION_REWARDS_DISABLED` ; monter dans `app.ts`.
2. Créer `apps/web/src/content/completion.ts` et `apps/web/src/lib/completion.ts` ; ajouter la section à `apps/web/src/routes/atlas.tsx` avec bouton de réclamation global ou par ligne, états chargement/erreur/vide, mise à jour de la bourse et de la section.
3. Mettre à jour `DESIGN_SYSTEM.md` §8 et `.docs/03-active-task.md`.

### `4)` Tests et validation

1. Compléter `packages/spec/src/completion-rewards.spec.ts` avec tous les scénarios API du Test Scope ; vérifier qu'un département/région non complet n'est jamais récompensé et qu'une récompense se réclame une seule fois.
2. Écrire `packages/e2e/tests/completion-rewards.spec.ts` : avec un joueur préparé par le banc ou l'API, la section rend le département complet, le clic crédite et rafraîchit la bourse ; vérifier l'absence de débordement à 390 px.
3. Lancer specs, e2e ciblé, lint et typecheck dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les types de notification compilent ; les règles partagées sont pures ; la spec rouge échoue avant le service. |
| 2 | La migration est rejouable ; la possession distincte est la seule mesure ; les doublons de cartes ne comptent pas ; département et région sont récompensés séparément ; le ledger et la notification sont idempotents ; la désactivation n'écrit rien. |
| 3 | Les deux endpoints respectent le contrat ; la section `/atlas` affiche les récompenses éligibles, réclame et met à jour la bourse ; les libellés sont centralisés et accessibles. |
| 4 | `completion-rewards.spec.ts` API et E2E sont verts ; `achievements.spec.ts`, `atlas.spec.ts`, `atlas-api.spec.ts` restent verts ; `ACHIEVEMENT_PAYOUT_TOTAL` inchangé ; lint et typecheck verts. |
