---
status: pending
---

# Instruction: Fonte des doublons

## Architecture projection

```txt
.
├── packages/db/migrations/0040_duplicate_melt.ts          ✅ create  (table + game_config)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0040)
├── packages/db/src/schema.ts                             ✏️ modify  (type duplicate_melt_events)
├── packages/shared/src/melt.ts                           ✅ create  (constantes et éligibilité pure)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter melt)
├── apps/api/src/services/config.ts                       ✏️ modify  (clés DUPLICATE_MELT_*)
├── apps/api/src/services/melt.ts                         ✅ create  (éligibilité SQL, fonte transactionnelle)
├── apps/api/src/services/charges.ts                      ✏️ modify  (crédit d'une charge bonus réutilisable si absent)
├── apps/api/src/routes/atelier.ts                        ✏️ modify  (GET /atelier/melt, POST /atelier/melt)
├── apps/web/src/routes/atelier.tsx                       ✏️ modify  (section Fondre les doublons)
├── apps/web/src/content/atelier.ts                       ✏️ modify  (libellés de fonte)
├── apps/web/src/lib/atelier.ts                           ✏️ modify  (requêtes de fonte)
├── packages/spec/src/melt.spec.ts                        ✅ create  (domaine + API)
├── packages/e2e/tests/melt.spec.ts                       ✅ create  (parcours navigateur)
├── .docs/02-database.md                                  ✏️ modify  (§4.25 table duplicate_melt_events)
├── .docs/11-atelier.md                                   ✏️ modify  (§5, §8, §9 : règles et risques de la fonte)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 section de l'Atelier)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | `createDb`/`runMigrations`, `signUp()` (patron `atelier-api.spec.ts:82-114`), `createCard` (l. 116-134) ou insert direct de 12 `user_cards` `RARE` réparties sur 4 références (dont au moins 1 copie par référence protégée), activer `DUPLICATE_MELT_ENABLED`, `DUPLICATE_MELT_SIZE = 10`, `DUPLICATE_MELT_DAILY_CAP = 2` | `GET /api/v1/atelier/melt` renvoie 200 `{ enabled: true, dailyCap: 2, usedToday: 0, remainingToday: 2, rarities: [{ rarity: 'RARE', eligible: 8, required: 10, canMelt: false }] }` | api |
| Happy path | Ajouter 2 exemplaires `RARE` éligibles (10 éligibles au total) puis `POST /api/v1/atelier/melt` `{ rarity: 'RARE' }` | 200 `{ melted: 10, rarity: 'RARE', chargesGranted: 1, remainingEligible: 0, remainingToday: 1 }` ; les 10 copies libres les plus anciennes hors premier exemplaire de chaque référence sont supprimées ; `duplicate_melt_events` contient une ligne ; `user_scratch_charges.bonus_charges` augmente de 1 ; aucune ligne de `user_cards` d'un tableau, d'une annonce ouverte, d'un troc en attente, d'une enchère ouverte ou verrouillée n'est supprimée | api |
| Edge case | Moins de 10 exemplaires éligibles | `409 MELT_NOT_ENOUGH` avec `{ eligible, required }` ; aucune suppression, aucun crédit | api |
| Edge case | Verrouiller/poser en tableau/mettre en annonce/troc une des copies éligibles puis relire | L'exemplaire exclu décroît de `eligible` ; la copie « dernière du groupe » n'est jamais comptée ni supprimée | api |
| Edge case | Faire une 3e fonte le même jour (date Europe/Paris) ou juste après minuit Paris | Avant minuit : `409 MELT_DAILY_CAP` ; après minuit : autorisé, compteur remis à zéro | api |
| Edge case | Désactiver `DUPLICATE_MELT_ENABLED`, demander une rareté inconnue, appeler sans session | `GET` renvoie `{ enabled: false, dailyCap: 2, usedToday: 0, remainingToday: 0, rarities: [] }` ; `POST` renvoie `503 DUPLICATE_MELT_DISABLED`, `422 MELT_INVALID_RARITY` ou `401 UNAUTHORIZED` ; aucune écriture | api |
| Edge case | Deux `POST /melt` concurrents pour la même rareté avec le même joueur | Le verrou `"user"` sérialise : au plus le nombre de fontes permis, jamais de solde négatif de copies ni de dépassement du cap | api |
| Teardown | `afterAll` supprime `user` via `createdUserIds`, puis `db.destroy()` | Base rendue à son état antérieur | system |
| Happy path (navigateur) | Ouvrir `/atelier` avec le compte E2E enrichi par fixture/API ; afficher la section, déclencher une fonte si 10 éligibles | Les compteurs par rareté, la capacité du jour et le bouton se mettent à jour ; le solde de charges augmente ; 390 px sans débordement | browser |

## Wireframe

```txt
Section dans /atelier — 390 px
┌──────────────────────────────────────────────┐
│ (1) Atelier existant : fusion 3 → 1          │
├──────────────────────────────────────────────┤
│ (2) « Fondre les doublons »                   │
│  ┌────────────────────────────────────────┐  │
│  │ (3) RARE · 8 éligibles / 10 requis      │  │
│  │     [Fondre 10 doubles → 1 charge]      │  │
│  ├────────────────────────────────────────┤  │
│  │ (3) EPIQUE · 0 éligible                 │  │
│  └────────────────────────────────────────┘  │
│ (4) Aujourd'hui : 1 fonte / 2 · les cartes │
│     verrouillées, en tableau, en vente ou   │
│     en échange sont ignorées                │
└──────────────────────────────────────────────┘
```

1. Section existante de l'Atelier inchangée.
2. Bloc dédié à la fonte de doublons.
3. Ligne par rareté : compteur éligible, seuil 10, bouton désactivé si insuffisant.
4. Compteur journalier et rappel des exclusions.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/melt.ts` : `MELT_SIZE = 10`, `MELT_DAILY_CAP_DEFAULT = 2`, types `MeltRarityState`, `MeltState`, `MeltResult`, helper pur `eligibleCounts(copiesByGroup)` (éligibles = somme des `max(0, copies - 1)` par groupe `(category, ref_code, rarity)`), fonction de sélection des exemplaires à prendre (ordre `(acquired_at, id)`, toujours après le plus ancien de chaque groupe), validation de la rareté.
2. Écrire `packages/spec/src/melt.spec.ts` pour ces règles pures avant le code ; exporter depuis `packages/shared/src/index.ts`.

