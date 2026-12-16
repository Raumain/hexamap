---
status: done
---

# Instruction: Vitrine : cartes épinglées visuelles sous l'en-tête

## Architecture projection

```txt
.
├── apps/web/src/routes/players.$playerId.tsx      ✏️ modify  (position + rendu Card des épingles)
├── packages/e2e/tests/albums.spec.ts              ✏️ modify  (ordre, cartes visuelles, comptages)
├── DESIGN_SYSTEM.md                               ✏️ modify  (§8 vitrine : cartes épinglées)
├── .docs/01-architecture.md                       ✏️ modify  (§4.5 écran vitrine)
├── .docs/03-active-task.md                        ✏️ modify  (statut)
├── .docs/08-journal.md                            ✏️ modify  (entrée de session)
└── .docs/INDEX.md                                 ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Joueur public avec au moins 2 cartes épinglées et un tableau complet ; second compte ouvre `/players/:id` | La section Cartes épinglées apparaît immédiatement sous l'en-tête (nom/cadre), avant la bio, les compteurs d'annonces/amis et le meilleur tableau ; chaque épingle est rendue comme une `Card` `article.exhibit` avec son nom et sa rareté | browser |
| Happy path | Consulter la vitrine sur desktop puis mobile 390 px | Les épingles sont dans l'ordre des positions, lisibles en grille 2 colonnes sur mobile ; le meilleur tableau conserve exactement 4 `ol > li` dans sa propre section | browser |
| Edge case | Joueur sans épingle ; vitrine privée ; 320 px | La section des épingles est absente quand la liste est vide ; la vitrine privée reste 404 sans fuite ; aucun débordement horizontal à 320 px | browser |
| Teardown | Retirer les épingles/cartes de fixture et restaurer la session | Vitrine et base de test rendues à l'état initial | system |

## Wireframe

```txt
┌──────────────────────────────────────────────┐
│ (1) En-tête : nom, cadre, titre, ancienneté   │
├──────────────────────────────────────────────┤
│ (2) Cartes épinglées                         │
│     ┌──────┐ ┌──────┐                        │
│     │Carte │ │Carte │                        │
│     └──────┘ └──────┘                        │
├──────────────────────────────────────────────┤
│ (3) Bio (si présente)                        │
├──────────────────────────────────────────────┤
│ (4) Compteurs : annonces ouvertes · amis     │
│     Complétude                               │
├──────────────────────────────────────────────┤
│ (5) Meilleur tableau (4 emplacements)        │
├──────────────────────────────────────────────┤
│ (6) Badges de concours                       │
│     Contrôle ami                             │
└──────────────────────────────────────────────┘
```

1. En-tête actuel du joueur (nom, cadre, titre, membre depuis, commune de cœur).
2. Cartes épinglées rendues avec `Card`, section et liste distinctes du meilleur tableau, placées juste sous l'en-tête.
3. Bio textuelle existante, désormais après les épingles.
4. Compteurs « annonces ouvertes » et « amis » avec la complétude.
5. Meilleur tableau existant : liste `ol > li` de 4 emplacements inchangée.
6. Badges de concours et contrôle ami existants.

## Tasks to do

### `1)` Placer et rendre les cartes épinglées en cartes visuelles

> Rendre les épingles immédiatement visibles sous l'identité du joueur.

1. Dans `apps/web/src/routes/players.$playerId.tsx`, déplacer `<PinnedCardsSheet player={player} />` juste après `<header>` et avant la bio et le reste des feuilles (compteurs, meilleur tableau, badges, contrôle ami).
2. Dans `PinnedCardsSheet`, remplacer la liste de lignes texte par une grille responsive (`grid-cols-2` mobile, jusqu'à 5 colonnes sur grand écran) de `<Card variant="compact">` alimentées par les épingles enrichies (`category`, `rarity`, `nom`, `score`, `refCode`, `blasonUrl`, `blasonCredit`) ; conserver le titre `PLAYER_PROFILE.pinnedCardsTitle` et la liste avec `aria-label={PLAYER_PROFILE.pinnedCardsAriaLabel}` et l'ordre des positions.
3. Conserver le comportement actuel quand `pins` est vide (pas de section vide) et ne pas ajouter de données privées ; ne pas modifier le meilleur tableau ni sa liste `ol > li`.
4. Vérifier que les cartes épinglées ne perturbent pas le budget DOM des planches et que le comptage `article.exhibit` des tests existants reste ciblé par section.

### `2)` Tester le nouvel ordre et le rendu

> Verrouiller l'ordre demandé et l'absence de régression du meilleur tableau.

1. Mettre à jour `packages/e2e/tests/albums.spec.ts` : les épingles de la vitrine sont des `article.exhibit` avec leurs noms, dans l'ordre des positions ; la section Cartes épinglées précède la bio/les compteurs (+ « Annonces ouvertes »/« Amis ») et le meilleur tableau ; la section Meilleur tableau conserve `ol > li` = 4 ; vérifier 390 px et 320 px sans débordement.
2. Rejouer `packages/e2e/tests/vitrine.spec.ts`, `albums.spec.ts`, `account.spec.ts`, `mobile.spec.ts`, `design-system.spec.ts` et les specs ciblées ; corriger sans affaiblir les assertions existantes.
3. Vérifier au navigateur (desktop et 390 px) la section épinglée sous l'en-tête et l'absence de débordement à 320 px.

### `3)` Documenter la phase

> Mettre à jour la vérité de la vitrine et le journal.

1. Mettre à jour `DESIGN_SYSTEM.md` §8 (vitrine : ordre des sections, rendu `Card` des épingles), `.docs/01-architecture.md` §4.5, `.docs/03-active-task.md` et `.docs/08-journal.md`.
2. Régénérer `.docs/INDEX.md` via `bun run docs:index` et vérifier `docs:check` dans Docker.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Sur une vitrine publique, les cartes épinglées sont rendues en `Card` visuelles et placées juste sous l'en-tête, au-dessus de la bio, des annonces/amis et du meilleur tableau, dans l'ordre des positions. |
| 2 | Les E2E vérifient l'ordre, les cartes visuelles et le maintien `ol > li` = 4 du meilleur tableau ; `vitrine`, `albums`, `account`, `mobile` et `design-system` restent verts ; 390/320 px sans débordement. |
| 3 | `DESIGN_SYSTEM.md`, `.docs/01-architecture.md`, le statut et le journal décrivent le nouvel ordre ; `docs:check` est vert. |
