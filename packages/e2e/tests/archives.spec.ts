import { currentWeekLabel } from '../../shared/src/palmares';
import { acquireExclusiveLock, LOCK_TIMEOUT_MS } from '../fixtures/exclusive';
import { expect, test } from '../fixtures/test';

// L'archive est **publique** : aucune session, aucun cookie. La semaine réglée
// vient de `fixtures/palmares-fixture.ts`, qui ferme la semaine courante à chaque
// passage du service `seed` — une archive existe dès qu'une ligne de règlement
// existe, jamais parce que la semaine est finie.
const SETTLED_WEEK = currentWeekLabel();
const WEEK_LINK = /^Semaine \d+ de \d{4}$/;

// Les archives lisent le règlement partagé que les fichiers du Palmarès font
// évoluer : même verrou qu'eux pour sérialiser ces lectures entre workers.
let releasePalmaresLock: (() => void) | null = null;

test.beforeAll(async () => {
  test.setTimeout(LOCK_TIMEOUT_MS + 60_000);
  releasePalmaresLock = await acquireExclusiveLock('palmares');
});

test.afterAll(() => {
  releasePalmaresLock?.();
});

test('archives — une semaine réglée se lit sans session', async ({ page }) => {
  await page.goto('/archives/palmares');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Les archives du Palmarès');

  const archive = page.getByRole('link', { name: WEEK_LINK }).first();
  await expect(archive).toBeVisible();
  await archive.click();

  await expect(page).toHaveURL(new RegExp(`/archives/palmares/${SETTLED_WEEK}$`));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Le Palmarès');

  // Le règlement semé porte trois gagnants : l'archive les rend dans l'ordre.
  const winners = page.locator('[data-archive-winners] > li');
  await expect(winners).toHaveCount(3);
  await expect(page.locator('[data-archive-winners]')).toContainText('e2e-podium-or');

  // Le titre et la canonique sont posés par la table partagée, sans requête.
  await expect(page).toHaveTitle(/^Le Palmarès — semaine \d+ de \d{4}$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new RegExp(`/archives/palmares/${SETTLED_WEEK}$`),
  );

  await page.screenshot({ path: 'test-results/archives-palmares-1280.png', fullPage: true });
});

test('archives — une période non réglée n’a pas d’archive', async ({ page }) => {
  // Une semaine future n'a pas encore de ligne de règlement.
  await page.goto('/archives/palmares/2999-W01');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Le Palmarès');
  await expect(page.getByText('Cette semaine n’a pas été réglée.')).toBeVisible();
});
