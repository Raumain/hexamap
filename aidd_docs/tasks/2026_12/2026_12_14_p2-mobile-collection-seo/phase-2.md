---
status: pending
---

# Instruction: Passeport du cartographe et commune de cœur

## Architecture projection

```txt
.
├── packages/db/migrations/0043_passport.ts               ✅ create  (table + colonne profile)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0043)
├── packages/db/src/schema.ts                             ✏️ modify  (type travel_entries, commune_coeur_code)
├── packages/shared/src/passport.ts                       ✅ create  (limites, validation, stats pures)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter passport)
├── apps/api/src/services/passport.ts                     ✅ create  (CRUD, statistiques, validation référentiel)
├── apps/api/src/routes/passport.ts                       ✅ create  (routes /passport)
├── apps/api/src/routes/profile.ts                        ✏️ modify  (PUT /profile/commune-coeur + profileSchema)
├── apps/api/src/services/profile.ts                      ✏️ modify  (lecture commune de cœur, AccountProfileSettings, PlayerProfile)
├── apps/api/src/routes/players.ts                        ✏️ modify  (vitrine publique : communeCoeur + playerSchema)
├── apps/api/src/app.ts                                   ✏️ modify  (monter passportRoutes dans buildProtectedRoutes)
├── apps/web/src/routes/passeport.tsx                     ✅ create  (salle Mon Passeport)
├── apps/web/src/routes/compte.tsx                        ✏️ modify  (choix de la commune de cœur)
├── apps/web/src/routes/players.$playerId.tsx             ✏️ modify  (affichage communeCoeur sur la vitrine publique)
├── apps/web/src/content/passport.ts                      ✅ create  (libellés français)
├── apps/web/src/lib/passport.ts                          ✅ create  (requêtes TanStack Query)
├── apps/web/src/components/layout/nav-items.ts           ✏️ modify  (SalonPath, SECONDARY_NAV_BASE, SALON_TITLES)
├── packages/spec/src/passport.spec.ts                    ✅ create  (domaine + API)
├── packages/e2e/tests/passeport.spec.ts                  ✅ create  (parcours navigateur)
├── .docs/02-database.md                                  ✏️ modify  (§4.27 travel_entries et colonne)
├── .docs/01-architecture.md                              ✏️ modify  (§2, §4.2, §4.5)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 écran Mon Passeport)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | `createDb`/`runMigrations`, `signUp()` (patron `atelier-api.spec.ts:82-114`), insérer dans `ref_regions`/`ref_departements`/`ref_communes` un jeu préfixé (codes compatibles : région `99`, département `99`, communes `99001`, `99002`, `99003`) ; `GET /api/v1/passport` | 200 `{ entries: [], stats: { communes: 0, departements: 0, regions: 0 }, maxEntries: 200 }` | api |
| Happy path | `POST /api/v1/passport/entries` `{ codeInsee: '99001', visitedOn: '2026-12-01', note: 'Balade…' }` puis mise à jour de la même commune | 200 `{ entry: { codeInsee, nom, codeDepartement, departementNom, codeRegion, regionNom, visitedOn, note }, stats }` ; l'upsert remplace date/note ; une seule ligne par `(user_id, code_insee)` ; `GET` renvoie l'entrée et les compteurs communes/départements/régions recalculés | api |
| Edge case | Ajouter une 201e commune, une commune inexistante, une note de 281 caractères, une date future ou mal formée | `409 PASSPORT_LIMIT_REACHED`, `404 PASSPORT_COMMUNE_NOT_FOUND`, `422 PASSPORT_INVALID_NOTE`, `422 PASSPORT_INVALID_DATE` ; aucune écriture | api |
| Happy path | `PUT /api/v1/profile/commune-coeur` `{ codeInsee: '99001' }`, puis `GET /api/v1/profile` et `GET /api/v1/players/:id` d'un autre joueur avec `profile_public = true` | 200 `{ communeCoeur: { codeInsee: '99001', nom } }` ; `GET /profile` renvoie `profile.communeCoeur` ; la vitrine publique renvoie `player.communeCoeur` uniquement si `profile_public` est vrai | api |
| Edge case | Envoyer une commune inexistante, `null` pour retirer, lire la vitrine d'un joueur privé | `404 PASSPORT_COMMUNE_NOT_FOUND`, retrait accepté (`communeCoeur: null`), vitrine privée toujours `404` sans fuite ; les entrées de voyage ne sont jamais exposées par une route publique | api |
| Edge case | Supprimer une entrée (`DELETE /passport/entries/:codeInsee`), puis supprimer le joueur | `DELETE` → 200 `{ deleted: true, stats }` ; `user_profiles.commune_coeur_code` et `travel_entries` supprimés par cascade/`on delete cascade` ou mis à null pour la commune de cœur ; aucune entrée orpheline | api |
| Edge case | `GET /api/v1/ref/communes?q=9900&limit=10` (route existante) | La recherche retourne les communes du préfixe ; aucune modification de `routes/ref.ts` n'est nécessaire (filtre `q` déjà présent l. 76-78, limite max 50 l. 72) | api |
| Edge case | `profileSchema`/`playerSchema` fermés (`additionalProperties: false`) | Les réponses incluent explicitement `communeCoeur` dans les schémas TypeBox ; les tests `profile.spec.ts`/vitrine sont mis à jour de façon additive et les champs existants restent inchangés | api |
| Teardown | `afterAll` supprime `user` via `createdUserIds`, supprime les `ref_*` préfixés, puis `db.destroy()` | Base rendue à son état antérieur | system |
| Happy path (navigateur) | Ouvrir `/passeport`, rechercher/ajouter une commune visitée avec note, voir les compteurs ; sur `/compte`, choisir la commune de cœur, la voir sur le profil public | La liste et les compteurs se mettent à jour, la commune de cœur apparaît sur le profil ; 390 px sans débordement ; le second compte n'est pas nécessaire | browser |

## Wireframe

```txt
Écran /passeport — 390 px
┌──────────────────────────────────────────────┐
│ (1) Titre « Mon Passeport » · 12 communes     │
├──────────────────────────────────────────────┤
│ (2) Compteurs : 4 départements · 2 régions    │
├──────────────────────────────────────────────┤
│ (3) Ajouter une commune visitée               │
│     [recherche] [date] [note] [Ajouter]       │
├──────────────────────────────────────────────┤
│ (4) Liste des étapes                           │
│  ┌────────────────────────────────────────┐  │
│  │ Commune · date · note            [Modifier] │
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

