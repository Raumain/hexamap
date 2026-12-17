import { type Kysely, sql } from 'kysely';

/**
 * Retrait du carnet de voyage et des albums personnalisés
 * (`.docs/02-database.md` §4.30).
 *
 * La commune de cœur (`user_profiles.commune_coeur_code`), les cartes épinglées
 * (`user_pinned_cards`) et le cadre de profil (`user_profiles.frame`) sont
 * conservés. Seuls `travel_entries`, `user_album_entries` et `user_albums`
 * disparaissent, avec l'index `user_albums_user_idx` et l'index
 * `travel_entries_user_visited_idx`. Rejouable (`if exists`), `down` symétrique
 * et identique aux DDL de `0044_passport` et `0045_albums_vitrine`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`drop index if exists travel_entries_user_visited_idx`.execute(db);
  await sql`drop table if exists travel_entries`.execute(db);
  await sql`drop table if exists user_album_entries`.execute(db);
  await sql`drop index if exists user_albums_user_idx`.execute(db);
  await sql`drop table if exists user_albums`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists travel_entries (
      user_id text not null references "user" ("id") on delete cascade,
      code_insee text not null,
      visited_on date not null,
      note text null check (char_length(note) <= 280),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      primary key (user_id, code_insee)
    )
  `.execute(db);

  await sql`
    create index if not exists travel_entries_user_visited_idx
      on travel_entries (user_id, visited_on)
  `.execute(db);

  await sql`
    create table if not exists user_albums (
      id bigserial primary key,
      user_id text not null references "user" ("id") on delete cascade,
      name text not null check (char_length(name) between 1 and 60),
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      unique (user_id, name)
    )
  `.execute(db);

  await sql`
    create index if not exists user_albums_user_idx
      on user_albums (user_id)
  `.execute(db);

  await sql`
    create table if not exists user_album_entries (
      album_id bigint not null references user_albums (id) on delete cascade,
      category text not null,
      ref_code text not null,
      added_at timestamptz not null default now(),
      primary key (album_id, category, ref_code)
    )
  `.execute(db);
}
