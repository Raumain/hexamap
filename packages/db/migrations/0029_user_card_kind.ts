import { type Kysely, sql } from 'kysely';

/**
 * L'origine du score d'une carte possédée — le contrat §4.2 de `.docs/02-database.md`.
 *
 * `source` dit par quel canal la carte est arrivée ; `kind` dit d'où vient son
 * score. Les deux sont orthogonaux : une carte rénovée achetée au marché garde
 * `kind = 'RENOVATED'` et prend `source = 'MARKET'`. `kind` est donc **posé à
 * l'insertion et jamais réécrit** — la vente ne le touche pas.
 *
 * Le rattrapage est « au mieux » et ne ment jamais :
 * - `CRAFT` est exact : la fonte est la seule source de cette valeur ;
 * - une région ou un département ne porte pas de rénovation, donc `BASE` ;
 * - une commune ou une rue dont la rareté dépasse celle de la référence a été
 *   rénovée (`RENOVATED`) si elle vient du grattage ou d'une récompense ;
 * - la même carte venue du marché est indémontrable (`UNKNOWN`) : elle peut
 *   avoir été fusionnée ou rénovée avant sa revente ;
 * - une référence introuvable est indémontrable (`UNKNOWN`).
 *
 * Rejouable : `add column if not exists` puis `drop constraint if exists` avant
 * de la reposer. Un second passage recalcule les mêmes valeurs.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table user_cards
    add column if not exists kind text not null default 'BASE'
  `.execute(db);

  await sql`alter table user_cards drop constraint if exists user_cards_kind_check`.execute(db);

  await sql`
    alter table user_cards
    add constraint user_cards_kind_check
    check (kind in ('BASE', 'RENOVATED', 'CRAFT', 'UNKNOWN'))
  `.execute(db);

  // Rang de rareté : COMMUNE = 0 … MYTHIQUE = 5. `case` plutôt qu'un index
  // d'enum, parce que `rarity` et `rarete` sont des textes contraints.
  await sql`
    update user_cards as uc
    set kind = case
      when uc.source = 'CRAFT' then 'CRAFT'
      when uc.category in ('REGION', 'DEPARTEMENT') then 'BASE'
      when uc.category = 'COMMUNE' then coalesce((
        select case
          when rc.rarete is null then 'UNKNOWN'
          when (case uc.rarity
            when 'COMMUNE' then 0
            when 'INHABITUELLE' then 1
            when 'RARE' then 2
            when 'EPIQUE' then 3
            when 'LEGENDAIRE' then 4
            when 'MYTHIQUE' then 5
          end) > (case rc.rarete
            when 'COMMUNE' then 0
            when 'INHABITUELLE' then 1
            when 'RARE' then 2
            when 'EPIQUE' then 3
            when 'LEGENDAIRE' then 4
            when 'MYTHIQUE' then 5
          end) then case when uc.source in ('TICKET', 'REWARD') then 'RENOVATED' else 'UNKNOWN' end
          else 'BASE'
        end
        from ref_communes as rc
        where rc.code_insee = uc.ref_code
      ), 'UNKNOWN')
      when uc.category = 'RUE' then coalesce((
        select case
          when ro.rarete is null then 'UNKNOWN'
          when (case uc.rarity
            when 'COMMUNE' then 0
            when 'INHABITUELLE' then 1
            when 'RARE' then 2
            when 'EPIQUE' then 3
            when 'LEGENDAIRE' then 4
            when 'MYTHIQUE' then 5
          end) > (case ro.rarete
            when 'COMMUNE' then 0
            when 'INHABITUELLE' then 1
            when 'RARE' then 2
            when 'EPIQUE' then 3
            when 'LEGENDAIRE' then 4
            when 'MYTHIQUE' then 5
          end) then case when uc.source in ('TICKET', 'REWARD') then 'RENOVATED' else 'UNKNOWN' end
          else 'BASE'
        end
        from ref_odonymes as ro
        where ro.id = case
          when uc.ref_code ~ '^[0-9]{1,18}$' then uc.ref_code::bigint
        end
      ), 'UNKNOWN')
      else 'UNKNOWN'
    end
  `.execute(db);
}

/** `down` défait exactement ce que `up` a posé : la colonne et sa contrainte tombent ensemble. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table user_cards drop column if exists kind`.execute(db);
}
