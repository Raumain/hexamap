import { type Kysely, sql } from 'kysely';

/**
 * P1.4 — Fonte des doublons (`.docs/02-database.md` §4.26).
 *
 * Une table de journal : chaque fonte consomme un lot d'exemplaires du joueur
 * et crédite une charge bonus ; le plafond quotidien se lit sur ce journal dans
 * la journée civile `Europe/Paris`. Trois clés `DUPLICATE_MELT_*` vivent dans
 * `game_config`. Tout est rejouable : `create table if not exists`,
 * `create index if not exists`, `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists duplicate_melt_events (
      id bigserial primary key,
      user_id text not null references "user" (id) on delete cascade,
      rarity text not null,
      cards_consumed smallint not null check (cards_consumed between 1 and 50),
      charges_granted smallint not null check (charges_granted >= 1),
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create index if not exists duplicate_melt_events_user_created_idx
      on duplicate_melt_events (user_id, created_at)
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('DUPLICATE_MELT_ENABLED', 'true'::jsonb),
      ('DUPLICATE_MELT_DAILY_CAP', '2'::jsonb),
      ('DUPLICATE_MELT_SIZE', '10'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'DUPLICATE_MELT_ENABLED',
      'DUPLICATE_MELT_DAILY_CAP',
      'DUPLICATE_MELT_SIZE'
    )
  `.execute(db);
  await sql`drop index if exists duplicate_melt_events_user_created_idx`.execute(db);
  await sql`drop table if exists duplicate_melt_events`.execute(db);
}
