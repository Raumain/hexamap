import { db } from '../db';
import type { Executor } from './draw';

/** Marque EXPIRED tout ticket ACTIF dont la date d'expiration est dépassée. */
export async function expireStaleTicket(exec: Executor, userId: string): Promise<void> {
  await exec
    .updateTable('tickets')
    .set({ status: 'EXPIRED' })
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .where('expires_at', '<', new Date())
    .execute();
}

/**
 * Réapplique le marquage `EXPIRED` d'un ticket dont la transaction de
 * grattage a été annulée par la sortie en erreur.
 */
export async function expireActiveTicket(ticketId: string, userId: string): Promise<void> {
  await db
    .updateTable('tickets')
    .set({ status: 'EXPIRED' })
    .where('id', '=', ticketId)
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .execute();
}
