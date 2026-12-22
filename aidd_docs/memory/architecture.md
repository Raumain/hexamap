# Architecture

## Pile technique

- Monorepo Bun (workspaces `apps/*`, `packages/*`, `scripts/*`) ; TypeScript strict ; Biome pour lint et format.
- API Elysia, Kysely et PostgreSQL ; web React, TanStack Router/Query, Tailwind et PWA ; client typé Eden.
- Domaine pur dans `@hexamap/shared`, sans dépendance runtime.

## Comment ça s'assemble

```mermaid
flowchart LR
    Client["Navigateur / PWA"] --> API["API Elysia /api/v1 · Better Auth"]
    API --> DB[("PostgreSQL · Kysely")]
    API --> Stripe["Stripe · API + webhook"]
    API --> Push["Services push navigateur · Web Push VAPID"]
    API --> SPA["SPA compilée · SERVE_WEB=true"]
    Import["CLI @hexamap/import"] --> OpenData["Open Data"]
    Import --> DB
    Import --> Blasons[("Volume blasons")]
```

En dev, Vite sert la SPA et proxy vers l'API.

## Décisions clés

- Un seul conteneur de production sert l'API et la SPA compilée (`Dockerfile`, cible `prod`).
- Règles pures partagées entre web, API et specs dans `packages/shared` ; la vérité serveur reste dans l'API.
- Provider de paiement injectable (`CreateAppOptions.paymentProvider`) : Stripe en production, faux provider dans les specs.
- Auth Better Auth par cookies de session ; invités anonymes autorisés.
- Routes protégées assemblées par trois builders (`buildCollectionRoutes`, `buildSocialRoutes`, `buildAccountRoutes`) pour éviter l'erreur TS2589 ; validation TypeBox.
- Quatre planificateurs in-process, lancés uniquement par `apps/api/src/index.ts` (jamais par `app.ts`) et arrêtés sur `SIGTERM`/`SIGINT` : La Sonnette (balayage push, 60 s par défaut via `PUSH_SWEEP_INTERVAL_MS`, clé advisory `2_147_483_043`, désactivée sans paire VAPID) ; Palmarès (thème de la semaine et règlements sur 26 semaines / 7 jours, compositions froides, 60 s, clé `2_147_483_044`) ; enchères encadrées (règlement des enchères échues, 30 s, clé `2_147_483_045`) ; nettoyage des invités (purge des invités inactifs depuis 72 h, 1 h, sans clé advisory).
- SEO : métadonnées et pages portées par `packages/shared/src/seo-meta.ts`, injection HTML côté API (`seo-body`, `seo-html`) et head côté web (`WEB_DIST_DIR`, `SERVE_WEB=true`).

## Pièges

- Ne jamais éditer `apps/web/src/routeTree.gen.ts` ni `packages/db/src/types.generated.ts` (générés).
- Code, commentaires et libellés en français.
- La base n'est pas joignable depuis l'hôte : passer par Docker (`dev` ou la gate).
- `/api/*` répond avec `x-robots-tag: noindex`.
