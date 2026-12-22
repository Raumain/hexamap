---
status: pending
---

# Instruction: Politique d'origines explicite pour le CORS

## Architecture projection

> Tree of the final files. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── ✅ apps/api/src/lib/origins.ts
├── ✏️ apps/api/src/app.ts
├── ✏️ apps/api/src/auth.ts
├── ✏️ .env.example
├── ✅ packages/spec/src/cors-dev.spec.ts
└── ✅ aidd_docs/tasks/2026_12/2026_12_22_cors-dev-restreint/phase-1.md
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Construire l'application via `createApp({ serveWeb: false })`. | Application prête à traiter `app.handle`. | api |
| Happy path | Envoyer `GET /api/v1/health` avec `Origin: http://localhost:5174`, puis `http://192.168.1.30:5174`. | `access-control-allow-origin` reflète l'origine et `access-control-allow-credentials` vaut `true`. | api |
| Edge case | Envoyer une requête avec `Origin: https://evil.example`, un port LAN non prévu, ou sans en-tête `Origin`. | Aucun en-tête `access-control-allow-origin` n'est émis. | api |
| Edge case | Construire `createApp({ production: true, serveWeb: false, corsOrigins: ['https://hexamap.test', 'http://192.168.*.*:5174'] })` et envoyer `https://hexamap.test`, puis `http://192.168.1.30:5174` et `https://evil.example`. | L'origine exacte de la liste blanche est acceptée ; le wildcard configuré et l'origine inconnue sont refusés en production. | api |
| Teardown | Vérifier `git status --short` et les sorties lint/typecheck. | Arbre propre après commits, commandes vertes. | cli |

## Tasks to do

### `1)` Extraire les motifs d'origines et les partager

> CORS et Better Auth lisent la même liste d'origines de développement.

1. Créer `apps/api/src/lib/origins.ts` avec `normalizeOrigin`, `parseOriginPatterns` (normalise les origines exactes via `new URL`, conserve les motifs contenant `*` tels quels sans appeler `new URL`), le motif wildcard sûr (sans traversée de point), `isOriginAllowed`, `DEV_ORIGIN_PATTERNS` (localhost:5174/3000, `192.168.*.*:5174`, `10.*.*.*:5174`, `172.*.*.*:5174`) et `devOriginPatterns(nodeEnv)` qui rend `[]` en production.
2. Remplacer `devLanOrigins` de `apps/api/src/auth.ts` par `devOriginPatterns(env.NODE_ENV)` : conserver le garde `env.NODE_ENV === 'production' ? [] : ...` via ce helper.
3. Mettre à jour le commentaire de `TRUSTED_ORIGINS` dans `.env.example`.

### `2)` Restreindre le callback CORS de développement

> Aucune origine arbitraire n'obtient d'en-tête CORS avec credentials.

1. Dans `apps/api/src/app.ts`, séparer les origines exactes normalisées (Set de production, sans wildcard) des motifs bruts de `TRUSTED_ORIGINS` ; ajouter `CreateAppOptions.corsOrigins` optionnel pour surcharger la liste blanche dans les specs.
2. Remplacer le callback `origin` : `false` sans en-tête `Origin` ; en dev, accepter la liste blanche et les motifs explicites (configurés + `DEV_ORIGIN_PATTERNS`) via `isOriginAllowed` ; en production, n'accepter que le Set exact de production.
3. Mettre à jour les commentaires et retirer tout `return true` généralisé.

### `3)` Ajouter la spec CORS ciblée

> Le comportement est prouvé en dev et en production.

1. Créer `packages/spec/src/cors-dev.spec.ts` couvrant : origines locales/LAN autorisées en dev, origine inconnue/port non prévu/sans `Origin` refusés, `TRUSTED_ORIGINS` configuré (exact et wildcard) appliqué aussi en dev, production avec `corsOrigins` (exact accepté, wildcard et origine inconnue refusés), `devOriginPatterns('production')` vide et matcher wildcard sûr.
2. Vérifier avec lint, typecheck et la spec dans le conteneur `dev`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `DEV_ORIGIN_PATTERNS`, `devOriginPatterns` et le matcher sont partagés par `app.ts` et `auth.ts` sans duplication de la liste LAN ; un wildcard dans `TRUSTED_ORIGINS` ne fait pas lever `new URL` au chargement. |
| 2 | En dev, une origine inconnue n'obtient aucun en-tête CORS ; une requête sans `Origin` non plus ; les motifs locaux/LAN et la liste blanche configurée (exacte ou wildcard) restent acceptés. |
| 2 | En production, seules les origines exactes de la liste blanche sont acceptées ; un wildcard configuré et les motifs de dev par défaut sont refusés. |
| 3 | `devOriginPatterns('production')` est vide ; la spec couvre aussi preflight et matcher wildcard sans traversée de point. |
| 3 | `cors-dev.spec.ts` passe dans le conteneur `dev`, ainsi que `bun run lint` et `bun run typecheck`. |
