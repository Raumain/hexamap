import { type Kysely, sql } from 'kysely';

/**
 * P0.3 — carnet de bienvenue (`.docs/02-database.md` §4.18).
 *
 * Une ligne `user_welcome_grants` par compte porte l'unicité de la réclamation.
 * Les montants vivent dans `game_config`. Rejouable : `if not exists` et
 * `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists user_welcome_grants (
      user_id text primary key references "user" ("id") on delete cascade,
      granted_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('WELCOME_GIFT_ENABLED', 'true'::jsonb),
      ('WELCOME_GIFT_ECUS', '100'::jsonb),
      ('WELCOME_GIFT_BONUS_CHARGES', '2'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'WELCOME_GIFT_ENABLED',
      'WELCOME_GIFT_ECUS',
      'WELCOME_GIFT_BONUS_CHARGES'
    )
  `.execute(db);
  await sql`drop table if exists user_welcome_grants`.execute(db);
}
