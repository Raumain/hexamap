import { type Kysely, sql } from 'kysely';

/**
 * Les chroniques de lieu — le schéma du contrat §4.16 de `.docs/02-database.md`.
 *
 * **La clé est polymorphe, sans clé étrangère.** Une chronique vise une région,
 * un département ou une commune, et `ref_type` dit lequel : même précédent que
 * `user_cards(category, ref_code)`. Aucun `references` ne peut exprimer trois
 * tables cibles ; l'import ne sème donc que des codes déjà présents, et une
 * ligne orpheline se supprime par `(ref_type, ref_code)`.
 *
 * **Le texte porte son attribution.** `source_url` est obligatoire et
 * `licence` est figée à `CC BY-SA 4.0` par défaut : un résumé sans lien ne
 * satisfait pas la licence. `wikidata_id` et `fetched_at` restent internes au
 * pipeline, l'API ne les expose jamais.
 *
 * **Rejouable** (§1 règle 8) : `create table if not exists`. La spec appelle
 * `up` deux fois pour le prouver.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists ref_chroniques (
      ref_type text not null check (ref_type in ('REGION', 'DEPARTEMENT', 'COMMUNE')),
      ref_code text not null,
      resume text not null,
      faits jsonb not null default '{}'::jsonb,
      source_titre text,
      source_url text not null,
      licence text not null default 'CC BY-SA 4.0',
      wikidata_id text,
      fetched_at timestamptz not null default now(),
      primary key (ref_type, ref_code)
    )
  `.execute(db);
}

/** `down` défait exactement ce que `up` a posé. */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists ref_chroniques`.execute(db);
}
