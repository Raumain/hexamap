---
status: pending
---

# Instruction: Monuments/Patrimoine et éditions limitées

## Architecture projection

```txt
.
├── packages/db/migrations/0042_monuments.ts              ✅ create  (référentiel, fragments, grants, game_config)
├── packages/db/src/seed/monuments.ts                     ✅ create  (24 monuments sourcés et crédités)
├── packages/db/src/migrator.ts                           ✏️ modify  (enregistrer 0042)
├── packages/db/src/schema.ts                             ✏️ modify  (CardCategory + types ref_monuments, user_patrimoine, user_patrimoine_grants)
├── packages/shared/src/monuments.ts                      ✅ create  (raretés, score, disponibilité, fragments)
├── packages/shared/src/display-category.ts               ✅ create  (Category | 'MONUMENT' pour les planches/affichage)
├── packages/shared/src/tableau.ts                        ✏️ modify  (slotMatchesCategory refuse MONUMENT)
├── packages/shared/src/palmares-theme.ts                 ✏️ modify  (MONUMENT hors thèmes)
├── packages/shared/src/atelier.ts                        ✏️ modify  (MONUMENT non craftable)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter monuments et display-category)
├── apps/api/src/services/config.ts                       ✏️ modify  (clés MONUMENTS_*)
├── apps/api/src/services/draw.ts                         ✏️ modify  (resolveCardMeta/nomsOfCategory MONUMENT)
├── apps/api/src/services/card-detail.ts                  ✏️ modify  (fiche d'un monument)
├── apps/api/src/services/chronique.ts                    ✏️ modify  (CHRONIQUE_REF_TYPE MONUMENT → null)
├── apps/api/src/services/monuments.ts                    ✅ create  (fragments, tirage, catalogue)
├── apps/api/src/services/quests.ts                       (créé en P0, modifié ici pour le fragment source QUESTS)
├── apps/api/src/services/geo-challenges.ts               (créé en phase 1, modifié ici pour le fragment source CHALLENGE)
├── apps/api/src/services/atelier.ts                      ✏️ modify  (refus MONUMENT)
├── apps/api/src/routes/cards.ts                          ✏️ modify  (schéma catégorie + listing)
├── apps/api/src/routes/market.ts                         ✏️ modify  (schéma catégorie + refus vente MONUMENT)
├── apps/api/src/routes/trades.ts                         ✏️ modify  (refus troc MONUMENT)
├── apps/api/src/routes/monuments.ts                      ✅ create  (GET /monuments, POST /monuments/draw)
├── apps/api/src/app.ts                                   ✏️ modify  (monter monumentRoutes dans buildProtectedRoutes)
├── apps/web/src/components/ui/Card.tsx                   ✏️ modify  (branche MONUMENT vers MonumentCard)
├── apps/web/src/components/ui/cards/monument-card.tsx    ✅ create  (planche dédiée)
├── apps/web/src/components/ui/cards/detailed-plate.tsx   ✏️ modify  (rendu détaillé MONUMENT)
├── apps/web/src/lib/category-theme.ts                    ✏️ modify  (méta d'affichage MONUMENT)
├── apps/web/src/styles.css                               ✏️ modify  (jetons de planche Monument si nécessaire)
├── apps/web/src/routes/patrimoine.tsx                    ✅ create  (salle Le Patrimoine)
├── apps/web/src/components/layout/nav-items.ts           ✏️ modify  (SalonPath, SECONDARY_NAV_BASE, SALON_TITLES)
├── apps/web/src/content/patrimoine.ts                    ✅ create  (libellés français)
├── apps/web/src/lib/patrimoine.ts                        ✅ create  (requêtes TanStack Query)
├── packages/spec/src/monuments.spec.ts                   ✅ create  (domaine, API, intégrité, exclusions)
├── packages/e2e/tests/patrimoine.spec.ts                 ✅ create  (parcours navigateur + planche)
├── packages/spec/src/cards.spec.ts                       ✏️ modify  (contrat de catégorie si nécessaire)
├── packages/e2e/tests/design-system.spec.ts              ✏️ modify  (budget DOM de la nouvelle planche)
├── .docs/02-database.md                                  ✏️ modify  (§4.26 ref_monuments, fragments, grants)
├── .docs/01-architecture.md                              ✏️ modify  (§2.1, §2.2, §4.2, §5)
├── .docs/11-atelier.md                                   ✏️ modify  (§10 : monument hors Atelier)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§7 planche Monument, §8 écran Patrimoine)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Appliquer la migration 0042 ; activer `MONUMENTS_ENABLED`, `MONUMENTS_DRAW_FRAGMENTS = 5` ; `createDb`/`runMigrations`, `signUp()` (patron `atelier-api.spec.ts:82-114`) ; `GET /api/v1/monuments` | 200 `{ enabled: true, fragments: 0, drawCost: 5, monuments: [ ... 24 entrées ... ] }` ; chaque entrée contient `{ code, nom, codeDepartement, codeRegion, description, rarete, scoreBase, edition, availableFrom, availableTo, owned: false }` ; `ref_monuments` couvre les 18 régions et contient 24 lignes | api |
| Happy path | Le joueur réclame les 3 quêtes du jour puis réussit 3/3 au Défi du Cadastre le même jour ; rejouer l'un des deux déclencheurs | `user_patrimoine_grants` contient `QUESTS` et `CHALLENGE` pour la journée ; `user_patrimoine.fragments = 2` ; les rappels sont idempotents (aucun second fragment) | api |
| Happy path | Accumuler 5 fragments puis `POST /api/v1/monuments/draw` | 200 `{ monument: { ... }, cardId, fragments: 0 }` ; 5 fragments retirés ; un monument actif non possédé est choisi via le RNG injecté ; `user_cards` reçoit `category = 'MONUMENT'`, `ref_code = code`, `rarity = rarete`, `score = score_base`, `kind = 'BASE'`, `source = 'BASE'` ; le catalogue marque `owned: true` | api |
| Edge case | Tenter un tirage avec 4 fragments, ou avec 5 fragments alors que tous les monuments actifs sont possédés ; désactiver `MONUMENTS_ENABLED` | `409 MONUMENTS_NOT_ENOUGH_FRAGMENTS`, `409 MONUMENTS_COMPLETE`, `503 MONUMENTS_DISABLED` ; aucun fragment perdu ; `GET` renvoie `{ enabled: false, fragments, drawCost: 5, monuments: [...] }` ou `monuments: []` selon le choix documenté (préférer la projection sans tirage) | api |
| Edge case | Un monument est hors de sa fenêtre `available_from`/`available_to` (horloge injectée) | Il reste visible dans la collection s'il est possédé, mais n'est jamais choisi par le tirage ; un monument `edition` non nul s'affiche avec son badge d'édition | api |
| Edge case | Tenter marché `POST /listings`, enchère `POST /market/auctions`, troc `POST /trades`, `POST /atelier/craft`, `POST /atelier/melt` et `POST /tableaux` avec un monument | `409 MONUMENT_NOT_TRADEABLE`, `409 MONUMENT_NOT_CRAFTABLE`, `409 TABLEAU_SLOT_MISMATCH` (ou code existant de slot) ; aucun débit ni mutation | api |
| Edge case | Vérifier le tirage standard des tickets et les records exhaustifs | `CATEGORY` partagé reste les 4 catégories de jeu ; `MONUMENT` n'est jamais retourné par `weightedCategory` ni tiré par un ticket ; les tests de distribution existants restent verts ; `tests` de `cards.spec.ts`/`palmares-theme`/`atelier` restent verts | api |
| Edge case | Consulter la fiche d'un monument possédé (`GET /api/v1/cards/:id` ou route existante) et la collection | La fiche résout nom, département, région, description, rareté et score ; la collection liste `MONUMENT` ; la planche détaillée ne casse pas le budget DOM | api |
| Teardown | `afterAll` supprime `user` via `createdUserIds`, les lignes `ref_monuments` créées par les fixtures le cas échéant, puis `db.destroy()` | Base rendue à son état antérieur | system |
| Happy path (navigateur) | Ouvrir `/patrimoine` avec un compte E2E préparé à 5 fragments, ouvrir un carnet et voir la nouvelle planche Monument | Le compteur de fragments baisse, la carte apparaît dans la collection, la planche respecte le budget DOM et le rendu mobile 390 px | browser |

## Wireframe

```txt
Écran /patrimoine — 390 px
┌──────────────────────────────────────────────┐
│ (1) Titre « Le Patrimoine » · fragments 5/5   │
├──────────────────────────────────────────────┤
│ (2) [Ouvrir un carnet] → 1 monument actif     │
│     (désactivé si < 5 ou collection complète) │
├──────────────────────────────────────────────┤
│ (3) Grille des monuments                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐      │
│  │(4) planche│ │(4) planche│ │(4) planche│      │
│  │ possédée  │ │  masquée  │ │ édition  │      │
│  └──────────┘ └──────────┘ └──────────┘      │
│ (5) Légende des fragments et des éditions     │
└──────────────────────────────────────────────┘
```

1. Titre et compteur de fragments de patrimoine.
2. Action d'ouverture de carnet avec ses conditions d'éligibilité.
3. Grille des monuments (possédés en couleur, non possédés en silhouette, édition limitée avec badge).
4. Planche Monument dédiée : nom, département/région, rareté, score, description courte et crédit.
5. Rappel des sources de fragments et de la fenêtre des éditions.

## Tasks to do

### `1)` Contrat partagé et décision de catégorie

1. **Ne pas étendre `CATEGORY`** (`packages/shared/src/rarity.ts:54`) qui reste les 4 catégories de jeu (`REGION`, `DEPARTEMENT`, `COMMUNE`, `RUE`) utilisées par le tirage, `CATEGORY_WEIGHTS`, `Tableau`, `Palmarès` et `Atelier`. Créer `packages/shared/src/display-category.ts` exposant `export type DisplayCategory = Category | 'MONUMENT'` et un garde `isMonument(category)` ; `MONUMENT` n'est jamais produit par `weightedCategory` (`apps/api/src/services/draw.ts:57-60`) et `CARD_CATEGORIES` de `ticket.ts:89` reste `['COMMUNE','RUE']`.
2. Créer `packages/shared/src/monuments.ts` : `MONUMENT_RARITIES` (les 6 `Rarity` restent valides), `MONUMENT_SCORE` = `EDITION_SCORE` (200/400/750/1250/2000/3500, valeurs déjà présentes dans `rarity.ts:34-41`), `isMonumentAvailable(monument, now)` (borne `available_from`/`available_to` incluse, `null` = toujours actif), `PATRIMOINE_FRAGMENT_SOURCES = ['QUESTS','CHALLENGE']`, `MONUMENTS_DRAW_FRAGMENTS_DEFAULT = 5`, helper `fragmentsAfterDraw`.
3. Écrire les cas rouges de `packages/spec/src/monuments.spec.ts` : disponibilité par fenêtre, tirage, exclusions Tableau/Atelier/marché/troc, poids de tirage inchangé, 24 lignes/18 régions du semis ; exporter `monuments` et `display-category` depuis `packages/shared/src/index.ts`.

### `2)` Semis exact des 24 monuments

Créer `packages/db/src/seed/monuments.ts` avec exactement ces 24 lignes (codes région INSEE `11 24 27 28 32 44 52 53 75 76 84 93 94` + DROM `01 02 03 04 06` ; `score_base` = `EDITION_SCORE[rarete]` ; `image_url`/`image_credit` = `null` sauf si un visuel local libre est ajouté, aucun appel externe au runtime ; les 4 éditions ont `edition = 'Édition 2026'`, `available_from = '2026-01-01T00:00:00Z'`, `available_to = '2027-01-01T00:00:00Z'`). La colonne `commune` du tableau est indicative pour la rédaction : `ref_monuments` ne stocke que `code_departement` et `code_region` (pas de code commune) :

| code | nom | dép. | région | commune | description | rareté | score | édition |
| --- | --- | --- | --- | --- | --- | --- | ---: | --- |
| tour-eiffel | Tour Eiffel | 75 | 11 | Paris | Tour de fer de 330 m édifiée par Gustave Eiffel pour l'Exposition universelle de 1889. | MYTHIQUE | 3500 | Édition 2026 |
| basilique-fourviere | Basilique Notre-Dame de Fourvière | 69 | 84 | Lyon | Basilique de style romano-byzantin dominant Lyon depuis la colline de Fourvière. | EPIQUE | 2000 | non |
| citadelle-besancon | Citadelle de Besançon | 25 | 27 | Besançon | Ouvrage militaire de Vauban inscrit à l'UNESCO sur un éperon rocheux du Doubs. | RARE | 750 | non |
| remparts-saint-malo | Remparts de Saint-Malo | 35 | 53 | Saint-Malo | Enceinte de granite de 1,8 km ceinturant la cité corsaire intra-muros. | RARE | 750 | non |
| alignements-carnac | Alignements de Carnac | 56 | 53 | Carnac | Ensembles de menhirs néolithiques sur plus de 4 km, parmi les plus grands au monde. | EPIQUE | 2000 | non |
| chateau-chambord | Château de Chambord | 41 | 24 | Chambord | Domaine royal de la Renaissance à escalier à double révolution et parc clos de 5 400 ha. | EPIQUE | 2000 | non |
| cathedrale-chartres | Cathédrale de Chartres | 28 | 24 | Chartres | Cathédrale gothique classée au patrimoine mondial, célèbre pour ses vitraux et son labyrinthe. | RARE | 750 | non |
| citadelle-calvi | Citadelle de Calvi | 2B | 94 | Calvi | Citadelle génoise perchée au-dessus de la cité corse, dominant la baie de Calvi. | RARE | 750 | non |
| cathedrale-strasbourg | Cathédrale de Strasbourg | 67 | 44 | Strasbourg | Cathédrale gothique à façade asymétrique et flèche de 142 m, longtemps plus haute du monde. | EPIQUE | 2000 | non |
| place-stanislas | Place Stanislas | 54 | 44 | Nancy | Ensemble classé à l'UNESCO au cœur de Nancy, avec ses grilles dorées et ses pavillons. | RARE | 750 | non |
| cathedrale-amiens | Cathédrale d'Amiens | 80 | 32 | Amiens | Plus vaste cathédrale gothique de France par sa surface intérieure. | EPIQUE | 2000 | non |
| mont-saint-michel | Mont-Saint-Michel | 50 | 28 | Le Mont-Saint-Michel | Abbaye bénédictine et village fortifié sur un îlot rocheux de la Baie. | MYTHIQUE | 3500 | Édition 2026 |
| abbaye-aux-hommes | Abbaye aux Hommes | 14 | 28 | Caen | Ancienne abbaye bénédictine fondée par Guillaume le Conquérant, aujourd'hui hôtel de ville de Caen. | INHABITUELLE | 400 | non |
| dune-du-pilat | Dune du Pilat | 33 | 75 | La Teste-de-Buch | Plus haute dune de sable d'Europe, environ 103 m, en bordure du bassin d'Arcachon. | RARE | 750 | non |
| phare-cordouan | Phare de Cordouan | 33 | 75 | Le Verdon-sur-Mer | Plus ancien phare de France encore en activité, dit « Versailles de la mer ». | EPIQUE | 2000 | non |
| pont-du-gard | Pont du Gard | 30 | 76 | Vers-Pont-du-Gard | Aqueduc romain à trois rangs d'arches sur le Gardon, inscrit à l'UNESCO. | MYTHIQUE | 3500 | Édition 2026 |
| cite-carcassonne | Cité médiévale de Carcassonne | 11 | 76 | Carcassonne | Cité fortifiée à double enceinte et 52 tours, restaurée par Viollet-le-Duc. | EPIQUE | 2000 | non |
| chateau-ducs-bretagne | Château des ducs de Bretagne | 44 | 52 | Nantes | Forteresse médiévale et palais des ducs de Bretagne au cœur de Nantes. | RARE | 750 | non |
| palais-des-papes | Palais des Papes | 84 | 93 | Avignon | Forteresse gothique et résidence pontificale du XIVe siècle au bord du Rhône. | EPIQUE | 2000 | non |
| fort-delgres | Fort Delgrès | 971 | 01 | Basse-Terre | Fort militaire surplombant la ville de Basse-Terre, lié à la mémoire de Louis Delgrès. | RARE | 750 | non |
| fort-saint-louis | Fort Saint-Louis | 972 | 02 | Fort-de-France | Fort militaire construit par les Français au XVIIe siècle, dominant la rade de Fort-de-France. | INHABITUELLE | 400 | non |
| iles-du-salut | Îles du Salut | 973 | 03 | Kourou | Groupe de trois îles rocheuses au large de Kourou, marqué par l'histoire du bagne. | RARE | 750 | non |
| piton-fournaise | Piton de la Fournaise | 974 | 04 | Sainte-Rose | Volcan bouclier actif de l'île de La Réunion, culminant à plus de 2 600 m. | EPIQUE | 2000 | non |
| ilot-mbouzi | Îlot Mbouzi | 976 | 06 | Dzaoudzi | Îlot protégé de la réserve naturelle nationale de Mayotte, riche en biodiversité marine et terrestre. | RARE | 750 | non |

### `3)` Migration 0042, intégrité et services

1. Documenter dans `.docs/02-database.md` §4.26 : `ref_monuments(code text primary key, nom text not null, code_departement text not null, code_region text not null, description text not null, rarete text not null check (rarete in ('COMMUNE','INHABITUELLE','RARE','EPIQUE','LEGENDAIRE','MYTHIQUE')), score_base integer not null check (score_base > 0), edition text null, image_url text null, image_credit text null, available_from timestamptz null, available_to timestamptz null, created_at timestamptz not null default now())`, `user_patrimoine(user_id text primary key references "user"(id) on delete cascade, fragments integer not null default 0 check (fragments >= 0), updated_at timestamptz not null default now())`, `user_patrimoine_grants(user_id text not null references "user"(id) on delete cascade, day date not null, source text not null check (source in ('QUESTS','CHALLENGE')), created_at timestamptz not null default now(), primary key (user_id, day, source))` ; clés `game_config` `MONUMENTS_ENABLED` (true), `MONUMENTS_DRAW_FRAGMENTS` (5).
2. Créer `packages/db/migrations/0042_monuments.ts` : créer les tables, insérer le semis `on conflict (code) do nothing`, insérer les clés `game_config` `on conflict do nothing`. **Intégrité référentielle** : lire `packages/db/migrations/0014_ref_integrity.ts` et vérifier la fonction trigger qui compte les catégories ; créer dans 0042 la mise à jour de la fonction trigger (remplacement idempotent) pour que `MONUMENT` ne soit pas compté parmi les 4 catégories historiques et/ou pour contrôler `ref_monuments(code)` selon le patron 0014 (aucune modification de 0014, migration appliquée immuable). Prouver par une spec migration.
3. Étendre `packages/db/src/schema.ts` : `CardCategory = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE' | 'MONUMENT'` (l. 5), types `RefMonumentTable`, `UserPatrimoineTable`, `UserPatrimoineGrantTable`, entrées dans `Database`.
4. Adapter les **records exhaustifs et littéraux** recensés : `apps/api/src/routes/market.ts:20-25` (ajouter `MONUMENT` au schéma puis refuser par `MONUMENT_NOT_TRADEABLE`), `apps/api/src/services/chronique.ts:25` (`MONUMENT: null`), `apps/api/src/services/profile.ts:98` (`CARD_CATEGORIES` reste les 4 catégories de vitrine ou ajoute `MONUMENT` seulement pour le comptage ; décider et tester), `apps/api/src/services/palmares.ts:423` (`isCardCategory` doit refuser `MONUMENT` dans le Palmarès/Tableau), `apps/web/src/components/ui/Card.tsx:10-95` (`type: DisplayCategory`, branche `MONUMENT` → `MonumentCard`), `apps/web/src/lib/category-theme.ts` (`CATEGORY_META` typé sur `DisplayCategory` avec une entrée `MONUMENT`), `apps/web/src/components/ui/cards/detailed-plate.tsx` (métal/planche MONUMENT), `apps/web/src/content/tickets.ts:5`/`apps/web/src/routes/index.tsx:20`/`apps/web/src/lib/atlas.ts:84` restent sur les 4 catégories de jeu, `packages/e2e/tests/fixtures/auth.ts:25-28` reste sur 4 catégories ; `apps/web/src/lib/atlas.ts` et `dictionary.ts` ne listent pas les monuments. Vérifier par `bun run typecheck` que tout `Record<CardCategory,...>` restant est traité.
5. Adapter `apps/api/src/services/draw.ts` : `resolveCardMeta` et `nomsOfCategory` ajoutent un cas `MONUMENT` qui lit `ref_monuments` (nom, score = `score_base`, pas de blason), `drawCard` refuse explicitement `MONUMENT` (`HttpError(422, 'MONUMENT_NOT_DRAWABLE', ...)`) pour qu'aucun appel ne puisse tirer un monument par erreur ; `apps/api/src/services/card-detail.ts` gère `MONUMENT` (nom, département, région, description, chronique absente, score/rareté) ; `apps/api/src/services/atelier.ts` rejette `MONUMENT` (`MONUMENT_NOT_CRAFTABLE`) ; `routes/market.ts`/`routes/trades.ts`/`routes/auctions.ts` rejettent `MONUMENT` (`MONUMENT_NOT_TRADEABLE`).
6. Créer `apps/api/src/services/monuments.ts` : `getMonumentsState(exec, userId, now)` (liste `ref_monuments` triée par `nom`, `owned` via `EXISTS user_cards category='MONUMENT' ref_code=code`, fragments depuis `user_patrimoine`, `drawCost`), `grantPatrimoineFragment(exec, userId, source, now)` (transaction ou appelant en transaction, `INSERT user_patrimoine_grants ... ON CONFLICT DO NOTHING RETURNING`, si inséré upsert `user_patrimoine` fragments + 1), `drawMonument(exec, userId, rng, now)` (transaction, verrou `user_patrimoine FOR UPDATE`, flag via `config.ts`, fragments >= coût, sélection des monuments disponibles non possédés, tirage uniforme via `rng` injecté, `INSERT user_cards` via `insertUserCard` importé de `tickets.ts`/`ticket.ts` ou duplication contrôlée avec `category: 'MONUMENT'`, `ref_code: code`, `rarity: monument.rarete`, `score: monument.score_base`, `kind: 'BASE'` ; décrément des fragments ; retour `{ monument, cardId, fragments }`), `loadActiveMonuments`.
7. Brancher `grantPatrimoineFragment` dans `apps/api/src/services/quests.ts` (au bonus `ALL_QUESTS` réclamé pour la journée, source `'QUESTS'`) et `apps/api/src/services/geo-challenges.ts` (au score 3/3 du défi quotidien, source `'CHALLENGE'`), sans faire échouer l'action principale si le grant échoue (même transaction ou log d'erreur selon le patron à définir ; préférer la transaction de la récompense).
8. Ajouter `apps/api/src/routes/monuments.ts` (préfixe `/monuments`) : `GET /` → 200 `{ enabled, fragments, drawCost, monuments: [{ code, nom, codeDepartement, codeRegion, description, rarete, scoreBase, edition, availableFrom, availableTo, owned }] }` ; `POST /draw` → 200 `{ monument, cardId, fragments }` ; erreurs `MONUMENTS_DISABLED` 503, `MONUMENTS_NOT_ENOUGH_FRAGMENTS` 409, `MONUMENTS_COMPLETE` 409 ; monter `monumentRoutes` dans `buildProtectedRoutes` (`app.ts` l. 70-92), clés dans `config.ts` (lecture stricte `GAME_CONFIG_MISSING` si absente).

