import { sql } from 'kysely';
import type { Executor } from '../services/draw';

/**
 * Exécute un crédit annexe dans un SAVEPOINT PostgreSQL quand le contexte est
 * déjà une transaction : une erreur SQL (25P02) n'avorte alors que le
 * savepoint, la transaction principale reste committable et l'appelant peut
 * journaliser l'échec. Hors transaction, l'exécution directe suffit (chaque
 * instruction est atomique).
 */
export async function runInSavepoint<T>(
  exec: Executor,
  savepointName: string,
  run: () => Promise<T>,
): Promise<T> {
  if (!exec.isTransaction) {
    return run();
  }

  await sql`savepoint ${sql.raw(savepointName)}`.execute(exec);
  try {
    const result = await run();
    await sql`release savepoint ${sql.raw(savepointName)}`.execute(exec);
    return result;
  } catch (error) {
    await sql`rollback to savepoint ${sql.raw(savepointName)}`.execute(exec);
    await sql`release savepoint ${sql.raw(savepointName)}`.execute(exec);
    throw error;
  }
}
