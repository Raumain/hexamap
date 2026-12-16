# API

La surface HTTP : son style, les ressources principales et les contrats.

## Style

- API REST Elysia avec schémas TypeBox, déclarée dans `apps/api/src/routes/` et assemblée dans `apps/api/src/app.ts`.
- Préfixe `/api/v1` ; Better Auth est monté séparément sur `/api/auth`.
- Deux groupes : un groupe public (santé, joueurs/profils publics, géographie, archives du Palmarès, webhook de boutique) et un groupe protégé qui applique `middleware/auth.ts` (session requise, refus des invités hors routes autorisées).
- Documentation OpenAPI servie par `@elysiajs/openapi` sur `/api/docs`.
- Le client typé est Eden Treaty dans `apps/web/src/lib/api.ts` (`treaty<App>`, cookies inclus, dates gardées en chaînes) ; le type `App` s'importe uniquement en type.
- En production, `apps/api/src/static.ts` sert aussi le SPA construit sur la même origine.

## Resources

- Tickets et grattage : `/tickets`, `/charges`, `/guest` (essai sans compte) ; le serveur décide révélation, Pépite et contenu.
- Collection et progression : `/cards`, `/tableaux`, `/atelier`, `/atlas`, `/profile`, `/account`, `/secrets`.
- Économie et échanges : `/market`, `/trades`, `/wishlist`, `/shop` (checkout et webhook), `/referral`.
- Progression et rétention : `/achievements`, `/quests`, `/welcome`, `/completion-rewards`, `/palmares`, `/palmares-archive`.
- Social et notifications : `/friends`, `/players`, `/notifications`, `/push`.
- Référentiels et SEO : `/geo`, `/ref`, `/dictionary`, `/seo`, `/import-status`, `/blasons` (assets statiques).

## Contracts

- Chaque route déclare ses schémas `body`, `params`, `query` et `response` en TypeBox ; les schémas de réponse sont obligatoires car ils alimentent le typage Eden.
- Erreurs : code stable en anglais et message français, sérialisés `{ code, message }` ; `401 UNAUTHORIZED` sans session, `403 GUEST_REGISTRATION_REQUIRED` pour un invité hors périmètre, `409`, `422`, `429`, `502`/`503` selon le cas.
- Les mutations critiques (grattage, achat, fonte, réclamation invité) s'exécutent en transaction Kysely, avec verrou `FOR UPDATE` ou contrainte d'unicité et clés d'idempotence.
- Les listes paginées sont bornées et totalisées côté serveur ; le navigateur ne voit jamais la grille ni l'index de Pépite.
- Contrat détaillé : `.docs/01-architecture.md` §4.2 ; comportements verrouillés par `packages/spec`.
