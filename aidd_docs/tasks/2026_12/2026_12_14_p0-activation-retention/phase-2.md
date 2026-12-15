---
status: pending
---

# Instruction: Quêtes quotidiennes et série encadrées

## Architecture projection

```txt
.
├── packages/db/migrations/0032_daily_quests.ts          ✅ create  (tables + game_config)
├── packages/db/src/migrator.ts                          ✏️ modify  (enregistrer 0032)
├── packages/db/src/schema.ts                            ✏️ modify  (types des 3 tables)
├── packages/shared/src/quests.ts                        ✅ create  (catalogue et règles pures)
├── packages/shared/src/index.ts                         ✏️ modify  (exporter quests)
├── packages/shared/src/notifications.ts                 ✏️ modify  (kind DAILY_REWARD si notification)
├── apps/api/src/services/config.ts                      ✏️ modify  (lecture des clés DAILY_*)
├── apps/api/src/services/quests.ts                      ✅ create  (progression, réclamation, série)
├── apps/api/src/services/ticket.ts                      ✏️ modify  (événement SCRATCH sur grattage)
├── apps/api/src/services/notifications.ts               ✏️ modify  (réutiliser/émettre si besoin)
├── apps/api/src/routes/quests.ts                        ✅ create  (GET /quests/daily, POST /quests/daily/:key/claim)
├── apps/api/src/routes/tickets.ts                       ✏️ modify  (brancher l'événement au bon endroit)
├── apps/api/src/routes/tableaux.ts                      ✏️ modify  (événement TABLEAU_SAVED)
├── apps/api/src/app.ts                                  ✏️ modify  (monter les routes /quests)
├── apps/web/src/routes/quetes.tsx                       ✅ create  (salle Les Quêtes)
├── apps/web/src/routes/releve.tsx                       ✏️ modify  (accès/aperçu aux quêtes du jour)
├── apps/web/src/components/layout/nav-items.ts          ✏️ modify  (salle secondaire Les Quêtes)
├── apps/web/src/components/layout/more-sheet.tsx        ✏️ modify  (feuille mobile si nécessaire)
├── apps/web/src/content/quetes.ts                       ✅ create  (tous les libellés français)
├── apps/web/src/lib/quests.ts                           ✅ create  (options TanStack Query / Eden)
├── packages/spec/src/quests.spec.ts                     ✅ create  (domaine, dates, catalogue)
├── packages/spec/src/quests-api.spec.ts                 ✅ create  (API, idempotence, config, série)
├── packages/e2e/tests/quetes.spec.ts                    ✅ create  (parcours navigateur)
├── packages/e2e/tests/mobile.spec.ts                    ✏️ modify  (si le nouveau lien change la feuille)
├── .docs/01-architecture.md                             ✏️ modify  (§2.8, §4.2)
├── .docs/02-database.md                                 ✏️ modify  (§4.17 tables de quêtes)
├── DESIGN_SYSTEM.md                                     ✏️ modify  (§8 écran Les Quêtes)
├── .docs/03-active-task.md                              ✏️ modify  (statut)
└── .docs/INDEX.md                                       ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Activer `DAILY_QUESTS_ENABLED` et les clés de barème dans `game_config`, créer un joueur, fixer l'horloge sur `2026-12-14T23:30:00Z` (Paris = 15 décembre) | `GET /api/v1/quests/daily` renvoie la journée du 15 décembre avec 3 quêtes à 0 et la série à 0 | api |
| Happy path | Émettre 2 grattages, 3 cartes obtenues et 1 tableau enregistré, puis réclamer chaque quête | Chaque quête passe à `claimable` puis `claimed` ; 5 écus par quête crédités par `currency_ledger` (`DAILY_QUEST:<jour>:<clé>`) ; la troisième réclamation crédite aussi les 10 écus de bonus complet | api |
| Edge case | Réclamer deux fois la même quête, puis rappeler `GET /quests/daily` | La seconde réclamation répond `409 QUEST_ALREADY_CLAIMED` ; aucun double crédit ; le `GET` renvoie l'état réclamé | api |
| Edge case | Réclamer une quête non complétée | `409 QUEST_NOT_COMPLETE` ; aucun écueil de transaction | api |
| Edge case | Jouer deux jours consécutifs puis sauter un jour | La série passe à 1 puis 2 ; après le jour manquant elle repart à 1 ; au 7e jour consécutif, une charge bonus est ajoutée une seule fois et une ligne `user_daily_bonuses` (`STREAK_7`) est créée | api |
| Edge case | Désactiver `DAILY_QUESTS_ENABLED` dans `game_config` | `GET` renvoie `{ enabled: false, quests: [], streak: null }` ; les réclamations répondent `503 DAILY_QUESTS_DISABLED` sans écriture | api |
| Edge case | Un joueur tente d'émettre ou de réclamer pour un autre joueur | Seule la session authentifiée est utilisée ; `401` sans session ; aucune fuite d'identifiant | api |
| Teardown | Supprimer le joueur et ses lignes de quêtes | Tables de test rendues à leur état antérieur | system |
| Happy path (navigateur) | Ouvrir `/quetes` avec une session, gratter un ticket puis revenir | La barre de progression avance, le bouton « Réclamer » s'active, le clic met à jour l'écran et le Guichet peut afficher la récompense | browser |

## Wireframe

```txt
Écran /quetes — 390 px
┌──────────────────────────────────────────────┐
│ (1) En-tête de salle : « Les Quêtes »         │
├──────────────────────────────────────────────┤
│ (2) Bandeau série : Série 2 jours · record 4 │
│     prochain palier : 7 jours → 1 charge     │
├──────────────────────────────────────────────┤
│ (3) Quêtes du jour — 15 décembre             │
│  ┌────────────────────────────────────────┐  │
│  │ (4) Gratter 2 cases          2/2  [Réclamer] │
│  ├────────────────────────────────────────┤  │
│  │ (4) Obtenir 3 cartes          1/3      │  │
│  ├────────────────────────────────────────┤  │
│  │ (4) Enregistrer un tableau    0/1      │  │
│  └────────────────────────────────────────┘  │
│ (5) Bonus complet : 10 écus quand les 3 sont réclamées │
└──────────────────────────────────────────────┘
```

1. Titre de la salle, cohérent avec `DESIGN_SYSTEM.md`.
2. Série courante, record et prochain palier lisible.
3. Liste des trois quêtes du jour avec jour de Paris.
4. Carte de quête : libellé, progression, récompense, bouton d'état `Réclamer` / `Réclamé`.
5. Rappel du bonus complet et de son état.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/quests.ts` : type `DailyQuestKey = 'SCRATCH_TWO' | 'COLLECT_THREE' | 'SAVE_ONE_TABLEAU'`, catalogue avec cible, libellé et description, fonction `parisDayKey(date)` et `streakAfter(previous, today)` ; aucune dépendance à la base.
2. Créer `packages/spec/src/quests.spec.ts` pour les règles pures : jour de Paris autour de minuit UTC, incrément de série, remise à zéro après un jour manquant, palier 7 jours.
3. Exporter `quests` depuis `packages/shared/src/index.ts`.

