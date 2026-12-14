---
status: pending
---

# Instruction: Parrainage progressif

## Architecture projection

```txt
.
├── packages/db/migrations/0036_referral_milestones.ts    ✅ create  (table + game_config)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0036)
├── packages/db/src/schema.ts                             ✏️ modify  (type referral_milestones)
├── packages/shared/src/referral-milestones.ts            ✅ create  (paliers, libellés, types)
├── packages/shared/src/notifications.ts                  ✏️ modify  (kind REFERRAL_MILESTONE famille REWARD)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter les paliers)
├── apps/api/src/services/config.ts                       ✏️ modify  (clés REFERRAL_MILESTONE_*)
├── apps/api/src/services/referral.ts                     ✏️ modify  (awardReferralMilestone, lecture des paliers)
├── apps/api/src/services/quests.ts                       (créé en phase 2, modifié ici pour déclencher STREAK_7)
├── apps/api/src/routes/referral.ts                       ✏️ modify  (GET /referral/milestones)
├── apps/api/src/routes/tableaux.ts                       ✏️ modify  (déclencher FIRST_TABLEAU)
├── apps/web/src/components/account/referral-section.tsx  ✏️ modify  (progression des paliers)
├── apps/web/src/content/referral.ts                      ✏️ modify  (textes des paliers)
├── packages/spec/src/referral-milestones.spec.ts         ✅ create  (domaine + API)
├── packages/e2e/tests/referral.spec.ts                   ✏️ modify  (affichage des paliers)
├── .docs/02-database.md                                  ✏️ modify  (§4.21 table referral_milestones)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 section parrainage)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Créer un parrain P et un filleul F liés par un code valide, activer `REFERRAL_MILESTONES_ENABLED`, laisser le parrainage existant se qualifier selon les specs actuelles | `GET /api/v1/referral/milestones` de P liste F avec les deux paliers `FIRST_TABLEAU` et `STREAK_7` non atteints | api |
| Happy path | F enregistre son premier tableau | `awardReferralMilestone(exec, F, 'FIRST_TABLEAU')` crédite 100 écus à P avec ledger `REFERRAL_MILESTONE:<F>:FIRST_TABLEAU`, crée une ligne `referral_milestones` et notifie P ; le palier devient atteint | api |
| Happy path | F atteint 7 jours de série quotidienne | Le palier `STREAK_7` crédite 1 charge bonus à P via le service de charges, sans deuxième crédit si F atteint 14 jours (le palier est unique par filleul) | api |
| Edge case | Rappeler le déclencheur deux fois ou en concurrence | Un seul crédit, une seule ligne, une seule notification | api |
| Edge case | F n'est pas un filleul qualifié ou le parrainage a échoué | Aucun palier n'est crédité ; aucune erreur ne remonte à l'action métier de F | api |
| Edge case | Désactiver `REFERRAL_MILESTONES_ENABLED` | Aucun nouveau palier n'est crédité ; les paliers déjà atteints restent lisibles ; le GET reste disponible | api |
| Edge case | Le plafond mensuel de parrainage est atteint | Les paliers ne contournent pas le plafond existant : aucun crédit hors des parrainages qualifiés retenus | api |
| Teardown | Supprimer P, F et leurs lignes | Base de test rendue à son état antérieur | system |
| Happy path (navigateur) | Ouvrir `/compte` avec un parrain ayant un filleul | La section de parrainage affiche les deux paliers et leur état ; un palier atteint est visible sans rechargement après l'action simulée | browser |

## Wireframe

```txt
Section parrainage dans /compte — 390 px
┌──────────────────────────────────────────────┐
│ (1) Lien d'invitation et code existants       │
├──────────────────────────────────────────────┤
│ (2) « Progression de vos filleuls »           │
│  ┌────────────────────────────────────────┐  │
│  │ (3) Filleul · pseudo                   │  │
│  │  ✓ Premier tableau — 100 écus          │  │
│  │  ○ Série de 7 jours — 1 charge         │  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