### `4)` Planche Monument, écran Le Patrimoine et navigation

1. Créer `apps/web/src/components/ui/cards/monument-card.tsx` en suivant le contrat de `Card.tsx:10-95` et les composants de `components/ui/cards/` (`card-shell.ts`, `region-card.tsx`, etc.) : props `{ rarity, name, score, codeDepartement, codeRegion, description?, edition?, owned?, className? }`, jetons `--plate-metal`/rareté de `styles.css:38-44` (aucune couleur littérale), budget DOM ≤ 18 nœuds non-SVG, pas de texte < 10 px ; enregistrer la branche `MONUMENT` dans `Card.tsx` (remplacer le repli `RueCard`) et ajouter le rendu `detailed` dans `detailed-plate.tsx` ; étendre `category-theme.ts` et `design-system.spec.ts`.
2. Créer `apps/web/src/routes/patrimoine.tsx`, `content/patrimoine.ts`, `lib/patrimoine.ts` : compteur de fragments, bouton d'ouverture de carnet, grille des 24 monuments (états possédé/non possédé/édition), fiche détaillée accessible, états chargement/erreur/désactivé ; ajouter `/patrimoine` à `SalonPath`, `SECONDARY_NAV_BASE` (« Le Patrimoine »), `SALON_TITLES` dans `nav-items.ts` (cible 44 px) ; vérifier la feuille mobile et les tests de comptage.
3. Ajouter la catégorie `MONUMENT` aux filtres de collection (`routes/collection.tsx` et `apps/web/src/lib/collection-search.ts` si nécessaire) sans la proposer dans les sélecteurs de Tableau, d'Atelier, de thème, de marché ou d'enchère. Mettre à jour `.docs/01-architecture.md` §2.1/§2.2/§4.2/§5, `.docs/11-atelier.md` §10, `DESIGN_SYSTEM.md` §7/§8, `.docs/03-active-task.md`.

