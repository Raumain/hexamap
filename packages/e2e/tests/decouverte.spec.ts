import { randomUUID } from 'node:crypto';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { createDb } from '../../db/src/index';
import { readSecondAccountFixture } from '../fixtures/second-account';
import { E2E_PASSWORD } from './fixtures/auth';

// P0.5 — découverte sans compte avec récupération des cartes.

const TIMEOUT = 30_000;
const CLAIM_PATH = '/api/v1/guest/claim';

// Bruit du banc, jamais une erreur applicative : le certificat de l'AC interne
// n'est pas cru par le fetch du service worker, et `/releve` journalise encore le
// 404 attendu de `/tickets/current` après inscription ; les autres statuts sont
// contrôlés par URL ci-dessous.
const EXPECTED_CONSOLE_NOISE = new Set([
  'An SSL certificate error occurred when fetching the script.',
  'Failed to load resource: the server responded with a status of 404 ()',
]);

interface FreshPlayer {
  pseudo: string;
  email: string;
}

function freshPlayer(pseudoPrefix: string): FreshPlayer {
  const pseudo = `${pseudoPrefix}-${randomUUID().slice(0, 8)}`;
  return { pseudo, email: `${pseudo}@hexamap.test` };
}

async function freshContext(
  browser: import('@playwright/test').Browser,
  origin: string,
  viewport?: { width: number; height: number },
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    baseURL: origin,
    ignoreHTTPSErrors: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    ...(viewport ? { viewport } : {}),
  });
  await context.clearCookies();
  const page = await context.newPage();
  return { context, page };
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !EXPECTED_CONSOLE_NOISE.has(message.text())) {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    const status = response.status();
    if (status < 400) return;
    const pathname = new URL(response.url()).pathname;
    if (status === 404 && pathname === '/api/v1/tickets/current') return;
    errors.push(`HTTP ${status} ${pathname}`);
  });
  return errors;
}

function watchClaimRequests(page: Page): string[] {
  const calls: string[] = [];
  page.on('request', (candidate) => {
    const pathname = new URL(candidate.url()).pathname;
    if (pathname === CLAIM_PATH) calls.push(pathname);
  });
  return calls;
}

async function sessionCookies(page: Page) {
  const cookies = await page.context().cookies();
  return cookies.filter((cookie) => cookie.name.includes('session_token'));
}

async function startGuest(page: Page): Promise<void> {
  await page.goto('/decouverte', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Découverte sans compte' })).toBeVisible();
  const grid = page.getByRole('group', { name: 'Grille du ticket' });
  // Aucune session anonyme n'est ouverte au rendu : le visiteur doit cliquer.
  await expect(grid).toHaveCount(0);
  expect(await sessionCookies(page)).toEqual([]);
  await page.getByRole('button', { name: 'Essayer gratuitement' }).click();
  await expect(grid).toBeVisible({ timeout: TIMEOUT });
}

async function createNextGuestTicket(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Ouvrir un autre ticket' }).click();
  await expect(page.getByRole('heading', { name: 'Ce ticket d’essai est soldé.' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Grille du ticket' })).toBeVisible({
    timeout: TIMEOUT,
  });
}

async function scratchUntilExhausted(page: Page): Promise<void> {
  const scratchable = page.getByRole('button', { name: /^Case \d+, non révélée$/ });

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const before = await scratchable.count();
    if (before === 0) break;

    const cell = scratchable.first();
    await cell.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => scratchable.count(), { timeout: 15_000 }).toBeLessThan(before);
  }

  await expect(page.getByRole('heading', { name: 'Ce ticket d’essai est soldé.' })).toBeVisible({
    timeout: TIMEOUT,
  });
}

async function cardsToRecover(page: Page): Promise<number> {
  const status = page.getByRole('status').filter({ hasText: /cartes? à récupérer/ });
  await expect(status).toBeVisible();
  const text = ((await status.textContent()) ?? '').trim();
  const match = /^(\d+)\s+cartes?\s+à\s+récupérer$/i.exec(text);
  if (!match?.[1]) throw new Error(`Compteur de cartes illisible : « ${text} ».`);
  return Number.parseInt(match[1], 10);
}

async function fillRegistration(page: Page, player: FreshPlayer): Promise<void> {
  await page.getByRole('heading', { name: 'Inscription' }).waitFor();
  await page.getByLabel('Pseudo').fill(player.pseudo);
  await page.getByLabel(/^Adresse e-mail/).fill(player.email);
  await page.getByLabel(/^Mot de passe/).fill(E2E_PASSWORD);
  await page.getByLabel(/^Confirmation du mot de passe/).fill(E2E_PASSWORD);
}