1. Bloc existant de lien/code de parrainage, inchangé.
2. Bloc des paliers progressifs, sous le bloc existant.
3. Ligne par filleul : pseudo, état de chaque palier, récompense associée.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/referral-milestones.ts` : `REFERRAL_MILESTONES`, clés `FIRST_TABLEAU` et `STREAK_7`, libellés, descriptions et type d'état ; exporter depuis `index.ts`.
2. Étendre `packages/shared/src/notifications.ts` avec `REFERRAL_MILESTONE` (famille `REWARD`).
3. Écrire les cas domaine/API rouges de `packages/spec/src/referral-milestones.spec.ts` avant le code.

### `2)` Migration 0036 et service

1. Documenter dans `.docs/02-database.md` §4.21 `referral_milestones(referred_id text not null references referrals(referred_id) on delete cascade, milestone text not null check (milestone in ('FIRST_TABLEAU','STREAK_7')), awarded_at timestamptz not null default now(), primary key (referred_id, milestone))` et les clés `game_config` `REFERRAL_MILESTONES_ENABLED` (true), `REFERRAL_MILESTONE_TABLEAU_ECUS` (100), `REFERRAL_MILESTONE_STREAK_CHARGES` (1).
2. Créer `packages/db/migrations/0036_referral_milestones.ts`, enregistrer dans `migrator.ts`, typer dans `schema.ts` ; `up` rejouable.
3. Dans `apps/api/src/services/referral.ts`, ajouter `awardReferralMilestone(exec, referredUserId, milestone)` : vérifier le parrainage existant et qualifié (selon le modèle actuel), le flag, l'insertion `on conflict do nothing returning`, crédit du parrain (ledger `REFERRAL_MILESTONE:<referred_id>:<milestone>` pour les écus, service de charges pour les charges), notification au parrain, et `getReferralMilestones(exec, referrerId)` retournant les filleuls et l'état des deux paliers.
4. Brancher `FIRST_TABLEAU` à l'enregistrement d'un tableau dans `apps/api/src/routes/tableaux.ts` (premier tableau du filleul, sans bloquer l'action en cas d'échec du palier) et `STREAK_7` dans le service de quêtes (`apps/api/src/services/quests.ts`) au moment où la série atteint 7 jours pour un joueur filleul. Ajouter la lecture des clés dans `apps/api/src/services/config.ts`.

### `3)` Route et interface

1. Ajouter `GET /api/v1/referral/milestones` dans `apps/api/src/routes/referral.ts` (session obligatoire, réponse avec filleuls et paliers) ; ne pas modifier la forme de `GET /referral` existante.
2. Dans `apps/web/src/components/account/referral-section.tsx`, ajouter le bloc « Progression de vos filleuls » alimenté par la nouvelle route, avec textes dans `apps/web/src/content/referral.ts` ; états chargement, vide, erreur, désactivé.
3. Mettre à jour `DESIGN_SYSTEM.md` §8 et `.docs/03-active-task.md`.

### `4)` Tests et validation

1. Compléter `packages/spec/src/referral-milestones.spec.ts` avec les scénarios du Test Scope, y compris non-filleul, désactivation, double appel concurrent, et vérification que les specs existantes `referral.spec.ts` / `referral-api.spec.ts` restent vertes.
2. Étendre `packages/e2e/tests/referral.spec.ts` : un compte parrain affiche le bloc de progression, l'état vide est lisible, et un état atteint se rend correctement (fixture ou second compte du banc).
3. Lancer specs, e2e ciblé, lint et typecheck dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les paliers partagés sont typés et exportés ; `REFERRAL_MILESTONE` est accepté par les schémas de notification ; la spec rouge échoue avant implémentation. |
| 2 | La migration est rejouable ; chaque palier n'est crédité qu'une fois par filleul, y compris sous concurrence ; un non-filleul ou un flag désactivé n'écrit rien ; le parrainage existant et son plafond mensuel restent inchangés ; `GET /referral` garde sa forme. |
| 3 | `GET /referral/milestones` est protégé par session et ne fuit aucun filleul d'un autre parrain ; la section de `/compte` affiche les paliers et leurs états ; les libellés sont centralisés. |
| 4 | `referral-milestones.spec.ts`, `referral.spec.ts` et `referral.spec.ts` E2E sont verts ; aucune régression de `referral-api.spec.ts` ni de `notifications.spec.ts` ; lint et typecheck verts. |