1. Titre et compteur global des communes visitées.
2. Compteurs agrégés par département et région.
3. Formulaire d'ajout : recherche de commune, date, note optionnelle, action d'ajout.
4. Liste des étapes avec modification et suppression.

## Tasks to do

### `1)` Contrat partagé et spec rouge

1. Créer `packages/shared/src/passport.ts` : `PASSPORT_MAX_ENTRIES = 200`, `PASSPORT_NOTE_MAX = 280`, validation pure de date ISO `YYYY-MM-DD` non future (comparée au jour de Paris), normalisation/validation de note, statistiques pures sur une liste d'entrées, types `PassportEntry`, `PassportStats`, `PassportResponse`.
2. Écrire `packages/spec/src/passport.spec.ts` pour les règles pures et les cas API rouges avant le code ; exporter depuis `packages/shared/src/index.ts`.

### `2)` Constat vérifié du dépôt à respecter

1. `user_profiles` contient aujourd'hui `user_id`, `bio`, `profile_public`, `title`, `updated_at` (`packages/db/migrations/0012_profiles.ts:24-34`, `schema.ts:241-248`) : la migration 0043 ajoute `commune_coeur_code text null` par `add column if not exists` ; le type Kysely `UserProfileTable` est complété.
2. `profileRoutes` (`apps/api/src/routes/profile.ts:44`) déclare `GET /profile`, `PATCH /profile`, `PATCH /profile/title` avec `profileSchema` fermé l. 7-16 ; ajouter `PUT /profile/commune-coeur` sans modifier les corps existants, et ajouter `communeCoeur` à `profileSchema`. `PlayerProfile` (`services/profile.ts:60-79`) et `playerSchema` (`routes/players.ts:89-108`) sont également fermés : ajouter le champ dans les deux et dans l'objet retourné l. 804-819 ; `loadAccountProfileSettings` l. 823-850 gère `communeCoeur` en plus de `bio/profilePublic/title`.
3. `GET /ref/communes` fournit déjà `q`, `departement`, `limit` max 50 (`routes/ref.ts:69-102`) : le sélecteur de commune de `/passeport` et `/compte` s'appuie sur cette route ; ne pas modifier `routes/ref.ts`.
4. Les pages publiques `GET /players/:id` renvoient 404 identique pour inconnu/privé/bloqué (`routes/players.ts:115-155`) ; conserver ce comportement et n'ajouter `communeCoeur` qu'après cette garde.
5. Les tests API utilisent `app.handle(new Request(...))`, `signUp`/`authFetch` (`atelier-api.spec.ts:82-114`, origine `http://localhost:5174`) et nettoient via `createdUserIds`. Les tests profil existent dans `packages/spec/src/profile.spec.ts` (patron `loadPlayerProfile`) : étendre les fixtures/assertions de façon additive.

