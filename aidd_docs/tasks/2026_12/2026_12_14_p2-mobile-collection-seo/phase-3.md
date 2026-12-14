---
status: pending
---

# Instruction: Albums personnalisés, vitrine épinglée et cadres gagnables

## Architecture projection

```txt
.
├── packages/db/migrations/0043_albums_vitrine.ts         ✅ create  (tables + colonne profils)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0043)
├── packages/db/src/schema.ts                             ✏️ modify  (types albums, entrées, épingles, frame)
├── packages/shared/src/albums.ts                         ✅ create  (limites, validation, types)
├── packages/shared/src/cosmetics.ts                      ✅ create  (catalogue des 3 cadres et seuils)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter albums et cosmetics)
├── apps/api/src/services/albums.ts                       ✅ create  (CRUD albums, entrées, épinglage, cadres)
├── apps/api/src/routes/albums.ts                         ✅ create  (routes /albums)
├── apps/api/src/routes/profile.ts                        ✏️ modify  (épinglage, cadre, profileSchema)
├── apps/api/src/services/profile.ts                      ✏️ modify  (rendu des épingles, cadre, PlayerProfile)
├── apps/api/src/routes/players.ts                        ✏️ modify  (vitrine publique : épingles et cadre)
├── apps/api/src/app.ts                                   ✏️ modify  (monter albumRoutes dans buildProtectedRoutes)
├── apps/web/src/routes/albums.tsx                        ✅ create  (salle Mes Albums)
├── apps/web/src/components/layout/nav-items.ts           ✏️ modify  (SalonPath, SECONDARY_NAV_BASE, SALON_TITLES)
├── apps/web/src/routes/compte.tsx                        ✏️ modify  (épinglage et choix du cadre)
├── apps/web/src/routes/players.$playerId.tsx             ✏️ modify  (affichage épingles/cadre sur la vitrine)
├── apps/web/src/content/albums.ts                        ✅ create  (libellés français)
├── apps/web/src/lib/albums.ts                            ✅ create  (requêtes TanStack Query)
├── apps/web/src/styles.css                               ✏️ modify  (styles des cadres de profil)
├── packages/spec/src/albums.spec.ts                      ✅ create  (domaine + API)
├── packages/e2e/tests/albums.spec.ts                     ✅ create  (parcours navigateur)
├── .docs/02-database.md                                  ✏️ modify  (§4.28 tables et colonne cadre)
├── .docs/01-architecture.md                              ✏️ modify  (§4.2, §4.5)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 écrans et cadres)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | `createDb`/`runMigrations`, `signUp()` (patron `atelier-api.spec.ts:82-114`), insérer un référentiel préfixé `ref_regions`/`ref_departements`/`ref_communes` et 3 `user_cards` pour le joueur (`COMMUNE` `99001`, `99002`, `MONUMENT` ou `REGION`), `GET /api/v1/albums` | 200 `{ albums: [], maxAlbums: 5 }` | api |
| Happy path | Créer un album `{ name: 'Mon voyage' }`, y ajouter une référence possédée (`COMMUNE` `99001`) et une non possédée (`COMMUNE` `99003`) | 201 `{ album }` ; `GET /albums/:id` → 200 `{ album: { id, name, entries: [{ category, refCode, nom, owned: true|false }] }, maxEntries: 50 }` ; `owned` reflète la possession réelle ; renommage et suppression fonctionnent | api |
| Edge case | Créer un 6e album, dépasser 50 entrées, nommer un album avec un nom vide ou > 60 caractères, créer un doublon de nom, ajouter une référence inexistante | `409 ALBUM_LIMIT_REACHED`, `409 ALBUM_ENTRY_LIMIT_REACHED`, `422 ALBUM_INVALID_NAME`, `409 ALBUM_NAME_TAKEN`, `404 ALBUM_REFERENCE_NOT_FOUND` ; aucune écriture partielle | api |
| Happy path | `PUT /api/v1/profile/pins` `{ userCardIds: [id1, id2, id3] }` avec des cartes possédées ; `PUT /api/v1/profile/frame` `{ frame: 'CUIVRE' }` après avoir possédé ≥ 100 cartes distinctes (fixture SQL) | 200 `{ pins: [{ position: 1, userCardId, category, refCode, rarity, nom }, ...] }` ; `frame: 'CUIVRE'` ; `GET /profile` et `GET /players/:id` (vitrine publique) exposent `pins` (dans l'ordre) et `frame` en plus des champs existants | api |
| Edge case | Épingler une carte d'un autre joueur, une 6e carte, un doublon ; choisir un cadre non débloqué ou inconnu ; retirer le cadre avec `null` | `409 PIN_NOT_OWNED`, `409 PIN_LIMIT_REACHED`, `409 PIN_DUPLICATE`, `403 FRAME_NOT_UNLOCKED`, `422 FRAME_INVALID` ; `null` accepté et remet `frame: null` ; aucun cadre achetable | api |
| Edge case | Supprimer un album, retirer une épingle, supprimer un compte ; rendre la vitrine privée | FK `on delete cascade` : entrées/épingles supprimées ; `profile_public` contrôlé avant toute exposition ; vitrine privée/inconnue/bloquée toujours `404` avec le même message ; aucune fuite de pins/frame | api |
| Edge case | Vérifier les schémas fermés | `profileSchema` (`routes/profile.ts:7-16`) et `playerSchema` (`routes/players.ts:89-108`) déclarent explicitement `pins` et `frame` (`additionalProperties: false`) ; la liste `ol > li` de la vitrine existante (`packages/e2e/tests/vitrine.spec.ts:56`, 4 emplacements de tableau) reste à 4 éléments ; les épingles sont rendues dans une section/liste distincte | api |
| Teardown | `afterAll` supprime `user` via `createdUserIds`, supprime les `ref_*` préfixés, puis `db.destroy()` | Base rendue à son état antérieur | system |
| Happy path (navigateur) | Créer un album sur `/albums`, ajouter une carte, épingler une carte depuis `/compte`, choisir un cadre débloqué, ouvrir la vitrine publique avec le second compte | Les écrans `/albums`, `/compte` et la vitrine publique reflètent les changements ; la vitrine existante reste intacte ; 390 px sans débordement | browser |

## Wireframe

```txt
Écran /albums — 390 px
┌──────────────────────────────────────────────┐
│ (1) Titre « Mes Albums » · 2/5                 │
├──────────────────────────────────────────────┤
│ (2) [Nouvel album]                             │
├──────────────────────────────────────────────┤
│ (3) Liste des albums : nom, nb entrées, ouvrir │
├──────────────────────────────────────────────┤
│ (4) Détail : grille des entrées + [Ajouter]    │
│     possédée / non possédée                    │
└──────────────────────────────────────────────┘

