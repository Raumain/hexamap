# AGENTS.md — Hexamap

## 1. Le dépôt en 5 lignes
- Monorepo Bun (`bun@1.4.4`, workspaces `apps/*`, `packages/*`, `scripts/*`) — `package.json:6-11`.
- API : Elysia montée sur `/api/v1`, Better Auth, Kysely/PostgreSQL — `apps/api/src/app.ts:68,127`, `apps/api/package.json:23-33`.
- Web : React 19 + TanStack Router/Query + client Eden typé, Vite, Tailwind 4, PWA — `apps/web/package.json:13-24`.
- Paquets partagés : `@hexamap/shared` (domaine), `@hexamap/db` (base/migrations), `@hexamap/spec` (specs Bun), `@hexamap/e2e` (Playwright).
- Jeu web français de collection géographique ; la production sert l'API et la SPA compilée dans un seul conteneur — `Dockerfile:57-92`.

## 2. Carte des répertoires
- `apps/api/src/` — entrée `index.ts`, app Elysia `app.ts`, routes `routes/*`, auth `auth.ts`, env `env.ts` (`apps/api/package.json:6-12`).
- `apps/web/src/` — entrée `main.tsx`, routes fichiers `routes/*`, arbre généré `routeTree.gen.ts`, service worker `sw.ts` (`apps/web/src/main.tsx:9,60`, `apps/web/vite.config.ts:12-31`).
- `packages/shared/src/` — domaine partagé sans dépendances (`packages/shared/package.json:6-12`).
- `packages/db/` — client Kysely `src/index.ts`, migrations `migrations/*.ts`, `migrate.ts`/`prepare.ts`, types générés (`packages/db/package.json:9-14`).
- `packages/spec/{src,perf}/` — specs Bun et mesures de charge (`packages/spec/package.json:6-9`, `scripts/gate.sh:161-175`).
- `packages/e2e/` — config et specs Playwright (`packages/e2e/playwright.config.ts:16-79`).
- `scripts/` — `gate.sh`, `ci-check.ts`, `bootstrap.sh`, `backup*.sh`, `import/` (`@hexamap/import`), campagnes `agents/`, `idees/`, `retours/` (`scripts/import/package.json:6-14`).
- `Dockerfile`, `compose.yml`, `docker-compose.{prod,dokploy,e2e}.yml` — piles dev/prod/e2e ; profils `tools` pour `dev`/`semgrep` (`compose.yml:42-85`).
- `.github/workflows/ci.yml` — CI unique : service Postgres, `bun install --frozen-lockfile`, `bun run gate` (`ci.yml:12-58`).
- `.opencode/plugin/gate.ts` — Biome après édition JS/TS et rappel de lancer la gate (`gate.ts:201-223,243-248`).

## 3. Commandes
| Commande | Effet | Vérifié (oui/non) |
| :--- | :--- | :--- |
| `bun install --frozen-lockfile` | Installe les dépendances du lockfile (`Dockerfile:25`, `ci.yml:51`) | non |
| `./dev.sh` | Copie `.env`, lance db/api/web, attend `/api/v1/health` ; `--fresh` réinitialise, migre, importe en `--lite` (`dev.sh:35-75`) | non |
| `bun run dev:api` / `bun run dev:web` | API en watch / Vite sur `:5174` (`package.json:13-14`, `apps/web/vite.config.ts:66-80`) | non |
| `bun run build` | Build API puis `tsr generate`, tsc, tsc SW, `vite build` (`package.json:15`, `apps/web/package.json:8`) | non |
| `bun run typecheck` | Enchaîne shared → db → api → web → spec → e2e (`package.json:16`) | oui — exit 0 |
| `bun run lint` / `bun run lint:fix` | `biome check .` / `biome check --write .` (`package.json:17-18`) | oui (check, exit 0, 55 warnings) / non |
| `bun run test` (ou `test:spec`) | `bun test packages/spec/src` puis `perf` seul (`package.json:19-20`) | oui (via la gate) |
| `bun test packages/spec/src/<fichier>` | Spec ciblée ; suppose base de test préparée et `DATABASE_URL=TEST_DATABASE_URL` (`scripts/gate.sh:148-158`) | non |
| `bun run db:migrate` | Applique les migrations sur `DATABASE_URL` (`package.json:23`, `packages/db/package.json:10`) | non |
| `bun run db:types` | `kysely-codegen` → `packages/db/src/types.generated.ts` (`package.json:24`, `packages/db/package.json:13`) | non |
| `bun run --cwd packages/db db:prepare` | Prépare/migre la base de test (`packages/db/package.json:12`, `scripts/gate.sh:158`) | oui (via la gate) |
| `bun run --cwd scripts/import import` | Import Open Data (`import:lite`, `blasons`, `e2e:seed`, `repair:svgs`) (`scripts/import/package.json:7-13`) | non |
| `bun run gate` | Gate complète : semgrep, biome, tsc racine + SW, madge, knip, DB test, specs + coverage, perf (`scripts/gate.sh:105-175`) | oui — exit 0 en 92 s |
| `bun run ci:check` | biome → typecheck → `db:prepare` → specs → perf, sans relance Docker (`scripts/ci-check.ts:11-33`) | non |
| `bun run --cwd packages/e2e test` | Playwright (`E2E_BASE_URL ?? http://localhost:8080`, `workers: 1`) (`packages/e2e/package.json:7`, `packages/e2e/playwright.config.ts:10,22-23`) | non — requiert la pile e2e |

