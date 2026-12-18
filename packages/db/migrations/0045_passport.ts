import { type Kysely, sql } from 'kysely';

/**
 * Passeport du cartographe et commune de cœur (`.docs/02-database.md` §4.28).
 *
 * `travel_entries` porte une étape par commune et par joueur ; la suppression
 * du compte les emporte par cascade. `user_profiles.commune_coeur_code` reste
 * sans clé étrangère : la validation contre `ref_communes` est faite par le
 * service. Rejouable (`create table if not exists`, `create index if not
 * exists`, `add column if not exists`), `down` symétrique.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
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
    alter table user_profiles
      add column if not exists commune_coeur_code text null
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table user_profiles
      drop column if exists commune_coeur_code
  `.execute(db);
  await sql`drop index if exists travel_entries_user_visited_idx`.execute(db);
  await sql`drop table if exists travel_entries`.execute(db);
}