### `2)` Constat vérifié du dépôt à respecter

1. L'Atelier consomme ses copies par `trx.deleteFrom('user_cards').where('id', 'in', consumedIds).execute()` (`apps/api/src/services/atelier.ts:714`), après verrouillage `FOR UPDATE` et contrôle d'engagement. Reprendre ce patron exact pour la fonte.
2. Les exclusions existantes sont dans `apps/api/src/services/atelier.ts:250-257` (`listed = uc.locked OR EXISTS market_listings OPEN`, `traded = EXISTS trade_offers PENDING`, `tabled = EXISTS tableaux sur les 4 colonnes`) et `loadEngagements` l. 307-361 (`lockedIds`, `market_listings OPEN`, `trade_offers PENDING`, `tableaux`). La fonte doit exclure en plus les enchères ouvertes (`market_auctions.status = 'OPEN'`) et ne jamais prendre le premier exemplaire (le plus ancien `acquired_at, id`) d'un groupe `(category, ref_code, rarity)`.
3. Le crédit de charge bonus se fait dans `user_scratch_charges.bonus_charges` (les services `charges.ts`/`palmares`/`referral` le manipulent déjà) ; réutiliser ou factoriser le helper existant sans changer les plafonds.
4. Les routes et services de l'Atelier existent (`routes/atelier.ts:137`, `services/atelier.ts`) ; les tests API suivent le patron `atelier-api.spec.ts` (`createDb`, `runMigrations`, `signUp`, `authFetch`, `createdUserIds`, nettoyage).
5. `user_cards.id` est un `string` (`Generated<string>`), `acquired_at: Generated<Date>`, `locked: Generated<boolean>`, `kind` (`BASE|RENOVATED|CRAFT|UNKNOWN`) ; les typages Kysely doivent rester cohérents.

### `3)` Migration 0040, service et routes