### `3)` Migration 0043, service et routes

1. Documenter dans `.docs/02-database.md` §4.27 : `travel_entries(user_id text not null references "user"(id) on delete cascade, code_insee text not null, visited_on date not null, note text null check (char_length(note) <= 280), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key (user_id, code_insee))` avec index `(user_id, visited_on)` ; `alter table user_profiles add column if not exists commune_coeur_code text null` (ou FK si le référentiel le permet ; sinon validation service) ; `up` rejouable.
2. Créer `packages/db/migrations/0043_passport.ts`, enregistrer dans `migrator.ts`, typer dans `schema.ts` (`travel_entries`, `user_profiles.commune_coeur_code`).
3. Créer `apps/api/src/services/passport.ts` : `listPassport(exec, userId)` (jointure `ref_communes`/`ref_departements`/`ref_regions` pour noms, statistiques distinctes, tri `visited_on desc`), `upsertEntry(exec, userId, input, now)` (transaction, validation commune dans `ref_communes`, date non future, note ≤ 280, limite 200 : si nouvelle commune et count ≥ 200 → `409 PASSPORT_LIMIT_REACHED` ; upsert sur `(user_id, code_insee)`), `deleteEntry(exec, userId, codeInsee)` (retourne `deleted: boolean` et stats), `setCommuneCoeur(exec, userId, codeInsee | null)` (valide la commune ou null, upsert `user_profiles` en conservant `bio`/`profile_public`/`title` et mettant `updated_at`), `getCommuneCoeur(exec, userId)` et résolution du nom pour `profile.ts`.
4. Créer `apps/api/src/routes/passport.ts` (préfixe `/passport`, monté dans `buildProtectedRoutes` de `app.ts` l. 70-92) :
   - `GET /` → 200 `{ entries: [{ codeInsee, nom, codeDepartement, departementNom, codeRegion, regionNom, visitedOn, note }], stats: { communes, departements, regions }, maxEntries: 200 }`
   - `POST /entries` body `{ codeInsee: string, visitedOn: string, note?: string | null }` → 200 `{ entry, stats }` ; `DELETE /entries/:codeInsee` → 200 `{ deleted, stats }`
   - Erreurs : `PASSPORT_COMMUNE_NOT_FOUND` 404, `PASSPORT_LIMIT_REACHED` 409, `PASSPORT_INVALID_DATE` 422, `PASSPORT_INVALID_NOTE` 422, `UNAUTHORIZED` 401.
