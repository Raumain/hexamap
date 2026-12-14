---
status: pending
---

# Instruction: Défis du Cadastre et duels asynchrones

## Architecture projection

```txt
.
├── packages/db/migrations/0037_geo_challenges.ts         ✅ create  (tables + game_config)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0037)
├── packages/db/src/schema.ts                             ✏️ modify  (types geo_challenge_attempts, geo_duels)
├── packages/shared/src/geo-challenges.ts                 ✅ create  (questions déterministes, scoring pur)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter geo-challenges)
├── apps/api/src/services/config.ts                       ✏️ modify  (clés GEO_*)
├── apps/api/src/services/geo-challenges.ts               ✅ create  (tirage, vérification, tentatives, duels)
├── apps/api/src/services/geo.ts                          ✏️ modify  (chargeur de pool de communes pour les défis)
├── apps/api/src/lib/challenge-clock.ts                   ✅ create  (horloge injectable pour les specs)
├── apps/api/src/routes/geo-challenges.ts                 ✅ create  (routes /challenges)
├── apps/api/src/app.ts                                   ✏️ modify  (monter challengeRoutes dans buildProtectedRoutes)
├── apps/web/src/routes/defis.tsx                         ✅ create  (salle Les Défis)
├── apps/web/src/components/layout/nav-items.ts           ✏️ modify  (SalonPath, SECONDARY_NAV_BASE, SALON_TITLES)
├── apps/web/src/content/defis.ts                         ✅ create  (libellés français)
├── apps/web/src/lib/defis.ts                             ✅ create  (requêtes TanStack Query)
├── packages/spec/src/geo-challenges.spec.ts              ✅ create  (domaine : déterminisme, barème)
├── packages/spec/src/geo-challenges-api.spec.ts          ✅ create  (API : quotidien, duels, récompenses)
├── packages/e2e/tests/defis.spec.ts                      ✅ create  (parcours navigateur)
├── .docs/02-database.md                                  ✏️ modify  (§4.22 tables de défis)
├── .docs/01-architecture.md                              ✏️ modify  (§2 et §4.2)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 écran Les Défis)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Dans `packages/spec/src/geo-challenges-api.spec.ts`, créer `db = createDb(process.env.DATABASE_URL ?? '')`, appeler `runMigrations(db)` en `beforeAll`, créer 3 joueurs par `signUp()` (patron `atelier-api.spec.ts:82-114`), insérer dans `ref_regions`/`ref_departements`/`ref_communes` un pool de 12 communes avec le préfixe `prefix`, activer `GEO_CHALLENGES_ENABLED` et le barème, fixer l'horloge au `2026-12-15T10:00:00Z` | `GET /api/v1/challenges/daily` renvoie 200 avec `enabled: true`, `day: '2026-12-15'`, 3 questions `DEPARTEMENT`/`POPULATION`/`COMPARE`, 4 options chacune, `played: false`, `result: null`, aucun champ contenant la bonne réponse | api |
| Happy path | Soumettre les 3 bonnes réponses au défi du jour avec le cookie de session | 200 `{ score: 3, correctCount: 3, rewardEcus: 10, correctAnswers: { q1: optionId, q2: optionId, q3: optionId } }` ; une ligne `geo_challenge_attempts` ; ledger `GEO_CHALLENGE:2026-12-15` ; le second `GET` renvoie `played: true` et le résultat | api |
| Edge case | Un second joueur soumet 2 bonnes réponses sur 3 | Score 2/3, `rewardEcus: 5`, une ligne d'essai ; 0 ou 1 bonne réponse : 0 écu, essai enregistré | api |
| Edge case | Rejouer le défi du jour, soumettre une question inconnue, une option invalide, ou moins de 3 réponses | `409 CHALLENGE_ALREADY_PLAYED`, `422 CHALLENGE_INVALID_ANSWER` ; aucune écriture ni crédit | api |
| Edge case | Rappeler `POST /daily` en concurrence avec le même cookie | Un seul essai et un seul crédit (contrainte PK + transaction) | api |
| Happy path | A et B sont amis acceptés (ligne `friendships` `status = 'ACCEPTED'` insérée par le patron `pairCondition` de `services/friends.ts:66-75` ou via `POST /friends/...`) ; A crée un duel contre B en soumettant 3 réponses ; B lit `GET /duels/:id`, joue le même jeu de questions | `POST /api/v1/challenges/duels` renvoie 201 `{ duel }` avec `challengerScore` ; B reçoit les mêmes questions sans réponses ; s'il gagne, il reçoit 10 écus avec ledger `GEO_DUEL_WIN:<id>`, le duel passe `COMPLETED` ; égalité : `COMPLETED` sans crédit | api |
| Edge case | A défie un non-ami, lui-même, un 4e défi ouvert le même jour ; B tente de jouer un duel déjà joué ; un tiers tente de lire ou jouer le duel | `403 FRIEND_REQUIRED`, `409 DUEL_SELF`, `409 DUEL_DAILY_LIMIT`, `409 DUEL_ALREADY_PLAYED`, `403 DUEL_NOT_PARTICIPANT` / `403 DUEL_NOT_OPPONENT` ; aucun écus engagé | api |
| Edge case | B décline un duel ou l'expire après 72 h (`expires_at` fixé par SQL dans le test) | Statut `DECLINED` ou `EXPIRED` ; aucun gain ; toute lecture ultérieure par B renvoie `409 DUEL_EXPIRED` sans écriture | api |
| Edge case | Désactiver `GEO_CHALLENGES_ENABLED` | `GET /daily` renvoie `{ enabled: false, day, questions: [], played: false, result: null }` ; `GET /duels` renvoie `{ enabled: false, duels: [] }` ; les POST répondent `503 GEO_CHALLENGES_DISABLED` | api |
| Teardown | `afterAll` supprime `user` par `createdUserIds`, supprime les lignes `ref_*` préfixées par `prefix`, puis `db.destroy()` | Base de test rendue à son état antérieur | system |
| Happy path (navigateur) | Ouvrir `/defis` avec la session E2E, répondre aux 3 questions du jour, voir le résultat, ouvrir « Mes défis » et défier le second compte (`ensureSecondAccount` de `global-setup.ts`) | Le parcours quotidien se termine sur un écran de résultat lisible ; le défi créé apparaît dans « Mes défis » ; la salle est accessible depuis le rail et la feuille « Plus » mobile ; 390 px sans débordement | browser |

## Wireframe

```txt
Écran /defis — 390 px
┌──────────────────────────────────────────────┐
│ (1) Titre « Les Défis » · onglets Défi du jour / Mes défis │
├──────────────────────────────────────────────┤
│ (2) Défi du jour — 3 questions                │
│  ┌────────────────────────────────────────┐  │
│  │ (3) Commune de ... → quel département ? │  │
│  │     [choix A] [choix B] [choix C] [choix D] │  │
│  └────────────────────────────────────────┘  │
│ (4) Progression 0/3 · bouton Valider          │
├──────────────────────────────────────────────┤
│ (5) Mes défis : liste des duels reçus/envoyés │
│     [Défier un ami]                           │
└──────────────────────────────────────────────┘
```

1. Barre de titre et onglets du jour / des duels.
2. Carte du défi quotidien avec les trois questions successives.
3. Une question à choix multiples (4 options), jamais la réponse correcte.
4. Indicateur de progression et action de validation.
5. Section des duels avec états `En attente`, `À jouer`, `Terminé`, `Expiré` et bouton de défi vers la liste d'amis.

## Tasks to do

### `1)` Domaine partagé et spec rouge

1. Créer `packages/shared/src/geo-challenges.ts` : `GeoQuestionKind = 'DEPARTEMENT' | 'POPULATION' | 'COMPARE'`, `GeoQuestionPublic { id: string; kind; prompt; options: { id: string; label: string }[] }`, `GeoQuestionAnswer`, `GeoChallengeScore { correctCount; score; rewardEcus }`, PRNG déterministe (réutiliser l'algorithme mulberry32 de `apps/api/src/services/rng.ts` sans dépendance serveur ou l'exporter côté shared, seed = hash de la date `YYYY-MM-DD Europe/Paris`), génération de 3 questions à partir d'un pool de communes `{ codeInsee, nom, codeDepartement, codeDepartementNom, population }` : `DEPARTEMENT` (4 départements dont le bon), `POPULATION` (4 valeurs dont la bonne), `COMPARE` (2 communes, 2 options « X est plus peuplée » / « Y est plus peuplée »).
2. Écrire `packages/spec/src/geo-challenges.spec.ts` : déterminisme de `createQuestionSet(seed, pool)`, changement de seed, aucune fuite de réponse dans `GeoQuestionPublic`, `checkAnswers(questions, answers)` et `dailyReward(correctCount, config)` (0, 5, 5, 10).
3. Exporter depuis `packages/shared/src/index.ts`.

### `2)` Constat vérifié du dépôt à respecter

1. Les modules de route sont importés dans `apps/api/src/app.ts` l. 12-39 et montés dans `buildProtectedRoutes` l. 66-92 (`.use(...)` après `authPlugin`) ; ajouter `challengeRoutes` à cet inventaire, jamais dans `buildPublicRoutes`.
2. Il n'existe pas de helper `isFriendAccepted` exporté : reprendre exactement le patron de `apps/api/src/services/trade.ts:252-263` (`selectFrom('friendships').where(pairCondition(...))`, exiger `status === 'ACCEPTED'`, sinon `403 FRIEND_REQUIRED`). Les conditions symétriques sont `pairCondition`/`blockCondition` dans `services/friends.ts:66-83` ; vérifier aussi l'absence de blocage entre les joueurs.
3. Le PRNG existant est `createRng` (`apps/api/src/services/rng.ts`) ; `weightedCategory` de `draw.ts` n'est pas touché par cette phase.
4. Les tests API utilisent `app.handle(new Request(...))`, l'origine `http://localhost:5174`, le préfixe aléatoire `crypto.randomUUID().slice(0, 8)` et `createdUserIds` ; reprendre le patron de `packages/spec/src/atelier-api.spec.ts:1-193` pour `signUp`, `authFetch`, `extractSessionCookie`. Les comptes E2E utilisent `ensureSecondAccount` et `secondStorageStatePath` (`packages/e2e/global-setup.ts:84,86`) ; ne pas modifier `global-setup.ts` si le second compte suffit.

