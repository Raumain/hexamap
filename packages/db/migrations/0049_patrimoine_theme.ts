import { type Kysely, sql } from 'kysely';

/**
 * Phase E42 — le fragment de patrimoine passe du défi quotidien au Palmarès Thème.
 *
 * - Remplace `user_patrimoine_grants_source_check` par le nouveau contrat :
 *   `QUESTS` et `THEME` sont les sources émises par le code ; `CHALLENGE` reste
 *   acceptée uniquement pour ne pas perdre les lignes historiques déjà
 *   créditées (aucun chemin d'écriture ne l'émet plus).
 * - Suspend l'API des Défis (`GEO_CHALLENGES_ENABLED = false`) : les routes,
 *   services et tables restent en place, réactivables par la seule clé de
 *   configuration.
 *
 * Rejouable : contrainte supprimée avant recréation, mise à jour idempotente.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table user_patrimoine_grants
      drop constraint if exists user_patrimoine_grants_source_check
  `.execute(db);
  await sql`
    alter table user_patrimoine_grants
      add constraint user_patrimoine_grants_source_check
      check (source in ('QUESTS', 'THEME', 'CHALLENGE'))
  `.execute(db);

  await sql`
    update game_config
    set value = 'false'::jsonb,
        updated_at = now()
    where key = 'GEO_CHALLENGES_ENABLED'
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // L'ancien contrat ne connaît pas `THEME` : on retire ces traces d'historique
  // avant de restaurer la contrainte. Les fragments déjà accordés restent dans
  // `user_patrimoine` (seule la clé d'idempotence par thème disparaît).
  await sql`delete from user_patrimoine_grants where source = 'THEME'`.execute(db);
  await sql`
    alter table user_patrimoine_grants
      drop constraint if exists user_patrimoine_grants_source_check
  `.execute(db);
  await sql`
    alter table user_patrimoine_grants
      add constraint user_patrimoine_grants_source_check
      check (source in ('QUESTS', 'CHALLENGE'))
  `.execute(db);

  await sql`
    update game_config
    set value = 'true'::jsonb,
        updated_at = now()
    where key = 'GEO_CHALLENGES_ENABLED'
  `.execute(db);
}
