import { type Kysely, sql } from 'kysely';

/**
 * Phase B18 — complétion par paliers de pourcentage (`.docs/02-database.md` §4.20).
 *
 * Les montants des dix paliers (département puis région, 10/25/50/75/100 %)
 * vivent dans `game_config` : un réglage de concours se fait sans migration.
 * `down` ne touche qu'à ces dix clés, jamais à celles semées par `0035`.
 *
 * **Rejouable** : `on conflict (key) do nothing` laisse intacte une valeur déjà
 * réglée en base.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    insert into game_config (key, value) values
      ('COMPLETION_DEPARTMENT_TIER_10_ECUS', '5'::jsonb),
      ('COMPLETION_DEPARTMENT_TIER_25_ECUS', '5'::jsonb),
      ('COMPLETION_DEPARTMENT_TIER_50_ECUS', '10'::jsonb),
      ('COMPLETION_DEPARTMENT_TIER_75_ECUS', '10'::jsonb),
      ('COMPLETION_DEPARTMENT_TIER_100_ECUS', '20'::jsonb),
      ('COMPLETION_REGION_TIER_10_ECUS', '25'::jsonb),
      ('COMPLETION_REGION_TIER_25_ECUS', '25'::jsonb),
      ('COMPLETION_REGION_TIER_50_ECUS', '50'::jsonb),
      ('COMPLETION_REGION_TIER_75_ECUS', '50'::jsonb),
      ('COMPLETION_REGION_TIER_100_ECUS', '100'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'COMPLETION_DEPARTMENT_TIER_10_ECUS',
      'COMPLETION_DEPARTMENT_TIER_25_ECUS',
      'COMPLETION_DEPARTMENT_TIER_50_ECUS',
      'COMPLETION_DEPARTMENT_TIER_75_ECUS',
      'COMPLETION_DEPARTMENT_TIER_100_ECUS',
      'COMPLETION_REGION_TIER_10_ECUS',
      'COMPLETION_REGION_TIER_25_ECUS',
      'COMPLETION_REGION_TIER_50_ECUS',
      'COMPLETION_REGION_TIER_75_ECUS',
      'COMPLETION_REGION_TIER_100_ECUS'
    )
  `.execute(db);
}
