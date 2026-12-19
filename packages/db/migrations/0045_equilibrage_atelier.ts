import { type Kysely, sql } from 'kysely';

/**
 * Équilibrage de l'Atelier — fonte des doublons (`0041`).
 *
 * La taille d'une fonte passe de 10 à 5 exemplaires et le plafond journalier
 * de 2 à 4 fontes. Comme pour `0023_scratch_regen`, les valeurs vivent dans
 * `game_config` : cette migration met les lignes à jour sans toucher à la
 * table `duplicate_melt_events`, et crée la clé si elle manque.
 *
 * **Rejouable** : `insert … on conflict (key) do update` converge vers le même
 * état. `down` restaure les valeurs historiques semées par `0041` (10 et 2).
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    insert into game_config (key, value) values
      ('DUPLICATE_MELT_SIZE', '5'::jsonb),
      ('DUPLICATE_MELT_DAILY_CAP', '4'::jsonb)
    on conflict (key) do update set
      value = excluded.value,
      updated_at = now()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    insert into game_config (key, value) values
      ('DUPLICATE_MELT_SIZE', '10'::jsonb),
      ('DUPLICATE_MELT_DAILY_CAP', '2'::jsonb)
    on conflict (key) do update set
      value = excluded.value,
      updated_at = now()
  `.execute(db);
}
