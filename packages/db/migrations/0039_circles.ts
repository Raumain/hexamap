import { type Kysely, sql } from 'kysely';

/**
 * P1.2 — Cercles de cartographes (`.docs/02-database.md` §4.24).
 *
 * Trois tables : un cercle, ses membres (un seul cercle par joueur via
 * `circle_members.user_id unique`) et les réclamations hebdomadaires uniques
 * par membre, semaine et palier. Trois clés `CIRCLES_*` vivent dans
 * `game_config` ; les deux clés de cible/récompense restent à titre legacy,
 * les paliers vivent dans `CIRCLE_WEEKLY_TIERS` (`@hexamap/shared`). Tout est
 * rejouable : `create table if not exists`, ajout de colonne conditionnel,
 * remplacement de la clé primaire conditionnel, `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists circles (
      id bigserial primary key,
      name text not null check (char_length(name) between 3 and 30),
      emblem text not null check (char_length(emblem) between 1 and 8),
      invite_code text not null unique,
      owner_id text not null references "user" ("id") on delete cascade,
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists circle_members (
      circle_id bigint not null references circles (id) on delete cascade,
      user_id text not null unique references "user" ("id") on delete cascade,
      role text not null check (role in ('OWNER', 'MEMBER')),
      joined_at timestamptz not null default now(),
      primary key (circle_id, user_id)
    )
  `.execute(db);

  await sql`
    create table if not exists circle_weekly_claims (
      circle_id bigint not null references circles (id) on delete cascade,
      week_start date not null,
      user_id text not null references "user" ("id") on delete cascade,
      tier text not null default 'ECLAIREUR' check (
        tier in ('ECLAIREUR', 'EXPLORATEUR', 'MAITRE')
      ),
      claimed_at timestamptz not null default now(),
      primary key (circle_id, week_start, user_id, tier)
    )
  `.execute(db);

  // Bases déjà migrées par l'ancienne version de `0039` (sans palier) :
  // ajout idempotent de la colonne, de la contrainte et de la nouvelle PK.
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

  await sql`
    insert into game_config (key, value) values
      ('CIRCLES_ENABLED', 'true'::jsonb),
      ('CIRCLE_WEEKLY_TARGET', '50'::jsonb),
      ('CIRCLE_WEEKLY_REWARD_ECUS', '10'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'CIRCLES_ENABLED',
      'CIRCLE_WEEKLY_TARGET',
      'CIRCLE_WEEKLY_REWARD_ECUS'
    )
  `.execute(db);
  await sql`drop table if exists circle_weekly_claims`.execute(db);
  await sql`drop table if exists circle_members`.execute(db);
  await sql`drop table if exists circles`.execute(db);
}
