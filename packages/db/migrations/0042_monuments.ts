import { type Kysely, sql } from 'kysely';
import { MONUMENTS_SEED } from '../src/seed/monuments';

/**
 * P1.5 — Monuments / Patrimoine (`.docs/02-database.md` §4.27).
 *
 * Trois tables (`ref_monuments`, `user_patrimoine`, `user_patrimoine_grants`),
 * deux clés `game_config`, le semis des 24 monuments, l'élargissement du `CHECK`
 * de `user_cards.category` à `MONUMENT` et l'extension de l'intégrité
 * référentielle posée par `0014_ref_integrity` (jamais modifiée).
 *
 * Rejouable : `create table if not exists`, `on conflict … do nothing`,
 * contrainte et trigger supprimés avant recréation, fonctions remplacées par
 * `create or replace function`. `down` est symétrique.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists ref_monuments (
      code text primary key,
      nom text not null,
      code_departement text not null,
      code_region text not null,
      description text not null,
      rarete text not null check (
        rarete in ('COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE')
      ),
      score_base integer not null check (score_base > 0),
      edition text,
      image_url text,
      image_credit text,
      available_from timestamptz,
      available_to timestamptz,
      created_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists user_patrimoine (
      user_id text primary key references "user" ("id") on delete cascade,
      fragments integer not null default 0 check (fragments >= 0),
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table if not exists user_patrimoine_grants (
      user_id text not null references "user" ("id") on delete cascade,
      day date not null,
      source text not null check (source in ('QUESTS', 'CHALLENGE')),
      created_at timestamptz not null default now(),
      primary key (user_id, day, source)
    )
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('MONUMENTS_ENABLED', 'true'::jsonb),
      ('MONUMENTS_DRAW_FRAGMENTS', '5'::jsonb)
    on conflict (key) do nothing
  `.execute(db);

  for (const entry of MONUMENTS_SEED) {
    await sql`
      insert into ref_monuments (
        code, nom, code_departement, code_region, description, rarete, score_base,
        edition, image_url, image_credit, available_from, available_to
      ) values (
        ${entry.code}, ${entry.nom}, ${entry.code_departement}, ${entry.code_region},
        ${entry.description}, ${entry.rarete}, ${entry.score_base}, ${entry.edition},
        ${entry.image_url}, ${entry.image_credit}, ${entry.available_from}, ${entry.available_to}
      )
      on conflict (code) do nothing
    `.execute(db);
  }

  // La contrainte historique de `0003_game` n'acceptait que les quatre catégories.
  // Remplacement idempotent : `drop` puis `add` avec le même nom.
  await sql`alter table user_cards drop constraint if exists user_cards_category_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_category_check
      check (category in ('REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE', 'MONUMENT'))
  `.execute(db);

  // L'ouverture d'un carnet produit une carte de monument d'origine `BASE`
  // (`0018` ne connaissait que TICKET/MARKET/REWARD/CRAFT). Remplacement idempotent.
  await sql`alter table user_cards drop constraint if exists user_cards_source_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_source_check
      check (source in ('TICKET', 'MARKET', 'REWARD', 'CRAFT', 'BASE'))
  `.execute(db);

  // Intégrité référentielle : `ref_monuments` protégée d'un TRUNCATE cité, comme
  // les trois référentiels de `0014`. La fonction `ref_truncate_guard` reçoit la
  // catégorie en argument et n'a pas à changer.
  await sql`drop trigger if exists ref_monuments_truncate_guard on ref_monuments`.execute(db);
  await sql`
    create trigger ref_monuments_truncate_guard
      before truncate on ref_monuments
      for each statement execute function ref_truncate_guard('MONUMENT')
  `.execute(db);

  // Les cinq catégories : les quatre branches historiques restent mot pour mot
  // (comparateur numérique de rue de `0024`), `MONUMENT` contrôle `ref_monuments.code`.
  await sql`
    create or replace function orphan_user_cards()
    returns table (id uuid, user_id text, category text, ref_code text)
    language sql stable as $$
      select uc.id, uc.user_id, uc.category::text, uc.ref_code
      from user_cards uc
      where (uc.category = 'REGION'      and not exists (select 1 from ref_regions      r where r.code      = uc.ref_code))
         or (uc.category = 'DEPARTEMENT' and not exists (select 1 from ref_departements d where d.code      = uc.ref_code))
         or (uc.category = 'COMMUNE'     and not exists (select 1 from ref_communes     c where c.code_insee = uc.ref_code))
         or (uc.category = 'RUE'         and case
               when uc.ref_code ~ '^[0-9]{1,18}$'
                 then not exists (select 1 from ref_odonymes o where o.id = uc.ref_code::bigint)
               else true
             end)
         or (uc.category = 'MONUMENT'    and not exists (select 1 from ref_monuments   m where m.code      = uc.ref_code))
    $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop trigger if exists ref_monuments_truncate_guard on ref_monuments`.execute(db);
  await sql`
    create or replace function orphan_user_cards()
    returns table (id uuid, user_id text, category text, ref_code text)
    language sql stable as $$
      select uc.id, uc.user_id, uc.category::text, uc.ref_code
      from user_cards uc
      where (uc.category = 'REGION'      and not exists (select 1 from ref_regions      r where r.code      = uc.ref_code))
         or (uc.category = 'DEPARTEMENT' and not exists (select 1 from ref_departements d where d.code      = uc.ref_code))
         or (uc.category = 'COMMUNE'     and not exists (select 1 from ref_communes     c where c.code_insee = uc.ref_code))
         or (uc.category = 'RUE'         and case
               when uc.ref_code ~ '^[0-9]{1,18}$'
                 then not exists (select 1 from ref_odonymes o where o.id = uc.ref_code::bigint)
               else true
             end)
    $$;
  `.execute(db);

  await sql`alter table user_cards drop constraint if exists user_cards_category_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_category_check
      check (category in ('REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'))
  `.execute(db);

  await sql`alter table user_cards drop constraint if exists user_cards_source_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_source_check
      check (source in ('TICKET', 'MARKET', 'REWARD', 'CRAFT'))
  `.execute(db);

  await sql`delete from game_config where key in ('MONUMENTS_ENABLED', 'MONUMENTS_DRAW_FRAGMENTS')`.execute(
    db,
  );
  await sql`drop table if exists user_patrimoine_grants`.execute(db);
  await sql`drop table if exists user_patrimoine`.execute(db);
  await sql`drop table if exists ref_monuments`.execute(db);
}
