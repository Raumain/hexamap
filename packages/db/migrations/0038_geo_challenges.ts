import { type Kysely, sql } from 'kysely';

/**
 * P1 — Défis du Cadastre et duels asynchrones
 * (`.docs/02-database.md` §4.23).
 *
 * Deux tables : une tentative quotidienne par joueur et par jour (clé primaire
 * `(user_id, challenge_date)`), et des duels asynchrones qui rejouent les mêmes
 * questions à partir d'un `seed` stocké. Six clés `GEO_*` vivent dans
 * `game_config`. Tout est rejouable : `create table if not exists`,
 * `create index if not exists`, `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists geo_challenge_attempts (
      user_id text not null references "user" ("id") on delete cascade,
      challenge_date date not null,
      score smallint not null check (score between 0 and 3),
      reward_ecus integer not null default 0,
      completed_at timestamptz not null default now(),
      primary key (user_id, challenge_date)
    )
  `.execute(db);

  await sql`
    create table if not exists geo_duels (
      id bigserial primary key,
      challenger_id text not null references "user" ("id") on delete cascade,
      opponent_id text not null references "user" ("id") on delete cascade,
      seed text not null,
      status text not null check (status in ('PENDING', 'COMPLETED', 'DECLINED', 'EXPIRED')),
      challenger_score smallint not null check (challenger_score between 0 and 3),
      opponent_score smallint null check (opponent_score between 0 and 3),
      created_at timestamptz not null default now(),
      expires_at timestamptz not null,
      responded_at timestamptz null,
      completed_at timestamptz null,
      challenger_answers jsonb not null default '[]'::jsonb,
      opponent_answers jsonb null,
      constraint geo_duels_distinct_users check (challenger_id <> opponent_id)
    )
  `.execute(db);

  // La branche n'était pas déployée quand les réponses des duels ont été
  // ajoutées : les bases de test/dev qui portent déjà `0038` reçoivent les
  // colonnes par ces `add column if not exists`, sans rejouer la table.
  await sql`
    alter table if exists geo_duels
      add column if not exists challenger_answers jsonb not null default '[]'::jsonb,
      add column if not exists opponent_answers jsonb null
  `.execute(db);

  await sql`
    create index if not exists geo_duels_opponent_idx
      on geo_duels (opponent_id, status)
  `.execute(db);

  await sql`
    create index if not exists geo_duels_challenger_idx
      on geo_duels (challenger_id, created_at)
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('GEO_CHALLENGES_ENABLED', 'true'::jsonb),
      ('GEO_CHALLENGE_REWARD_PARTIAL_ECUS', '5'::jsonb),
      ('GEO_CHALLENGE_REWARD_FULL_ECUS', '10'::jsonb),
      ('GEO_DUEL_WIN_ECUS', '10'::jsonb),
      ('GEO_DUEL_DAILY_LIMIT', '3'::jsonb),
      ('GEO_DUEL_TTL_HOURS', '72'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Les deux colonnes de réponses vivent dans `geo_duels` : la suppression de
  // la table les retire avec le reste de son contrat.
  await sql`
    delete from game_config where key in (
      'GEO_CHALLENGES_ENABLED',
      'GEO_CHALLENGE_REWARD_PARTIAL_ECUS',
      'GEO_CHALLENGE_REWARD_FULL_ECUS',
      'GEO_DUEL_WIN_ECUS',
      'GEO_DUEL_DAILY_LIMIT',
      'GEO_DUEL_TTL_HOURS'
    )
  `.execute(db);
  await sql`drop table if exists geo_duels`.execute(db);
  await sql`drop table if exists geo_challenge_attempts`.execute(db);
}
