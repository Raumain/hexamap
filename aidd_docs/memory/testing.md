# Testing

Comment le projet est testé : les couches, les outils et les conventions. Où vivent les tests et comment les lancer.

## Strategy

- `packages/spec/src` : spécifications issues du GDD, unitaires (formules, rareté, normalisation, distance, multiplicateurs) et intégration contre un vrai PostgreSQL avec un schéma isolé par worker.
- `packages/spec/perf` : mesure de charge (Atlas) exécutée seule, sans contention.
- `packages/e2e` : parcours Playwright sur le banc Docker dédié en HTTPS, projets bureau, PWA et mobile.
- La gate et `ci:check` rejouent la suite dans Docker ; la suite de spécifications ne tourne jamais sur la base de développement.

## Tools

- `bun:test` pour les spécifications et la mesure de charge.
- PostgreSQL réel pour l'intégration, avec `TEST_DATABASE_URL` imposée par le garde-fou.
- RNG seedé (`createRng(seed)`) pour les tests statistiques déterministes.
- Playwright pour l'E2E, avec sélecteurs par rôle et libellés français (`getByRole`, `getByLabel`).
- Couverture activée sur `packages/spec/src` dans la gate.

## Conventions

- `packages/spec` est la source de vérité exécutable ; une PR d'implémentation ne modifie pas une spec pour la faire passer.
- Chaque test nomme sa source GDD (`GDD §…`) ; les tests de formules sont table-driven et reprennent les exemples chiffrés.
- Les specs non implémentées peuvent être marquées `skip`, mais restent la cible.
- Toute évolution de comportement commence par la PR de spec dédiée.
- Les fixtures E2E sont idempotentes (suppression ciblée puis insertion) et vivent dans `packages/e2e/fixtures`.
- Aucun test ignoré ni échec laissé derrière : la suite complète est jouée à chaque session.

## Run

- Spécifications et charge (dans Docker) : `docker compose --profile tools run --rm dev bun run test`.
- Spécifications seules : `docker compose --profile tools run --rm dev bun test packages/spec/src`.
- Typecheck spécifications : `docker compose --profile tools run --rm dev bun run --cwd packages/spec typecheck`.
- Gate complète : `bun run gate` ; garde-fou CI : `docker compose --profile tools run --rm dev bun run ci:check`.
- E2E : `docker compose -f docker-compose.e2e.yml up -d --build db api proxy`, puis `docker compose -f docker-compose.e2e.yml run --rm seed`, puis `docker compose -f docker-compose.e2e.yml run --rm playwright`, puis `docker compose -f docker-compose.e2e.yml down -v`.

## Browser QA

- Entry: développement via `./scripts/bootstrap.sh` — web `http://localhost:5174`, API `http://localhost:3000`, OpenAPI `http://localhost:3000/api/docs` ; build de production local sur `http://localhost:8080` ; banc E2E sur `https://hexamap.test` derrière Caddy.
- Auth: le `global-setup.ts` E2E inscrit un compte de démonstration par l'UI, gratte des tickets et enregistre le `storageState` Playwright ; un second compte est créé par la vraie API. Aucun secret n'est consigné ici.
- State: le banc E2E utilise sa propre base (`hexamap_e2e`, volume dédié) ; le service `seed` remplit le référentiel et les fixtures idempotentes ; `docker compose -f docker-compose.e2e.yml down -v` remet le banc à zéro. En développement, `./scripts/bootstrap.sh` lance un import Open Data `--lite --if-empty` qui ne réimporte rien si le référentiel est déjà complet.