### `2)` Migration 0032 et types

1. Décrire dans `.docs/02-database.md` §4.17 les tables `user_daily_quests`, `user_daily_bonuses`, `user_daily_streaks` et les clés `game_config` `DAILY_QUESTS_ENABLED`, `DAILY_QUEST_REWARD_ECUS`, `DAILY_QUEST_ALL_BONUS_ECUS`, `DAILY_STREAK_ENABLED`, `DAILY_STREAK_BONUS_CHARGES`.
2. Créer `packages/db/migrations/0032_daily_quests.ts` avec `user_daily_quests(user_id text references "user"(id) on delete cascade, day date not null, quest_key text not null, progress integer not null default 0 check progress >= 0, claimed_at timestamptz null, primary key (user_id, day, quest_key))`, `user_daily_bonuses(user_id, day, bonus_kind check in ('ALL_QUESTS','STREAK_7'), claimed_at, primary key (user_id, day, bonus_kind))`, `user_daily_streaks(user_id text primary key, current_streak integer not null default 0, best_streak integer not null default 0, last_active_day date null, updated_at timestamptz)`, et les insertions `on conflict do nothing` dans `game_config`.
3. Enregistrer la migration dans `packages/db/src/migrator.ts` et ajouter les types dans `packages/db/src/schema.ts` ; vérifier la rejouabilité de `up` (deux passages après suppression des tables de migration).

### `3)` Service, barème et progression