async function cardsTotal(page: Page): Promise<number> {
  const response = await page.request.get('/api/v1/cards?limit=1');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { total: number };
  return body.total;
}

/**
 * Le second compte du banc sert de compte existant : on lui rend son état
 * d'origine (une seule carte, aucune réclamation) avant et après le cas pour
 * que le scénario reste rejouable sans créer un compte de plus par tentative.
 */
async function resetSecondAccountClaims(): Promise<void> {
  const fixture = readSecondAccountFixture();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL manquant pour le nettoyage du second compte.');
  const db = createDb(databaseUrl);
  try {
    await db
      .deleteFrom('guest_discovery_claims')
      .where('target_user_id', '=', fixture.userId)
      .execute();
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', fixture.userId)
      .where('id', '<>', fixture.cardId)
      .execute();
  } finally {
    await db.destroy();
  }
}

test.describe('la découverte sans compte', () => {
  test('deux tickets, inscription et récupération complète des cartes', async ({
    page,
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? new URL(page.url()).origin;
    const { context, page: fresh } = await freshContext(browser, origin);
    const errors = watchErrors(fresh);
    const claimRequests = watchClaimRequests(fresh);
    const player = freshPlayer('dec');

    try {
      await startGuest(fresh);
      // Un invité peut revenir sur la vitrine et reprendre la découverte.
      await fresh.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(fresh).toHaveURL(/\/$/);
      await expect(
        fresh.getByRole('heading', { name: 'La France se collectionne, case par case.' }),
      ).toBeVisible();
      const resume = fresh.getByRole('link', { name: 'Continuer la découverte' });
      await expect(resume).toHaveAttribute('href', '/decouverte');
      await resume.click();
      await expect(fresh).toHaveURL(/\/decouverte$/);
      await expect(fresh.getByRole('group', { name: 'Grille du ticket' })).toBeVisible({
        timeout: TIMEOUT,
      });
      await scratchUntilExhausted(fresh);

      await createNextGuestTicket(fresh);
      await scratchUntilExhausted(fresh);

      await expect(fresh.getByRole('button', { name: 'Ouvrir un autre ticket' })).toHaveCount(0);
      const expectedCards = await cardsToRecover(fresh);
      expect(expectedCards).toBeGreaterThanOrEqual(2);
      await expect(fresh.getByRole('heading', { name: 'Vos cartes obtenues' })).toBeVisible();
      const cardsRegion = fresh.locator('section[aria-labelledby="cartes-obtenues-title"]');
      await expect(cardsRegion.locator('li')).toHaveCount(expectedCards);

      const cta = fresh
        .getByRole('link', { name: 'Créer mon compte pour garder mes cartes' })
        .first();
      await expect(cta).toHaveAttribute('href', '/register');
      await cta.click();
      await expect(fresh).toHaveURL(/\/register$/);

      await fillRegistration(fresh, player);
      await fresh.getByRole('button', { name: "S'inscrire" }).click();
      await expect(fresh.getByText(new RegExp(`^${expectedCards} cartes récupérées$`))).toBeVisible(
        { timeout: TIMEOUT },
      );

      await fresh
        .getByRole('heading', { name: `Bienvenue, ${player.pseudo}.` })
        .waitFor({ timeout: TIMEOUT });
      await expect(fresh).toHaveURL(/\/releve$/);

      const welcomeDialog = fresh.getByRole('dialog', { name: 'Votre carnet de bienvenue' });
      await expect(welcomeDialog).toBeVisible({ timeout: TIMEOUT });
      await welcomeDialog.getByRole('button', { name: 'Plus tard' }).click();
      await expect(welcomeDialog).toBeHidden();

      expect(claimRequests).toHaveLength(1);
      expect(await cardsTotal(fresh)).toBe(expectedCards);

      const sessionResponse = await fresh.request.get('/api/auth/get-session');
      const session = (await sessionResponse.json()) as {
        user: { isAnonymous?: boolean };
      };
      expect(session.user.isAnonymous).toBe(false);

      await fresh.goto('/collection', { waitUntil: 'domcontentloaded' });
      await expect(
        fresh.getByRole('table', { name: 'Liste des cartes de votre collection' }),
      ).toBeVisible({ timeout: TIMEOUT });
      await expect(fresh.getByText(`${expectedCards} cartes au total`)).toBeVisible({
        timeout: TIMEOUT,
      });

      await fresh.goto('/decouverte', { waitUntil: 'domcontentloaded' });
      await expect(fresh.getByRole('heading', { name: 'Votre cabinet vous attend' })).toBeVisible();

      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test('un compte existant qui se connecte récupère les cartes invitées', async ({
    page,
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? new URL(page.url()).origin;
    const fixture = readSecondAccountFixture();
    await resetSecondAccountClaims();
    const { context, page: fresh } = await freshContext(browser, origin);
    const errors = watchErrors(fresh);
    const claimRequests = watchClaimRequests(fresh);

    try {
      await startGuest(fresh);
      await scratchUntilExhausted(fresh);
      const expectedCards = await cardsToRecover(fresh);
      expect(expectedCards).toBeGreaterThan(0);

      await fresh.goto('/login', { waitUntil: 'domcontentloaded' });
      await expect(fresh.getByRole('heading', { name: 'Connexion' })).toBeVisible();
      await fresh.getByLabel(/^Adresse e-mail/).fill(fixture.email);
      await fresh.getByLabel(/^Mot de passe/).fill(fixture.password);
      await fresh.getByRole('button', { name: 'Se connecter' }).click();

      await expect(fresh.getByText(new RegExp(`^${expectedCards} cartes récupérées$`))).toBeVisible(
        { timeout: TIMEOUT },
      );
      await fresh
        .getByRole('heading', { name: `Bienvenue, ${fixture.pseudo}.` })
        .waitFor({ timeout: TIMEOUT });
      await expect(fresh).toHaveURL(/\/releve$/);

      expect(claimRequests).toHaveLength(1);
      expect(await cardsTotal(fresh)).toBe(1 + expectedCards);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
      await resetSecondAccountClaims();
    }
  });

  test('mobile 390 px et clavier, sans erreur console', async ({ page, browser, baseURL }) => {
    const origin = baseURL ?? new URL(page.url()).origin;
    const { context, page: fresh } = await freshContext(browser, origin, {
      width: 390,
      height: 844,
    });
    const errors = watchErrors(fresh);
    const claimRequests = watchClaimRequests(fresh);

    try {
      await fresh.goto('/decouverte', { waitUntil: 'domcontentloaded' });
      await expect(fresh.getByRole('heading', { name: 'Découverte sans compte' })).toBeVisible();
      const grid = fresh.getByRole('group', { name: 'Grille du ticket' });
      await expect(grid).toHaveCount(0);
      expect(await sessionCookies(fresh)).toEqual([]);

      const legalNav = fresh.getByRole('navigation', { name: 'Informations légales' });
      await expect(legalNav).toBeVisible();
      await expect(legalNav.getByRole('link', { name: 'Mentions légales' })).toHaveAttribute(
        'href',
        '/mentions-legales',
      );
      await expect(legalNav.getByRole('link', { name: 'Confidentialité' })).toHaveAttribute(
        'href',
        '/confidentialite',
      );

      await fresh.getByRole('button', { name: 'Essayer gratuitement' }).click();
      await expect(grid).toBeVisible({ timeout: TIMEOUT });

      const gridBeforeHighlights = await fresh.evaluate(() => {
        const board = document.querySelector('fieldset[aria-label="Grille du ticket"]');
        const highlight = Array.from(document.querySelectorAll('main li')).find((node) =>
          node.textContent?.includes('Deux tickets offerts'),
        );
        if (!board || !highlight) return false;
        return (board.compareDocumentPosition(highlight) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      });
      expect(gridBeforeHighlights).toBe(true);

      const fits = await fresh.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(fits).toBe(true);

      // Le premier ticket invité ne pré-révèle aucune case : on gratte jusqu'à
      // ce qu'au moins une carte soit obtenue (une case peut être un panneau).
      const scratchable = fresh.getByRole('button', { name: /^Case \d+, non révélée$/ });
      const cardsList = fresh.locator('section[aria-labelledby="cartes-obtenues-title"] li');
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const before = await scratchable.count();
        if (before === 0) break;
        const firstCell = scratchable.first();
        await firstCell.focus();
        await fresh.keyboard.press('Enter');
        await expect.poll(() => scratchable.count(), { timeout: 15_000 }).toBeLessThan(before);
        if ((await cardsList.count()) > 0) break;
      }
      await expect.poll(() => cardsList.count(), { timeout: 15_000 }).toBeGreaterThan(0);

      const expectedCards = await cardsToRecover(fresh);
      expect(expectedCards).toBeGreaterThan(0);
      await expect(
        fresh.locator('section[aria-labelledby="cartes-obtenues-title"] li'),
      ).toHaveCount(expectedCards);

      const cta = fresh
        .getByRole('link', { name: 'Créer mon compte pour garder mes cartes' })
        .first();
      await expect(cta).toBeVisible();
      await expect(cta).toHaveAttribute('href', '/register');

      const stillFits = await fresh.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(stillFits).toBe(true);
      expect(claimRequests).toHaveLength(0);
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
