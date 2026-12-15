import { type Kysely, sql } from 'kysely';

/**
 * P0.6 — parrainage progressif (`.docs/02-database.md` §4.21).
 *
 * Un palier par filleul et par nature (`FIRST_TABLEAU`, `STREAK_7`) ; la clé
 * primaire porte l'idempotence. Les montants vivent dans `game_config`.
 * Rejouable : `if not exists` et `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists referral_milestones (
      referred_id text not null references referrals (referred_id) on delete cascade,
      milestone text not null check (milestone in ('FIRST_TABLEAU', 'STREAK_7')),
      awarded_at timestamptz not null default now(),
      primary key (referred_id, milestone)
    )
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('REFERRAL_MILESTONES_ENABLED', 'true'::jsonb),
      ('REFERRAL_MILESTONE_TABLEAU_ECUS', '100'::jsonb),
      ('REFERRAL_MILESTONE_STREAK_CHARGES', '1'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'REFERRAL_MILESTONES_ENABLED',
      'REFERRAL_MILESTONE_TABLEAU_ECUS',
      'REFERRAL_MILESTONE_STREAK_CHARGES'
    )
  `.execute(db);
  await sql`drop table if exists referral_milestones`.execute(db);
}