### `5)` Specs API, intégrité et E2E

1. Compléter `packages/spec/src/monuments.spec.ts` avec tous les scénarios du Test Scope, y compris : semis 24 lignes/18 régions (vérifier aussi `packages/db/src/seed/monuments.ts`), migration 0042 rejouable + trigger d'intégrité, grants idempotents `QUESTS`/`CHALLENGE`, tirage avec RNG fixe et sans doublon, fenêtres d'édition, désactivation, refus marché/troc/enchère/Atelier/fonte/Tableau, `weightedCategory`/tickets inchangés, fiche carte.
2. Adapter `packages/spec/src/cards.spec.ts` si le contrat de catégorie l'exige ; ajouter le cas de migration dans `monuments.spec.ts` ou un `monuments-migration.spec.ts`.
3. Écrire `packages/e2e/tests/patrimoine.spec.ts` : compte E2E préparé avec 5 fragments (SQL via `DATABASE_URL` comme `account.spec.ts:191-195` si le banc le permet, sinon état vide + test API pour le tirage), ouverture d'un carnet, apparition de la planche Monument, fiche détaillée, état mobile 390 px, budget DOM.
4. Lancer specs, e2e ciblé, `bun run lint`, `bun run typecheck` dans Docker ; vérifier `cards.spec.ts`, `atelier*.spec.ts`, `palmares-theme*.spec.ts`, `design-system.spec.ts`, `market.spec.ts`, `trade.spec.ts` verts.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `CATEGORY` partagé reste les 4 catégories de jeu ; `DisplayCategory` ajoute `MONUMENT` sans contaminer tirage/Tableau/Palmarès/Atelier ; les fonctions de disponibilité et de fragments sont pures ; la spec rouge échoue avant implémentation. |
| 2 | Le fichier de semis contient exactement 24 monuments, dont 4 éditions avec la fenêtre 2026-01-01 → 2027-01-01, couvrant les 18 régions (métropole + 5 DROM), avec des codes département/région valides et des scores conformes au barème. |
| 3 | La migration 0042 est rejouable ; l'intégrité référentielle accepte les monuments sans relâcher les catégories historiques ; les grants sont uniques par jour/source ; le tirage consomme exactement 5 fragments et n'ajoute qu'un monument actif non possédé sans doublon ; tout est refusé proprement si désactivé/incomplet ; marché, troc, enchère, Atelier, fonte et Tableau refusent `MONUMENT` ; aucun ticket ne tire `MONUMENT` ; `resolveCardMeta`/`nomsOfCategory`/`card-detail` gèrent les monuments. |
| 4 | La planche Monument respecte le budget DOM, le design system, le contraste et 390 px ; `/patrimoine` couvre les états vide, partiel, complet et désactivé ; la navigation est mise à jour dans `nav-items.ts` et les tests mobiles ; les libellés sont centralisés. |
| 5 | `monuments.spec.ts` API/migration et `patrimoine.spec.ts` E2E sont verts ; `cards.spec.ts`, `atelier*.spec.ts`, `palmares-theme*.spec.ts`, `design-system.spec.ts`, `market.spec.ts`, `trade.spec.ts` restent verts ; lint et typecheck verts. |
