import { randomUUID } from 'node:crypto';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { QUETES_ROOM } from '../../../apps/web/src/content/quetes';
import { E2E_PASSWORD } from './fixtures/auth';

// Les Quêtes quotidiennes de bout en bout : la salle s'atteint depuis le rail et
// la feuille mobile, affiche les cinq quêtes disponibles, la série et le bonus ;
// une quête complétée préparée par l'API du banc se réclame sans recharger la
// page ; sans session la salle renvoie au Seuil.

const REGISTRATION_TIMEOUT = 30_000;

interface FreshPlayer {
  pseudo: string;
  email: string;
}

test('quêtes — la salle affiche les cinq quêtes, la série et le bonus', async ({ page }) => {
  // Le compte semé par `global-setup` possède le combo E2E (`E2E-R1`…), donc une
  // carte REGION : c'est la condition d'affichage de SAVE_ONE_TABLEAU, qui porte
  // la salle à cinq quêtes. On vérifie explicitement ce préalable avant de
  // compter les titres plutôt que de dépendre d'un tirage de ticket.
  const regionsRes = await page.request.get('/api/v1/cards?category=REGION');
  expect(regionsRes.ok()).toBe(true);
  const regions = (await regionsRes.json()) as { total: number };
  expect(regions.total).toBeGreaterThan(0);

  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  const rail = page.locator('aside').first();
  await expect(rail).toBeVisible();
  await rail.getByRole('link', { name: QUETES_ROOM.title }).click();
  await page.waitForURL(/\/quetes$/);

  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1, name: QUETES_ROOM.title })).toBeVisible();
  await expect(main.getByRole('heading', { level: 3 })).toHaveCount(5);
  await expect(main.getByText(/^Série /)).toBeVisible();
  await expect(main.getByText(/^Prochain palier : /)).toBeVisible();
  await expect(main.getByRole('heading', { name: QUETES_ROOM.allBonus.title })).toBeVisible();
});

