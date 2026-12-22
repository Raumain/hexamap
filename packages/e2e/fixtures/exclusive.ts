/**
 * Verrou exclusif entre workers Playwright pour les fixtures qui touchent des
 * lignes globales partagées (podiums, archives, annonces du vendeur fixe).
 *
 * Le verrou est un répertoire créé atomiquement par `mkdirSync` : un `EEXIST`
 * signifie qu'un autre worker le tient. L'attente se fait par polling court,
 * avec une échéance explicite pour ne jamais bloquer la suite indéfiniment. Un
 * run interrompu laisse son verrou derrière lui ; `global-setup.ts` nettoie
 * `.auth/locks` au démarrage.
 */

import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { authLocksDirectory } from './worker-pool';

const POLL_INTERVAL_MS = 250;

/**
 * Échéance d'attente d'un verrou. Les hooks `beforeAll` Playwright héritent par
 * défaut du timeout du projet (60 s) : tout hook qui attend un verrou doit
 * relever son propre timeout via `test.setTimeout(LOCK_TIMEOUT_MS + 60_000)`
 * avant d'appeler `acquireExclusiveLock`.
 */
export const LOCK_TIMEOUT_MS = 5 * 60 * 1000;

/** Attend le verrou `name`, puis rend la fonction qui le libère. */
export async function acquireExclusiveLock(name: string): Promise<() => void> {
  mkdirSync(authLocksDirectory, { recursive: true });
  const lockDirectory = path.join(authLocksDirectory, `${name}.lock`);
  const deadline = Date.now() + LOCK_TIMEOUT_MS;

  for (;;) {
    try {
      mkdirSync(lockDirectory);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        rmSync(lockDirectory, { recursive: true, force: true });
      };
    } catch (error: unknown) {
      if (!isAlreadyExists(error)) throw error;

      if (Date.now() >= deadline) {
        throw new Error(
          `Verrou E2E « ${name} » toujours tenu après ${LOCK_TIMEOUT_MS / 1000} s ` +
            `(${lockDirectory}). Supprimez-le si aucun worker ne tourne plus.`,
        );
      }

      await sleep(POLL_INTERVAL_MS);
    }
  }
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === 'object' && error !== null && Reflect.get(error, 'code') === 'EEXIST';
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
