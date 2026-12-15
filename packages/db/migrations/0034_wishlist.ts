import { type Kysely, sql } from 'kysely';

/**
 * P0.4 — souhaits et alertes marché (`.docs/02-database.md` §4.19).
 *
 * Une ligne par joueur et par référence, index sur la référence pour joindre
 * les annonces créées. Le plafond et l'interrupteur vivent dans `game_config`.
 * Rejouable : `if not exists` et `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists wanted_cards (
      user_id text not null references "user" ("id") on delete cascade,
      category text not null,
      ref_code text not null,
      created_at timestamptz not null default now(),
      primary key (user_id, category, ref_code)
    )
  `.execute(db);

  await sql`
    create index if not exists wanted_cards_ref_idx
      on wanted_cards (category, ref_code)
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('WISHLIST_MAX', '20'::jsonb),
      ('WISHLIST_ALERTS_ENABLED', 'true'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from game_config where key in ('WISHLIST_MAX', 'WISHLIST_ALERTS_ENABLED')`.execute(
    db,
  );
  await sql`drop index if exists wanted_cards_ref_idx`.execute(db);
  await sql`drop table if exists wanted_cards`.execute(db);
}
