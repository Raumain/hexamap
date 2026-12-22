import { describe, expect, it } from 'bun:test';
import type {
  SchedulerLogger,
  SchedulerTimerHandle,
  SchedulerTimers,
} from '@hexamap/api/lib/scheduler-timers';
import {
  CLEANUP_INTERVAL_MS,
  startGuestCleanupScheduler,
} from '@hexamap/api/services/guest-cleanup-scheduler';
import type { PushSweepResult } from '@hexamap/api/services/push';
import { startPushScheduler } from '@hexamap/api/services/push-scheduler';

// Planificateurs d'arrière-plan (nettoyage des invités, battement de La Sonnette).
//
// Le contrat vérifié est celui du processus vivant : cadence, absence de battement
// immédiat, verrou local contre les chevauchements, arrêt propre et tolérance aux
// erreurs. Minuteurs et journal sont injectés pour rester déterministe et sans
// base ni réseau.

interface ScheduledBeat {
  callback: () => void;
  intervalMs: number;
  cleared: boolean;
  tick(): void;
}

function fakeTimers(): { timers: SchedulerTimers; scheduled: ScheduledBeat[] } {
  const scheduled: ScheduledBeat[] = [];

  const timers: SchedulerTimers = {
    schedule(callback, intervalMs): SchedulerTimerHandle {
      const beat: ScheduledBeat = {
        callback,
        intervalMs,
        cleared: false,
        tick(): void {
          callback();
        },
      };
      scheduled.push(beat);
      return {
        clear(): void {
          beat.cleared = true;
        },
      };
    },
  };

  return { timers, scheduled };
}

interface FakeLogger extends SchedulerLogger {
  logs: unknown[][];
  errors: unknown[][];
}

function fakeLogger(): FakeLogger {
  const logs: unknown[][] = [];
  const errors: unknown[][] = [];
  return {
    logs,
    errors,
    log(...args: unknown[]): void {
      logs.push(args);
    },
    error(...args: unknown[]): void {
      errors.push(args);
    },
  };
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Laisse la chaîne de microtâches d'un battement se vider complètement. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i += 1) {
    await Promise.resolve();
  }
}

describe('startGuestCleanupScheduler', () => {
  it('ne bat pas immédiatement et planifie à CLEANUP_INTERVAL_MS puis à chaque tick', async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    let calls = 0;

    const handle = startGuestCleanupScheduler({
      cleanup: async () => {
        calls += 1;
        return 0;
      },
      timers,
      logger,
    });

    expect(calls).toBe(0);
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.intervalMs).toBe(CLEANUP_INTERVAL_MS);

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(1);

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(2);

    handle.stop();
  });

  it("planifie à l'intervalle fourni plutôt qu'à CLEANUP_INTERVAL_MS", () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();

    const handle = startGuestCleanupScheduler({
      cleanup: async () => 0,
      intervalMs: 45_000,
      timers,
      logger,
    });

    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.intervalMs).toBe(45_000);
    expect(scheduled[0]?.intervalMs).not.toBe(CLEANUP_INTERVAL_MS);

    handle.stop();
  });

  it('ignore un tick pendant un nettoyage en cours puis reprend au suivant', async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    const pending = deferred<number>();
    let calls = 0;

    startGuestCleanupScheduler({
      cleanup: () => {
        calls += 1;
        return pending.promise;
      },
      timers,
      logger,
    });

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(1);

    // Le nettoyage est encore en cours : ce tick doit être ignoré.
    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(1);

    pending.resolve(0);
    await flush();

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(2);
  });

  it('stop() annule le minuteur planifié', () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();

    const handle = startGuestCleanupScheduler({
      cleanup: async () => 0,
      timers,
      logger,
    });

    expect(scheduled[0]?.cleared).toBe(false);
    handle.stop();
    expect(scheduled[0]?.cleared).toBe(true);
  });

  it('journalise un échec via logger.error et réessaie au tick suivant', async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    const failure = new Error('base indisponible');
    let calls = 0;

    startGuestCleanupScheduler({
      cleanup: async () => {
        calls += 1;
        if (calls === 1) throw failure;
        return 0;
      },
      timers,
      logger,
    });

    scheduled[0]?.tick();
    await flush();
    expect(logger.errors).toHaveLength(1);
    expect(logger.errors[0]?.[1]).toBe(failure);
    expect(calls).toBe(1);

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(2);
    expect(logger.errors).toHaveLength(1);
  });

  it('journalise via logger.log seulement quand des invités sont retirés', async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    const removed = [0, 3];

    startGuestCleanupScheduler({
      cleanup: async () => removed.shift() ?? 0,
      timers,
      logger,
    });

    scheduled[0]?.tick();
    await flush();
    expect(logger.logs).toHaveLength(0);

    scheduled[0]?.tick();
    await flush();
    expect(logger.logs).toHaveLength(1);
    expect(String(logger.logs[0]?.[0])).toContain('3');
  });
});

