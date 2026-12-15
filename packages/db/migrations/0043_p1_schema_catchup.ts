import { type Kysely, sql } from 'kysely';

/**
 * P1 — Rattrapage des bases migrées avant l'ajout des colonnes de réponses des
 * duels (`0038_geo_challenges`, `.docs/02-database.md` §4.23) et du palier des
 * réclamations hebdomadaires des cercles (`0039_circles`, §4.24).
 *
 * `0038` et `0039` portent déjà ces rattrapages dans leur `up`, mais une base
 * où elles sont enregistrées dans `kysely_migration` ne les rejoue pas. Cette
 * migration reprend les blocs exacts, tous idempotents : `add column if not
 * exists`, ajout conditionnel de la contrainte, remplacement conditionnel de
 * la clé primaire.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table if exists geo_duels
      add column if not exists challenger_answers jsonb not null default '[]'::jsonb,
      add column if not exists opponent_answers jsonb null
  `.execute(db);

  await sql`
    alter table circle_weekly_claims
      add column if not exists tier text not null default 'ECLAIREUR'
  `.execute(db);

  await sql`
    do $$
    begin
      if not exists (
        select 1 from pg_constraint
        where conrelid = 'circle_weekly_claims'::regclass
          and conname = 'circle_weekly_claims_tier_check'
      ) then
        alter table circle_weekly_claims
          add constraint circle_weekly_claims_tier_check
          check (tier in ('ECLAIREUR', 'EXPLORATEUR', 'MAITRE'));
      end if;
    end $$
  `.execute(db);

  await sql`
    do $$
    declare
      pk_name text;
      pk_cols text[];
    begin
      select c.conname,
             array_agg(a.attname::text order by k.ord)
        into pk_name, pk_cols
      from pg_constraint c
      join unnest(c.conkey) with ordinality as k(attnum, ord) on true
      join pg_attribute a
        on a.attrelid = c.conrelid and a.attnum = k.attnum
      where c.conrelid = 'circle_weekly_claims'::regclass
        and c.contype = 'p'
      group by c.conname;

      if pk_cols is distinct from array['circle_id', 'week_start', 'user_id', 'tier']::text[] then
        if pk_name is not null then
          execute format('alter table circle_weekly_claims drop constraint %I', pk_name);
        end if;
        alter table circle_weekly_claims
          add primary key (circle_id, week_start, user_id, tier);
      end if;
    end $$
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Rattrapage uniquement : le contrat reste porté par `0038` et `0039`. Revenir
  // en arrière retirerait des colonnes et une clé primaire dont ces migrations
  // ont besoin ; `down` est volontairement sans effet.
  void db;
}
