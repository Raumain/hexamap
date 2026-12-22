import type { BrowserContext } from '@playwright/test';
import { createDb } from '../../db/src/index';
import { acquireExclusiveLock } from '../fixtures/exclusive';
import { expect, test } from '../fixtures/test';

// I-002 — l'achat du Comptoir se confirme.
//
// « Acquérir » achetait au premier clic, donc un appui par erreur débitait le
// solde. Le test prouve les trois temps : le clic ouvre la confirmation sans
// envoyer de requête, « Annuler » et Échap ferment sans acheter, puis la
// confirmation achète pour de vrai.
//
// L'annonce est semée par le test lui-même (compte vendeur de
// `packages/e2e/fixtures/market-fixture.ts`), et non ajoutée au fixture : celui-ci
// porte une seule annonce que le cas « double-appui » consomme déjà, et deux cas
// parallèles ne peuvent pas se disputer la même ligne. Le compte acheteur est
// crédité juste avant l'achat et remis à son solde d'origine au teardown.

const SELLER_ID = 'e2e-seller';
const CARD_REF = 'E2E-C-RARE-0';
const PRICE = 421;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL est absente : le marché ne peut pas semer.');
  return url;
}

async function sessionUserId(context: BrowserContext): Promise<string> {
  const response = await context.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { user: { id: string } | null };
  return body.user?.id ?? '';
}

interface Seed {
  listingId: string;
  sellerCardId: string;
  previousBalance: number;
}

/** Pose une annonce neuve du vendeur E2E et crédite l'acheteur du prix exact. */
async function seedListing(buyerId: string): Promise<Seed> {
  const db = createDb(databaseUrl());
  try {
    // Idempotent : les restes d'un passage interrompu partent d'abord.
    const staleListings = await db
      .selectFrom('market_listings')
      .select('id')
      .where('seller_id', '=', SELLER_ID)
      .where('price', '=', PRICE)
      .execute();
    for (const row of staleListings) {
      await db.deleteFrom('market_listings').where('id', '=', row.id).execute();
    }

    const staleCards = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', SELLER_ID)
      .where('ref_code', '=', CARD_REF)
      .where('locked', '=', false)
      .execute();
    for (const row of staleCards) {
      await db.deleteFrom('user_cards').where('id', '=', row.id).execute();
    }

    const card = await db
      .insertInto('user_cards')
      .values({
        user_id: SELLER_ID,
        category: 'COMMUNE',
        ref_code: CARD_REF,
        rarity: 'RARE',
        score: 1_200,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    const listing = await db
      .insertInto('market_listings')
      .values({ seller_id: SELLER_ID, user_card_id: card.id, price: PRICE })
      .returning('id')
      .executeTakeFirstOrThrow();

    const buyer = await db
      .selectFrom('user')
      .select('currency')
      .where('id', '=', buyerId)
      .executeTakeFirstOrThrow();

    const previousBalance = buyer.currency ?? 0;
    await db
      .updateTable('user')
      .set({ currency: previousBalance + PRICE })
      .where('id', '=', buyerId)
      .execute();

    return { listingId: listing.id, sellerCardId: card.id, previousBalance };
  } finally {
    await db.destroy();
  }
}

/** Rend la base au banc : carte acquise, annonce, carte du vendeur, solde. */
async function teardown(seed: Seed, buyerId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    const bought = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', buyerId)
      .where('ref_code', '=', CARD_REF)
      .where('source', '=', 'MARKET')
      .execute();
    for (const row of bought) {
      await db.deleteFrom('user_cards').where('id', '=', row.id).execute();
    }

    await db.deleteFrom('market_listings').where('id', '=', seed.listingId).execute();
    await db.deleteFrom('user_cards').where('id', '=', seed.sellerCardId).execute();
    await db
      .updateTable('user')
      .set({ currency: seed.previousBalance })
      .where('id', '=', buyerId)
      .execute();
  } finally {
    await db.destroy();
  }
}

test('market — « Acquérir » ouvre une confirmation, Annuler et Échap n’achètent pas', async ({
  page,
  context,
}) => {
  // Le vendeur fixe et ses cartes sont partagés avec `mobile.spec.ts` : le
  // verrou ne couvre que ce test, dont l'attente reste courte face au timeout
  // par défaut.
  const releaseMarketLock = await acquireExclusiveLock('marche-vendeur');
  try {
    const buyerId = await sessionUserId(context);
    const seed = await seedListing(buyerId);

    const buys: string[] = [];
    await page.route('**/api/v1/market/listings/*/buy', async (route) => {
      buys.push(route.request().url());
      await route.continue();
    });

    try {
      await page.goto('/market');
      await expect(page.getByRole('heading', { level: 1, name: 'Hôtel des ventes' })).toBeVisible();

      const row = page
        .getByRole('listitem')
        .filter({ hasText: CARD_REF })
        .filter({ hasText: String(PRICE) });
      await expect(row, 'Le banc doit porter une annonce achetable.').toBeVisible();

      const trigger = row.getByRole('button', { name: /Acquérir/ });
      await trigger.click();

      const dialog = page.getByRole('dialog', { name: /Confirmer l.achat/ });
      await expect(dialog).toBeVisible();
      // Le focus va sur « Annuler » : un Entrée réflexe ne doit pas acheter.
      await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeFocused();
      expect(buys, 'Ouvrir la confirmation ne doit envoyer aucune requête.').toHaveLength(0);
      await expect(row, 'L’annonce doit rester en vente après le simple clic.').toBeVisible();

      await page.screenshot({ path: test.info().outputPath('confirmer-achat-1280.png') });

      // « Annuler » ferme sans acheter et rend le focus au déclencheur.
      await dialog.getByRole('button', { name: 'Annuler' }).click();
      await expect(dialog).toBeHidden();
      expect(buys).toHaveLength(0);
      await expect(trigger).toBeFocused();

      // Échap ferme aussi, sans acheter.
      await trigger.click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      expect(buys).toHaveLength(0);

      // La confirmation, elle, achète pour de vrai.
      await trigger.click();
      await dialog.getByRole('button', { name: 'Acheter' }).click();
      await expect.poll(() => buys.length, { timeout: 15_000 }).toBe(1);

      await expect(dialog).toBeHidden();
      // L'annonce quitte la salle : elle est vendue.
      await expect(row).toHaveCount(0);
    } finally {
      await teardown(seed, buyerId);
    }
  } finally {
    releaseMarketLock();
  }
});