/compte — section Profil
┌──────────────────────────────────────────────┐
│ (1) Cadre : ○ Cuivre (100 cartes) ○ Argent    │
│     ○ Or (5 000 cartes)                        │
│ (2) Cartes épinglées (5 max) [Choisir]         │
└──────────────────────────────────────────────┘
```

1. En-tête et compteur d'albums.
2. Action de création.
3. Liste des albums privés.
4. Détail et ajout de cartes par recherche.
1. Choix du cadre parmi les cadres débloqués, seuils visibles.
2. Liste ordonnée des cartes épinglées avec retrait et ajout.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/albums.ts` : `ALBUM_MAX_COUNT = 5`, `ALBUM_MAX_ENTRIES = 50`, `ALBUM_NAME_MAX = 60`, validation de nom (1–60 après `trim`), catégories autorisées `DisplayCategory` (inclut `MONUMENT` si P1 est livré), types `AlbumSummary`, `AlbumDetail`, `AlbumEntry`, `PinnedCard`, helpers purs.
2. Créer `packages/shared/src/cosmetics.ts` : `PROFILE_FRAMES = [{ key: 'CUIVRE', label: 'Cuivre', threshold: 100 }, { key: 'ARGENT', label: 'Argent', threshold: 1000 }, { key: 'OR', label: 'Or', threshold: 5000 }] as const`, `unlockedFrames(distinctCardCount)`, `isFrameUnlocked(key, count)`, `isKnownFrame(key)` ; les 3 cadres sont gagnables uniquement, aucun achat.
3. Écrire `packages/spec/src/albums.spec.ts` pour ces règles pures et les cas API rouges avant le code ; exporter depuis `packages/shared/src/index.ts`.

### `2)` Constat vérifié du dépôt à respecter

