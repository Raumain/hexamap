import { randomUUID } from 'node:crypto';
import type { BrowserContext, Page } from '@playwright/test';
import { createDb } from '../../db/src/index';
import { readSecondAccountFixture, secondStorageStatePath } from '../fixtures/second-account';
import { expect, test } from '../fixtures/test';

// Enchères encadrées — parcours à deux comptes.
//
// Le compte principal (session du banc) met aux enchères une référence semée en
// double ; le second compte réel mise depuis Le Comptoir, vérifie le compte à
// rebours et l'historique. Le vendeur relit ensuite son prix courant. La base
// est rendue à son état par le nettoyage des cartes semées (cascade vers
// `market_auctions` et `market_bids`) et la restauration du solde du second
// compte.

const BASE_URL = process.env.E2E_BASE_URL ?? 'https://hexamap.test';

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL est absente : les enchères ne peuvent pas semer.');
  return url;
}

async function sessionUserId(context: BrowserContext): Promise<string> {
  const response = await context.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { user: { id: string } | null };
  expect(body.user?.id).toBeTruthy();
  return body.user?.id ?? '';
}

interface AuctionSeed {
  previousBuyerBalance: number;
}

/** Deux copies identiques et libres pour le vendeur ; le second compte de quoi miser. */
async function seedAuction(
  refCode: string,
  sellerId: string,
  buyerId: string,
): Promise<AuctionSeed> {
  const db = createDb(databaseUrl());
  try {
    await db.deleteFrom('user_cards').where('ref_code', '=', refCode).execute();

    await db
      .insertInto('user_cards')
      .values([
        {
          user_id: sellerId,
          category: 'COMMUNE',
          ref_code: refCode,
          rarity: 'RARE',
          score: 900,
          source: 'REWARD',
          locked: false,
        },
        {
          user_id: sellerId,
          category: 'COMMUNE',
          ref_code: refCode,
          rarity: 'RARE',
          score: 900,
          source: 'REWARD',
          locked: false,
        },
      ])
      .execute();

    const buyer = await db
      .selectFrom('user')
      .select('currency')
      .where('id', '=', buyerId)
      .executeTakeFirstOrThrow();
    const previousBuyerBalance = Number(buyer.currency ?? 0);
    if (previousBuyerBalance < 500) {
      await db.updateTable('user').set({ currency: 500 }).where('id', '=', buyerId).execute();
    }
    return { previousBuyerBalance };
  } finally {
    await db.destroy();
  }
}

