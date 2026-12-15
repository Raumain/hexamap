import { db } from '../db';
import { cleanupInactiveGuests } from './guest-discovery';

export interface GuestCleanupScheduler {
  stop(): void;
}

/** Un battement par heure, jamais monté par `app.ts` (les specs n'ont pas d'horloge). */
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export function startGuestCleanupScheduler(): GuestCleanupScheduler {
  let running = false;

  const beat = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      const removed = await cleanupInactiveGuests(db);
      if (removed > 0) {
        console.log(`[guest-discovery] ${removed} invité(s) inactif(s) nettoyé(s)`);
      }
    } catch (error) {
      console.error('[guest-discovery] nettoyage des invités en échec', error);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void beat();
  }, CLEANUP_INTERVAL_MS);

  return {
    stop(): void {
      clearInterval(timer);
    },
  };
}
