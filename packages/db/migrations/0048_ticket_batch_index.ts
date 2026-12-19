import { type Kysely, sql } from 'kysely';

/**
 * Phase C33 — index ordonnés pour la récupération par lot du tirage de ticket.
 *
 * Les compteurs par `(rarete, draw_bucket)` gardent le même préfixe, et les
 * sous-requêtes `order by code_insee` / `order by id offset N limit 1` des
 * `UNION ALL` de `TicketDrawBatch` couvrent leur tri sans trier en mémoire.
 * On crée le nouvel index avant de supprimer l'ancien pour ne laisser aucun
 * index redondant ni de fenêtre sans index.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create index if not exists ref_communes_rarete_bucket_code_idx
      on ref_communes (rarete, draw_bucket, code_insee)
  `.execute(db);
  await sql`
    create index if not exists ref_odonymes_rarete_bucket_id_idx
      on ref_odonymes (rarete, draw_bucket, id)
  `.execute(db);
  await sql`drop index if exists ref_communes_rarete_bucket_idx`.execute(db);
  await sql`drop index if exists ref_odonymes_rarete_bucket_idx`.execute(db);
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
  await sql`drop index if exists ref_communes_rarete_bucket_code_idx`.execute(db);
  await sql`drop index if exists ref_odonymes_rarete_bucket_id_idx`.execute(db);
}
