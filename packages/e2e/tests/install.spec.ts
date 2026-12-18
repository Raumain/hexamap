import { expect, type Page, test } from '@playwright/test';

// P2 phase 1 — la bannière d'installation et la feuille iOS.
//
// Les projets `install` (Pixel 7) et `install-ios` (iPhone 13) portent ce
// fichier. L'événement `beforeinstallprompt` est simulé par `addInitScript`
// avec `prompt()` et `userChoice` résolus : le banc ne dépend ni d'une invite
// native réelle ni de l'horloge.

const DISMISS_KEY = 'hexamap.install-dismissed-until';
const INSTALLED_KEY = 'hexamap.install-installed';
const DAY_MS = 24 * 60 * 60 * 1000;

const BANNER_NAME = 'Installer Hexamap';

interface InstallPromptWindow extends Window {
  __installPromptCalls?: number;
}

/** Injecte un `beforeinstallprompt` simulé à chaque chargement du document. */
async function simulateInstallPrompt(
  page: Page,
  outcome: 'accepted' | 'dismissed' = 'accepted',
): Promise<void> {
  await page.addInitScript((choice: 'accepted' | 'dismissed') => {
    window.addEventListener('load', () => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      Object.assign(event, {
        platforms: ['web'],
        prompt: () => {
          const target = window as InstallPromptWindow;
          target.__installPromptCalls = (target.__installPromptCalls ?? 0) + 1;
          return Promise.resolve();
        },
        userChoice: Promise.resolve({ outcome: choice, platform: 'web' }),
      });
      window.dispatchEvent(event);
    });
  }, outcome);
}

async function readPromptCalls(page: Page): Promise<number> {
  return page.evaluate(() => (window as InstallPromptWindow).__installPromptCalls ?? 0);
}

function banner(page: Page) {
  return page.getByRole('region', { name: BANNER_NAME });
}

async function openTicket(page: Page): Promise<void> {
  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  const resume = page.getByRole('link', { name: 'Reprendre mon ticket' });
  if ((await resume.count()) > 0) {
    await resume.first().click();
  } else {
    await page.getByRole('button', { name: 'Obtenir un ticket' }).first().click();
  }

  await expect(page.getByRole('group', { name: 'Grille du ticket' })).toBeVisible();
}

/* ── 1. Bannière : setup et cibles tactiles ──────────────────────────────── */

test('install — la bannière apparaît avec deux actions de 44 px', async ({ page }) => {
  await simulateInstallPrompt(page);
  await page.goto('/releve');

  const region = banner(page);
  await expect(region).toBeVisible();

  const install = region.getByRole('button', { name: 'Installer', exact: true });
  const later = region.getByRole('button', { name: 'Plus tard', exact: true });
  await expect(install).toBeVisible();
  await expect(later).toBeVisible();

  for (const action of [install, later]) {
    const box = await action.boundingBox();
    expect(box, 'Chaque action doit avoir une boîte mesurable').not.toBeNull();
    if (box === null) continue;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }

  // La bannière ne masque pas l'action principale de la salle.
  const heading = page.getByRole('heading', { name: 'Le relevé topographique' });
  const headingBox = await heading.boundingBox();
  const bannerBox = await region.boundingBox();
  expect(headingBox).not.toBeNull();
  expect(bannerBox).not.toBeNull();
  if (headingBox && bannerBox) {
    const apart =
      headingBox.y + headingBox.height <= bannerBox.y ||
      bannerBox.y + bannerBox.height <= headingBox.y ||
      headingBox.x + headingBox.width <= bannerBox.x ||
      bannerBox.x + bannerBox.width <= headingBox.x;
    expect(apart, 'La bannière ne doit pas recouvrir le titre principal').toBe(true);
  }
});

/* ── 2. Happy path : accepter l’invite native ───────────────────────────── */

