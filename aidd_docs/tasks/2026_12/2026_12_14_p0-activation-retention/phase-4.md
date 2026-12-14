---
status: pending
---

# Instruction: Souhaits, alertes marché et matching troc

## Architecture projection

```txt
.
├── packages/db/migrations/0034_wishlist.ts               ✅ create  (table wanted_cards + game_config)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0034)
├── packages/db/src/schema.ts                             ✏️ modify  (type wanted_cards)
├── packages/shared/src/wishlist.ts                       ✅ create  (limites, types, clés de notification)
├── packages/shared/src/notifications.ts                  ✏️ modify  (kind WISHLIST_MATCH famille MARKET)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter wishlist)
├── apps/api/src/services/config.ts                       ✏️ modify  (WISHLIST_MAX, WISHLIST_ALERTS_ENABLED)
├── apps/api/src/services/wishlist.ts                     ✅ create  (CRUD, validation de référence, matching)
├── apps/api/src/services/notifications.ts                ✏️ modify  (émission WISHLIST_MATCH)
├── apps/api/src/routes/wishlist.ts                       ✅ create  (CRUD + /matches)
├── apps/api/src/routes/market.ts                         ✏️ modify  (alerter à la création d'une annonce)
├── apps/api/src/app.ts                                   ✏️ modify  (monter /wishlist)
├── apps/web/src/routes/souhaits.tsx                      ✅ create  (salle Mes Souhaits)
├── apps/web/src/components/layout/nav-items.ts           ✏️ modify  (salle secondaire Mes Souhaits)
├── apps/web/src/content/wishlist.ts                      ✅ create  (libellés français)
├── apps/web/src/lib/wishlist.ts                          ✅ create  (requêtes TanStack Query)
├── apps/web/src/routes/card.$cardId.tsx                  ✏️ modify  (bouton Ajouter à mes souhaits)
├── apps/web/src/routes/market.index.tsx                  ✏️ modify  (indicateur de souhait / lien)
├── packages/spec/src/wishlist.spec.ts                    ✅ create  (domaine + API + alertes)
├── packages/e2e/tests/wishlist.spec.ts                   ✅ create  (parcours navigateur)
├── .docs/02-database.md                                  ✏️ modify  (§4.19 table wanted_cards)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 écran Mes Souhaits)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Créer deux joueurs A et B, une référence de commune existante, activer `WISHLIST_ALERTS_ENABLED` | `GET /api/v1/wishlist` de A renvoie une liste vide et la limite 20 | api |
| Happy path | A ajoute `(COMMUNE, codeInsee)` à ses souhaits ; B met en vente une carte de cette référence au prix fixe | L'entrée apparaît chez A ; la création de l'annonce crée une notification `WISHLIST_MATCH` (famille `MARKET`) pour A seul, avec un lien vers `/marche` | api |
| Edge case | A ajoute deux fois la même référence, puis une 21e référence différente | Le doublon est idempotent (aucune erreur ni doublon) ; la 21e réponse est `409 WISHLIST_LIMIT_REACHED` | api |
| Edge case | A ajoute une référence inexistante ou une catégorie inconnue | `404 WISHLIST_REFERENCE_NOT_FOUND` ou `422 WISHLIST_INVALID_CATEGORY` ; rien n'est écrit | api |
| Edge case | B a mis A en blocage, ou B est le vendeur de l'annonce | Aucune notification n'est créée pour le joueur concerné | api |
| Edge case | A et B sont amis acceptés, B possède deux exemplaires libres de la référence souhaitée par A ; C non ami en possède aussi | `GET /wishlist/matches` cite B comme ami à contacter avec le nombre de copies, jamais C | api |
| Edge case | Désactiver `WISHLIST_ALERTS_ENABLED` | La création d'annonce ne crée aucune notification ; le CRUD des souhaits reste disponible | api |
| Teardown | Supprimer les joueurs, annonces et notifications | Tables de test rendues à leur état antérieur | system |
| Happy path (navigateur) | Depuis `/card/...`, cliquer « Ajouter à mes souhaits », ouvrir `/souhaits`, puis retirer | Le bouton reflète l'état ; `/souhaits` liste la carte ; le retrait met à jour l'écran sans rechargement | browser |

## Wireframe

```txt
Écran /souhaits — 390 px
┌──────────────────────────────────────────────┐
│ (1) Titre « Mes Souhaits » · compteur 3/20    │
├──────────────────────────────────────────────┤
│ (2) Rechercher une carte à souhaiter          │
│     [champ de recherche]                      │
├──────────────────────────────────────────────┤
│ (3) Cartes souhaitées                         │
│  ┌────────────────────────────────────────┐  │
│  │ (4) Nom · catégorie · rareté   [Retirer]│  │
│  │     Amis qui ont un double : Léa ×2     │  │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

