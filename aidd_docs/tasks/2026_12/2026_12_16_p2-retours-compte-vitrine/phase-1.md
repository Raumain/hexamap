---
status: done
---

# Instruction: Cartes épinglées visuelles et filtres sur /compte

## Architecture projection

```txt
.
├── packages/shared/src/albums.ts                                  ✏️ modify  (PinnedCard enrichi)
├── apps/api/src/services/albums.ts                                ✏️ modify  (score/blason dans listPinnedCards)
├── apps/api/src/routes/players.ts                                 ✏️ modify  (pinnedCardSchema fermé enrichi)
├── apps/web/src/components/collection/collection-filters.tsx      ✅ create  (filtres partagés collection)
├── apps/web/src/routes/collection.tsx                             ✏️ modify  (utilise le composant partagé)
├── apps/web/src/routes/compte.tsx                                 ✏️ modify  (PinsEditor : cartes visuelles + filtres)
├── apps/web/src/content/account.ts                                ✏️ modify  (libellés filtres/résultats/épingles)
├── packages/spec/src/albums.spec.ts                               ✏️ modify  (pins enrichies API)
├── packages/spec/src/profile.spec.ts                              ✏️ modify  (pins enrichies sur profil public)
├── packages/e2e/tests/albums.spec.ts                              ✏️ modify  (cartes visuelles, filtres, 390/320)
├── apps/web/src/content/player-profile.ts                         ✏️ modify  (libellés de rendu partagé si requis)
├── DESIGN_SYSTEM.md                                               ✏️ modify  (§8 section Cartes épinglées)
├── .docs/01-architecture.md                                       ✏️ modify  (§4.2 contrat PinnedCard, §4.5 compte)
├── .docs/03-active-task.md                                        ✏️ modify  (statut)
├── .docs/08-journal.md                                            ✏️ modify  (entrée de session)
└── .docs/INDEX.md                                                 ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Compte E2E avec cartes possédées de plusieurs catégories et raretés, ouvrir `/compte` (session `global-setup`) | La section Cartes épinglées affiche les cartes sous forme de planches `article.exhibit` et les contrôles de filtres ; `GET /api/v1/profile` renvoie des épingles enrichies avec `score` et `blasonUrl` | browser |
| Happy path | Filtrer par catégorie, rareté puis rechercher par nom/code, ajouter une carte épinglée | Seules les cartes correspondantes restent affichées ; la carte ajoutée apparaît en carte visuelle dans la liste ordonnée ; l'ordre est conservé après mutation | browser |
| Edge case | Réinitialiser les filtres ; atteindre 5 épingles ; tester 390 px et 320 px | Les filtres reviennent à l'état vide initial ; les candidats sont désactivés avec message de limite ; aucun débordement horizontal et boutons ≥ 44 px | browser |
| Edge case | Appeler `GET /api/v1/players/:id` privé et `GET /api/v1/profile` sans session | La vitrine privée reste 404 `PLAYER_NOT_FOUND` sans fuite d'épingles ; la route protégée reste 401/403 | api |
| Teardown | Supprimer les cartes/albums/épingles de fixture et restaurer la session | Base et profil de test rendus à l'état initial | system |

## Wireframe

```txt
┌──────────────────────────────────────────────┐
│ (1) Mon compte — section Cartes épinglées    │
├──────────────────────────────────────────────┤
│ (2) Épinglées (x/5)                          │
│     ┌────┐ ┌────┐ ┌────┐                    │
│     │Carte│ │Carte│ │Carte│  ↑ ↓ Retirer      │
│     └────┘ └────┘ └────┘                    │
├──────────────────────────────────────────────┤
│ (3) Filtres [Rechercher…]                    │
│     Catégorie : Toutes · …                   │
│     Rareté : ☐ … ☐ …        [Réinitialiser] │
├──────────────────────────────────────────────┤
│ (4) Cartes disponibles (grille)              │
│     ┌────┐ ┌────┐ ┌────┐                    │
│     │Carte│ │Carte│ │Carte│  [Épingler]       │
│     └────┘ └────┘ └────┘                    │
└──────────────────────────────────────────────┘
```

1. Section du compte, entre Cadre de profil et Commune de cœur.
2. Cartes épinglées rendues avec `Card` en grille responsive, avec position, déplacement et retrait.
3. Filtres partagés : recherche, catégories, raretés et réinitialisation.
4. Cartes possédées non épinglées, rendues en cartes visuelles avec action d'épinglage.

## Tasks to do

### `1)` Enrichir le contrat PinnedCard et l'API

> Que chaque épingle porte de quoi rendre une `Card` complète côté vitrine et côté compte.

1. Ajouter à `PinnedCard` (`packages/shared/src/albums.ts`) les champs `score: number`, `blasonUrl: string | null` et `blasonCredit: string | null` en conservant tous les champs existants.
2. Dans `apps/api/src/services/albums.ts` (`listPinnedCards`), sélectionner `uc.score` et résoudre les blasons via les helpers existants (`resolveCardAssets`/`blasonOf` de `services/draw.ts`, comme `loadPlayerProfile`), sans requête externe.
3. Déclarer explicitement ces champs dans `pinnedCardSchema` (`apps/api/src/routes/players.ts`, schéma fermé) et vérifier que `profileSchema`/`playerSchema` restent fermés.
4. Étendre `packages/spec/src/albums.spec.ts` et `packages/spec/src/profile.spec.ts` de façon additive pour vérifier les épingles enrichies sur `/profile` et `/players/:id` publics, l'absence de fuite sur vitrine privée et la suppression de compte.

### `2)` Extraire les filtres de collection partagés

> Réutiliser exactement la recherche, les catégories, les raretés et la réinitialisation de `/collection`.

1. Créer `apps/web/src/components/collection/collection-filters.tsx` à partir du `CollectionFiltersPanel` local de `apps/web/src/routes/collection.tsx`, avec une API contrôlée (`filters`, `onChange`, libellés depuis `content/collection.ts`), la recherche débouncée, les boutons catégorie `aria-pressed`, les raretés `role="checkbox"` et le bouton de réinitialisation.
2. Faire utiliser ce composant par `collection.tsx` sans changer la synchronisation URL ni le comportement existant de `/collection`.
3. Réutiliser `filterCollectionCards`/`normalizeSearchText` (`apps/web/src/lib/collection-search.ts`) dans `PinsEditor` et supprimer le doublon local `normalizeCardSearch` de `apps/web/src/routes/compte.tsx`, sans dupliquer la logique de filtrage.

### `3)` Afficher les cartes visuelles et les filtres dans Cartes épinglées

> Remplacer les lignes texte par des cartes, dans les épinglées comme dans les candidates.

1. Dans `apps/web/src/routes/compte.tsx` (`PinsEditor`, `PinnedList`, `PinCandidateSection`, `PinCandidateOutcome`), rendre chaque épingle et chaque candidate avec `<Card variant="compact">` (en grille responsive 2 colonnes sur mobile) à partir des données collection/épingles enrichies ; conserver les boutons monter/descendre/retirer et l'action Épingler avec des cibles ≥ 44 px et le clavier.
2. Intégrer le composant de filtres partagé à `PinsEditor` (recherche, catégorie, rareté, réinitialiser) et remplacer le plafond silencieux de 20 résultats par un affichage filtré cohérent (grille bornée ou scrollable avec compteur de résultats explicite, sans liste texte).
3. Mettre à jour `apps/web/src/content/account.ts` avec les libellés français des filtres, résultats, états vides et actions, en supprimant les libellés devenus inutiles.
4. Conserver la mise à jour du cache profil (`accountProfileQueryKey`) et l'invalidation `['players']` après mutation ; garder les états chargement, erreur avec « Réessayer », vide et limite atteinte.

### `4)` Tester, vérifier et documenter

> Verrouiller le nouveau rendu sans casser la vitrine existante.

1. Mettre à jour `packages/e2e/tests/albums.spec.ts` pour vérifier les cartes visuelles dans les épinglées et les candidates, les filtres catégorie/rareté/recherche/réinitialiser, l'ajout/ordre/retrait, l'absence de débordement à 390 px et 320 px, et le maintien du comptage `ol > li` = 4 du meilleur tableau.
2. Rejouer les specs ciblées (`albums`, `profile`, `account`, `release-notes` si impact), les E2E `albums`, `vitrine`, `account`, `mobile`, `design-system`, ainsi que lint/typecheck/docs:check dans Docker ; corriger sans affaiblir les assertions.
3. Mettre à jour `DESIGN_SYSTEM.md` §8, `.docs/01-architecture.md` §4.2/§4.5, `.docs/03-active-task.md` et `.docs/08-journal.md`, régénérer `.docs/INDEX.md` via `bun run docs:index` et vérifier `docs:check` (budget respecté).

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `PinnedCard`, `pinnedCardSchema` et la réponse API exposent `score`, `blasonUrl` et `blasonCredit` ; les épingles publiques sont enrichies sans casser la vitrine privée ni les schémas fermés. |
| 2 | Le panneau de filtres est un composant partagé utilisé par `/collection` et `/compte`, sans changement de comportement de `/collection`. |
| 3 | La section Cartes épinglées de `/compte` affiche des cartes visuelles `Card`, propose recherche, catégorie, rareté et réinitialisation, et reste utilisable au clavier à 390/320 px. |
| 4 | `albums.spec.ts` E2E couvre cartes visuelles et filtres ; les suites `vitrine`, `account`, `mobile`, `design-system` et specs ciblées restent vertes ; `docs:check` est vert. |