async function cleanupAuction(refCode: string, buyerId: string, seed: AuctionSeed): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db.deleteFrom('user_cards').where('ref_code', '=', refCode).execute();
    await db
      .updateTable('user')
      .set({ currency: seed.previousBuyerBalance })
      .where('id', '=', buyerId)
      .execute();
  } finally {
    await db.destroy();
  }
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test('enchères — créer, miser à deux, suivre le prix courant et le compte à rebours', async ({
  page,
  browser,
}) => {
  const sellerId = await sessionUserId(page.context());
  const buyer = readSecondAccountFixture();
  const refCode = `E2E-AUC-${randomUUID().slice(0, 8)}`;
  const seed = await seedAuction(refCode, sellerId, buyer.userId);

  let buyerContext: BrowserContext | null = null;
  try {
    // 1. Le vendeur prépare son enchère depuis une carte éligible (au clavier).
    await page.goto('/market?tab=mine', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Hôtel des ventes' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Mes ventes et enchères' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    const eligible = page.getByRole('button', { name: new RegExp(refCode) });
    await expect(eligible).toBeVisible();
    await eligible.focus();
    await page.keyboard.press('Enter');
    await expect(eligible).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/Carte choisie pour l.enchère :/)).toBeVisible();

    await page.getByLabel('Mise de départ').fill('10');
    await page.getByLabel('Incrément minimum').fill('5');
    await page.getByLabel('Durée (heures)').fill('2');

    const createResponsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/market/auctions') &&
        response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /Créer l.enchère/ }).click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    const created = (await createResponse.json()) as { auction: { id: string } };
    const auctionId = created.auction.id;
    expect(auctionId).toBeTruthy();

    const selling = page
      .getByRole('listitem')
      .filter({ hasText: refCode })
      .filter({ hasText: 'En cours' });
    await expect(selling).toBeVisible();
    await expect(selling).toContainText('Mise de départ');
    await expect(selling).toContainText('10');
    await expect(selling.getByRole('button', { name: /Annuler l.enchère/ })).toBeVisible();

    // 2. Le second compte ouvre l'onglet Enchères au clavier et mise.
    buyerContext = await browser.newContext({
      baseURL: BASE_URL,
      storageState: secondStorageStatePath(),
      ignoreHTTPSErrors: true,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
    });
    const buyerPage = await buyerContext.newPage();
    await buyerPage.goto('/market', { waitUntil: 'domcontentloaded' });
    await expect(
      buyerPage.getByRole('heading', { level: 1, name: 'Hôtel des ventes' }),
    ).toBeVisible();

    const tablist = buyerPage.getByRole('tablist', {
      name: 'Annonces, enchères et ventes personnelles',
    });
    await expect(tablist).toBeVisible();
    const listingsTab = buyerPage.getByRole('tab', { name: 'Annonces' });
    const auctionsTab = buyerPage.getByRole('tab', { name: 'Enchères' });
    await expect(listingsTab).toHaveAttribute('aria-selected', 'true');
    await listingsTab.focus();
    await buyerPage.keyboard.press('ArrowRight');
    await expect(auctionsTab).toHaveAttribute('aria-selected', 'true');
    await expect(auctionsTab).toBeFocused();

    const card = buyerPage.getByRole('listitem').filter({ hasText: refCode });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Prix de départ');
    await expect(card).toContainText('Fin dans');
    await expect(card.getByText(/\d{2}:\d{2}:\d{2}/)).toBeVisible();

    await card.getByRole('button', { name: 'Miser', exact: true }).click();
    const bidInput = card.getByLabel('Montant de la mise');
    await expect(bidInput).toBeVisible();
    await expect(card).toContainText('Minimum · 10 écus');

    // Erreur lisible : une mise sous le minimum ne part pas.
    await bidInput.fill('5');
    await card.getByRole('button', { name: 'Miser', exact: true }).click();
    await expect(card.getByRole('alert')).toContainText('supérieur ou égal à 10 écus');

    await bidInput.fill('10');
    const bidResponsePromise = buyerPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/v1/market/auctions/${auctionId}/bids`) &&
        response.request().method() === 'POST',
    );
    await card.getByRole('button', { name: 'Miser', exact: true }).click();
    const bidResponse = await bidResponsePromise;
    expect(bidResponse.status()).toBe(200);

    await expect(card).toContainText('Prix courant');
    await expect(card.getByText(/Votre mise · 10 écus/)).toBeVisible();
    await expect(card).toContainText('Vous menez');

    // L'historique détaille la mise et nomme son auteur.
    await card.getByRole('button', { name: /Historique des mises/ }).click();
    await expect(card.getByRole('heading', { name: 'Dernières mises' })).toBeVisible();
    const historyItems = card.locator('ul li');
    await expect(historyItems.first()).toContainText(buyer.pseudo);
    await expect(historyItems.first()).toContainText('10 écus');

    // 390 px : l'onglet Enchères ne déborde pas horizontalement.
    await buyerPage.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => horizontalOverflow(buyerPage)).toBeLessThanOrEqual(0);
    await buyerPage.screenshot({
      path: test.info().outputPath('encheres-390.png'),
      fullPage: true,
    });

    // 3. Le vendeur relit sa vue : prix courant et une mise, plus d'annulation.
    await page.reload({ waitUntil: 'domcontentloaded' });
    const updated = page
      .getByRole('listitem')
      .filter({ hasText: refCode })
      .filter({ hasText: 'En cours' });
    await expect(updated).toBeVisible();
    await expect(updated).toContainText('Prix courant');
    await expect(updated).toContainText('1 mise');
    await expect(updated).toContainText('10');
    await expect(updated.getByRole('button', { name: /Annuler l.enchère/ })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => horizontalOverflow(page)).toBeLessThanOrEqual(0);

    // Côté vendeur, l'onglet Enchères marque « Votre enchère » et n'offre pas Miser.
    await page.goto('/market', { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Enchères' }).click();
    const sellerCard = page.getByRole('listitem').filter({ hasText: refCode });
    await expect(sellerCard).toBeVisible();
    await expect(sellerCard).toContainText('Votre enchère');
    await expect(sellerCard.getByRole('button', { name: 'Miser', exact: true })).toHaveCount(0);
    await expect.poll(async () => horizontalOverflow(page)).toBeLessThanOrEqual(0);
  } finally {
    if (buyerContext !== null) await buyerContext.close();
    await cleanupAuction(refCode, buyer.userId, seed);
  }
});