5. Dans `routes/profile.ts` : ajouter `PUT /profile/commune-coeur` body `{ codeInsee: string | null }` → 200 `{ communeCoeur: { codeInsee, nom } | null }` (erreur `404 PASSPORT_COMMUNE_NOT_FOUND`), ajouter `communeCoeur` à `profileSchema` et à la réponse des `GET /profile`, `PATCH /profile` ; mettre à jour `services/profile.ts` (`AccountProfileSettings`, `loadAccountProfileSettings`, `PlayerProfile`, `loadPlayerProfile`) et `routes/players.ts` (`playerSchema`, réponse publique).

### `4)` Interface et documentation

1. Créer `apps/web/src/routes/passeport.tsx` (route `/passeport`), `content/passport.ts` (import direct, pas d'index central), `lib/passport.ts` (TanStack Query/Eden : list/upsert/delete, recherche de communes via `GET /ref/communes?q=...&limit=20`, mutations avec invalidation) : formulaire recherche + date + note, liste des étapes, compteurs, modification/suppression, états chargement/erreur/vide. Ajouter `/passeport` à `SalonPath`, `SECONDARY_NAV_BASE` (« Mon Passeport »), `SALON_TITLES` dans `nav-items.ts` ; vérifier `more-sheet.tsx`/`mobile.spec.ts`.
2. Étendre `apps/web/src/routes/compte.tsx` avec le sélecteur de commune de cœur (recherche via `/ref/communes`, affichage du nom, retrait `null`), et `apps/web/src/routes/players.$playerId.tsx` pour afficher `communeCoeur` s'il existe sans casser la vitrine existante ; textes dans `content/passport.ts`.
3. Mettre à jour `.docs/02-database.md`, `.docs/01-architecture.md` §2/§4.2/§4.5, `DESIGN_SYSTEM.md` §8, `.docs/03-active-task.md`.

### `5)` Specs API et E2E

1. Compléter `packages/spec/src/passport.spec.ts` avec tous les scénarios du Test Scope : fixtures `ref_*` préfixées, création/upsert/suppression d'entrées, limites/validations, statistiques, commune de cœur sur profil et vitrine publique/privée, confidentialité des entrées, suppression de compte ; mettre à jour `profile.spec.ts` pour le nouveau champ `communeCoeur` sans retirer d'assertion existante.
2. Écrire `packages/e2e/tests/passeport.spec.ts` : session ouverte, `/passeport`, recherche/ajout d'une commune préparée ou état vide + validation, compteurs, `/compte` choix de commune de cœur, affichage sur profil public, navigation mobile, 390 px.
3. Lancer les specs, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker ; vérifier `profile.spec.ts`, `vitrine.spec.ts`, `account.spec.ts`, `mobile.spec.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les limites, validations de date/note et statistiques sont pures et testées ; la spec rouge échoue avant le service. |
| 2 | La migration 0043 est rejouable ; les entrées sont privées, bornées à 200, validées contre le référentiel et upsertées par `(user_id, code_insee)` ; la commune de cœur est validée et n'apparaît publiquement que si la vitrine est publique ; aucune entrée de voyage n'est exposée par une route publique ; la suppression de compte nettoie tout ; `routes/ref.ts` n'est pas modifié et sa recherche `q` est réutilisée. |
| 3 | Les endpoints `/passport` et `PUT /profile/commune-coeur` respectent les formes et codes d'erreur ; les schémas fermés `profileSchema`/`playerSchema` déclarent `communeCoeur` ; les champs existants restent inchangés ; `GET /ref/communes` reste compatible. |
| 4 | `/passeport` permet l'ajout, la modification et la suppression d'étapes, affiche les compteurs et reste utilisable à 390 px ; le choix de commune de cœur est disponible sur `/compte` ; la vitrine publique affiche la commune de cœur sans casser la vitrine existante ; les libellés sont centralisés. |
| 5 | `passport.spec.ts` API et E2E sont verts ; `profile.spec.ts`, `vitrine.spec.ts`, `account.spec.ts`, `mobile.spec.ts` restent verts ; lint et typecheck verts. |
