# Codebase Map

La disposition macro : les grandes zones et ce que chacune porte. Une carte pour naviguer, pas l'arbre complet.

```mermaid
flowchart TD
    Root[hexamap] --> Apps[apps]
    Root --> Packages[packages]
    Root --> Scripts[scripts]
    Root --> Docs[.docs]
    Root --> Aidd[aidd_docs]
    Apps --> API[apps/api]
    Apps --> Web[apps/web]
    Packages --> Shared[packages/shared]
    Packages --> DB[packages/db]
    Packages --> Spec[packages/spec]
    Packages --> E2E[packages/e2e]
    Scripts --> Import[scripts/import]
```

## Areas

- `apps/api`: API Elysia, routes, services métier, authentification Better Auth, accès base Kysely, service du SPA construit en production.
- `apps/web`: SPA React, routes TanStack Router, composants, client Eden, image de marque et PWA ; les textes français réutilisables vivent dans `src/content/`.
- `packages/shared`: formules pures, rareté, règles de jeu, constantes et contrats partagés entre API, web et specs.
- `packages/db`: schéma Kysely, migrations versionnées, migrateur, codegen des types.
- `packages/spec`: spécifications exécutables issues du GDD (unitaires, intégration PostgreSQL réelle, mesure de charge).
- `packages/e2e`: parcours Playwright, configuration du banc dédié et fixtures.
- `scripts`: gate qualité, garde-fou CI, index de documentation, import Open Data, sauvegardes et scripts d'exploitation.
- `.docs`: contrat produit, technique et base de données ; le point d'entrée de lecture est `.docs/INDEX.md`.
- `aidd_docs`: mémoire projet AIDD, guidelines, contribution et tâches de l'assistant.

## Entry points

- API : `apps/api/src/index.ts` démarre le serveur et les ordonnanceurs ; `apps/api/src/app.ts` construit l'application Elysia.
- Web : `apps/web/src/main.tsx` monte le routeur, TanStack Query, la mesure et le service worker.
- Base : `packages/db/src/migrate.ts` applique les migrations ; `packages/db/src/prepare.ts` prépare la base de test.
- Import Open Data : `scripts/import/index.ts`, lancé en batch.
- Gate : `bun run gate` → `scripts/gate.sh` ; gate CI : `scripts/ci-check.ts`.

## Packages

- `@hexamap/shared`: domaine et logique pure partagée, sans accès réseau ni état serveur.
- `@hexamap/db`: client Kysely, schéma typé, migrations et helpers de référence.
- `@hexamap/api`: application Elysia, services et authentification.
- `@hexamap/web`: SPA Vite/React et client Eden.
- `@hexamap/spec`: suite de spécifications et tests de charge.
- `@hexamap/e2e`: tests Playwright et fixtures du banc E2E.
- `@hexamap/import`: pipeline d'import des référentiels Open Data.