1. `user_profiles` contient `user_id`, `bio`, `profile_public`, `title`, `updated_at` (`schema.ts:241-248`) ; la migration 0043 ajoute `frame text null` par `add column if not exists`.
2. `PlayerProfile` (`apps/api/src/services/profile.ts:60-79`) est retourné par `loadPlayerProfile` (l. 725-820) ; `playerSchema` (`apps/api/src/routes/players.ts:89-108`) et `profileSchema` (`apps/api/src/routes/profile.ts:7-16`) sont fermés : ajouter `pins` et `frame` aux types, aux requêtes de chargement (`user_profiles` l. 756-760, `user_cards` l. 767-771), à l'objet retourné et aux schémas TypeBox.
3. Les noms de cartes se résolvent via le helper existant `resolveCardNoms` / `nomsOfCategory` (`apps/api/src/services/draw.ts:330+`, `377-466`) ; les épingles stockent `user_card_id` et sont jointes à `user_cards` pour renvoyer catégorie, `ref_code`, rareté et nom ; `user_cards.id` est un `string`.
4. La vitrine publique existante expose un `bestTableau` dont les emplacements sont rendus dans une liste de 4 éléments (`packages/e2e/tests/vitrine.spec.ts:56`, `ol > li` `toHaveCount(4)`) : conserver cette liste et rendre les épingles dans une section/liste distincte pour ne pas casser ce test.
5. `routes/profile.ts` a déjà `GET /profile`, `PATCH /profile`, `PATCH /profile/title` ; ajouter `PUT /profile/pins` et `PUT /profile/frame` sans modifier les corps existants. Les tests API suivent `signUp`/`authFetch`/`createDb`/`runMigrations` d'`atelier-api.spec.ts`.

### `3)` Migration 0043, service et routes

