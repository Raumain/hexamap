import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { createDb } from '../../db/src/index';
import { readSecondAccountFixture, secondStorageStatePath } from '../fixtures/second-account';
import { readAccountFixture } from './fixtures/auth';

// Les Défis du Cadastre — le défi du jour et les duels asynchrones.
//
// Le compte principal du banc est neuf à chaque exécution : le défi du jour est
// donc toujours disponible. Le second compte (`e2e-second`) est stable ; une
// amitié `ACCEPTED` est semée dans la base du banc avant le parcours, sans
// écraser les autres relations du compte principal (neuf lui aussi).

test.describe.configure({ mode: 'serial' });

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL est absente : les défis ne peuvent pas semer.');
  return url;
}

/**
 * Le référentiel E2E ne porte que trois départements (deux métropolitains et
 * l'outre-mer) : une question `DEPARTEMENT` exige quatre départements distincts.
 * La fixture ajoute un quatrième département et sa commune, propres aux Défis,
 * puis les retire en fin de fichier — les autres specs ne voient rien.
 */
const CHALLENGE_FIXTURE = {
  region: 'E2E-DEFI-R1',
  department: 'E2E-DEFI-D1',
  commune: 'E2E-DEFI-C1',
} as const;

async function ensureChallengePool(): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .deleteFrom('ref_communes')
      .where('code_insee', '=', CHALLENGE_FIXTURE.commune)
      .execute();
    await db
      .deleteFrom('ref_departements')
      .where('code', '=', CHALLENGE_FIXTURE.department)
      .execute();
    await db.deleteFrom('ref_regions').where('code', '=', CHALLENGE_FIXTURE.region).execute();

    await db
      .insertInto('ref_regions')
      .values({
        code: CHALLENGE_FIXTURE.region,
        nom: 'Région E2E Défis',
        path_d: 'M10 10L20 10L20 20L10 20Z',
      })
      .execute();
    await db
      .insertInto('ref_departements')
      .values({
        code: CHALLENGE_FIXTURE.department,
        nom: 'Département E2E Défis',
        code_region: CHALLENGE_FIXTURE.region,
        population: 123_456,
        path_d: 'M12 12L18 12L18 18L12 18Z',
      })
      .execute();
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: CHALLENGE_FIXTURE.commune,
        nom: 'Commune E2E Défis',
        code_departement: CHALLENGE_FIXTURE.department,
        code_region: CHALLENGE_FIXTURE.region,
        population: 123_456,
        rarete: 'COMMUNE',
        score_base: 100,
        path_d: 'M13 13L17 13L17 17L13 17Z',
      })
      .execute();
  } finally {
    await db.destroy();
  }
}

async function removeChallengePool(): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .deleteFrom('ref_communes')
      .where('code_insee', '=', CHALLENGE_FIXTURE.commune)
      .execute();
    await db
      .deleteFrom('ref_departements')
      .where('code', '=', CHALLENGE_FIXTURE.department)
      .execute();
    await db.deleteFrom('ref_regions').where('code', '=', CHALLENGE_FIXTURE.region).execute();
  } finally {
    await db.destroy();
  }
}

test.beforeAll(async () => {
  await ensureChallengePool();
});

test.afterAll(async () => {
  await removeChallengePool();
});

async function sessionUserId(context: BrowserContext): Promise<string> {
  const response = await context.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { user: { id: string } | null };
  const userId = body.user?.id ?? '';
  expect(userId).not.toBe('');
  return userId;
}

/** Sème l'amitié acceptée entre le compte principal et le second compte. */
async function seedFriendship(mainUserId: string, friendUserId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .deleteFrom('friendships')
      .where((eb) =>
        eb.or([
          eb.and([eb('requester_id', '=', mainUserId), eb('addressee_id', '=', friendUserId)]),
          eb.and([eb('requester_id', '=', friendUserId), eb('addressee_id', '=', mainUserId)]),
        ]),
      )
      .execute();
    await db
      .insertInto('friendships')
      .values({
        requester_id: mainUserId,
        addressee_id: friendUserId,
        status: 'ACCEPTED',
        responded_at: new Date(),
      })
      .execute();
  } finally {
    await db.destroy();
  }
}

