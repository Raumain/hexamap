/**
 * Dépendances minimales des planificateurs pour les rendre testables sans horloge
 * ni processus réel : minuteurs et journal remplaçables en test unitaire.
 */
export interface SchedulerLogger {
  log(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface SchedulerTimerHandle {
  /** Annule le battement récurrent planifié. */
  clear(): void;
}

export interface SchedulerTimers {
  /** Planifie le battement récurrent et retourne de quoi l'annuler. */
  schedule(callback: () => void, intervalMs: number): SchedulerTimerHandle;
}

/** Minuteurs de production : `setInterval`/`clearInterval`. */
export const defaultSchedulerTimers: SchedulerTimers = {
  schedule(callback, intervalMs) {
    const timer = setInterval(callback, intervalMs);
    return {
      clear(): void {
        clearInterval(timer);
      },
    };
  },
};