1. Documenter dans `.docs/02-database.md` §4.28 : `user_albums(id bigserial primary key, user_id text not null references "user"(id) on delete cascade, name text not null check (char_length(name) between 1 and 60), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (user_id, name))` avec index `(user_id)` ; `user_album_entries(album_id bigint not null references user_albums(id) on delete cascade, category text not null, ref_code text not null, added_at timestamptz not null default now(), primary key (album_id, category, ref_code))` ; `user_pinned_cards(user_id text not null references "user"(id) on delete cascade, position smallint not null check (position between 1 and 5), user_card_id text not null references user_cards(id) on delete cascade, primary key (user_id, position), unique (user_id, user_card_id))` ; `alter table user_profiles add column if not exists frame text null`.
2. Créer `packages/db/migrations/0043_albums_vitrine.ts` (rejouable), enregistrer dans `migrator.ts`, typer dans `schema.ts` (noter `user_card_id: string`).
3. Créer `apps/api/src/services/albums.ts` : `listAlbums(exec, userId)` (résumé + compteur), `getAlbum(exec, userId, albumId)` (vérifie propriété, joint noms et `owned = EXISTS user_cards user_id/category/ref_code`), `createAlbum(exec, userId, name)` (transaction, limite 5, unicité de nom → `409 ALBUM_NAME_TAKEN`), `renameAlbum`, `deleteAlbum`, `addEntry(exec, userId, albumId, category, refCode)` (valide la référence selon `category` : `COMMUNE`/`DEPARTEMENT`/`REGION` via `ref_*`, `RUE` via `ref_odonymes`, `MONUMENT` via `ref_monuments` ; limite 50 ; doublon idempotent), `removeEntry`, `setPins(exec, userId, userCardIds)` (transaction : au plus 5, pas de doublons, toutes les `user_cards` appartiennent au joueur → `409 PIN_NOT_OWNED` ; remplace les lignes `user_pinned_cards` dans l'ordre du tableau ; retourne les épingles enrichies via `resolveCardNoms`), `setFrame(exec, userId, frame)` (valide `isKnownFrame` → `422 FRAME_INVALID`, calcule le nombre de cartes distinctes possédées `count(distinct (category, ref_code, rarity))` → `403 FRAME_NOT_UNLOCKED`, met à jour `user_profiles.frame` en conservant les autres colonnes, `null` accepté).
4. Créer `apps/api/src/routes/albums.ts` (préfixe `/albums`, monté dans `buildProtectedRoutes` de `app.ts` l. 70-92) :
   - `GET /` → 200 `{ albums: [{ id, name, entryCount, updatedAt }], maxAlbums: 5 }`
   - `POST /` body `{ name }` → 201 `{ album }` ; `GET /:id` → 200 `{ album }` ; `PATCH /:id` body `{ name }` → 200 `{ album }` ; `DELETE /:id` → 200 `{ deleted: true }`
   - `POST /:id/entries` body `{ category, refCode }` → 200 `{ album }` ; `DELETE /:id/entries/:category/:refCode` → 200 `{ album }`
   - Erreurs : `ALBUM_NOT_FOUND` 404, `ALBUM_LIMIT_REACHED` 409, `ALBUM_ENTRY_LIMIT_REACHED` 409, `ALBUM_INVALID_NAME` 422, `ALBUM_NAME_TAKEN` 409, `ALBUM_REFERENCE_NOT_FOUND` 404.
5. Dans `routes/profile.ts` : `PUT /profile/pins` body `{ userCardIds: string[] }` (max 5) → 200 `{ pins }` ; `PUT /profile/frame` body `{ frame: string | null }` → 200 `{ frame }` ; erreurs `PIN_NOT_OWNED` 409, `PIN_LIMIT_REACHED` 409, `PIN_DUPLICATE` 409, `FRAME_INVALID` 422, `FRAME_NOT_UNLOCKED` 403. Ajouter `pins` et `frame` à `profileSchema` et `playerSchema`, à `PlayerProfile`, `AccountProfileSettings`, `loadAccountProfileSettings` et `loadPlayerProfile` (vitrine publique uniquement après la garde de visibilité existante).

### `4)` Interface et documentation

1. Créer `apps/web/src/routes/albums.tsx` (route `/albums`), `content/albums.ts` (import direct), `lib/albums.ts` (TanStack Query/Eden, mutations CRUD + entrées, recherche via `/ref/communes`, `/ref/departements`, `/ref/regions`, dictionnaire/monuments si P1) : liste des albums, création, détail, ajout/retrait de cartes avec badge possédé/non possédé, suppression, états chargement/erreur/vide. Ajouter `/albums` à `SalonPath`, `SECONDARY_NAV_BASE` (« Mes Albums »), `SALON_TITLES` dans `nav-items.ts` ; vérifier `more-sheet.tsx`/`mobile.spec.ts`.
2. Étendre `apps/web/src/routes/compte.tsx` (l. 38/78/370/404) : sélection ordonnée de 5 cartes épinglées parmi les cartes possédées (réutiliser les composants de sélection existants `components/card-picker.tsx` si adapté), choix du cadre parmi les cadres débloqués avec seuils visibles, retrait du cadre. Étendre `apps/web/src/routes/players.$playerId.tsx` (l. 36/65) pour rendre les épingles dans une section/liste distincte du meilleur tableau et afficher le cadre sans casser `vitrine.spec.ts`.
3. Ajouter les styles de cadres dans `apps/web/src/styles.css` avec jetons existants uniquement ; mettre à jour `.docs/02-database.md`, `.docs/01-architecture.md` §4.2/§4.5, `DESIGN_SYSTEM.md` §8, `.docs/03-active-task.md`.

### `5)` Tests et validation

1. Compléter `packages/spec/src/albums.spec.ts` avec tous les scénarios API du Test Scope : fixtures `ref_*` préfixées + `user_cards`, création/limites/unicité, possessed, épingles ordonnées/limites/possession, cadres/seuils, suppression de compte, vitrine privée ; mettre à jour `profile.spec.ts` pour `pins`/`frame` sans retirer d'assertions existantes.
2. Écrire `packages/e2e/tests/albums.spec.ts` : compte principal crée un album, ajoute une carte, épingle, choisit un cadre débloqué (fixture SQL ou cartes du compte), second compte (`ensureSecondAccount`/`secondStorageStatePath`) consulte la vitrine publique, vérifie que la liste existante du meilleur tableau garde 4 éléments, 390 px sans débordement.
3. Lancer les specs, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker ; vérifier `profile.spec.ts`, `vitrine.spec.ts`, `design-system.spec.ts`, `mobile.spec.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les limites, seuils de cadres et validations sont purs et testés ; aucun cadre payant n'existe ; la spec rouge échoue avant le service. |
| 2 | La migration 0043 est rejouable ; les albums sont privés et bornés à 5/50 avec unicité de nom et de référence ; une entrée indique correctement la possession ; l'épinglage exige la possession, respecte l'ordre et la limite 5 ; un cadre non débloqué est refusé ; la suppression de compte nettoie tout ; la vitrine privée ne fuit ni épingles ni cadre ; les schémas fermés sont complets. |
| 3 | Les endpoints `/albums`, `PUT /profile/pins`, `PUT /profile/frame` respectent formes et codes ; `profileSchema`/`playerSchema` déclarent les nouveaux champs ; la vitrine existante conserve sa liste `ol > li` de 4 emplacements et affiche les épingles/cadre séparément. |
| 4 | `/albums` et la section profil de `/compte` fonctionnent au clavier et sur mobile ; les cadres sont visuellement distincts et accessibles ; la vitrine publique affiche épingles et cadre sans régression ; les libellés sont centralisés. |
| 5 | `albums.spec.ts` API et E2E sont verts ; `profile.spec.ts`, `vitrine.spec.ts`, `design-system.spec.ts`, `mobile.spec.ts` restent verts ; lint et typecheck verts. |
