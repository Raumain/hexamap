import { type Kysely, sql } from 'kysely';

/**
 * P0.5 — découverte sans compte avec récupération des cartes
 * (`.docs/02-database.md` §4.22).
 *
 * Better Auth ajoute `isAnonymous` sur `"user"` via le plugin `anonymous`.
 * L'état invité porte le quota et la dernière activité ; les réclamations
 * gardent la trace unique d'une cible réclamante. Rejouable : `add column if
 * not exists`, `create table if not exists` et `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table "user"
    add column if not exists "isAnonymous" boolean not null default false
  `.execute(db);

  await sql`
    create table if not exists guest_discovery_state (
      user_id text primary key references "user" ("id") on delete cascade,
      tickets_created integer not null default 0 check (tickets_created >= 0),
      created_at timestamptz not null default now(),
      last_seen_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists guest_discovery_claims (
      guest_user_id text primary key,
      target_user_id text not null unique references "user" ("id") on delete cascade,
      cards_transferred integer not null check (cards_transferred >= 0),
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('GUEST_DISCOVERY_ENABLED', 'true'::jsonb),
      ('GUEST_DISCOVERY_TICKETS', '2'::jsonb),
      ('GUEST_DISCOVERY_TICKET_TTL_HOURS', '24'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config where key in (
      'GUEST_DISCOVERY_ENABLED',
      'GUEST_DISCOVERY_TICKETS',
      'GUEST_DISCOVERY_TICKET_TTL_HOURS'
    )
  `.execute(db);
  await sql`drop table if exists guest_discovery_claims`.execute(db);
  await sql`drop table if exists guest_discovery_state`.execute(db);
  await sql`alter table "user" drop column if exists "isAnonymous"`.execute(db);
}
