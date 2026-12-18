# API

## Style

- REST HTTP sur Elysia ; routes dans `apps/api/src/routes/*` ; validation TypeBox (`t` d'Elysia) ; préfixe `/api/v1`.
- OpenAPI sur `/api/docs` ; Better Auth monté hors `/api/v1` (handler Better Auth) ; statiques `/blasons`, `/robots.txt`, `/sitemap.xml`.
- La même app sert la SPA en production (`SERVE_WEB=true`).

## Ressources

- Public : joueurs, géo, archives palmarès, webhook boutique.
- Protégé — collection (builder `buildCollectionRoutes`) : référentiel/dictionnaire, invité, tickets, cartes, tableaux, atelier, défis, cercles, marché, enchères, monuments.
- Protégé — social (builder `buildSocialRoutes`) : charges, amis, succès, secrets, profils, compte, notifications, troc, palmarès, push.
- Protégé — compte (builder `buildAccountRoutes`) : parrainage, quêtes, bienvenue, souhaits, récompenses de complétion, statut import, checkout boutique, atlas, `/me`.

## Contrats

- Erreurs JSON `{ code, message }` (ex. `ROUTE_NOT_FOUND` 404, `UNAUTHORIZED` 401) ; réponses validées par schémas TypeBox.
- Types Eden exportés depuis `@hexamap/api/type` ; toutes les réponses `/api/*` portent `x-robots-tag: noindex`.
- Santé : `GET /api/v1/health` et `GET /api/v1/health/db`.
