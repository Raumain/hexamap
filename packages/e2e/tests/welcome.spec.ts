import { randomUUID } from 'node:crypto';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { E2E_PASSWORD } from './fixtures/auth';

// Le carnet de bienvenue et l'entrée vers la découverte publique (P0.3 / P0.5).
//
// La vitrine anonyme ne porte plus l'ancienne démonstration locale : elle renvoie
// vers `/decouverte` et n'émet aucune requête de jeu. La seule requête `/api/`
// tolérée sur `/` est le contrôle de session Better Auth
// (`/api/auth/get-session`), qui préexiste à la vitrine.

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

test.describe('l’entrée vers la découverte — sans session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('la page d’accueil ne montre plus l’ancienne démo et renvoie vers /decouverte', async ({
    page,
  }) => {
    const apiCalls: string[] = [];
    await page.route('**/api/**', async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      apiCalls.push(pathname);
      await route.continue();
    });

    await page.goto('/');

    await expect(
      page.getByRole('heading', { level: 2, name: 'Découverte sans compte' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Essayez un ticket sans compte' }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Révéler la case \d+$/ })).toHaveCount(0);

    const gameCalls = apiCalls.filter((path) => !path.startsWith('/api/auth/get-session'));
    expect(gameCalls, 'La vitrine anonyme ne doit appeler aucune route de jeu.').toEqual([]);

    const openCabinet = page.getByRole('link', { name: 'Ouvrir le cabinet' }).first();
    await expect(openCabinet).toHaveAttribute('href', '/decouverte');
    await openCabinet.click();
    await expect(page).toHaveURL(/\/decouverte$/);
    await expect(page.getByRole('heading', { name: 'Découverte sans compte' })).toBeVisible();
    // La session anonyme et le premier ticket s'ouvrent sans second clic.
    await expect(page.getByRole('group', { name: 'Grille du ticket' })).toBeVisible({
      timeout: REGISTRATION_TIMEOUT,
    });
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
