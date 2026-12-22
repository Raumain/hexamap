import { db } from '../db';
import {
  defaultSchedulerTimers,
  type SchedulerLogger,
  type SchedulerTimers,
} from '../lib/scheduler-timers';
import { cleanupInactiveGuests } from './guest-discovery';

export interface GuestCleanupScheduler {
  stop(): void;
}

/** Un battement par heure, jamais monté par `app.ts` (les specs n'ont pas d'horloge). */
export const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export interface GuestCleanupSchedulerDeps {
  /** Remplace `cleanupInactiveGuests(db)` dans les tests unitaires. */
  cleanup?: () => Promise<number>;
  /** Cadence du battement ; par défaut `CLEANUP_INTERVAL_MS`. */
  intervalMs?: number;
  timers?: SchedulerTimers;
  logger?: SchedulerLogger;
}

export function startGuestCleanupScheduler(
  deps: GuestCleanupSchedulerDeps = {},
): GuestCleanupScheduler {
  const cleanup = deps.cleanup ?? (() => cleanupInactiveGuests(db));
  const intervalMs = deps.intervalMs ?? CLEANUP_INTERVAL_MS;
  const timers = deps.timers ?? defaultSchedulerTimers;
  const logger = deps.logger ?? console;

  let running = false;

  const beat = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      const removed = await cleanup();
      if (removed > 0) {
        logger.log(`[guest-discovery] ${removed} invité(s) inactif(s) nettoyé(s)`);
      }
    } catch (error) {
      logger.error('[guest-discovery] nettoyage des invités en échec', error);
    } finally {
      running = false;
    }
  };

  const timer = timers.schedule(() => {
    void beat();
  }, intervalMs);

  return {
    stop(): void {
      timer.clear();
    },
  };
}
