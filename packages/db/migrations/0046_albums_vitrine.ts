import { type Kysely, sql } from 'kysely';

/**
 * Albums personnalisés, vitrine épinglée et cadres gagnables
 * (`.docs/02-database.md` §4.29).
 *
 * `user_albums` borne les albums privés par joueur, `user_album_entries` leurs
 * références (catégorie + code, `MONUMENT` admis), `user_pinned_cards` les cinq
 * cartes épinglées de la vitrine, et `user_profiles.frame` la clé du cadre
 * choisi. Rejouable (`create table if not exists`, `create index if not
 * exists`, `add column if not exists`), `down` symétrique.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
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

  await sql`
    create table if not exists user_pinned_cards (
      user_id text not null references "user" ("id") on delete cascade,
      position smallint not null check (position between 1 and 5),
      user_card_id uuid not null references user_cards (id) on delete cascade,
      primary key (user_id, position),
      unique (user_id, user_card_id)
    )
  `.execute(db);

  await sql`
    alter table user_profiles
      add column if not exists frame text null
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table user_profiles drop column if exists frame`.execute(db);
  await sql`drop table if exists user_pinned_cards`.execute(db);
  await sql`drop table if exists user_album_entries`.execute(db);
  await sql`drop index if exists user_albums_user_idx`.execute(db);
  await sql`drop table if exists user_albums`.execute(db);
}
