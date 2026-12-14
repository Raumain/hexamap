import { type Kysely, sql } from 'kysely';

/**
 * Le thème de la semaine du Palmarès — le contrat §4.13 de `.docs/02-database.md`.
 *
 * **Une table, un libellé de semaine ISO.** `palmares_themes` stocke le thème (tableau JSON de
 * deux contraintes) par `period_label` au format `YYYY-Www` ; une semaine sans ligne n'a pas de
 * thème, et aucune semaine antérieure n'est rattrapée rétroactivement.
 *
 * **Le thème rejoint le règlement et les badges.** Les contraintes CHECK `period_kind` de
 * `palmares_settlements` et `user_badges` acceptent désormais `'THEME'`, et le CHECK de
 * cohérence de `palmares_settlements` traite `THEME` comme une semaine ISO (même motif que
 * `WEEK`). Les contraintes sont recréées par `drop … if exists` puis `add`, ce qui rend le
 * `up` rejouable.
 *
 * **Le barème majore le podium hebdomadaire** de `PALMARES_THEME_ECUS_BONUS` (15) et
 * `PALMARES_THEME_CHARGES_BONUS` (1), semés en `on conflict (key) do nothing` : un rejeu ne
 * réécrit aucune valeur réglée par l'exploitant.
 *
 * **Rejouable** (§1 règle 8) : `create table if not exists`, contraintes recréées par
 * `drop … if exists` + `add`, clés semées en `on conflict (key) do nothing`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists palmares_themes (
      period_label text primary key,
      constraints jsonb not null,
      created_at timestamptz not null default now(),
      check (period_label ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
    )
  `.execute(db);

  await sql`
    alter table palmares_settlements
      drop constraint if exists palmares_settlements_period_kind_check,
      add constraint palmares_settlements_period_kind_check
        check (period_kind in ('WEEK', 'DAY', 'THEME'))
  `.execute(db);

  await sql`
    alter table palmares_settlements
      drop constraint if exists palmares_settlements_check,
      add constraint palmares_settlements_check
        check (
          (period_kind in ('WEEK', 'THEME')
            and period_label ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
          or (period_kind = 'DAY'
            and period_label ~ '^[0-9]{4}-(0[1-9]|1[0-2])-([0-2][0-9]|3[01])$')
        )
  `.execute(db);

  await sql`
    alter table user_badges
      drop constraint if exists user_badges_period_kind_check,
      add constraint user_badges_period_kind_check
        check (period_kind in ('WEEK', 'DAY', 'THEME'))
  `.execute(db);

  await sql`
    insert into game_config (key, value) values
      ('PALMARES_THEME_ECUS_BONUS', '15'::jsonb),
      ('PALMARES_THEME_CHARGES_BONUS', '1'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

/** `down` retire le thème, ses clés de barème et rend aux périodes leurs deux types d'origine. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config
    where key in ('PALMARES_THEME_ECUS_BONUS', 'PALMARES_THEME_CHARGES_BONUS')
  `.execute(db);

  await sql`
    alter table user_badges
      drop constraint if exists user_badges_period_kind_check,
      add constraint user_badges_period_kind_check
        check (period_kind in ('WEEK', 'DAY'))
  `.execute(db);

  await sql`
    alter table palmares_settlements
      drop constraint if exists palmares_settlements_check,
      add constraint palmares_settlements_check
        check (
          (period_kind = 'WEEK'
            and period_label ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
          or (period_kind = 'DAY'
            and period_label ~ '^[0-9]{4}-(0[1-9]|1[0-2])-([0-2][0-9]|3[01])$')
        )
  `.execute(db);

  await sql`
    alter table palmares_settlements
      drop constraint if exists palmares_settlements_period_kind_check,
      add constraint palmares_settlements_period_kind_check
        check (period_kind in ('WEEK', 'DAY'))
  `.execute(db);

  await sql`drop table if exists palmares_themes`.execute(db);
}
