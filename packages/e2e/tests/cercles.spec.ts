import type { BrowserContext } from '@playwright/test';
import { createDb } from '../../db/src/index';
import {
  CIRCLE_WEEKLY_TARGET,
  CIRCLE_WEEKLY_TIERS,
  CIRCLES_ENABLED,
} from '../../shared/src/circles';
import { readSecondAccountFixture, secondStorageStatePath } from '../fixtures/second-account';
import { expect, test } from '../fixtures/test';

// Les Cercles de cartographes — création, adhésion, progression et réclamation.
//
// Le compte principal du worker est neuf à chaque exécution ; le second compte
// du worker est stable. Un cercle laissé par une exécution précédente serait
// donc encore porté par ce second compte : la fixture nettoie ses cercles et
// ses appartenances avant le parcours, puis les cartes semées et le cercle créé
// à la fin.

test.describe.configure({ mode: 'serial' });

test.beforeEach(() => {
  test.skip(!CIRCLES_ENABLED, 'Les Cercles sont masqués par E43.');
});

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:8080';
const SEED_REF_PREFIX = 'E2E-CER-';
const TIER_ONE = CIRCLE_WEEKLY_TIERS[0];

const trackedUserIds: string[] = [];

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL est absente : les cercles ne peuvent pas semer.');
  return url;
}

interface SessionInfo {
  id: string;
  pseudo: string;
  currency: number;
}

async function sessionInfo(context: BrowserContext): Promise<SessionInfo> {
  const response = await context.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    user: {
      id: string;
      pseudo?: string | null;
      name?: string | null;
      currency?: number | null;
    } | null;
  };
  const user = body.user;
  expect(user?.id).toBeTruthy();
  return {
    id: user?.id ?? '',
    pseudo: user?.pseudo ?? user?.name ?? '',
    currency: Number(user?.currency ?? 0),
  };
}

async function dropCirclesForUsers(userIds: readonly string[]): Promise<void> {
  if (userIds.length === 0) return;
  const db = createDb(databaseUrl());
  try {
    const memberships = await db
      .selectFrom('circle_members')
      .select('circle_id')
      .where('user_id', 'in', [...userIds])
      .execute();
    const circleIds = [...new Set(memberships.map((row) => String(row.circle_id)))];
    if (circleIds.length > 0) {
      await db.deleteFrom('circles').where('id', 'in', circleIds).execute();
    }
  } finally {
    await db.destroy();
  }
}

async function clearSeededCards(userId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', userId)
      .where('ref_code', 'like', `${SEED_REF_PREFIX}%`)
      .execute();
  } finally {
    await db.destroy();
  }
}

/**
 * Sème les cartes du palier 1 pour le compte principal : 150 cartes
 * différentes cette semaine, dont 3 Épiques.
 */
async function seedWeeklyCards(userId: string): Promise<void> {
  if (!TIER_ONE) throw new Error('[e2e] Palier 1 des cercles absent.');
  const db = createDb(databaseUrl());
  try {
    const rows = Array.from({ length: TIER_ONE.distinctCards }, (_, index) => ({
      user_id: userId,
      category: 'COMMUNE' as const,
      ref_code: `${SEED_REF_PREFIX}${String(index + 1).padStart(3, '0')}`,
      rarity: index < TIER_ONE.epiques ? ('EPIQUE' as const) : ('RARE' as const),
      score: 100,
      source: 'REWARD' as const,
      locked: false,
    }));
    await db.insertInto('user_cards').values(rows).execute();
  } finally {
    await db.destroy();
  }
}

test.afterAll(async () => {
  const ids = [...new Set(trackedUserIds)];
  if (ids.length > 0) {
    await dropCirclesForUsers(ids);
    for (const id of ids) await clearSeededCards(id);
  }
});

