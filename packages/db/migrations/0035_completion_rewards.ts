import { type Kysely, sql } from 'kysely';

/**
 * P0.5 — récompenses de complétion département/région (`.docs/02-database.md` §4.20).
 *
 * Une ligne par joueur, nature et code réclamé porte l'idempotence. Les montants
 * vivent dans `game_config`. Rejouable : `if not exists` et `on conflict do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists completion_rewards (
      user_id text not null references "user" ("id") on delete cascade,
      kind text not null check (kind in ('DEPARTEMENT', 'REGION')),
      code text not null,
      reward_ecus integer not null check (reward_ecus >= 0),
      claimed_at timestamptz not null default now(),
      primary key (user_id, kind, code)
    )
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('COMPLETION_REWARDS_ENABLED', 'true'::jsonb),
      ('COMPLETION_DEPARTMENT_ECUS', '50'::jsonb),
      ('COMPLETION_REGION_ECUS', '250'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'COMPLETION_REWARDS_ENABLED',
      'COMPLETION_DEPARTMENT_ECUS',
      'COMPLETION_REGION_ECUS'
    )
  `.execute(db);
  await sql`drop table if exists completion_rewards`.execute(db);
}