test('quêtes — une quête complétée se réclame sans recharger la page', async ({
  page,
  browser,
}) => {
  await page.goto('/releve');
  const origin = new URL(page.url()).origin;

  const pseudo = `quetes-${randomUUID().slice(0, 8)}`;
  const player: FreshPlayer = { pseudo, email: `${pseudo}@hexamap.test` };

  const other = await browser.newContext({
    baseURL: origin,
    ignoreHTTPSErrors: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  });

  try {
    await other.clearCookies();
    await registerFreshPlayer(other, player);

    const questsResponse = await other.request.get('/api/v1/quests/daily');
    expect(questsResponse.ok()).toBe(true);
    const initialView = (await questsResponse.json()) as {
      enabled?: boolean;
      quests?: Array<{ key: string; progress: number; target: number; claimed: boolean }>;
    };
    expect(initialView.enabled).toBe(true);
    const scratchQuest = initialView.quests?.find((quest) => quest.key === 'SCRATCH_TICKETS');
    expect(scratchQuest).toBeDefined();
    const scratchTarget = scratchQuest?.target ?? 0;
    expect(scratchTarget).toBeGreaterThanOrEqual(3);
    expect(scratchTarget).toBeLessThanOrEqual(10);

    // La quête « Gratter N tickets » se complète via l'API du banc : chaque
    // ticket ne compte qu'une fois, même après plusieurs cases grattées.
    for (let index = 0; index < scratchTarget; index += 1) {
      const ticketResponse = await other.request.post('/api/v1/tickets', {
        headers: { origin },
      });
      expect(ticketResponse.ok()).toBe(true);
      const created = (await ticketResponse.json()) as {
        ticket: {
          id: string;
          status: string;
          scrapesRemaining: number;
          cells: Array<{ index: number; revealed: boolean }>;
        };
      };
      let ticket = created.ticket;
      let scrapes = 0;
      while (ticket.status === 'ACTIVE' && ticket.scrapesRemaining > 0 && scrapes < 20) {
        const cell = ticket.cells.find((candidate) => !candidate.revealed);
        expect(cell, 'Une case voilée doit exister').toBeDefined();
        const scratch = await other.request.post(`/api/v1/tickets/${ticket.id}/scratch`, {
          data: { cellIndex: cell?.index ?? 0 },
          headers: { origin },
        });
        expect(scratch.ok()).toBe(true);
        ticket = ((await scratch.json()) as { ticket: typeof ticket }).ticket;
        scrapes += 1;
      }
      expect(ticket.status).toBe('EXHAUSTED');
    }

    const view = (await (await other.request.get('/api/v1/quests/daily')).json()) as {
      quests?: Array<{ key: string; progress: number; target: number; claimed: boolean }>;
    };
    const completedQuest = view.quests?.find((quest) => quest.key === 'SCRATCH_TICKETS');
    expect(completedQuest).toBeDefined();
    expect((completedQuest?.progress ?? 0) >= (completedQuest?.target ?? 0)).toBe(true);

    const questsPage = await other.newPage();
    await questsPage.goto('/quetes');
    await expect(
      questsPage.getByRole('heading', { level: 1, name: QUETES_ROOM.title }),
    ).toBeVisible();

    const questLabel = QUETES_ROOM.quests.SCRATCH_TICKETS.label(scratchTarget);
    const card = questsPage.getByRole('listitem').filter({ hasText: questLabel });
    await expect(card).toBeVisible();
    await expect(card.getByText(`${scratchTarget}/${scratchTarget}`)).toBeVisible();

    const claimButton = card.getByRole('button', { name: QUETES_ROOM.claim, exact: true });
    await expect(claimButton).toBeEnabled();

    // Marqueur de document : s'il survit, la page n'a pas été rechargée.
    await questsPage.evaluate(() => {
      document.documentElement.dataset.quetesMarker = 'survived';
    });

    await claimButton.click();

    await expect(
      card.getByRole('button', { name: QUETES_ROOM.claimed, exact: true }),
    ).toBeDisabled();
    await expect(questsPage.getByText(/^Quête réclamée : /)).toBeVisible();
    expect(await questsPage.evaluate(() => document.documentElement.dataset.quetesMarker)).toBe(
      'survived',
    );

    // Le serveur confirme l'état réclamé : la page relue ne ment pas.
    await questsPage.reload();
    const reloadedCard = questsPage.getByRole('listitem').filter({ hasText: questLabel });
    await expect(
      reloadedCard.getByRole('button', { name: QUETES_ROOM.claimed, exact: true }),
    ).toBeDisabled();
  } finally {
    await other.close();
  }
});

test.describe('sans session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('la salle des Quêtes renvoie au Seuil', async ({ page }) => {
    await page.goto('/quetes');

    await page.waitForURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  });
});

test.describe('mobile — 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('la feuille « Plus » ouvre Les Quêtes sans débordement horizontal', async ({ page }) => {
    await page.goto('/releve');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    const more = page.getByRole('button', { name: 'Plus', exact: true });
    await expect(more).toBeVisible();
    await more.click();

    const sheet = page.getByRole('dialog', { name: 'Autres salles' });
    await expect(sheet).toBeVisible();

    const questsLink = sheet.getByRole('link', { name: QUETES_ROOM.title });
    await expect(questsLink).toBeVisible();
    const box = await questsLink.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    await questsLink.click();
    await page.waitForURL(/\/quetes$/);
    await expect(page.getByRole('heading', { level: 1, name: QUETES_ROOM.title })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'Débordement horizontal sur /quetes').toBeLessThanOrEqual(0);
  });
});

/**
 * Inscription par l'interface, calquée sur `guichet.spec.ts` : mêmes libellés,
 * même attente du titre de bienvenue. Le contexte garde les cookies de session.
 */
async function registerFreshPlayer(context: BrowserContext, player: FreshPlayer): Promise<void> {
  const page: Page = await context.newPage();

  try {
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
  } finally {
    await page.close();
  }
}
