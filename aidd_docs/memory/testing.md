# Tests

## Stratégie

- Specs Bun dans `packages/spec/src/*.spec.ts` : domaine, API via `app.handle`, DB/référentiel, intégration ; base PostgreSQL de test via `TEST_DATABASE_URL`.
- Perf : `packages/spec/perf/`, lancé seul en dernier.
- E2E Playwright dans `packages/e2e/tests/` : pile Docker dédiée (`docker-compose.e2e.yml`), `workers: 1`, projets chromium, pwa, mobile (Pixel 7, iPhone 13).

## Outils

- Bun test (`bun:test`), coverage `--coverage` produisant `coverage/lcov.info` (bunfig.toml), seuils bloquants contrôlés par `scripts/check-coverage.ts` à partir de `coverage/lcov.info` : global (59 % lignes / 74 % fonctions), périmètres critiques (API, shared, db) et fichiers critiques contrôlés individuellement (présence obligatoire, seuils dédiés), Playwright.
- Faux provider Stripe signé HMAC : `packages/spec/src/helpers/fake-payment-provider.ts`.
- Gate : semgrep, madge, knip.

## Conventions

- Un fichier `*.spec.ts` par concern ; les tests API importent `app` de `@hexamap/api/app` et migrent la base (`runMigrations`).
- E2E : `global-setup.ts` crée un compte par l'UI, réclame le carnet de bienvenue, gratte des tickets pour couvrir 4 catégories, pose une combinaison de tableau et stocke `storageState` dans `.auth/state.json`.
- `fixtures/auth.ts` partage `E2E_PASSWORD` et retente les 429 via `X-Retry-After`.
- Ne jamais lancer `bun test` nu à la racine (ramasse les specs Playwright).

## Exécution

- `bun run test` : `packages/spec/src` puis `perf`.
- `bun run gate` : gate complète.
- `bun run --cwd packages/e2e test` : E2E (pile e2e requise, `E2E_BASE_URL` par défaut `http://localhost:8080`).

## QA navigateur

- Entrée : `./dev.sh` (web `http://localhost:5174`, API `http://localhost:3000`) ou banc e2e `https://hexamap.test` (Caddy).
- Auth : cookie de session Better Auth ; le setup e2e inscrit un joueur neuf par l'UI.
- État : base isolée `hexamap_e2e` et seed `bun run --cwd scripts/import e2e:seed` (service `seed` du compose e2e) ; relancer le setup ou la pile pour repartir propre.
