import { type Kysely, sql } from 'kysely';

/**
 * P0.2 — quêtes quotidiennes et série encadrées (`.docs/02-database.md` §4.17).
 *
 * Trois tables : progression par jour et par joueur, traces des bonus
 * (`ALL_QUESTS`, `STREAK_7`) et série courante/record. Le barème vit dans
 * `game_config`. Tout est rejouable : `if not exists` partout et
 * `on conflict (key) do nothing` pour les clés.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists user_daily_quests (
      user_id text not null references "user" ("id") on delete cascade,
      day date not null,
      quest_key text not null,
      progress integer not null default 0 check (progress >= 0),
      claimed_at timestamptz null,
      primary key (user_id, day, quest_key)
    )
  `.execute(db);

  await sql`
    create table if not exists user_daily_bonuses (
      user_id text not null references "user" ("id") on delete cascade,
      day date not null,
      bonus_kind text not null check (bonus_kind in ('ALL_QUESTS', 'STREAK_7')),
      claimed_at timestamptz not null default now(),
      primary key (user_id, day, bonus_kind)
    )
  `.execute(db);

  await sql`
    create table if not exists user_daily_streaks (
      user_id text primary key references "user" ("id") on delete cascade,
      current_streak integer not null default 0 check (current_streak >= 0),
      best_streak integer not null default 0 check (best_streak >= 0),
      last_active_day date null,
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('DAILY_QUESTS_ENABLED', 'true'::jsonb),
      ('DAILY_QUEST_REWARD_ECUS', '5'::jsonb),
      ('DAILY_QUEST_ALL_BONUS_ECUS', '10'::jsonb),
      ('DAILY_STREAK_ENABLED', 'true'::jsonb),
      ('DAILY_STREAK_BONUS_CHARGES', '1'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'DAILY_QUESTS_ENABLED',
      'DAILY_QUEST_REWARD_ECUS',
      'DAILY_QUEST_ALL_BONUS_ECUS',
      'DAILY_STREAK_ENABLED',
      'DAILY_STREAK_BONUS_CHARGES'
    )
  `.execute(db);
  await sql`drop table if exists user_daily_streaks`.execute(db);
  await sql`drop table if exists user_daily_bonuses`.execute(db);
  await sql`drop table if exists user_daily_quests`.execute(db);
}
