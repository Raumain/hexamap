import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures/test';

const SHEET_CONTROL = 'Plus';
const SHEET_TITLE = 'Autres salles';
const ROOM_LABEL = 'Les Raretés';

async function assertNoHorizontalOverflow(page: Page, where: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `Débordement horizontal ${where}`).toBeLessThanOrEqual(0);
}

test.describe('rarete — page publique', () => {
  // La salle ne demande aucune session : le contexte est vidé de ses cookies.
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } });

  test('rarete — la page publique tient à 390 px sans débordement', async ({ page }) => {
    await page.goto('/rarete');
    await expect(page).toHaveURL(/\/rarete$/);
    await expect(page.getByRole('heading', { level: 1, name: ROOM_LABEL })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'à 390 px');
  });
});

test.describe('rarete — depuis la feuille des salles', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('rarete — la feuille « Autres salles » ouvre la salle', async ({ page }) => {
    await page.goto('/releve');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    const control = page.getByRole('button', { name: SHEET_CONTROL, exact: true });
    await expect(control).toBeVisible();
    await control.click();

    const sheet = page.getByRole('dialog', { name: SHEET_TITLE });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('link', { name: ROOM_LABEL }).click();

    await expect(page).toHaveURL(/\/rarete$/);
    await expect(page.getByRole('heading', { level: 1, name: ROOM_LABEL })).toBeVisible();
  });
});

test.describe('rarete — cadre large', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('rarete — la salle tient dans le cadre à 1280 px', async ({ page }) => {
    await page.goto('/rarete');
    await expect(page.getByRole('heading', { level: 1, name: ROOM_LABEL })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'à 1280 px');

    // Deux colonnes sur un cadre large : les deux premières planches sont côte à côte.
    const boxes = await page.getByRole('article').evaluateAll((articles) =>
      articles.slice(0, 2).map((article) => {
        const rect = article.getBoundingClientRect();
        return { top: Math.round(rect.top), left: Math.round(rect.left) };
      }),
    );
    expect(boxes).toHaveLength(2);
    const [first, second] = boxes;
    if (!first || !second) throw new Error('deux articles attendus');
    expect(first.top).toBe(second.top);
    expect(first.left).toBeLessThan(second.left);
  });
});
