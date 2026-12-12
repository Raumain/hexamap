import { type Kysely, sql } from 'kysely';

/**
 * L'instantané de la carte au grattage — le contrat §4.13 de `.docs/02-database.md`.
 *
 * `ticket_reveals.card_user_id` est `on delete set null` : une fonte à L'Atelier
 * efface le lien vers la carte, si bien que le Palmarès du jour perdait
 * rétroactivement l'entrée du joueur. Ces colonnes figent ce que le classement
 * lit, dans la même écriture que la révélation — exactement comme
 * `palmares_settlements.winners` fige l'archive d'une période close.
 *
 * Le rattrapage est exact pour toute révélation dont la carte existe encore.
 * Une ligne orpheline (`card_user_id is null`) reste `null` : elle était déjà
 * invisible (jointure interne), on ne l'invente pas.
 *
 * Rejouable : `add column if not exists` puis `update … from`, qui réécrit les
 * mêmes valeurs à chaque passage.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table ticket_reveals
      add column if not exists card_score integer,
      add column if not exists card_ref_code text,
      add column if not exists card_rarity text,
      add column if not exists card_category text
  `.execute(db);

  await sql`
    update ticket_reveals as r
    set card_score = uc.score,
        card_ref_code = uc.ref_code,
        card_rarity = uc.rarity,
        card_category = uc.category
    from user_cards as uc
    where uc.id = r.card_user_id
  `.execute(db);
}

/** `down` retire exactement les quatre colonnes de l'instantané. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table ticket_reveals
      drop column if exists card_score,
      drop column if exists card_ref_code,
      drop column if exists card_rarity,
      drop column if exists card_category
  `.execute(db);
}
