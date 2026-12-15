import { randomUUID } from 'node:crypto';
import { type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';
import { RELEASE_NOTES_UI } from '../../../apps/web/src/content/release-notes';
import { CURRENT_RELEASE_ID, currentRelease } from '../../../apps/web/src/content/releases';
import { E2E_PASSWORD } from './fixtures/auth';

// Les notes de version in-app : déclencheur automatique, versionnage par clé,
// priorité du carnet de bienvenue, réouverture depuis « Mon compte » et
// accessibilité clavier / mobile.

const REGISTRATION_TIMEOUT = 30_000;
const RELEASE_TITLE = currentRelease().title;
const CURRENT_SEEN_KEY = `hexamap.release-notes-seen:${CURRENT_RELEASE_ID}`;
const PREVIOUS_SEEN_KEY = 'hexamap.release-notes-seen:2026-11-01-precedente';
const WELCOME_DIALOG = 'Votre carnet de bienvenue';

interface FreshPlayer {
  pseudo: string;
  email: string;
}

async function registerFreshPlayer(page: Page, player: FreshPlayer): Promise<void> {
  await page.goto('/register', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Inscription' }).waitFor();

  await page.getByLabel('Pseudo').fill(player.pseudo);
  await page.getByLabel(/^Adresse e-mail/).fill(player.email);
  await page.getByLabel(/^Mot de passe/).fill(E2E_PASSWORD);
  await page.getByLabel(/^Confirmation du mot de passe/).fill(E2E_PASSWORD);

  await page.getByRole('button', { name: "S'inscrire" }).click();

  await page
    .getByRole('heading', { name: `Bienvenue, ${player.pseudo}.` })
    .waitFor({ timeout: REGISTRATION_TIMEOUT });
}

async function freshPlayerContext(
  browser: import('@playwright/test').Browser,
  origin: string,
): Promise<{ context: BrowserContext; page: Page; player: FreshPlayer }> {
  const context = await browser.newContext({
    baseURL: origin,
    ignoreHTTPSErrors: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  });
  await context.clearCookies();
  const page = await context.newPage();
  const pseudo = `rel-${randomUUID().slice(0, 8)}`;
  return { context, page, player: { pseudo, email: `${pseudo}@hexamap.test` } };
}

function releaseDialog(page: Page): Locator {
  return page.getByRole('dialog', { name: RELEASE_TITLE });
}

async function markCurrentReleaseUnseen(page: Page): Promise<void> {
  await page.goto('/releve', { waitUntil: 'domcontentloaded' });
  await page.evaluate((key) => localStorage.removeItem(key), CURRENT_SEEN_KEY);
}

async function expectNoHorizontalOverflow(
  page: Page,
  width: number,
  dialog: Locator,
): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }

  const closeBox = await dialog.getByRole('button', { name: RELEASE_NOTES_UI.close }).boundingBox();
  expect(closeBox).not.toBeNull();
  if (closeBox) {
    expect(closeBox.height).toBeGreaterThanOrEqual(44);
    expect(closeBox.width).toBeGreaterThanOrEqual(44);
  }
}

test('un compte existant voit la note une seule fois', async ({ page }) => {
  await markCurrentReleaseUnseen(page);
  await page.reload({ waitUntil: 'domcontentloaded' });

  const dialog = releaseDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(RELEASE_NOTES_UI.eyebrow)).toBeVisible();

  await dialog.getByRole('button', { name: RELEASE_NOTES_UI.close }).click();
  await expect(dialog).toBeHidden();

  expect(await page.evaluate((key) => localStorage.getItem(key), CURRENT_SEEN_KEY)).toBe('1');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: /^Bienvenue, / })).toBeVisible();
  await expect(page.getByRole('dialog', { name: RELEASE_TITLE })).toHaveCount(0);
});

test('la clé d’une autre version ne masque pas la note courante', async ({ page }) => {
  await markCurrentReleaseUnseen(page);
  await page.evaluate((key) => localStorage.setItem(key, '1'), PREVIOUS_SEEN_KEY);
  await page.reload({ waitUntil: 'domcontentloaded' });

  const dialog = releaseDialog(page);
  await expect(dialog).toBeVisible();

  await dialog.getByRole('button', { name: RELEASE_NOTES_UI.close }).click();
  await expect(dialog).toBeHidden();

  expect(await page.evaluate((key) => localStorage.getItem(key), CURRENT_SEEN_KEY)).toBe('1');
  expect(await page.evaluate((key) => localStorage.getItem(key), PREVIOUS_SEEN_KEY)).toBe('1');
});

test('un compte neuf voit la bienvenue, pas la note, et marque la version vue', async ({
  page,
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? new URL(page.url()).origin;
  const { context, page: fresh, player } = await freshPlayerContext(browser, origin);
  const welcome = fresh.getByRole('dialog', { name: WELCOME_DIALOG });

  try {
    await registerFreshPlayer(fresh, player);

    await expect(welcome).toBeVisible();
    await expect(fresh.getByRole('dialog', { name: RELEASE_TITLE })).toHaveCount(0);
    await expect
      .poll(() => fresh.evaluate((key) => localStorage.getItem(key), CURRENT_SEEN_KEY))
      .toBe('1');
  } finally {
    await context.close();
  }
});

test('la section Nouveautés rouvre la note depuis Mon compte', async ({ page }) => {
  await markCurrentReleaseUnseen(page);
  await page.evaluate((key) => localStorage.setItem(key, '1'), CURRENT_SEEN_KEY);

  await page.goto('/compte', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible();

  const trigger = page.getByRole('button', { name: RELEASE_NOTES_UI.account.open });
  await trigger.click();

  const dialog = releaseDialog(page);
  await expect(dialog).toBeVisible();

  await dialog.getByRole('button', { name: RELEASE_NOTES_UI.close }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('clavier et 390/320 px : focus initial, Échap et aucun débordement', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await markCurrentReleaseUnseen(page);
  await page.reload({ waitUntil: 'domcontentloaded' });

  const dialog = releaseDialog(page);
  await expect(dialog).toBeVisible();
  const closeButton = dialog.getByRole('button', { name: RELEASE_NOTES_UI.close });
  await expect(closeButton).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await page.evaluate((key) => localStorage.getItem(key), CURRENT_SEEN_KEY)).toBe('1');

  await page.goto('/compte', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible();
  const trigger = page.getByRole('button', { name: RELEASE_NOTES_UI.account.open });

  await trigger.click();
  await expect(dialog).toBeVisible();
  await expectNoHorizontalOverflow(page, 390, dialog);
  await dialog.getByRole('button', { name: RELEASE_NOTES_UI.close }).click();
  await expect(dialog).toBeHidden();

  await page.setViewportSize({ width: 320, height: 640 });
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expectNoHorizontalOverflow(page, 320, dialog);
});