1. Créer `apps/api/src/services/quests.ts` : `getDailyQuests(exec, userId, now)` (crée les lignes manquantes ou les projette), `recordQuestEvent(exec, userId, event, amount = 1)` (incrémente la progression du jour sans dépasser la cible), `claimDailyQuest(exec, userId, key, now)` (transaction, verrou utilisateur, vérifie complétion et non-réclamation, crédite `currency_ledger` raison `DAILY_QUEST:<day>:<key>`, met à jour `"user".currency` et `claimed_at`), `applyDailyBonuses` (bonus complet unique `ALL_QUESTS`, incrément de série unique par jour et palier `STREAK_7` créditant `user_scratch_charges.bonus_charges`).
2. Ajouter dans `apps/api/src/services/config.ts` la lecture stricte des clés `DAILY_*` (même patron que `ACHIEVEMENT_PAYOUTS_ENABLED`) ; valeurs par défaut posées par la migration : 5, 10, 1 ; `ENABLED` et `STREAK_ENABLED` à `true`.
3. Brancher les événements dans les transactions existantes : `SCRATCH_TWO` dans le service de grattage (`apps/api/src/services/ticket.ts` ou la route `apps/api/src/routes/tickets.ts` après un coup réussi), `COLLECT_THREE` dans `insertUserCard` ou le point unique d'octroi de cartes, `SAVE_ONE_TABLEAU` dans `apps/api/src/routes/tableaux.ts` à l'enregistrement d'un tableau. Chaque événement est idempotent par rapport à la requête métier (pas de double incrément si la transaction échoue).
4. Créer `apps/api/src/routes/quests.ts` avec `GET /api/v1/quests/daily` et `POST /api/v1/quests/daily/:key/claim`, schémas TypeBox complets, erreurs stables `405`/`409`/`503` (`QUEST_UNKNOWN`, `QUEST_NOT_COMPLETE`, `QUEST_ALREADY_CLAIMED`, `DAILY_QUESTS_DISABLED`) et messages français ; monter le module dans `apps/api/src/app.ts`.

### `4)` Écran Les Quêtes et notifications

1. Créer `apps/web/src/routes/quetes.tsx`, les libellés dans `apps/web/src/content/quetes.ts` et les requêtes TanStack Query dans `apps/web/src/lib/quests.ts` (GET quotidien, mutation de réclamation, invalidation de la clé).
2. Ajouter la salle secondaire « Les Quêtes » dans `apps/web/src/components/layout/nav-items.ts` et vérifier la feuille mobile `more-sheet.tsx` (cible 44 px, ordre cohérent) ; ajouter sur `apps/web/src/routes/releve.tsx` un accès visible vers `/quetes` avec le compteur de quêtes réclamables.
3. Ajouter le kind `DAILY_REWARD` (famille `REWARD`) dans `packages/shared/src/notifications.ts` si une notification est émise au moment du bonus complet ou du palier de série, et l'émettre via le service de notifications existant ; le Guichet et le push existants la reprennent sans nouveau canal.
4. Compléter `DESIGN_SYSTEM.md` §8 avec le wireframe et les états (chargement, anonyme, vide, désactivé, réclamé) ; vérifier le budget DOM et l'accessibilité (boutons nommés, focus visible, `aria-live` sur le résultat de réclamation).

### `5)` Specs API et E2E

1. Écrire `packages/spec/src/quests-api.spec.ts` avec tous les scénarios du Test Scope : jour de Paris, progression, réclamation idempotente, erreurs, série et palier, désactivation, absence de fuite inter-joueurs.
2. Écrire `packages/e2e/tests/quetes.spec.ts` : session ouverte, navigation vers `/quetes`, réclamation d'une quête complétée (préparée par les fixtures/API du banc), mise à jour de l'écran, état mobile 390 px sans débordement ; adapter `mobile.spec.ts` seulement si le nombre de liens secondaires l'exige.
3. Lancer les specs ciblées, le lint et le typecheck dans Docker ; corriger jusqu'au vert.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `parisDayKey` bascule bien au minuit de Paris et non à minuit UTC ; `streakAfter` couvre jour même, lendemain, trou et palier 7 ; les exports partagés compilent. |
| 2 | La migration 0032 est rejouable sans erreur, les trois tables et les cinq clés `game_config` existent, `docs:check` reste vert après mise à jour de `.docs/02-database.md` et `INDEX.md`. |
| 3 | Les trois événements incrémentent la progression une seule fois par action métier ; les réclamations sont atomiques et idempotentes ; le palier de série est crédité une seule fois ; la désactivation ne laisse aucune écriture ; les erreurs ont les codes prévus. |
| 4 | `/quetes` est accessible depuis le rail et la feuille mobile, affiche les trois quêtes, la série et le bonus ; tous les textes sont dans `content/quetes.ts` ; la réclamation met à jour l'écran sans rechargement ; l'écran respecte 44 px et ne déborde pas à 390 px. |
| 5 | `quests.spec.ts`, `quests-api.spec.ts` et `quetes.spec.ts` sont verts ; les specs existantes (`achievements.spec.ts`, `charges.spec.ts`, `mobile.spec.ts`, `guichet.spec.ts`) restent vertes ; lint et typecheck verts. |
