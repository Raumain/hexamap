import { randomUUID } from 'node:crypto';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD } from './fixtures/auth';

// Le carnet de bienvenue et le ticket d'essai public (phase P0.3).
//
// Le ticket d'essai vit sur la vitrine anonyme : il ne doit émettre aucune
// requête de jeu. La seule requête `/api/` tolérée sur `/` est le contrôle de
// session Better Auth (`/api/auth/get-session`), qui préexiste à la vitrine ;
// la démonstration elle-même n'appelle rien.

const REGISTRATION_TIMEOUT = 30_000;
const WELCOME_DIALOG = 'Votre carnet de bienvenue';
const DISMISSED_KEY = 'hexamap.welcome.dismissed';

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
  // `browser.newContext()` hérite du `storageState` de la configuration : sans
  // ce vidage, le contexte joue le compte principal et la modale n'apparaît pas.
  await context.clearCookies();
  const page = await context.newPage();
  const pseudo = `wel-${randomUUID().slice(0, 8)}`;
  return { context, page, player: { pseudo, email: `${pseudo}@hexamap.test` } };
}

async function waitForWelcomeState(page: Page): Promise<void> {
  const response = page.waitForResponse(
    (candidate) => new URL(candidate.url()).pathname === '/api/v1/welcome',
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await response;
}

test.describe('le ticket d’essai public — sans session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('la démonstration révèle les cartes sans aucun appel réseau', async ({ page }) => {
    const apiCalls: string[] = [];
    await page.route('**/api/**', async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      apiCalls.push(pathname);
      await route.continue();
    });

    await page.goto('/');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Essayez un ticket sans compte' }),
    ).toBeVisible();

    const revealButtons = page.getByRole('button', { name: /^Révéler la case \d+$/ });
    await expect(revealButtons).toHaveCount(4);

    // Chaque case est un bouton clavier ; quatre révélations suffisent.
    for (let step = 0; step < 4; step += 1) {
      const button = revealButtons.first();
      await expect(button).toBeVisible();
      await expect(button).toBeEnabled();
      await button.focus();
      await page.keyboard.press('Enter');
    }

    await expect(revealButtons).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Case \d+, révélée$/ })).toHaveCount(4);

    const revealedCards = page.getByRole('region', { name: 'Les cartes de la démonstration' });
    await expect(revealedCards.getByText('Bretagne').first()).toBeVisible();
    await expect(revealedCards.getByText('Finistère').first()).toBeVisible();
    await expect(revealedCards.getByText('Lyon').first()).toBeVisible();
    await expect(page.getByText('Station-service', { exact: true })).toBeVisible();
    await expect(page.getByText('3 cartes révélées sur 3')).toBeVisible();
    await expect(page.getByText(/Les 3 cartes et la station sont révélées/)).toBeVisible();

    const gameCalls = apiCalls.filter((path) => !path.startsWith('/api/auth/get-session'));
    expect(gameCalls, 'La démonstration anonyme ne doit appeler aucune route de jeu.').toEqual([]);

    const cta = page.getByRole('link', { name: 'Essayer gratuitement' });
    await expect(cta).toHaveAttribute('href', '/decouverte');
    await cta.click();
    await expect(page).toHaveURL(/\/decouverte$/);
    await expect(page.getByRole('heading', { name: 'Découverte sans compte' })).toBeVisible();
  });
});

test('le carnet de bienvenue crédite la bourse et les charges une seule fois', async ({
  page,
  browser,
  baseURL,
}) => {
  const origin = baseURL ?? new URL(page.url()).origin;
  const { context, page: fresh, player } = await freshPlayerContext(browser, origin);
  const dialog = fresh.getByRole('dialog', { name: WELCOME_DIALOG });

  try {
    await registerFreshPlayer(fresh, player);

    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('100 écus et 2 charges bonus vous attendent.')).toBeVisible();
    await expect(dialog.getByText('2 tickets offerts en plus des charges de départ')).toBeVisible();

    const claim = dialog.getByRole('button', { name: 'Récupérer' });
    await expect(claim).toBeFocused();
    await claim.click();

    await expect(dialog.getByText('Carnet réclamé')).toBeVisible();
    await expect(
      dialog.getByText('100 écus et 2 charges bonus ont été ajoutés à votre compte.'),
    ).toBeVisible();

    await dialog.getByRole('button', { name: 'Fermer' }).click();
    await expect(dialog).toBeHidden();

    await expect(fresh.getByText('100 écus', { exact: true }).first()).toBeVisible();
    await expect(fresh.getByText('2 charges bonus', { exact: true })).toBeVisible();

    await waitForWelcomeState(fresh);
    await expect(fresh.getByRole('heading', { name: /^Bienvenue, / })).toBeVisible();
    await expect(fresh.getByRole('dialog', { name: WELCOME_DIALOG })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('« Plus tard » ferme le carnet pour la session', async ({ page, browser, baseURL }) => {
  const origin = baseURL ?? new URL(page.url()).origin;
  const { context, page: fresh, player } = await freshPlayerContext(browser, origin);
  const dialog = fresh.getByRole('dialog', { name: WELCOME_DIALOG });

  try {
    await registerFreshPlayer(fresh, player);
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Plus tard' }).click();
    await expect(dialog).toBeHidden();
    expect(await fresh.evaluate((key) => sessionStorage.getItem(key), DISMISSED_KEY)).toBe('1');

    await waitForWelcomeState(fresh);
    await expect(fresh.getByRole('dialog', { name: WELCOME_DIALOG })).toHaveCount(0);
  } finally {
    await context.close();
  }
});
