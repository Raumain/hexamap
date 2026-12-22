/**
 * Repères du banc E2E parallélisé par fichiers.
 *
 * Playwright répartit les fichiers entre plusieurs workers, mais tous partagent
 * la même base PostgreSQL. Chaque worker possède donc ses propres comptes
 * (principal et secondaire) et ses propres fichiers d'authentification sous
 * `.auth/workers/<index>/`. Ce module ne dépend pas de Playwright : il est
 * importé aussi bien par `playwright.config.ts`, `global-setup.ts` que par les
 * fixtures et les specs.
 */

import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Racine du paquet `packages/e2e`. */
export const e2ePackageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Répertoire ignoré par Git : il contient des cookies de session valides. */
export const authDirectory = path.join(e2ePackageRoot, '.auth');

/** Verrous inter-workers des fixtures globales partagées. */
export const authLocksDirectory = path.join(authDirectory, 'locks');

const DEFAULT_WORKERS = 2;

/**
 * Nombre de workers Playwright. `E2E_WORKERS` permet de l'ajuster ; une valeur
 * absente ou invalide retombe sur deux workers.
 */
export function resolveWorkerCount(): number {
  const raw = process.env.E2E_WORKERS;
  if (raw === undefined || !/^\d+$/.test(raw.trim())) return DEFAULT_WORKERS;

  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_WORKERS;
}

/**
 * Index du worker courant. Playwright pose `TEST_PARALLEL_INDEX` dans chaque
 * worker avant de charger les specs ; hors worker (import direct, par exemple),
 * l'index retombe sur zéro.
 */
export function currentWorkerIndex(): number {
  const raw = process.env.TEST_PARALLEL_INDEX;
  if (raw === undefined || !/^\d+$/.test(raw.trim())) return 0;

  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

/** Répertoire d'authentification d'un worker. */
export function workerAuthDirectory(index = currentWorkerIndex()): string {
  return path.join(authDirectory, 'workers', String(index));
}

/** État de session du compte principal du worker. */
export function storageStatePath(index = currentWorkerIndex()): string {
  return path.join(workerAuthDirectory(index), 'state.json');
}

/** Métadonnées du compte principal du worker. */
export function accountPath(index = currentWorkerIndex()): string {
  return path.join(workerAuthDirectory(index), 'account.json');
}

/** État de session du second compte du worker. */
export function secondStorageStatePath(index = currentWorkerIndex()): string {
  return path.join(workerAuthDirectory(index), 'second.json');
}

/** Métadonnées du second compte du worker. */
export function secondAccountPath(index = currentWorkerIndex()): string {
  return path.join(workerAuthDirectory(index), 'second-account.json');
}

/** Efface les verrous laissés par une exécution interrompue. */
export function resetAuthLocks(): void {
  rmSync(authLocksDirectory, { recursive: true, force: true });
}
