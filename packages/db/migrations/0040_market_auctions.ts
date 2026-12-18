import { type Kysely, sql } from 'kysely';

/**
 * P1.3 — Enchères encadrées et protection du dernier exemplaire
 * (`.docs/02-database.md` §4.25).
 *
 * Deux tables : l'enchère (une carte engagée, un prix courant, un gagnant) et
 * ses mises. Le portefeuille est saisi à la mise et rendu au miseur précédent
 * dans la même transaction ; le vendeur n'est crédité qu'au règlement. Cinq clés
 * `AUCTION*` vivent dans `game_config`. Tout est rejouable : `create table if
 * not exists`, `create index if not exists`, `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists market_auctions (
      id bigserial primary key,
      seller_id text not null references "user" ("id") on delete cascade,
      user_card_id uuid not null references user_cards (id) on delete cascade,
      start_price integer not null check (start_price >= 1),
      min_increment integer not null check (min_increment >= 1),
      current_price integer null,
      current_bidder_id text null references "user" ("id") on delete set null,
      current_bid_id bigint null,
      status text not null check (status in ('OPEN', 'SOLD', 'CANCELLED', 'EXPIRED')),
      ends_at timestamptz not null,
      created_at timestamptz not null default now(),
      winner_id text null references "user" ("id") on delete set null,
      final_price integer null,
      settled_at timestamptz null
    )
  `.execute(db);

  await sql`
    create table if not exists market_bids (
      id bigserial primary key,
      auction_id bigint not null references market_auctions (id) on delete cascade,
      bidder_id text not null references "user" ("id") on delete cascade,
      amount integer not null check (amount >= 1),
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create index if not exists market_bids_auction_idx
      on market_bids (auction_id, created_at)
  `.execute(db);

  await sql`
    create index if not exists market_auctions_open_idx
      on market_auctions (status, ends_at)
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('AUCTIONS_ENABLED', 'true'::jsonb),
      ('AUCTION_MAX_ACTIVE_PER_SELLER', '3'::jsonb),
      ('AUCTION_MIN_DURATION_HOURS', '1'::jsonb),
      ('AUCTION_MAX_DURATION_HOURS', '48'::jsonb),
      ('AUCTION_ANTISNIPE_SECONDS', '120'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'AUCTIONS_ENABLED',
      'AUCTION_MAX_ACTIVE_PER_SELLER',
      'AUCTION_MIN_DURATION_HOURS',
      'AUCTION_MAX_DURATION_HOURS',
      'AUCTION_ANTISNIPE_SECONDS'
    )
  `.execute(db);
  await sql`drop index if exists market_auctions_open_idx`.execute(db);
  await sql`drop index if exists market_bids_auction_idx`.execute(db);
  await sql`drop table if exists market_bids`.execute(db);
  await sql`drop table if exists market_auctions`.execute(db);
}
