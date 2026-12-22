import type { Executor } from './draw';

/**
 * Rafraîchit la dernière activité d'un invité (et crée sa ligne au besoin).
 * Logé dans ce module dédié pour que le grattage d'un ticket invité n'importe
 * pas le service de découverte, qui dépend déjà du module ticket.
 */
export async function touchGuestState(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<{ ticketsCreated: number }> {
  const row = await exec
    .insertInto('guest_discovery_state')
    .values({ user_id: userId, created_at: now, last_seen_at: now })
    .onConflict((oc) => oc.column('user_id').doUpdateSet({ last_seen_at: now }))
    .returning('tickets_created')
    .executeTakeFirstOrThrow();
  return { ticketsCreated: row.tickets_created };
}