/** Répond aux trois questions affichées dans le flux courant. */
async function answerThreeQuestions(page: Page, submitLabel: string): Promise<void> {
  const main = page.locator('main');
  const options = main.getByRole('group', { name: 'Choisissez une réponse' }).getByRole('button');
  await expect(options.first()).toBeVisible();

  for (let index = 0; index < 3; index += 1) {
    await options.first().click();
    if (index < 2) {
      await main.getByRole('button', { name: 'Question suivante' }).click();
    }
  }
  await main.getByRole('button', { name: submitLabel }).click();
}

test('défis — le défi du jour se joue et un duel se lance contre un ami', async ({
  page,
  browser,
}) => {
  const account = readSecondAccountFixture();
  const mainAccount = readAccountFixture();
  const mainUserId = await sessionUserId(page.context());
  await seedFriendship(mainUserId, account.userId);

  let previewRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/v1/challenges/duel-preview') {
      previewRequests += 1;
    }
  });

  await page.goto('/releve', { waitUntil: 'domcontentloaded' });
  await page.locator('aside').getByRole('link', { name: 'Les Défis' }).click();

  await expect(page).toHaveURL(/\/defis$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Les Défis' })).toBeVisible();

  const main = page.locator('main');

  // Onglet Défi du jour, actif par défaut. Les flèches gardent le focus mobile.
  const dailyTab = page.getByRole('tab', { name: 'Défi du jour' });
  const duelsTab = page.getByRole('tab', { name: 'Mes défis' });
  await expect(dailyTab).toHaveAttribute('aria-selected', 'true');
  await dailyTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(duelsTab).toHaveAttribute('aria-selected', 'true');
  await expect(duelsTab).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(dailyTab).toHaveAttribute('aria-selected', 'true');
  await expect(dailyTab).toBeFocused();

  await answerThreeQuestions(page, 'Valider');

  const result = main.getByRole('status').filter({ hasText: 'Résultat du défi du jour' });
  await expect(result).toBeVisible();
  await expect(result).toContainText(/\/ 3 bonnes réponses/);
  await expect(result).toContainText('Les bonnes réponses');

  // Onglet Mes défis : on défie le second compte.
  await duelsTab.click();
  await expect(duelsTab).toHaveAttribute('aria-selected', 'true');

  await main.getByRole('button', { name: 'Défier un ami' }).click();
  const friendButton = main.getByRole('button', { name: `Défier ${account.pseudo}` });
  await expect(friendButton).toBeVisible();
  await friendButton.click();

  await expect(
    main.getByRole('heading', { level: 2, name: `Défier ${account.pseudo}` }),
  ).toBeVisible();

  // Stabilité de l'aperçu : la question et la réponse cochée survivent au
  // changement d'onglet et au refocus de la fenêtre, sans nouvel aperçu.
  const optionGroup = main.getByRole('group', { name: 'Choisissez une réponse' });
  const questionHeading = main.getByRole('heading', { level: 3 });
  await expect(questionHeading).toBeVisible();
  const firstPrompt = await questionHeading.textContent();
  expect(firstPrompt ?? '').not.toBe('');
  await optionGroup.getByRole('button').first().click();
  await expect(optionGroup.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(main.getByText('1/3 répondues')).toBeVisible();
  await expect.poll(() => previewRequests).toBe(1);

  await dailyTab.click();
  await expect(dailyTab).toHaveAttribute('aria-selected', 'true');
  await duelsTab.click();
  await expect(duelsTab).toHaveAttribute('aria-selected', 'true');
  await expect(questionHeading).toHaveText(firstPrompt ?? '');
  await expect(optionGroup.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(main.getByText('1/3 répondues')).toBeVisible();

  const otherTab = await page.context().newPage();
  try {
    await otherTab.goto('about:blank');
    await otherTab.bringToFront();
    await page.bringToFront();
    await page.waitForTimeout(250);
  } finally {
    await otherTab.close();
  }
  await expect(questionHeading).toHaveText(firstPrompt ?? '');
  await expect(optionGroup.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  expect(previewRequests, 'Le refocus ne doit pas tirer un nouvel aperçu.').toBe(1);

  await answerThreeQuestions(page, 'Envoyer le défi');

  const sent = main.getByRole('status').filter({ hasText: `Défi envoyé à ${account.pseudo}.` });
  await expect(sent).toBeVisible();

  // Le créateur voit immédiatement la correction de ses trois réponses.
  const review = main.getByRole('region', { name: 'Correction du duel' });
  await expect(review).toBeVisible();
  await expect(review).toContainText('Votre score :');
  const reviewItems = review.getByRole('listitem');
  await expect(reviewItems).toHaveCount(3);
  for (let index = 0; index < 3; index += 1) {
    const item = reviewItems.nth(index);
    await expect(item).toContainText(/Votre réponse : .+ — (Bonne|Mauvaise) réponse/);
    await expect(item).toContainText(/Bonne réponse : /);
  }

  await main.getByRole('button', { name: 'Retour aux défis' }).click();
  await expect(review).toHaveCount(0);

  // Le duel créé apparaît dans « Mes défis », côté envoyés, en attente.
  const sentGroup = main.getByRole('region', { name: 'Duels envoyés' });
  await expect(sentGroup).toContainText(account.pseudo);
  await expect(sentGroup).toContainText('En attente');

  // La liste serveur porte bien le duel.
  const duelsResponse = await page.request.get('/api/v1/challenges/duels');
  expect(duelsResponse.ok()).toBe(true);
  const duelsBody = (await duelsResponse.json()) as {
    enabled: boolean;
    duels: Array<{ opponentId: string; status: string }>;
  };
  expect(duelsBody.enabled).toBe(true);
  expect(
    duelsBody.duels.some((duel) => duel.opponentId === account.userId && duel.status === 'PENDING'),
  ).toBe(true);

  // Le second compte reçoit l'avis de défi dans son Guichet.
  const secondContext = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    storageState: secondStorageStatePath,
    ignoreHTTPSErrors: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  });
  try {
    const secondPage = await secondContext.newPage();
    await secondPage.goto('/guichet', { waitUntil: 'domcontentloaded' });
    const row = secondPage
      .getByRole('listitem')
      .filter({ hasText: `${mainAccount.pseudo} vous a défié sur Les Défis.` });
    await expect(row).toBeVisible();
    await expect(row.getByRole('link', { name: 'Voir Les Défis' })).toBeVisible();
  } finally {
    await secondContext.close();
  }
});

