import { type Kysely, sql } from 'kysely';

/**
 * Phase C33 — index ordonnés pour la récupération par lot du tirage de ticket.
 *
 * Le tirage (par lots comme `drawCard`) et le comptage filtrent uniquement sur
 * `rarete` et parcourent les lignes dans l'ordre global historique
 * `code_insee` (communes) ou `id` (rues) pour rejouer les seeds v1 ;
 * `draw_bucket` n'est jamais filtré ni ordonné. Les index `(rarete, code_insee)`
 * et `(rarete, id)` couvrent donc à la fois les sous-requêtes
 * `order by ... offset N limit 1` sans tri en mémoire et le préfixe `rarete`
 * des compteurs `group by rarete`. On crée les nouveaux index avant de
 * supprimer les anciens `(rarete, draw_bucket)`, devenus inutiles, pour ne
 * laisser ni index redondant ni fenêtre sans index.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create index if not exists ref_communes_rarete_code_idx
      on ref_communes (rarete, code_insee)
  `.execute(db);
  await sql`
    create index if not exists ref_odonymes_rarete_id_idx
      on ref_odonymes (rarete, id)
  `.execute(db);
  await sql`drop index if exists ref_communes_rarete_bucket_idx`.execute(db);
  await sql`drop index if exists ref_odonymes_rarete_bucket_idx`.execute(db);
  // Nettoyage d'une éventuelle application de la version précédente de 0048.
  await sql`drop index if exists ref_communes_rarete_bucket_code_idx`.execute(db);
  await sql`drop index if exists ref_odonymes_rarete_bucket_id_idx`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    create index if not exists ref_communes_rarete_bucket_idx
      on ref_communes (rarete, draw_bucket)
  `.execute(db);
  await sql`
    create index if not exists ref_odonymes_rarete_bucket_idx
      on ref_odonymes (rarete, draw_bucket)
  `.execute(db);
  await sql`drop index if exists ref_communes_rarete_code_idx`.execute(db);
  await sql`drop index if exists ref_odonymes_rarete_id_idx`.execute(db);
  await sql`drop index if exists ref_communes_rarete_bucket_code_idx`.execute(db);
  await sql`drop index if exists ref_odonymes_rarete_bucket_id_idx`.execute(db);
}