## 4. Conventions de code
- Outillage Biome uniquement (pas ESLint/Prettier) : 2 espaces, largeur 100, single quotes, point-virgules, trailing commas, imports organisés (`biome.json:22-35,103-109`, `package.json:26-32`).
- Biome en erreur : `noExplicitAny`, `noUnusedVariables`, `noUndeclaredVariables`, `noUnreachable`, complexité cognitive > 15 (désactivée pour `scripts/**`) ; `noConsole` en warning global, erreur dans `apps/web/**`, désactivé dans scripts/db/e2e/spec/configs (`biome.json:36-102`).
- TS strict + `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `isolatedModules`, `noEmit` (`tsconfig.base.json:8-17`). Alias `@/*` → `apps/web/src/*` (`tsconfig.json:24-26`).
- Le typecheck racine couvre `**/*.ts(x)` dont `scripts/` ; `apps/web/src/sw.ts` est exclu et vérifié par `apps/web/tsconfig.sw.json` (`tsconfig.json:28-39`, `apps/web/tsconfig.sw.json:1-9`).
- Routes web = fichiers dans `apps/web/src/routes/*` ; l'arbre est généré par `tsr generate` (`apps/web/package.json:8,11`, `apps/web/vite.config.ts:9`).
- Fichiers générés à ne jamais éditer : `apps/web/src/routeTree.gen.ts` (régénéré par `tsr generate`, suivi par git) et `packages/db/src/types.generated.ts` (généré par `kysely-codegen`, ignoré par git) (`apps/web/package.json:10-11`, `packages/db/package.json:13`, `.gitignore:15`).
- Code, commentaires et libellés sont en français ; conserver cette langue (`apps/web/src/main.tsx:40-41`, `scripts/gate.sh:5-9`).

## 5. Contraintes dures
- Schéma : toute évolution passe par une migration Kysely dans `packages/db/migrations/*.ts`, puis `bun run db:types` ; `db:prepare` applique les migrations sur la base de test (`packages/db/package.json:10-13`, `scripts/gate.sh:148-158`).
- Base inaccessible depuis l'hôte : `.env` pointe l'hôte Docker `db` ; migrations/tests passent par le service `dev` ou la gate (`scripts/gate.sh:77-80`, `.env.example:9,17-21`, `compose.yml:42-64`). La gate refuse `NODE_ENV=production`, `TEST_DATABASE_URL` absente ou égale à `DATABASE_URL` (`scripts/gate.sh:68-72,148-156`).
- Secrets/env : `.env` ignoré, `.env.example` suivi ; `BETTER_AUTH_SECRET=change-me` est refusé (minimum 32 caractères + rejet explicite) (`apps/api/src/env.ts:10,100-108`, `.env.example:33-36`, `.gitignore:5-7`). Clés VAPID jamais commitées (`docker-compose.prod.yml:136-144`, `.env.example:130-138`).
- Production : `POSTGRES_PASSWORD`, `DATABASE_URL`, `PROD_*`, `BETTER_AUTH_SECRET`, `TRUSTED_PROXIES` et les six `STRIPE_*` sont exigés par `${VAR:?}` (`docker-compose.prod.yml:32,80-95,111,130-135`). Migrations au démarrage si `RUN_MIGRATIONS=1` (`scripts/prod-entrypoint.sh:8-11`). Dokploy = override `docker-compose.dokploy.yml` à combiner avec `docker-compose.prod.yml`, jamais seul (`docker-compose.dokploy.yml:1-3`).
- Artefacts à ne pas committer : `.env`, `dist/`, `apps/web/dev-dist`, `.vite`, `coverage`, `test-results`, `playwright-report`, `blob-report`, `packages/e2e/.auth/`, `packages/db/src/types.generated.ts`, `backups/` (`.gitignore:5-24`).
- Dépendances et code mort contrôlés par la gate : `madge --circular` sur `apps packages scripts` et `knip` (`scripts/gate.sh:124-136`, `knip.json:1-26`).

## 6. Pièges vérifiés
1. **Pas de `bun test` nu à la racine** : il ramasse aussi les specs Playwright de `packages/e2e` ; utiliser `packages/spec/src` puis `packages/spec/perf` seule en dernier (`scripts/gate.sh:161-175`, `package.json:19-20`).
2. **`bun run lint` peut être vert avec des warnings** : dernier passage exit 0 avec 55 warnings ; `noConsole` n'est bloquant que dans `apps/web/**` (`biome.json:45-70`).
3. **Specs et base de dev** : `bun run test` ne bascule pas `DATABASE_URL` ; la gate l'assigne explicitement à `TEST_DATABASE_URL` avant `db:prepare` et les tests (`scripts/gate.sh:153-158`). Hors conteneur, l'hôte `db` ne résout pas (`scripts/gate.sh:77-80`).
4. **Références orphelines** : les mentions du dossier `.docs` et de `GATE-NOTES.md`, déjà absents du dépôt, ont été nettoyées (phase D36) ; les commentaires de `apps`, `packages`, `scripts` et des fichiers racine sont autoportants et `knip.json` n'a plus d'exception `ignoreFiles`.
5. **CI ≠ `ci:check`** : `.github/workflows/ci.yml` lance `bun run gate` avec `GATE_NO_REEXEC=1` et son propre Postgres (`ci.yml:27-58`) ; en local la gate relance dans Docker `dev` et échoue sans Docker (`scripts/gate.sh:77-102`). `bun run ci:check` est une séquence distincte non utilisée par le workflow (`scripts/ci-check.ts:11-33`).
6. **Génération silencieuse** : `apps/web` typecheck/build lance `tsr generate`, qui réécrit `routeTree.gen.ts` (`apps/web/package.json:8,10`) ; `types.generated.ts` est ignoré de git (`.gitignore:15`) et régénéré par `kysely-codegen` (`packages/db/package.json:13`). Ne pas éditer ces fichiers à la main.

## 7. Comment travailler
- Toujours travailler sur une nouvelle branche dédiée à la tâche (jamais directement sur `main` ni sur une branche existante), au format `type/slug` (`aidd_docs/memory/vcs.md`).
- Lire les fichiers concernés et vérifier les scripts dans les `package.json` avant d'agir ; annoncer le périmètre et ne refactoriser que ce qui est demandé.
- Ne pas modifier les fichiers générés ni créer de documentation d'état non demandée.
- Avant de conclure : `bun run lint`, `bun run typecheck`, puis `bun run gate` (couches complètes, specs et perf incluses). Dernier passage vérifié : lint exit 0 (55 warnings), typecheck exit 0, gate exit 0 en 92 s.
- Toute commande DB/tests hors gate passe par Docker (`dev` ou `docker-compose.e2e.yml`), avec `DATABASE_URL` pointé sur la base de test ; jamais sur la base de développement.
- Le plugin `.opencode/plugin/gate.ts` lance Biome sur chaque fichier JS/TS édité et affiche un rappel `bun run gate` quand l'arbre de travail change (`gate.ts:201-223,243-248`).

## Memory Management

Project docs, memory, specs, and plans live in `aidd_docs/`.

Read only task-relevant context and linked memory files; complete required reads.

<!-- aidd_project_memory:start -->

[aidd_docs/memory/api.md](aidd_docs/memory/api.md)
[aidd_docs/memory/architecture.md](aidd_docs/memory/architecture.md)
[aidd_docs/memory/auth.md](aidd_docs/memory/auth.md)
[aidd_docs/memory/backlog.md](aidd_docs/memory/backlog.md)
[aidd_docs/memory/codebase-map.md](aidd_docs/memory/codebase-map.md)
[aidd_docs/memory/coding-assertions.md](aidd_docs/memory/coding-assertions.md)
[aidd_docs/memory/data.md](aidd_docs/memory/data.md)
[aidd_docs/memory/database.md](aidd_docs/memory/database.md)
[aidd_docs/memory/deployment.md](aidd_docs/memory/deployment.md)
[aidd_docs/memory/design.md](aidd_docs/memory/design.md)
[aidd_docs/memory/ecosystem.md](aidd_docs/memory/ecosystem.md)
[aidd_docs/memory/forms.md](aidd_docs/memory/forms.md)
[aidd_docs/memory/integration.md](aidd_docs/memory/integration.md)
[aidd_docs/memory/navigation.md](aidd_docs/memory/navigation.md)
[aidd_docs/memory/project-brief.md](aidd_docs/memory/project-brief.md)
[aidd_docs/memory/testing.md](aidd_docs/memory/testing.md)
[aidd_docs/memory/vcs.md](aidd_docs/memory/vcs.md)

<!-- aidd_project_memory:end -->

- Load `aidd_docs/memory/external/*` only when asked.
- Load `aidd_docs/memory/internal/*` when relevant.
