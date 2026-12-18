# Carte du code

```mermaid
flowchart TD
    Repo["Hexamap"] --> Apps["apps/"]
    Repo --> Packages["packages/"]
    Repo --> Scripts["scripts/"]
    Repo --> Audits["audits/"]
    Repo --> Infra[".github/ · Docker · Compose"]
    Apps --> API["apps/api"]
    Apps --> Web["apps/web"]
    Packages --> Shared["packages/shared"]
    Packages --> DB["packages/db"]
    Packages --> Spec["packages/spec"]
    Packages --> E2E["packages/e2e"]
```

## Zones

- `apps/api` : API Elysia, auth Better Auth, routes/services/lib/scripts, entrée `src/index.ts`, app `src/app.ts`.
- `apps/web` : SPA React, routes TanStack file-based (`src/routes/*`), composants (`src/components/*`), service worker PWA (`src/sw.ts`), entrée `src/main.tsx`.
- `packages/shared` : domaine pur partagé (règles, constantes, SEO, types), sans dépendance runtime.
- `packages/db` : client Kysely, schéma, migrations, seeds, types générés.
- `packages/spec` : specs Bun (domaine, API, DB, intégration) et `perf/`.
- `packages/e2e` : specs et harnais Playwright (`playwright.config.ts`, `global-setup.ts`, `fixtures/`, `tests/`).
- `scripts` : `gate.sh`, `ci-check.ts`, `bootstrap.sh`, sauvegardes (`backup*.sh`), campagnes `agents/`, `idees/`, `retours/`, workspace CLI `import/`.
- `audits` : rapports d'audit datés et `ROADMAP.md`.
- `.github/workflows/ci.yml` : CI unique ; `Dockerfile`, `compose.yml`, `docker-compose.{prod,dokploy,e2e}.yml` : piles et déploiement.

## Points d'entrée

- API : `apps/api/src/index.ts` (app `src/app.ts`, auth `src/auth.ts`).
- Web : `apps/web/src/main.tsx`.
- Migrations : `packages/db/src/migrate.ts`.
- Import : `scripts/import/src/index.ts`.

## Paquets

- `@hexamap/shared`, `@hexamap/db`, `@hexamap/api`, `@hexamap/web`, `@hexamap/import`, `@hexamap/spec`, `@hexamap/e2e` — tous privés.