describe('startPushScheduler', () => {
  function sweepResult(overrides: Partial<PushSweepResult> = {}): PushSweepResult {
    return { locked: true, scanned: 0, sent: 0, skipped: 0, purged: 0, ...overrides };
  }

  it('retourne null sans planifier quand la sonnette est éteinte', () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();

    const handle = startPushScheduler({
      enabled: () => false,
      intervalMs: 60_000,
      sweep: async () => sweepResult(),
      timers,
      logger,
    });

    expect(handle).toBeNull();
    expect(scheduled).toHaveLength(0);
  });

  it("ne bat pas immédiatement et planifie à l'intervalle fourni puis à chaque tick", async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    let calls = 0;

    const handle = startPushScheduler({
      enabled: () => true,
      intervalMs: 45_000,
      sweep: async () => {
        calls += 1;
        return sweepResult();
      },
      timers,
      logger,
    });

    expect(handle).not.toBeNull();
    expect(calls).toBe(0);
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.intervalMs).toBe(45_000);

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(1);

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(2);

    handle?.stop();
  });

  it("ne journalise que si le verrou est acquis et qu'il y a un envoi ou une purge", async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    const results: PushSweepResult[] = [
      sweepResult({ locked: true, sent: 0, purged: 0 }),
      sweepResult({ locked: false, scanned: 2, sent: 2 }),
      sweepResult({ locked: true, scanned: 1, sent: 1 }),
      sweepResult({ locked: true, scanned: 1, purged: 1 }),
    ];

    startPushScheduler({
      enabled: () => true,
      intervalMs: 60_000,
      sweep: async () => results.shift() ?? sweepResult(),
      timers,
      logger,
    });

    for (let i = 0; i < 4; i += 1) {
      scheduled[0]?.tick();
      await flush();
    }

    expect(logger.logs).toHaveLength(2);
    expect(logger.errors).toHaveLength(0);
  });

  it('ignore un battement pendant un sweep en cours puis reprend au suivant', async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    const pending = deferred<PushSweepResult>();
    let calls = 0;

    startPushScheduler({
      enabled: () => true,
      intervalMs: 60_000,
      sweep: () => {
        calls += 1;
        return pending.promise;
      },
      timers,
      logger,
    });

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(1);

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(1);

    pending.resolve(sweepResult());
    await flush();

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(2);
  });

  it('journalise un échec via logger.error et réessaie au tick suivant', async () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();
    const failure = new Error('base indisponible');
    let calls = 0;

    startPushScheduler({
      enabled: () => true,
      intervalMs: 60_000,
      sweep: async () => {
        calls += 1;
        if (calls === 1) throw failure;
        return sweepResult();
      },
      timers,
      logger,
    });

    scheduled[0]?.tick();
    await flush();
    expect(logger.errors).toHaveLength(1);
    expect(logger.errors[0]?.[1]).toBe(failure);

    scheduled[0]?.tick();
    await flush();
    expect(calls).toBe(2);
    expect(logger.errors).toHaveLength(1);
  });

  it('stop() annule le minuteur planifié', () => {
    const { timers, scheduled } = fakeTimers();
    const logger = fakeLogger();

    const handle = startPushScheduler({
      enabled: () => true,
      intervalMs: 60_000,
      sweep: async () => sweepResult(),
      timers,
      logger,
    });

    expect(scheduled[0]?.cleared).toBe(false);
    handle?.stop();
    expect(scheduled[0]?.cleared).toBe(true);
  });
});
