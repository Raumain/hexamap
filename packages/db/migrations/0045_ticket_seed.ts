import { type Kysely, sql } from 'kysely';

/**
 * Seed CSPRNG et version du PRNG associées à chaque ticket, conservées pour
 * l'audit et la reproductibilité des tirages. Colonnes nullables pour les
 * tickets existants ; `if not exists` rend `up` rejouable.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table if exists tickets add column if not exists seed text`.execute(db);
  await sql`alter table if exists tickets add column if not exists rng_version text`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table if exists tickets drop column if exists rng_version`.execute(db);
  await sql`alter table if exists tickets drop column if exists seed`.execute(db);
}