test('install — accepter l’invite native retire la bannière une seule fois', async ({ page }) => {
  await simulateInstallPrompt(page, 'accepted');
  await page.goto('/releve');

  const region = banner(page);
  await expect(region).toBeVisible();
  await region.getByRole('button', { name: 'Installer', exact: true }).click();

  await expect.poll(() => readPromptCalls(page)).toBe(1);
  await expect(region).toHaveCount(0);

  const stored = await page.evaluate(
    ({ dismissKey, installedKey }) => ({
      dismissed: window.localStorage.getItem(dismissKey),
      installed: window.localStorage.getItem(installedKey),
    }),
    { dismissKey: DISMISS_KEY, installedKey: INSTALLED_KEY },
  );
  expect(
    stored.installed === '1' || stored.dismissed !== null,
    'L’installation ou le report doit être mémorisé',
  ).toBe(true);
});

/* ── 3. Report de 14 jours et échéance ───────────────────────────────────── */

test('install — Plus tard masque 14 jours, puis l’échéance rend la bannière', async ({ page }) => {
  await simulateInstallPrompt(page);
  await page.goto('/releve');

  const region = banner(page);
  await expect(region).toBeVisible();
  await region.getByRole('button', { name: 'Plus tard', exact: true }).click();
  await expect(region).toHaveCount(0);

  const stored = await page.evaluate(
    (key) => Number(window.localStorage.getItem(key)),
    DISMISS_KEY,
  );
  expect(Number.isFinite(stored)).toBe(true);
  expect(stored).toBeGreaterThan(Date.now() + 13 * DAY_MS);
  expect(stored).toBeLessThanOrEqual(Date.now() + 14 * DAY_MS + 60_000);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();
  await expect(region).toHaveCount(0);

  // Simule l'échéance sans attendre : la date stockée passe dans le passé.
  await page.evaluate((key) => window.localStorage.setItem(key, '1'), DISMISS_KEY);
  await page.reload();
  await expect(region).toBeVisible();
});

/* ── 4. iOS : feuille d'instructions accessible ──────────────────────────── */

test('install — sur iOS, « Installer sur iPhone » ouvre la feuille @ios', async ({ page }) => {
  await page.goto('/releve');

  const region = banner(page);
  await expect(region).toBeVisible();
  // Pas d'invite native sur iOS : l'action principale est la marche à suivre.
  await expect(region.getByRole('button', { name: 'Installer', exact: true })).toHaveCount(0);

  const trigger = region.getByRole('button', { name: 'Installer sur iPhone' });
  await expect(trigger).toBeVisible();
  await trigger.click();

  const dialog = page.getByRole('dialog', { name: 'Installer sur iPhone' });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('heading', { level: 2, name: 'Installer sur iPhone' }),
  ).toBeVisible();
  await expect(dialog).toContainText('Partager');
  await expect(dialog).toContainText('écran d’accueil');

  // Le focus entre dans la feuille et y reste tant qu'elle est ouverte.
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null))
    .toBe(true);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(
    await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
  ).toBe(true);

  // Échap referme et rend le focus au déclencheur.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // La confirmation explicite ferme aussi la feuille.
  await trigger.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'J’ai compris' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

/* ── 5. Mode standalone : rien n'est proposé ─────────────────────────────── */

test('install — en mode standalone, ni bannière ni feuille', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      if (query === '(display-mode: standalone)') {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        } as MediaQueryList;
      }
      return original(query);
    };
  });
  await simulateInstallPrompt(page);
  await page.goto('/releve');

  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

/* ── 6. Le Canvas de grattage garde tous ses pointeurs ───────────────────── */

test('install — la bannière ne recouvre pas le Canvas sur /tickets/:id', async ({ page }) => {
  await simulateInstallPrompt(page);
  await openTicket(page);

  await expect(page).toHaveURL(/\/tickets\/[^/]+$/);
  const grid = page.getByRole('group', { name: 'Grille du ticket' });
  await expect(grid).toBeVisible();

  // Sur le parcours de grattage, aucune bannière n'est montée : aucun pointeur
  // ne peut être capturé par un contrôle d'installation.
  await expect(banner(page)).toHaveCount(0);

  const cell = page.getByRole('button', { name: /^Case \d+, non révélée$/ }).first();
  await expect(cell).toBeVisible();
  const hitIsCell = await cell.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return target !== null && (target === node || node.contains(target));
  });
  expect(hitIsCell, 'Le centre de la case doit rester atteignable sans overlay').toBe(true);
});