test('cercles — créer, rejoindre à deux, réclamer la récompense et lire le classement', async ({
  page,
  browser,
}) => {
  const main = await sessionInfo(page.context());
  const account = readSecondAccountFixture();
  trackedUserIds.push(main.id, account.userId);
  await dropCirclesForUsers([main.id, account.userId]);
  await clearSeededCards(main.id);

  let otherContext: BrowserContext | null = null;
  try {
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });
    await page.locator('aside').getByRole('link', { name: 'Les Cercles' }).click();

    await expect(page).toHaveURL(/\/cercles$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Les Cercles' })).toBeVisible();

    const main1 = page.locator('main');
    await expect(main1.getByRole('tab', { name: 'Mon cercle' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(main1.getByText('Vous n’appartenez à aucun cercle.')).toBeVisible();

    // Création d'un cercle avec nom et emblème.
    await main1.getByLabel('Nom du cercle').fill('Les Arpenteurs E2E');
    await main1.getByLabel('Emblème').fill('🧭');
    await main1.getByRole('button', { name: 'Créer le cercle' }).click();

    await expect(
      main1.getByRole('heading', { level: 2, name: 'Les Arpenteurs E2E' }),
    ).toBeVisible();
    await expect(main1.getByText(/Propriétaire : /)).toBeVisible();

    const codeElement = main1.locator('code').first();
    const inviteCode = ((await codeElement.textContent()) ?? '').trim();
    expect(inviteCode).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);

    // Le second compte rejoint avec le code saisi en minuscules.
    otherContext = await browser.newContext({
      baseURL: BASE_URL,
      storageState: secondStorageStatePath(),
      ignoreHTTPSErrors: true,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
    });
    const otherPage = await otherContext.newPage();
    await otherPage.goto('/cercles', { waitUntil: 'domcontentloaded' });

    const otherMain = otherPage.locator('main');
    await expect(otherMain.getByRole('heading', { level: 1, name: 'Les Cercles' })).toBeVisible();
    await otherMain.getByLabel('Code d’invitation').fill(inviteCode.toLowerCase());
    await otherMain.getByRole('button', { name: 'Rejoindre le cercle' }).click();

    await expect(
      otherMain.getByRole('heading', { level: 2, name: 'Les Arpenteurs E2E' }),
    ).toBeVisible();
    await expect(otherMain.getByRole('listitem').filter({ hasText: account.pseudo })).toBeVisible();
    await expect(otherMain.getByRole('listitem').filter({ hasText: main.pseudo })).toBeVisible();
    await expect(otherMain.getByText(`Membres (2/10)`)).toBeVisible();
    await expect(
      otherMain.getByText(new RegExp(`\\/${CIRCLE_WEEKLY_TARGET} cartes différentes`)).first(),
    ).toBeVisible();

    // La vue du propriétaire porte les deux membres après rechargement.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(main1.getByRole('listitem').filter({ hasText: account.pseudo })).toBeVisible();
    await expect(main1.getByRole('listitem').filter({ hasText: main.pseudo })).toBeVisible();
    await expect(main1.getByText('Membres (2/10)')).toBeVisible();

    // Préparation du palier 1 : 150 cartes différentes dont 3 Épiques cette semaine.
    const tierOne = TIER_ONE;
    if (!tierOne) throw new Error('[e2e] Palier 1 des cercles absent.');
    await seedWeeklyCards(main.id);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      main1.getByText(new RegExp(`\\d+\\/${CIRCLE_WEEKLY_TARGET} cartes différentes`)).first(),
    ).toBeVisible();
    const progressValue = Number(
      await main1.getByRole('progressbar').getAttribute('aria-valuenow'),
    );
    expect(progressValue).toBeGreaterThanOrEqual(tierOne.distinctCards);

    // Paliers et compteurs de rareté visibles.
    await expect(main1.getByText('Éclaireurs')).toBeVisible();
    await expect(main1.getByText('Explorateurs')).toBeVisible();
    await expect(main1.getByText('Maîtres cartographes')).toBeVisible();
    await expect(
      main1.getByText(`${tierOne.distinctCards} / ${tierOne.distinctCards} cartes différentes`),
    ).toBeVisible();
    await expect(main1.getByText(`${tierOne.epiques} / ${tierOne.epiques} Épiques`)).toBeVisible();
    await expect(main1.getByText(`${tierOne.epiques} Épiques`).first()).toBeVisible();

    const balanceBefore = await sessionInfo(page.context());

    const claimButton = main1.getByRole('button', { name: 'Réclamer 10 écus' });
    await expect(claimButton).toBeEnabled();
    await claimButton.click();

    const rewardStatus = main1.getByRole('status').filter({ hasText: 'Nouveau solde' });
    await expect(rewardStatus).toBeVisible();
    await expect(rewardStatus).toContainText('10 écus');
    await expect(main1.getByText('Déjà réclamé')).toBeVisible();
    await expect(main1.getByRole('button', { name: 'Réclamer 10 écus' })).toHaveCount(0);
    // Le palier 2 reste hors d'atteinte et non réclamable.
    await expect(main1.getByRole('button', { name: 'Réclamer 20 écus' })).toHaveCount(0);
    await expect(main1.getByRole('button', { name: 'À atteindre' }).first()).toBeVisible();

    await expect
      .poll(async () => (await sessionInfo(page.context())).currency, { timeout: 15_000 })
      .toBe(balanceBefore.currency + 10);

    // Une seconde réclamation est refusée par le serveur.
    const secondClaim = await page.request.post('/api/v1/circles/weekly/claim', {
      headers: { origin: BASE_URL },
    });
    expect(secondClaim.status()).toBe(409);
    const secondClaimBody = (await secondClaim.json()) as { code?: string };
    expect(secondClaimBody.code).toBe('CIRCLE_REWARD_ALREADY_CLAIMED');

    // Onglet Classement : le cercle du lecteur est visible et signalé.
    await page.getByRole('tab', { name: 'Classement' }).click();
    await expect(page.getByRole('tab', { name: 'Classement' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(main1.getByRole('heading', { name: 'Classement hebdomadaire' })).toBeVisible();
    const entry = main1.getByRole('listitem').filter({ hasText: 'Les Arpenteurs E2E' });
    await expect(entry).toBeVisible();
    await expect(entry).toContainText('Votre cercle');
    await expect(entry).toContainText('cartes différentes');
    await expect(entry).toContainText('paliers atteints');
    await expect(main1.getByText(/Votre cercle : rang/)).toBeVisible();
  } finally {
    if (otherContext !== null) await otherContext.close();
    await clearSeededCards(main.id);
    await dropCirclesForUsers([main.id, account.userId]);
  }
});

test.describe('cercles — mobile 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('la salle s’ouvre depuis la feuille Plus sans débordement horizontal', async ({ page }) => {
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });

    const plus = page.getByRole('button', { name: 'Plus', exact: true });
    await expect(plus).toBeVisible();
    await plus.click();

    const sheet = page.getByRole('dialog', { name: 'Autres salles' });
    await expect(sheet).toBeVisible();

    const link = sheet.getByRole('link', { name: 'Les Cercles' });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box?.height ?? 0, 'Cible tactile « Les Cercles »').toBeGreaterThanOrEqual(44);

    await link.click();
    await expect(page).toHaveURL(/\/cercles$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Les Cercles' })).toBeVisible();

    const mineOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(mineOverflow, 'Débordement horizontal sur /cercles (mon cercle)').toBeLessThanOrEqual(0);

    await page.getByRole('tab', { name: 'Classement' }).click();
    await expect(page.getByRole('tab', { name: 'Classement' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByRole('heading', { name: 'Classement hebdomadaire' })).toBeVisible();

    const leaderboardOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(
      leaderboardOverflow,
      'Débordement horizontal sur /cercles (classement)',
    ).toBeLessThanOrEqual(0);

    await page.screenshot({ path: 'test-results/cercles-390.png', fullPage: true });
  });
});
