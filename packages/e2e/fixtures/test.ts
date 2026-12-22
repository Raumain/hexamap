import { existsSync } from 'node:fs';
import { test as base } from '@playwright/test';
import { storageStatePath } from './worker-pool';

/**
 * Fixture de test du banc E2E : chaque worker démarre avec la session du compte
 * principal qui lui est propre. `test.use({ storageState: ... })` reste
 * prioritaire dans un fichier ou un describe pour les contextes anonymes ou le
 * second compte du worker.
 */
export const test = base.extend({
  storageState: async ({ baseURL: _baseURL }, use, testInfo) => {
    const path = storageStatePath(testInfo.parallelIndex);
    if (!existsSync(path)) {
      throw new Error(
        `État de session E2E introuvable pour le worker ${testInfo.parallelIndex} ` +
          `(${path} attendu). Vérifiez que E2E_WORKERS correspond au nombre de workers ` +
          'effectifs (`--workers`), puis relancez la suite.',
      );
    }
    await use(path);
  },
});

export { expect } from '@playwright/test';
