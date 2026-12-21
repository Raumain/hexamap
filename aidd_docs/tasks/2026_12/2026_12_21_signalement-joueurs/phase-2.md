---
status: pending
---

# Instruction: Web — lien vers l'issue dans le guichet

## Architecture projection

```txt
.
├── ✏ apps/web/src/content/guichet.ts
├── ✏ apps/web/src/routes/guichet.tsx
├── ✅ packages/spec/src/guichet-feedback.dom.spec.ts
└── ✏ packages/spec/src/guichet-notifications.dom.spec.ts
```

## Test Scope

| Scenario     | Action                  | Observable outcome   | Actor                           |
| ------------ | ----------------------- | -------------------- | ------------------------------- |
| Setup | Monter la page Guichet avec des notifications `FEEDBACK_ISSUE` (URL GitHub valide) et les autres kinds | La liste s'affiche | browser |
| Happy path | Une notification `FEEDBACK_ISSUE` avec `url=https://github.com/Raumain/hexamap/issues/42` et `type=bug` | La description française s'affiche et un lien « Voir l'issue » pointe vers l'URL, ouvert dans un nouvel onglet avec `rel="noopener noreferrer"` | browser |
| Edge case | Payload sans `url` ou URL hors `https://github.com/` | Description de repli, aucun lien cliquable rendu | browser |
| Edge case | Filtre de famille `SYSTEM` | La notification apparaît sous le libellé défini dans `GUICHIET.families.SYSTEM` | browser |
| Teardown | Démonter les racines React et restaurer les globals happy-dom | État DOM initial | browser |

## Tasks to do

### `1)` Libellés du guichet

> Donner une copie française à la famille et au kind.

1. Dans `apps/web/src/content/guichet.ts` : ajouter `SYSTEM` dans `families` (objet `satisfies Record<NotificationFamily, string>`, libellé français court dans le ton du guichet ; le filtre est rendu dynamiquement par `FilterBar`, `guichet.tsx:327`), ajouter `descriptions.FEEDBACK_ISSUE` (par exemple « Votre signalement a été transmis. Retrouvez l'issue sur GitHub. ») et un libellé d'action `actions.viewIssue` (par exemple « Voir l'issue »).

### `2)` Rendu du lien dans le guichet

> Afficher un lien externe sûr uniquement pour le nouveau kind.

1. Dans `apps/web/src/routes/guichet.tsx` : ajouter le cas `FEEDBACK_ISSUE` dans `describeNotification` (lecture de `stringField(payload, 'url')`, case gardé par `isNotificationKind`), et dans `NotificationRow` rendre `<a href={url} target="_blank" rel="noopener noreferrer">` avec le libellé de l'action uniquement si le kind est `FEEDBACK_ISSUE` et que l'URL commence par `https://github.com/` ; sinon repli sans lien ; réutiliser les classes d'action secondaire existantes et conserver l'état non lu.

### `3)` Specs DOM du guichet

> Couvrir l'affichage, la sécurité du lien et le filtre.

1. Vérifier que `packages/spec/src/guichet-notifications.dom.spec.ts` (payload générique sans `url`, assertion du nombre dynamique d'items) passe toujours avec le nouveau kind et adapter l'échantillon seulement si le rendu l'exige (le kind sans URL valide doit produire un repli sans lien).
2. Créer `packages/spec/src/guichet-feedback.dom.spec.ts` sur le motif happy-dom + `installDomAppMocks` de la spec voisine, couvrant le Test Scope.
3. Lancer les specs DOM ciblées et `bun run typecheck`.

## Test acceptance criteria

| Task | Acceptance criteria              |
| ---- | -------------------------------- |
| 1 | `GUICHIET` fournit un libellé pour la famille `SYSTEM`, la description `FEEDBACK_ISSUE` et l'action de lien. |
| 2 | Le guichet affiche le lien vers l'issue uniquement pour une URL `https://github.com/…`, avec `target="_blank"` et `rel="noopener noreferrer"`. |
| 3 | Les specs DOM du guichet (existante et nouvelle) passent. |