test.describe('défis — mobile 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('la salle s’ouvre depuis la feuille Plus sans débordement horizontal', async ({ page }) => {
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });

    const plus = page.getByRole('button', { name: 'Plus', exact: true });
    await expect(plus).toBeVisible();
    await plus.click();

    const sheet = page.getByRole('dialog', { name: 'Autres salles' });
    await expect(sheet).toBeVisible();

    const link = sheet.getByRole('link', { name: 'Les Défis' });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box?.height ?? 0, 'Cible tactile « Les Défis »').toBeGreaterThanOrEqual(44);

    await link.click();
    await expect(page).toHaveURL(/\/defis$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Les Défis' })).toBeVisible();

    // Défi du jour : la salle ne doit pas déborder.
    await expect(page.getByRole('tab', { name: 'Défi du jour' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const dailyOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(dailyOverflow, 'Débordement horizontal sur /defis (défi du jour)').toBeLessThanOrEqual(
      0,
    );

    await page.screenshot({ path: 'test-results/defis-390.png', fullPage: true });

    // Mes défis : la liste et l'en-tête tiennent aussi dans 390 px.
    await page.getByRole('tab', { name: 'Mes défis' }).click();
    await expect(page.getByRole('tab', { name: 'Mes défis' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('main')).toContainText('Mes défis');
    const duelsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(duelsOverflow, 'Débordement horizontal sur /defis (mes défis)').toBeLessThanOrEqual(0);
  });
});
