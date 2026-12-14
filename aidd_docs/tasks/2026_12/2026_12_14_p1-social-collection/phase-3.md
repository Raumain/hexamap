---
status: pending
---

# Instruction: Enchères encadrées et protection du dernier exemplaire

## Architecture projection

```txt
.
├── packages/db/migrations/0039_market_auctions.ts        ✅ create  (tables + game_config)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0039)
├── packages/db/src/schema.ts                             ✏️ modify  (types market_auctions, market_bids)
├── packages/shared/src/auction.ts                        ✅ create  (règles de mise, prolongation, bornes)
├── packages/shared/src/notifications.ts                  ✏️ modify  (kinds AUCTION_WON/AUCTION_SOLD)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter auction)
├── apps/api/src/services/config.ts                       ✏️ modify  (clés AUCTION_*)
├── apps/api/src/services/auctions.ts                     ✅ create  (création, mise, règlement, expiration)
├── apps/api/src/services/auction-scheduler.ts            ✅ create  (règlement périodique, patron palmares-scheduler)
├── apps/api/src/routes/auctions.ts                       ✅ create  (routes /market/auctions)
├── apps/api/src/app.ts                                   ✏️ modify  (monter auctionRoutes dans buildProtectedRoutes)
├── apps/api/src/index.ts                                 ✏️ modify  (démarrer/arrêter auction-scheduler)
├── apps/web/src/routes/market.index.tsx                  ✏️ modify  (onglet Enchères à côté des annonces)
├── apps/web/src/routes/market.mine.tsx                   ✏️ modify  (mes enchères / création)
├── apps/web/src/components/market/auction-card.tsx       ✅ create  (carte d'enchère)
├── apps/web/src/content/market.ts                        ✏️ modify  (libellés enchères)
├── apps/web/src/lib/auctions.ts                          ✅ create  (requêtes TanStack Query / Eden)
├── packages/spec/src/auctions.spec.ts                    ✅ create  (domaine + API)
├── packages/e2e/tests/auctions.spec.ts                   ✅ create  (parcours navigateur à deux comptes)
├── .docs/02-database.md                                  ✏️ modify  (§4.24 tables d'enchères)
├── .docs/01-architecture.md                              ✏️ modify  (§2 et §4.2)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 onglet Enchères)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Dans `packages/spec/src/auctions.spec.ts` : `createDb`, `runMigrations`, `signUp()` pour A, B, V (patron `atelier-api.spec.ts:82-114`), mettre `"user".currency = 500` par SQL pour A et B, insérer deux `user_cards` identiques `(COMMUNE, prefix||'-A', 'RARE')` pour V (une seule copie pour le test de protection), créer un helper `createCard` comme `atelier-api.spec.ts:116-134` ; activer les clés `AUCTION_*` | Les enchères sont autorisées ; la carte n'est pas engagée ; `V` possède deux exemplaires de la référence | api |
| Happy path | V crée une enchère via `POST /api/v1/market/auctions` `{ userCardId, startPrice: 50, minIncrement: 10, durationHours: 2 }` ; A mise 50 ; B mise 60 | 201 `{ auction }` ; la création pose `user_cards.locked = true` (comme `market.ts:454-458`) ; la première mise débite A de 50 (`currency_ledger` `AUCTION_BID:<id>:<bidId>`) ; la seconde débite B de 60 et rembourse A de 50 (`AUCTION_REFUND:<id>:<prevBidId>`) dans la même transaction ; `current_price = 60`, `current_bidder_id = B`, `current_bid_id` = dernier bid ; `bids` contient deux lignes | api |
| Edge case | V tente de miser sur sa propre enchère, A mise 55 (inférieur à 60+10), B n'a pas assez d'écus, un joueur mise sur une enchère annulée/expirée | `409 AUCTION_SELF_BID`, `409 AUCTION_BID_TOO_LOW`, `409 INSUFFICIENT_FUNDS`, `409 AUCTION_NOT_OPEN` ; aucun mouvement de solde ni de ligne `market_bids` | api |
| Edge case | V tente de mettre aux enchères son unique exemplaire d'une référence, ou une carte déjà verrouillée/listée/en troc/en tableau | `409 AUCTION_LAST_COPY_PROTECTED`, `409 CARD_LOCKED` ou `409 CARD_ALREADY_ENGAGED` ; aucune annonce créée | api |
| Edge case | Pendant une enchère ouverte, le vendeur tente de lister la carte au marché à prix fixe, de la troquer ou de la fondre à l'Atelier | Les contrôles existants voient `locked = true` et refusent (`CARD_LOCKED`, `CARD_ALREADY_IN_TRADE`, `CARD_ENGAGED`) ; aucune autre opération ne casse la carte | api |
| Edge case | Une mise arrive 30 s avant `ends_at` (horloge injectée) | `ends_at` est repoussé de 120 s (`AUCTION_ANTISNIPE_SECONDS`), l'enchère reste `OPEN` ; une mise à 5 min de la fin ne prolonge pas | api |
| Happy path | Après `ends_at`, appeler `settleDueAuctions(exec, now)` ou un `GET /market/auctions` déclencheur avec le gagnant B | Statut `SOLD`, carte transférée à B (`UPDATE user_cards SET user_id = B, locked = false, source = 'MARKET' WHERE id = ...`, patron `market.ts:565-569`), V crédité du prix final (`AUCTION_SALE:<auction_id>`), `winner_id` et `final_price` renseignés, notifications `AUCTION_SOLD`/`AUCTION_WON` émises une fois, `evaluateCadastre`/`evaluateMecene` appelés comme pour l'achat | api |
| Edge case | Enchère sans mise après expiration, annulation avant la première mise, annulation après une mise | `EXPIRED` sans mouvement et carte déverrouillée ; `DELETE /:id` avant mise → `CANCELLED` + `locked = false` ; après mise → `409 AUCTION_HAS_BIDS` | api |
| Edge case | V crée une 4e enchère active, B tente de rejouer une enchère `EXPIRED`, un joueur non authentifié appelle les routes | `409 AUCTION_LIMIT_REACHED`, `409 AUCTION_NOT_OPEN`, `401 UNAUTHORIZED` | api |
| Edge case | Deux appels concurrents de `placeBid` au même montant/minimum ou deux règlements simultanés (`Promise.all`) | Un seul bid accepté au minimum courant (verrou `FOR UPDATE` sur l'enchère et les portefeuilles), aucun solde négatif, un seul règlement | api |
| Edge case | Désactiver `AUCTIONS_ENABLED` | `GET /market/auctions` renvoie `{ enabled: false, auctions: [] }` ; les POST répondent `503 AUCTIONS_DISABLED` | api |
| Teardown | `afterAll` supprime `user` via `createdUserIds` (les cards/enchères/bids suivent les FK), puis `db.destroy()` | Base rendue à son état antérieur | system |
| Happy path (navigateur) | Depuis `/market`, ouvrir l'onglet Enchères, créer une enchère depuis une carte libre sur `/market/mine`, faire miser le second compte (`ensureSecondAccount`/`secondStorageStatePath`), vérifier le compte à rebours et l'historique | L'onglet affiche les enchères ouvertes, `market.mine` les enchères du vendeur ; l'acheteur voit le prix courant après sa mise ; 390 px sans débordement | browser |

## Wireframe

```txt
Onglet Enchères dans /market — 390 px
┌──────────────────────────────────────────────┐
│ (1) Onglets : Annonces à prix fixe | Enchères │
├──────────────────────────────────────────────┤
│ (2) Filtres : rareté · département · tri      │
├──────────────────────────────────────────────┤
│ (3) Carte d'enchère                           │
│  ┌────────────────────────────────────────┐  │
│  │ (4) Nom de la carte · rareté           │  │
│  │     Prix courant 60 écus · fin 02:14:09 │  │
│  │     [Miser]  (ou « Votre mise »)        │  │
│  └────────────────────────────────────────┘  │
│ (5) Mes enchères : liste et création          │
└──────────────────────────────────────────────┘
```

1. Bascule entre le marché à prix fixe existant et les enchères.
2. Filtres et tri hérités du marché.
3. Liste des enchères ouvertes.
4. Carte d'enchère : identité, prix courant, compte à rebours, action de mise ou état.
5. Accès à « Mes enchères » : enchères créées, mises placées, annulation si aucune mise.

## Tasks to do

### `1)` Domaine partagé et spec rouge

1. Créer `packages/shared/src/auction.ts` : constantes `AUCTION_DEFAULT_MAX_ACTIVE = 3`, `AUCTION_DEFAULT_MIN_DURATION_HOURS = 1`, `AUCTION_DEFAULT_MAX_DURATION_HOURS = 48`, `AUCTION_DEFAULT_ANTISNIPE_SECONDS = 120`, fonctions pures `validateAuctionDuration(hours, config)`, `nextMinimumBid(startPrice, currentPrice, minIncrement)`, `shouldExtendAuction(endsAt, now, antiSnipeSeconds)`, `auctionStatusLabel`.
2. Écrire les cas de domaine de `packages/spec/src/auctions.spec.ts` avant le code ; exporter depuis `packages/shared/src/index.ts`. Étendre `packages/shared/src/notifications.ts` avec `AUCTION_WON` et `AUCTION_SOLD` (famille `MARKET`) dans `NOTIFICATION_KINDS` et `NOTIFICATION_FAMILY` (`notifications.ts` l. 9-46) ; le schéma de `routes/notifications.ts` suit automatiquement.

### `2)` Constat vérifié du dépôt à respecter

1. Les routes protégées sont montées dans `buildProtectedRoutes` (`apps/api/src/app.ts` l. 66-92) : y ajouter `auctionRoutes` après `marketRoutes`. Les planificateurs ne sont pas dans `app.ts` : `apps/api/src/index.ts` l. 3-4 importe déjà `startPalmaresScheduler` et `startPushScheduler` ; lire ce fichier et y ajouter `startAuctionScheduler` avec le même cycle démarrage/arrêt.
2. Le transfert et le séquestre reprennent le patron exact de l'achat marché : `lockSaleWallets` verrouille `"user"` par `ORDER BY id FOR UPDATE` (`routes/market.ts:278-294`), `currency_ledger` porte les deltas, puis `UPDATE user_cards SET user_id = ..., locked = false, source = 'MARKET'` (`market.ts:565-569`). `evaluateCadastre` et `evaluateMecene` sont appelés après transfert (`market.ts:576-580`).
3. La création d'enchère pose `user_cards.locked = true` dans la transaction, comme la création d'annonce (`market.ts:448-458`). Ce verrou suffit à protéger la carte des opérations existantes : `routes/market.ts` refuse `card.locked` (`409 CARD_LOCKED`), `services/trade.ts` refuse `offered.locked || requested.locked` (`409 CARD_LOCKED`), `services/atelier.ts` exclut `uc.locked` dans `listCraftGroups` l. 250-251 et `loadEngagements` l. 339-340. Ne pas modifier ces services pour cette phase ; les tests le prouvent.
4. Les notifications s'émettent avec `emitNotification(exec, { userId, kind, ref, payload })` (`apps/api/src/services/notifications.ts:39-55`, déduplication par `kind:ref`) ; utiliser `ref = 'auction:<id>:<userId>'`.
5. Les tests API utilisent `app.handle(new Request(...))` et `authFetch` (`atelier-api.spec.ts:108-113`) ; l'horloge des services d'enchères est injectable (`now: Date = new Date()`), les specs fixent `ends_at` par SQL pour le règlement.

### `3)` Migration 0039, service, planificateur et routes

1. Documenter dans `.docs/02-database.md` §4.24 : `market_auctions(id bigserial primary key, seller_id text not null references "user"(id) on delete cascade, user_card_id text not null references user_cards(id) on delete cascade, start_price integer not null check (start_price >= 1), min_increment integer not null check (min_increment >= 1), current_price integer null, current_bidder_id text null references "user"(id), current_bid_id bigint null, status text not null check (status in ('OPEN','SOLD','CANCELLED','EXPIRED')), ends_at timestamptz not null, created_at timestamptz not null default now(), winner_id text null references "user"(id), final_price integer null, settled_at timestamptz null)` et `market_bids(id bigserial primary key, auction_id bigint not null references market_auctions(id) on delete cascade, bidder_id text not null references "user"(id) on delete cascade, amount integer not null check (amount >= 1), created_at timestamptz not null default now())` avec index `(auction_id, created_at)` et `(status, ends_at)` ; clés `game_config` `AUCTIONS_ENABLED` (true), `AUCTION_MAX_ACTIVE_PER_SELLER` (3), `AUCTION_MIN_DURATION_HOURS` (1), `AUCTION_MAX_DURATION_HOURS` (48), `AUCTION_ANTISNIPE_SECONDS` (120).
2. Créer `packages/db/migrations/0039_market_auctions.ts` (rejouable), enregistrer dans `migrator.ts`, typer dans `schema.ts` (noter que `user_cards.id` est `string` : `user_card_id: string` dans le type Kysely).
3. Créer `apps/api/src/services/auctions.ts` : `createAuction(exec, sellerId, input, now)` (transaction ; verrou `user_cards` `FOR UPDATE` ; `CARD_NOT_FOUND` 404, `CARD_LOCKED`/`CARD_ALREADY_ENGAGED` 409 ; compter les `user_cards` du vendeur de même `category` et `ref_code` : si `count <= 1` → `409 AUCTION_LAST_COPY_PROTECTED` ; compter les enchères `OPEN` du vendeur ≥ limite → `409 AUCTION_LIMIT_REACHED` ; durée bornée par la config ; insert `market_auctions`, `UPDATE user_cards SET locked = true`), `placeBid(exec, auctionId, bidderId, amount, now)` (transaction : verrou auction `FOR UPDATE`, `AUCTION_NOT_FOUND` 404 / `AUCTION_NOT_OPEN` 409 si statut non `OPEN` ou `ends_at <= now`, `AUCTION_SELF_BID` 409, `AUCTION_BID_TOO_LOW` 409, verrou acheteur + vendeur par `ORDER BY id FOR UPDATE`, `INSUFFICIENT_FUNDS` 409, débit acheteur, remboursement du `current_bidder_id` précédent, insertion `market_bids`, écriture de deux lignes `currency_ledger`, mise à jour `current_price/current_bidder_id/current_bid_id/ends_at` avec prolongation anti-snipe), `cancelAuction(exec, auctionId, sellerId, now)` (seulement `OPEN` sans bid → `CANCELLED`, `locked = false`, sinon `AUCTION_HAS_BIDS` 409), `settleDueAuctions(exec, now)` (boucle sur `OPEN` avec `ends_at <= now` `FOR UPDATE SKIP LOCKED` : gagnant → `SOLD`, transfert carte, crédit vendeur ledger `AUCTION_SALE:<auction_id>`, `winner_id`, `final_price`, `settled_at`, notifications `AUCTION_SOLD` au vendeur et `AUCTION_WON` au gagnant, `evaluateCadastre(trx, winnerId)`, `evaluateMecene(trx, sellerId, { rarity, price })` ; sans mise → `EXPIRED`, `locked = false`) idempotent, `listOpenAuctions(exec, viewerId, now)` (retourne `{ auctions, nextCursor? }` avec carte, vendeur, prix courant, miseur, nombre de mises, `endsAt`, `myBid`), `getMyAuctions(exec, userId, now)` (créées + mises placées), `getAuction(exec, id, viewerId, now)` (détail + 20 dernières mises).
4. Créer `apps/api/src/services/auction-scheduler.ts` sur le patron de `apps/api/src/services/palmares-scheduler.ts`/`push-scheduler.ts` (intervalle, lock/erreurs silencieuses, arrêt propre) ; l'activer dans `apps/api/src/index.ts`.
5. Créer `apps/api/src/routes/auctions.ts` avec `new Elysia({ prefix: '/market/auctions' })` et les endpoints :
   - `GET /` → 200 `{ enabled, auctions: [{ id, card: { category, refCode, rarity, score, nom }, seller: { id, pseudo }, startPrice, minIncrement, currentPrice, currentBidderPseudo, bidCount, status, endsAt, myBid }] }`
   - `GET /mine` → 200 `{ enabled, selling, bidding, balance }`
   - `POST /` body `{ userCardId: string, startPrice: integer >=1, minIncrement: integer >=1, durationHours: integer 1..48 }` → 201 `{ auction }`
   - `GET /:id` → 200 `{ auction, bids }` ; `POST /:id/bids` body `{ amount: integer >=1 }` → 200 `{ auction, balance }` ; `DELETE /:id` → 200 `{ cancelled: true }`
   - Erreurs stables : `AUCTION_NOT_FOUND` 404, `AUCTION_NOT_OPEN` 409, `AUCTION_SELF_BID` 409, `AUCTION_BID_TOO_LOW` 409, `INSUFFICIENT_FUNDS` 409, `AUCTION_LAST_COPY_PROTECTED` 409, `AUCTION_LIMIT_REACHED` 409, `AUCTION_HAS_BIDS` 409, `AUCTION_INVALID_DURATION` 422, `AUCTIONS_DISABLED` 503.
   Appeler `settleDueAuctions` en tête des handlers de lecture/écriture ; monter `auctionRoutes` dans `buildProtectedRoutes` (`app.ts` l. 70-92) ; lire les clés dans `services/config.ts` (lecture stricte, `GAME_CONFIG_MISSING` si absente).

### `4)` Routes et interface

1. Créer `apps/web/src/lib/auctions.ts` (options TanStack Query/Eden pour list/mine/detail/create/bid/cancel, mutations avec invalidation de `auctions`, `mine`, `balance`/session) ; ajouter les libellés dans `apps/web/src/content/market.ts`.
2. Étendre `apps/web/src/routes/market.index.tsx` (route `createFileRoute('/market/')` l. 41 ; liste `marketListingsQueryOptions(filters)` l. 101) avec des onglets « Annonces » / « Enchères » et le composant `apps/web/src/components/market/auction-card.tsx` (carte, prix, compte à rebours, bouton Miser, formulaire de mise en ligne ou modale, gestion `AUCTION_SELF_BID`/`AUCTION_BID_TOO_LOW`/`INSUFFICIENT_FUNDS` en français). Étendre `apps/web/src/routes/market.mine.tsx` (l. 46/222/292) pour créer une enchère depuis `collectionQueryOptions` (cartes non verrouillées, au moins deux exemplaires de la référence) et suivre ses enchères/mises.
3. Mettre à jour `.docs/02-database.md`, `.docs/01-architecture.md` §2/§4.2, `DESIGN_SYSTEM.md` §8, `.docs/03-active-task.md` ; aucune couleur littérale hors `@theme`.

### `5)` Specs API et E2E

1. Compléter `packages/spec/src/auctions.spec.ts` avec tous les scénarios du Test Scope et le patron `signUp`/`authFetch`/`createDb`/`runMigrations` ; vérifier les soldes avant/après chaque mouvement, la protection du dernier exemplaire, les exclusions via `locked`, la prolongation anti-snipe (horloge injectée), le règlement idempotent et la concurrence `Promise.all` sur les mises et le règlement.
2. Écrire `packages/e2e/tests/auctions.spec.ts` : compte principal crée une enchère depuis `/market/mine` ; second compte (`ensureSecondAccount`/`secondStorageStatePath`) mise depuis `/market` ; vérifier les deux vues, le compte à rebours et l'absence de débordement à 390 px.
3. Lancer les specs, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker ; vérifier que `market.spec.ts`, `market-buy.spec.ts`, `trade.spec.ts`, `atelier-api.spec.ts`, `charges.spec.ts` restent verts.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les fonctions pures valident durée, minimum de mise, prolongation anti-snipe et libellés ; les nouveaux kinds de notification compilent dans `NOTIFICATION_FAMILY` ; la spec de domaine couvre les cas limites. |
| 2 | Le montage se fait dans `buildProtectedRoutes` et le planificateur dans `index.ts` (pas dans `app.ts`) ; le verrou `locked` protège la carte dans marché/troc/Atelier sans modifier ces services ; le transfert et le ledger reprennent le patron du marché. |
| 3 | La migration 0039 est rejouable ; une mise débite et rembourse exactement une fois ; un solde ne devient jamais négatif ; la carte est engagée une seule fois ; le dernier exemplaire est protégé ; le règlement est idempotent et le planificateur s'arrête proprement ; la désactivation n'écrit rien ; toutes les routes, formes et codes d'erreur sont conformes. |
| 4 | L'onglet Enchères et `market.mine` fonctionnent au clavier et sur mobile ; les formulaires valident les bornes ; les libellés sont centralisés dans `content/market.ts` ; aucun débordement à 390 px. |
| 5 | `auctions.spec.ts` API et E2E sont verts ; `market.spec.ts`, `market-buy.spec.ts`, `trade.spec.ts`, `atelier-api.spec.ts`, `charges.spec.ts` restent verts ; aucun double règlement ; lint et typecheck verts. |