1. Titre et compteur de souhaits avec la limite serveur.
2. Recherche/ajout d'une carte par nom (réutilise l'autocomplétion ou `/ref`).
3. Liste des références souhaitées.
4. Ligne de souhait : identité, action de retrait et, si disponible, amis acceptés possédant un double libre.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/wishlist.ts` : constante `WISHLIST_DEFAULT_MAX = 20`, catégories autorisées `REGION | DEPARTEMENT | COMMUNE | RUE`, type d'entrée, et clé de notification `WISHLIST_MATCH`.
2. Étendre `packages/shared/src/notifications.ts` avec `WISHLIST_MATCH` dans la famille `MARKET` ; vérifier que les schémas de `routes/notifications.ts` compilent avec l'union.
3. Exporter depuis `packages/shared/src/index.ts` ; écrire les cas domaine/API rouges de `packages/spec/src/wishlist.spec.ts` avant le code.

### `2)` Migration 0034 et service

1. Documenter dans `.docs/02-database.md` §4.19 `wanted_cards(user_id text not null references "user"(id) on delete cascade, category text not null, ref_code text not null, created_at timestamptz not null default now(), primary key (user_id, category, ref_code))` avec index `(category, ref_code)`, et les clés `game_config` `WISHLIST_MAX` (20) et `WISHLIST_ALERTS_ENABLED` (true).
2. Créer `packages/db/migrations/0034_wishlist.ts`, enregistrer dans `migrator.ts`, typer dans `schema.ts` ; rendre `up` rejouable.
3. Créer `apps/api/src/services/wishlist.ts` : validation de la référence selon la catégorie (utiliser les tables `ref_*` ou le résolveur existant), ajout idempotent, suppression, limite lue dans `game_config`, `findWishMatches(exec, userId)` calculant les amis acceptés possédant au moins deux exemplaires libres de la référence (hors verrouillé, annonce ouverte, troc en attente, enchère ouverte si P1), et `notifyWishlistMatchesForListing(exec, listing)` appelé à la création d'une annonce : joint les `wanted_cards` sur la référence de la carte mise en vente, exclut vendeur, blocages, respecte `WISHLIST_ALERTS_ENABLED`.
4. Ajouter la lecture des clés dans `apps/api/src/services/config.ts` (lecture stricte, erreur `GAME_CONFIG_MISSING` si clé absente comme les autres robinets).

### `3)` Routes et interface

1. Créer `apps/api/src/routes/wishlist.ts` : `GET /api/v1/wishlist`, `POST /api/v1/wishlist` (`{ category, refCode }`), `DELETE /api/v1/wishlist/:category/:refCode`, `GET /api/v1/wishlist/matches` ; schémas TypeBox complets, erreurs `WISHLIST_LIMIT_REACHED`, `WISHLIST_REFERENCE_NOT_FOUND`, `WISHLIST_INVALID_CATEGORY`, pagination bornée pour les matches ; monter dans `app.ts`.
2. Dans `apps/api/src/routes/market.ts`, après insertion réussie d'une annonce `OPEN`, appeler `notifyWishlistMatchesForListing` dans la même transaction ou immédiatement après selon le patron des notifications existantes ; vérifier qu'une annonce annulée ne notifie pas.
3. Créer `apps/web/src/routes/souhaits.tsx`, `content/wishlist.ts`, `lib/wishlist.ts` ; ajouter le bouton « Ajouter à mes souhaits / Retirer » sur `card.$cardId.tsx` (utiliser l'identité `category`/`refCode` de la carte) ; ajouter la salle secondaire « Mes Souhaits » à `nav-items.ts` avec cible 44 px ; sur `market.index.tsx`, afficher un badge « Souhaitée » sur les annonces correspondant à la liste (facultatif mais testé si présent).
4. Mettre à jour `DESIGN_SYSTEM.md` §8 et `.docs/03-active-task.md`.

### `4)` Tests et validation

1. Compléter `packages/spec/src/wishlist.spec.ts` avec tous les scénarios API du Test Scope, y compris la transaction d'annonce et l'absence de notification en cas de blocage ou de désactivation.
2. Écrire `packages/e2e/tests/wishlist.spec.ts` : ajout depuis une fiche carte, affichage dans `/souhaits`, retrait, navigation depuis le rail et la feuille mobile, aucun débordement à 390 px.
3. Lancer specs, e2e ciblé, lint et typecheck dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les types de notification compilent avec `WISHLIST_MATCH` ; la spec rouge échoue avant implémentation ; les catégories non supportées sont rejetées par le type partagé. |
| 2 | La migration 0034 est rejouable ; les souhaits sont bornés à 20 ; une annonce correspondante notifie exactement les joueurs non bloqués et non vendeurs ; le matching troc ne retourne que des amis acceptés avec au moins deux copies libres. |
| 3 | Les quatre endpoints répondent avec les codes et formes prévus ; le bouton de fiche carte et l'écran `/souhaits` sont utilisables au clavier et sur mobile ; les libellés sont centralisés. |
| 4 | `wishlist.spec.ts` et `wishlist.spec.ts` E2E sont verts ; `market.spec.ts`, `notifications.spec.ts`, `trade.spec.ts`, `mobile.spec.ts` restent verts ; lint et typecheck verts. |
