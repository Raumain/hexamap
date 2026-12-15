---
status: pending
---

# Instruction: Cercles de cartographes

## Architecture projection

```txt
.
├── packages/db/migrations/0039_circles.ts                ✅ create  (tables + game_config)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0039)
├── packages/db/src/schema.ts                             ✏️ modify  (types circles, circle_members, circle_weekly_claims)
├── packages/shared/src/circles.ts                        ✅ create  (limites, génération de code, règles pures)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter circles)
├── apps/api/src/services/config.ts                       ✏️ modify  (clés CIRCLES_*)
├── apps/api/src/services/circles.ts                      ✅ create  (création, adhésion, départ, progression, réclamation)
├── apps/api/src/routes/circles.ts                        ✅ create  (routes /circles)
├── apps/api/src/app.ts                                   ✏️ modify  (monter circleRoutes dans buildProtectedRoutes)
├── apps/web/src/routes/cercles.tsx                       ✅ create  (salle Les Cercles)
├── apps/web/src/components/layout/nav-items.ts           ✏️ modify  (SalonPath, SECONDARY_NAV_BASE, SALON_TITLES)
├── apps/web/src/content/cercles.ts                       ✅ create  (libellés français)
├── apps/web/src/lib/cercles.ts                           ✅ create  (requêtes TanStack Query)
├── packages/spec/src/circles.spec.ts                     ✅ create  (domaine + API)
├── packages/e2e/tests/cercles.spec.ts                    ✅ create  (parcours navigateur)
├── .docs/02-database.md                                  ✏️ modify  (§4.23 tables de cercles)
├── .docs/01-architecture.md                              ✏️ modify  (§2 et §4.2)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 écran Les Cercles)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Créer 3 joueurs par `signUp()` (patron `atelier-api.spec.ts:82-114`), activer `CIRCLES_ENABLED` ; `GET /api/v1/circles/me` de A | 200 `{ enabled: true, circle: null, leaderboardRank: null }` ; la limite de membres 10 est exposée par la réponse ou la config | api |
| Happy path | A crée un cercle avec `{ name: 'Les Arpenteurs', emblem: '🧭' }` ; B le rejoint avec le code ; C quitte ou un membre quitte | 201 `{ circle }` avec code à 6 caractères, A `OWNER` ; B devient `MEMBER` ; les membres voient le cercle et la progression hebdomadaire additionnant les références distinctes `(category, ref_code)` des `user_cards` acquises depuis le lundi 00:00 Europe/Paris (colonne `acquired_at`) ; le départ libère la place | api |
| Edge case | Un 11e joueur tente de rejoindre ; un joueur déjà dans un cercle tente d'en rejoindre un autre ; code invalide ; nom vide ou > 30 caractères ; emblème > 8 caractères | `409 CIRCLE_FULL`, `409 CIRCLE_ALREADY_MEMBER`, `404 CIRCLE_CODE_NOT_FOUND`, `422 CIRCLE_INVALID_NAME`, `422 CIRCLE_INVALID_EMBLEM` ; aucune écriture partielle | api |
| Edge case | Le propriétaire quitte un cercle de 2 membres | La propriété est transférée au membre le plus ancien (`joined_at`, `user_id`) ; un cercle vide est supprimé en cascade | api |
| Happy path | Les membres atteignent la cible 50 de références distinctes de la semaine | Chaque membre réclame 10 écus une seule fois par semaine : `POST /weekly/claim` → 200 `{ claimed: true, rewardEcus: 10, balance }`, ledger `CIRCLE_WEEKLY:<circle_id>:<week_start>`, ligne `circle_weekly_claims` ; le classement renvoie le cercle avec ses références et son rang | api |
| Edge case | Réclamer deux fois, avant la cible, ou consulter une autre semaine | `409 CIRCLE_REWARD_ALREADY_CLAIMED`, `409 CIRCLE_GOAL_NOT_REACHED`, `409 CIRCLE_WEEK_NOT_ACTIVE` ; aucun crédit hors semaine | api |
| Edge case | Désactiver `CIRCLES_ENABLED` | `GET /circles/me` renvoie `{ enabled: false, circle: null, leaderboardRank: null }` ; `POST /`, `/join`, `/leave`, `/weekly/claim` répondent `503 CIRCLES_DISABLED` | api |
| Edge case | Supprimer le compte du propriétaire via `DELETE /api/v1/account` ou SQL de test | FK `on delete cascade` : membres/propriété nettoyés sans erreur ; si un membre reste, la propriété est transférée selon la règle, sinon le cercle disparaît ; aucun cercle orphelin | api |
| Teardown | `afterAll` supprime les `createdUserIds` puis `db.destroy()` | Base de test rendue à son état antérieur | system |
| Happy path (navigateur) | Créer un cercle sur `/cercles`, copier le code, faire rejoindre le second compte (`ensureSecondAccount`), afficher membres, progression et classement, réclamer avec un état préparé | Les deux écrans montrent les membres et la progression ; la réclamation met à jour la bourse ; la salle est accessible depuis le rail et la feuille « Plus » mobile ; 390 px sans débordement | browser |

## Wireframe

```txt
Écran /cercles — 390 px
┌──────────────────────────────────────────────┐
│ (1) Titre « Les Cercles » · onglets Mon cercle / Classement │
├──────────────────────────────────────────────┤
│ (2) Sans cercle : [Créer un cercle] [Rejoindre par code] │
├──────────────────────────────────────────────┤
│ (3) Mon cercle : nom, emblème, code d'invitation │
│ (4) Progression hebdo : 32/50 références       │
│     [Réclamer 10 écus] (dès 50)               │
├──────────────────────────────────────────────┤
│ (5) Membres : 3/10 — liste des pseudos          │
│ (6) Classement hebdomadaire des cercles         │
└──────────────────────────────────────────────┘
```

1. Titre et onglets.
2. État vide avec les deux actions principales.
3. En-tête du cercle avec nom, emblème et code copiable.
4. Progression collective et action de réclamation.
5. Liste des membres et bouton quitter.
6. Classement paginé des cercles pour la semaine.

## Tasks to do

### `1)` Domaine partagé et spec rouge

1. Créer `packages/shared/src/circles.ts` : `CIRCLE_MAX_MEMBERS = 10`, `CIRCLE_WEEKLY_TARGET = 50`, `CIRCLE_WEEKLY_REWARD_ECUS = 10`, alphabet de code d'invitation sans caractères ambigus (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), `generateCircleCode(rng)` (6 caractères), `validateCircleName` (3 à 30, espaces normalisés), `validateCircleEmblem` (1 à 8 caractères/glyphes), `weekStartParis(date)` (lundi 00:00 Europe/Paris au format `YYYY-MM-DD`), types de réponse `CircleState`.
2. Écrire `packages/spec/src/circles.spec.ts` pour ces règles pures avant le service ; exporter depuis `packages/shared/src/index.ts`.

### `2)` Migration 0039, service et routes

1. Documenter dans `.docs/02-database.md` §4.23 : `circles(id bigserial primary key, name text not null check (char_length(name) between 3 and 30), emblem text not null check (char_length(emblem) between 1 and 8), invite_code text not null unique, owner_id text not null references "user"(id) on delete cascade, created_at timestamptz not null default now())` ; `circle_members(circle_id bigint not null references circles(id) on delete cascade, user_id text not null unique references "user"(id) on delete cascade, role text not null check (role in ('OWNER','MEMBER')), joined_at timestamptz not null default now(), primary key (circle_id, user_id))` ; `circle_weekly_claims(circle_id bigint not null references circles(id) on delete cascade, week_start date not null, user_id text not null references "user"(id) on delete cascade, claimed_at timestamptz not null default now(), primary key (circle_id, week_start, user_id))` ; clés `game_config` `CIRCLES_ENABLED` (true), `CIRCLE_WEEKLY_TARGET` (50), `CIRCLE_WEEKLY_REWARD_ECUS` (10).
2. Créer `packages/db/migrations/0039_circles.ts` (rejouable), enregistrer dans `migrator.ts`, typer dans `schema.ts`.
3. Créer `apps/api/src/services/circles.ts` : `getMyCircle(exec, userId, now)` (cercle, membres ordonnés, progression = `count(distinct (uc.category, uc.ref_code))` pour les `user_cards` des membres avec `uc.acquired_at >= weekStart` — utiliser le fuseau Europe/Paris pour le lundi, classement, état de réclamation), `createCircle(exec, userId, input, now)` (transaction, verrou utilisateur, un seul cercle par joueur, collision de code réessayée), `joinCircle(exec, userId, inviteCode, now)` (verrou cercle, capacité 10, utilisateur sans cercle), `leaveCircle(exec, userId, now)` (transfert au membre le plus ancien ou suppression), `getLeaderboard(exec, userId, limit, now)` (top 50, tri références distinctes décroissantes puis taille puis id), `claimWeeklyReward(exec, userId, now)` (transaction, cible, insertion unique `on conflict do nothing returning`, ledger `CIRCLE_WEEKLY:<circle_id>:<week_start>`, crédit `"user".currency`, notification éventuelle `CIRCLE_REWARD` famille `REWARD` si ajoutée). Erreurs stables du Test Scope.
4. Créer `apps/api/src/routes/circles.ts` (préfixe `/circles`) avec schémas TypeBox complets :
   - `GET /me` → 200 `{ enabled, circle: { id, name, emblem, inviteCode, ownerId, members: [{ id, pseudo, role, joinedAt }], weekly: { weekStart, distinctCards, target, claimable, claimed, rewardEcus }, leaderboardRank } | null }`
   - `POST /` body `{ name, emblem }` → 201 `{ circle }` ; `POST /join` body `{ inviteCode }` → 200 `{ circle }`
   - `POST /leave` → 200 `{ left: true }` ; `GET /leaderboard` query `{ limit?: 1..50 }` → 200 `{ circle: { ... } | null, leaderboard: [{ rank, id, name, emblem, members, distinctCards, target }] }`
   - `POST /weekly/claim` → 200 `{ claimed, rewardEcus, balance }` ; erreurs `CIRCLES_DISABLED` (503), `CIRCLE_FULL` (409), `CIRCLE_ALREADY_MEMBER` (409), `CIRCLE_NOT_FOUND` (404), `CIRCLE_CODE_NOT_FOUND` (404), `CIRCLE_INVALID_NAME`/`CIRCLE_INVALID_EMBLEM` (422), `CIRCLE_GOAL_NOT_REACHED` (409), `CIRCLE_REWARD_ALREADY_CLAIMED` (409), `CIRCLE_WEEK_NOT_ACTIVE` (409).
   Monter `circleRoutes` dans `buildProtectedRoutes` (`apps/api/src/app.ts` l. 70-92) et lire les clés dans `services/config.ts` (lecture stricte, `GAME_CONFIG_MISSING` si absente).

### `3)` Écran Les Cercles

1. Ajouter `/cercles` à `SalonPath`, `SECONDARY_NAV_BASE` (« Les Cercles ») et `SALON_TITLES` dans `apps/web/src/components/layout/nav-items.ts` ; `isNavItemActive` en égalité stricte suffit (pas de sous-route). Vérifier la feuille mobile `more-sheet.tsx` et les tests `packages/e2e/tests/mobile.spec.ts` (comptage éventuel des liens, cible 44 px).
2. Créer `apps/web/src/routes/cercles.tsx`, `apps/web/src/content/cercles.ts` (pas d'index central de contenu), `apps/web/src/lib/cercles.ts` (TanStack Query/Eden, mutations créer/rejoindre/quitter/réclamer, invalidation de `me` et `leaderboard`). États : anonyme (la route est protégée, redirection/login), vide avec formulaires création/rejoindre, membre, propriétaire, classement, chargement/erreur/désactivé.
3. Mettre à jour `.docs/02-database.md`, `.docs/01-architecture.md` §2/§4.2, `DESIGN_SYSTEM.md` §8, `.docs/03-active-task.md`.

### `4)` Specs API et E2E

1. Compléter `packages/spec/src/circles.spec.ts` avec le patron de setup `atelier-api.spec.ts` (`createDb`, `runMigrations`, `signUp`, `authFetch`, `createdUserIds`, nettoyage) : 3 joueurs, création/adhésion/départ/transfert, capacité 11e, unicité d'appartenance, progression insérée par `user_cards` (`category`, `ref_code`, `acquired_at` autour du lundi Paris), réclamation idempotente et concurrence `Promise.all`, désactivation, suppression de compte.
2. Écrire `packages/e2e/tests/cercles.spec.ts` : session principale, création d'un cercle, rejoindre avec le second compte (`ensureSecondAccount`/`secondStorageStatePath`), vérification des deux vues, réclamation sur état préparé par fixture/API, navigation mobile et 390 px.
3. Lancer les specs, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker ; vérifier `friends.spec.ts`, `account.spec.ts`, `mobile.spec.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Le code d'invitation est toujours à 6 caractères non ambigus ; le début de semaine est le lundi 00:00 Europe/Paris ; les validations de nom/emblème sont pures et testées. |
| 2 | La migration 0039 est rejouable ; un joueur n'appartient qu'à un cercle ; le onzième membre est refusé ; la progression ne compte que les références distinctes acquises dans la semaine ; le transfert de propriété et la suppression de compte sont sûrs ; la réclamation est unique par membre et par semaine ; les codes d'erreur et formes de réponse sont conformes. |
| 3 | `/cercles` couvre les états vide, membre, propriétaire et classement ; toutes les actions sont accessibles au clavier et sur mobile ; les libellés sont dans `content/cercles.ts` ; la navigation mobile reste conforme (44 px, comptage mis à jour). |
| 4 | `circles.spec.ts` API et E2E sont verts ; `friends.spec.ts`, `account.spec.ts`, `mobile.spec.ts` restent verts ; lint et typecheck verts. |