1. Documenter dans `.docs/02-database.md` §4.25 `duplicate_melt_events(id bigserial primary key, user_id text not null references "user"(id) on delete cascade, rarity text not null, cards_consumed smallint not null check (cards_consumed between 1 and 50), charges_granted smallint not null check (charges_granted >= 1), created_at timestamptz not null default now())` avec index `(user_id, created_at)` ; clés `game_config` `DUPLICATE_MELT_ENABLED` (true), `DUPLICATE_MELT_DAILY_CAP` (2), `DUPLICATE_MELT_SIZE` (10).
2. Créer `packages/db/migrations/0040_duplicate_melt.ts` (rejouable), enregistrer dans `migrator.ts`, typer dans `schema.ts`.
3. Créer `apps/api/src/services/melt.ts` : `getMeltState(exec, userId, now)` (comptes éligibles par rareté via une requête SQL calquée sur `listCraftGroups`, compteur du jour à `Europe/Paris`), `meltDuplicates(exec, userId, rarity, now)` (transaction, verrou `"user"` `FOR UPDATE`, contrôles flag/rareté/cap, sélection `SELECT user_cards ... FOR UPDATE` des exemplaires libres hors `locked`, `market_listings OPEN`, `trade_offers PENDING`, `market_auctions OPEN`, `tableaux` (4 colonnes), en gardant le plus ancien de chaque groupe et en prenant les suivants par `(acquired_at, id)` jusqu'à `MELT_SIZE` ; si insuffisant → `409 MELT_NOT_ENOUGH` avec compteurs ; suppression des ids consommés, insertion `duplicate_melt_events`, incrément `user_scratch_charges.bonus_charges` (upsert si la ligne n'existe pas), retour `{ melted, rarity, chargesGranted, remainingEligible, remainingToday }`). Erreurs `MELT_NOT_ENOUGH` (409), `MELT_DAILY_CAP` (409), `MELT_INVALID_RARITY` (422), `DUPLICATE_MELT_DISABLED` (503).
4. Ajouter dans `apps/api/src/routes/atelier.ts` les routes `GET /api/v1/atelier/melt` et `POST /api/v1/atelier/melt` avec schémas TypeBox fermés : `GET` → `{ enabled, dailyCap, usedToday, remainingToday, rarities: [{ rarity, eligible, required: 10, canMelt }] }` ; `POST` body `{ rarity }` → `{ melted, rarity, chargesGranted, remainingEligible, remainingToday }`. Lire les clés dans `services/config.ts` (lecture stricte, `GAME_CONFIG_MISSING` si absente).

### `4)` Interface et documentation

1. Étendre `apps/web/src/routes/atelier.tsx` (route `/atelier` l. 61, query l. 117), `apps/web/src/content/atelier.ts`, `apps/web/src/lib/atelier.ts` avec la section « Fondre les doublons » : lignes par rareté, compteurs, bouton de fonte, confirmation, états désactivé/erreur/succès, mise à jour du solde de charges et de la query `melt`. Aucun index central de contenu : importer `content/atelier`.
2. Mettre à jour `.docs/11-atelier.md` §5/§8/§9 (règles, exclusions, protection du premier exemplaire, pas de médaille ni d'écu, risque d'arbitrage déjà identifié), `DESIGN_SYSTEM.md` §8 et `.docs/03-active-task.md`.

### `5)` Tests et validation

1. Compléter `packages/spec/src/melt.spec.ts` avec les scénarios API du Test Scope : fixture de 12 cartes, exclusions, protection du premier exemplaire, limite journalière/minuit Paris, concurrence, désactivation, absence de session ; nettoyage `createdUserIds` + `db.destroy()`.
2. Écrire `packages/e2e/tests/melt.spec.ts` : compte E2E préparé par fixture/API (cartes insérées en base via `DATABASE_URL` si le banc le permet, sinon état vide vérifié + test API pour la fonte réelle) ; vérifier la section, l'état désactivé/insuffisant et 390 px.
3. Lancer les specs, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker ; vérifier que `atelier.spec.ts`, `atelier-api.spec.ts`, `exemplaires.spec.ts`, `charges.spec.ts` restent verts.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les fonctions pures d'éligibilité excluent toujours le premier exemplaire de chaque groupe et calculent exactement le contingent ; la spec rouge échoue avant le service. |
| 2 | La suppression suit le patron `deleteFrom('user_cards')` de l'Atelier après verrouillage ; les exclusions couvrent `locked`, marché ouvert, troc en attente, enchère ouverte et tableau ; le crédit de charge réutilise le helper existant sans modifier les plafonds. |
| 3 | La migration 0040 est rejouable ; une fonte consomme exactement 10 exemplaires éligibles, ne supprime jamais un dernier exemplaire ni une carte engagée, crédite une charge une seule fois, respecte le cap de 2 fontes par jour à Paris, sérialise les appels concurrents et n'écrit rien si désactivée ou insuffisante ; les formes et codes d'erreur sont conformes. |
| 4 | `/atelier` affiche la section, les compteurs et l'action, accessible au clavier et sur mobile ; les libellés sont dans `content/atelier.ts` ; les docs décrivent la règle et ses risques. |
| 5 | `melt.spec.ts` API et E2E sont verts ; `atelier*.spec.ts`, `exemplaires.spec.ts`, `charges.spec.ts` restent verts ; aucune règle 3→1 modifiée ; lint et typecheck verts. |
