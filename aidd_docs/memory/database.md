# Base de données

## Configuration

- PostgreSQL + Kysely (`kysely-postgres-js`/`postgres`) ; client `packages/db/src/index.ts` ; schéma typé `packages/db/src/schema.ts`.
- Types générés `src/types.generated.ts` par `bun run db:types` (kysely-codegen, jamais éditer) ; `DATABASE_URL` via env.

## Entités principales

```mermaid
flowchart LR
    Auth["Auth · tables Better Auth"]
    Collection["Jeu / collection · user_cards, tickets, ticket_reveals, tableaux, game_config, currency_ledger"]
    Geo["Référentiel géo · ref_regions, ref_departements, ref_communes, ref_odonymes, commune_odonymes, ref_chroniques, ref_monuments"]
    Social["Social · friendships, blocks, profiles, notifications, trades, push, charges, achievements, secrets"]
    Palmares["Compétition / palmarès · tableau_compositions, palmares_settlements, themes, badges"]
    Retention["Rétention / quotidien · quests, bonus, streaks, welcome, wishlist, completion_rewards, referral*"]
    Market["Marché / enchères · listings, auctions, bids, duplicate_melt_events"]
    Circles["Cercles"]
    Duels["Défis géo"]
    Patrimoine["Patrimoine"]
    Guest["Découverte invité"]
    RateLimit["Rate limit"]
```

Colonnes et clés : voir `packages/db/src/schema.ts`.

## Conventions

- Toute évolution de schéma = nouvelle migration Kysely `packages/db/migrations/NNNN_snake_name.ts` (up/down), puis `bun run db:types`.
- Migrations appliquées par `bun run db:migrate` (production : entrypoint si `RUN_MIGRATIONS=1`) ; base de test préparée par `bun run --cwd packages/db db:prepare` avec `DATABASE_URL=TEST_DATABASE_URL`.
- Structure de référence protégée par `reference-integrity.ts` ; `shm_size: 1gb` requis pour le prune `--merge` de PostgreSQL (`compose.yml`).
- Multi-réplicas / blue-green : `RUN_MIGRATIONS=0` (lock Kysely) et stockage partagé du limiteur `/api/v1` requis au préalable — voir `docker-compose.prod.yml`.
