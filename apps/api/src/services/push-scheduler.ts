import { db } from '../db';
import { env } from '../env';
import {
  defaultSchedulerTimers,
  type SchedulerLogger,
  type SchedulerTimers,
} from '../lib/scheduler-timers';
import { pushEnabled } from '../lib/vapid';
import { type PushSweepResult, runPushSweep } from './push';
import { webPushSender } from './push-sender';

export interface PushScheduler {
  stop(): void;
}

export interface PushSchedulerDeps {
  /** Remplace `pushEnabled` dans les tests unitaires. */
  enabled?: () => boolean;
  /** Cadence du battement ; par défaut `env.PUSH_SWEEP_INTERVAL_MS`. */
  intervalMs?: number;
  /** Remplace `runPushSweep({ db, sender: webPushSender })` dans les tests unitaires. */
  sweep?: () => Promise<PushSweepResult>;
  timers?: SchedulerTimers;
  logger?: SchedulerLogger;
}

/**
 * Le battement de La Sonnette.
 *
 * - **60 s**, réglable par `PUSH_SWEEP_INTERVAL_MS` ;
 * - **un seul détenteur** : `pg_try_advisory_lock` dans `runPushSweep` exclut les
 *   autres processus, un drapeau local exclut les chevauchements du processus
 *   courant ;
 * - **aucun démarrage sans clés VAPID** : la fonctionnalité est éteinte proprement,
 *   pas en erreur au boot.
 *
 * Le battement n'est jamais démarré par `app.ts` : les spécifications importent
 * l'application et n'ont pas à faire tourner une horloge. Seul `index.ts`, qui
 * connaît le cycle de vie du processus, l'appelle.
 */
export function startPushScheduler(deps: PushSchedulerDeps = {}): PushScheduler | null {
  const enabled = deps.enabled ?? pushEnabled;
  if (!enabled()) return null;

  const intervalMs = deps.intervalMs ?? env.PUSH_SWEEP_INTERVAL_MS;
  const sweep = deps.sweep ?? (() => runPushSweep({ db, sender: webPushSender }));
  const timers = deps.timers ?? defaultSchedulerTimers;
  const logger = deps.logger ?? console;

  let running = false;

  const beat = async (): Promise<void> => {
    if (running) return;
    running = true;

    try {
      const result = await sweep();

      if (result.locked && (result.sent > 0 || result.purged > 0)) {
        logger.log(
          `[push] battement : ${result.scanned} lue(s), ${result.sent} envoyée(s), ${result.purged} purgée(s)`,
        );
      }
    } catch (error) {
      // Un battement en échec ne tue pas le processus et n'arrête pas la boucle :
      // la base est peut-être momentanément indisponible, le suivant réessaiera.
      logger.error('[push] battement en échec', error);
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
