import { type Kysely, sql } from 'kysely';

/**
 * Patrimoine — les monuments sont une collection pure (`.docs/02-database.md`
 * §4.2 et §4.27).
 *
 * `ref_monuments` perd `rarete` et `score_base` ; sur `user_cards`, `rarity` et
 * `score` deviennent nullables pour la seule catégorie `MONUMENT`, et les
 * contraintes imposent la correspondance dans les deux sens. Les cartes des
 * quatre catégories de jeu gardent une rareté et un score non nuls.
 *
 * Rejouable : `drop column if exists`, `drop constraint if exists` avant
 * recréation, `update` borné aux monuments.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table if exists ref_monuments drop column if exists rarete`.execute(db);
  await sql`alter table if exists ref_monuments drop column if exists score_base`.execute(db);

  await sql`
    alter table user_cards
      alter column rarity drop not null,
      alter column score drop not null
  `.execute(db);

  await sql`
    update user_cards
    set rarity = null, score = null
    where category = 'MONUMENT'
  `.execute(db);

  await sql`alter table user_cards drop constraint if exists user_cards_rarity_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_rarity_check check (
      (category = 'MONUMENT' and rarity is null)
      or (
        category <> 'MONUMENT'
        and rarity is not null
        and rarity in ('COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE')
      )
    )
  `.execute(db);

  await sql`alter table user_cards drop constraint if exists user_cards_score_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_score_check check (
      (category = 'MONUMENT' and score is null)
      or (category <> 'MONUMENT' and score is not null and score >= 0)
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // La rareté et le score des monuments ne sont pas restaurables sans les
  // inventer : `down` rétablit la forme historique des colonnes de référentiel
  // (nullables) et les anciennes contraintes de domaine, qui tolèrent `NULL`.
  // Il ne remet délibérément pas `NOT NULL` sur `user_cards.rarity`/`score`.
  await sql`alter table if exists ref_monuments add column if not exists rarete text`.execute(db);
  await sql`alter table if exists ref_monuments add column if not exists score_base integer`.execute(
    db,
  );

  await sql`alter table user_cards drop constraint if exists user_cards_rarity_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_rarity_check
      check (
        rarity in ('COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE')
      )
  `.execute(db);

  await sql`alter table user_cards drop constraint if exists user_cards_score_check`.execute(db);
  await sql`
    alter table user_cards add constraint user_cards_score_check
      check (score >= 0)
  `.execute(db);
}
