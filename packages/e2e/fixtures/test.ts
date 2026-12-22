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
    await use(storageStatePath(testInfo.parallelIndex));
  },
});

export { expect } from '@playwright/test';
