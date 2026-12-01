import { type Kysely, sql } from 'kysely';

/**
 * Délai de régénération d'une charge : 30 minutes → 20 minutes.
 *
 * **La valeur vit dans `game_config`, jamais dans le code.** `0009` a semé
 * `SCRATCH_REGEN_MS = 1800000` et une migration livrée ne se réécrit pas : cette
 * migration met la ligne à jour, elle ne la supprime ni ne la recrée. Un `UPDATE`
 * absent de la table ne fait rien, jamais échouer.
 *
 * **Rejouable.** Rejouer l'`UPDATE` donne le même état : c'est l'idempotence
 * exigée par `.docs/02-database.md` §1.8.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    update game_config set value = '1200000'::jsonb, updated_at = now()
    where key = 'SCRATCH_REGEN_MS'
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    update game_config set value = '1800000'::jsonb, updated_at = now()
    where key = 'SCRATCH_REGEN_MS'
  `.execute(db);
}