### `3)` Migration 0037, service et routes

1. Documenter dans `.docs/02-database.md` §4.22 : `geo_challenge_attempts(user_id text not null references "user"(id) on delete cascade, challenge_date date not null, score smallint not null check (score between 0 and 3), reward_ecus integer not null default 0, completed_at timestamptz not null default now(), primary key (user_id, challenge_date))` ; `geo_duels(id bigserial primary key, challenger_id text not null references "user"(id) on delete cascade, opponent_id text not null references "user"(id) on delete cascade, seed text not null, status text not null check (status in ('PENDING','COMPLETED','DECLINED','EXPIRED')), challenger_score smallint not null check (challenger_score between 0 and 3), opponent_score smallint null check (opponent_score between 0 and 3), created_at timestamptz not null default now(), expires_at timestamptz not null, responded_at timestamptz null, completed_at timestamptz null, constraint geo_duels_distinct_users check (challenger_id <> opponent_id))` avec index `(opponent_id, status)` et `(challenger_id, created_at)` ; clés `game_config` `GEO_CHALLENGES_ENABLED` (true), `GEO_CHALLENGE_REWARD_PARTIAL_ECUS` (5), `GEO_CHALLENGE_REWARD_FULL_ECUS` (10), `GEO_DUEL_WIN_ECUS` (10), `GEO_DUEL_DAILY_LIMIT` (3), `GEO_DUEL_TTL_HOURS` (72).
2. Créer `packages/db/migrations/0037_geo_challenges.ts` (réutilisable : `create table if not exists`, `insert ... on conflict do nothing`), enregistrer dans `migrator.ts`, typer dans `schema.ts`.
3. Ajouter dans `apps/api/src/services/geo.ts` un chargeur de pool `loadChallengeCommunes(exec)` : `select code_insee, nom, code_departement, code_region, population from ref_communes where population > 0 order by code_insee`, avec le nom du département (`ref_departements.nom`) ; aucune fonction aléatoire SQL.
4. Créer `apps/api/src/lib/challenge-clock.ts` (interface `now()` injectable, défaut `() => new Date()`; les tests peuvent appeler les services avec une date fixe).
5. Créer `apps/api/src/services/geo-challenges.ts` : `getDailyChallenge(exec, userId, now)`, `submitDailyChallenge(exec, userId, answers, now)` (transaction, verrou `"user"` par `FOR UPDATE`, `INSERT ... ON CONFLICT DO NOTHING RETURNING` ou détection de doublon, crédit `currency_ledger` raison `GEO_CHALLENGE:<YYYY-MM-DD>`, `user.currency += reward`), `listDuels(exec, userId, now)`, `getDuel(exec, duelId, viewerId, now)`, `createDuel(exec, challengerId, opponentId, answers, now)`, `playDuel(exec, duelId, opponentId, answers, now)`, `declineDuel(exec, duelId, opponentId, now)`, `expireDueDuels(exec, now)` appelé en tête des lectures/écritures. Le seed d'un duel est un identifiant aléatoire stocké dans `seed` ; les deux joueurs reçoivent le même `createQuestionSet(seed, pool)`. Le gagnant reçoit `GEO_DUEL_WIN:<duelId>` via `currency_ledger` une seule fois.
6. Créer `apps/api/src/routes/geo-challenges.ts` (préfixe `/challenges`), avec schémas TypeBox complets et fermés (`additionalProperties: false` quand pertinent) :
   - `GET /daily` → 200 `{ enabled, day, questions, played, result }` (`questions: []` et `result: null` si désactivé) ; `GET /duels` → 200 `{ enabled, duels }` ; `GET /duels/:id` → 200 `{ duel, questions }` (questions seulement pour l'adversaire et un duel `PENDING`).
   - `POST /daily` body `{ answers: [{ questionId, optionId }] }` → 200 `{ score, correctCount, rewardEcus, correctAnswers }` ; `409 CHALLENGE_ALREADY_PLAYED`, `422 CHALLENGE_INVALID_ANSWER`, `503 GEO_CHALLENGES_DISABLED`.
   - `POST /duels` body `{ opponentId, answers }` → 201 `{ duel }` ; `403 FRIEND_REQUIRED`, `409 DUEL_SELF`, `409 DUEL_DAILY_LIMIT`, `422 CHALLENGE_INVALID_ANSWER`.
   - `POST /duels/:id/play` body `{ answers }` → 200 `{ duel, outcome: 'WIN'|'LOSS'|'DRAW', rewardEcus }` ; `404 DUEL_NOT_FOUND`, `403 DUEL_NOT_OPPONENT`, `409 DUEL_ALREADY_PLAYED`, `409 DUEL_EXPIRED`.
   - `POST /duels/:id/decline` → 200 `{ duel }` ; `403 DUEL_NOT_OPPONENT`, `409 DUEL_EXPIRED`.
   Monter `challengeRoutes` dans `buildProtectedRoutes` (`app.ts` l. 70-92) et lire les clés dans `services/config.ts` (lecture stricte `game_config`, erreur `GAME_CONFIG_MISSING` si absente, patron existant).

### `4)` Écran Les Défis

1. Dans `apps/web/src/components/layout/nav-items.ts`, ajouter `/defis` à `type SalonPath`, une entrée `NavItem` dans `SECONDARY_NAV_BASE` (« Les Défis », glyphe, libellé court) et le titre dans `SALON_TITLES` ; `isNavItemActive` n'a pas besoin de cas spécial (pas de sous-route). La feuille mobile `more-sheet.tsx` et le rail suivent automatiquement ; vérifier la cible 44 px et le replis mobile si `more-sheet.tsx` compte désormais plus de liens.
2. Créer `apps/web/src/routes/defis.tsx` (route `/defis`), `apps/web/src/content/defis.ts` (aucun index central de contenu n'existe : importer directement le module par domaine) et `apps/web/src/lib/defis.ts` (options TanStack Query + Eden Treaty, mutations de validation, invalidation des clés `daily` et `duels`). Composants : onglet Défi du jour (questions successives, options clavier, état résultat), onglet Mes défis (liste reçue/envoyée, bouton « Défier un ami » à partir des amis acceptés — réutiliser `friendsQueryOptions` ou la route `GET /friends` existante —, lecture des questions, validation, refus).
3. Mettre à jour `.docs/02-database.md`, `.docs/01-architecture.md` §2/§4.2, `DESIGN_SYSTEM.md` §8, `.docs/03-active-task.md` ; tous les textes sont dans `content/defis.ts`.

### `5)` Specs API et E2E

1. Compléter `packages/spec/src/geo-challenges-api.spec.ts` avec tous les scénarios du Test Scope : pool `ref_*` préfixé, `authFetch`, horloge fixe, deux ou trois joueurs, duel avec amitié acceptée (`insert into friendships(requester_id, addressee_id, status)` ou route d'amitié existante), expiration SQL, concurrence `Promise.all` sur le même POST quotidien, nettoyage `createdUserIds` + `ref_*` du préfixe.
2. Écrire `packages/e2e/tests/defis.spec.ts` : session principale, navigation `/defis` depuis le rail et la feuille mobile, parcours du défi du jour (répondre aux options sans connaître la bonne réponse, vérifier l'écran de résultat), création d'un duel contre le second compte avec `secondStorageStatePath`, aucun débordement horizontal à 390 px ; si `mobile.spec.ts` compte les liens de la feuille, mettre à jour son assertion de comptage sans affaiblir les contrôles 44 px.
3. Lancer `docker compose --profile tools run --rm dev bun test packages/spec/src/geo-challenges.spec.ts packages/spec/src/geo-challenges-api.spec.ts`, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `createQuestionSet` est déterministe pour un même seed et un même pool ; la forme publique ne contient aucune réponse ; `checkAnswers` renvoie le bon nombre de bonnes réponses ; `dailyReward` renvoie 0, 5, 5, 10. |
| 2 | La spec rouge échoue avant le service ; le patron d'amitié est celui de `trade.ts` (symétrique, `ACCEPTED`, blocage vérifié) ; aucun nouveau helper d'amitié n'est dupliqué sans raison ; la spec API utilise bien `app.handle` et nettoie ses données. |
| 3 | La migration 0037 est rejouable ; une seule tentative quotidienne par joueur et par jour ; les récompenses sont créditées exactement une fois ; un duel exige une amitié acceptée, n'est lisible que par ses participants, n'est jouable que par l'adversaire, se règle une seule fois et expire correctement ; la désactivation n'écrit rien ; les routes et leurs codes d'erreur sont conformes. |
| 4 | `/defis` est accessible depuis le rail et la feuille mobile ; les deux onglets fonctionnent au clavier et sur mobile ; tous les textes sont dans `content/defis.ts` ; aucun débordement à 390 px ; les liens de navigation ajoutés sont comptés/mis à jour dans les tests existants si nécessaire. |
| 5 | `geo-challenges.spec.ts`, `geo-challenges-api.spec.ts` et `defis.spec.ts` E2E sont verts ; `friends.spec.ts`, `mobile.spec.ts`, `notifications.spec.ts` restent verts ; lint et typecheck verts. |
