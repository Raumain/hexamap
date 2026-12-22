import type { Page } from '@playwright/test';
import { WISHLIST_ROOM } from '../../../apps/web/src/content/wishlist';
import { expect, test } from '../fixtures/test';

// Mes Souhaits de bout en bout : le bouton de la fiche carte ajoute la référence,
// la salle l'affiche, le retrait met à jour l'écran sans rechargement, et la
// navigation (rail comme feuille mobile) mène à la salle sans débordement.

interface AccountCard {
  id: string;
  category: string;
  refCode: string;
  nom: string;
}

interface CardsResponse {
  items?: AccountCard[];
}

async function fetchOwnedCard(page: Page): Promise<AccountCard> {
  const response = await page.request.get('/api/v1/cards?limit=20');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as CardsResponse;
  const card = (body.items ?? []).find((item) => item.nom.length > 0) ?? body.items?.[0];
  if (card === undefined) {
    throw new Error('Le compte E2E ne possède aucune carte à mettre en souhait.');
  }
  return card;
}

test('souhaits — ajouter depuis la fiche, lister, retirer sans rechargement', async ({ page }) => {
  await page.goto('/releve');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  const card = await fetchOwnedCard(page);

  await page.goto(`/card/${card.id}`);
  await expect(page.getByRole('heading', { level: 1, name: card.nom })).toBeVisible();

  const addButton = page.getByRole('button', { name: WISHLIST_ROOM.actions.add, exact: true });
  const removeButton = page.getByRole('button', {
    name: WISHLIST_ROOM.actions.removeLong,
    exact: true,
  });

  await expect(addButton.or(removeButton)).toBeVisible();

  // Une exécution précédente interrompue peut avoir laissé la carte en souhait :
  // on la retire d'abord pour partir d'un état connu.
  if ((await removeButton.count()) > 0) {
    await removeButton.click();
    await expect(addButton).toBeVisible();
    await expect(addButton).toBeEnabled();
  }

  await addButton.click();
  await expect(removeButton).toBeVisible();
  await expect(removeButton).toBeEnabled();
  await expect(page.getByText(WISHLIST_ROOM.feedback.added, { exact: true })).toBeVisible();

  // Retour au Relevé, puis ouverture de la salle par le rail.
  await page.goto('/releve');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

  const rail = page.locator('aside').first();
  await expect(rail).toBeVisible();
  const roomLink = rail.getByRole('link', { name: WISHLIST_ROOM.title });
  await expect(roomLink).toBeVisible();

  await roomLink.click();
  await page.waitForURL(/\/souhaits$/);
  await expect(page.getByRole('heading', { level: 1, name: WISHLIST_ROOM.title })).toBeVisible();

  const row = page.getByRole('listitem').filter({ hasText: card.nom });
  await expect(row).toBeVisible();
  await expect(page.getByText(/^\d+\/\d+$/).first()).toBeVisible();

  // Marqueur de document : s'il survit au retrait, l'écran ne s'est pas rechargé.
  await page.evaluate(() => {
    document.documentElement.dataset.wishlistMarker = 'survived';
  });

  const removeRowButton = row.getByRole('button', {
    name: WISHLIST_ROOM.list.removeAria(card.nom),
  });
  await expect(removeRowButton).toBeVisible();
  const removeBox = await removeRowButton.boundingBox();
  expect(removeBox?.height ?? 0).toBeGreaterThanOrEqual(44);

  await removeRowButton.click();
  await expect(row).toHaveCount(0);
  await expect(page.getByText(WISHLIST_ROOM.feedback.removed, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.wishlistMarker)).toBe(
    'survived',
  );

  // Le serveur confirme le retrait : un rechargement ne la fait pas revenir.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: WISHLIST_ROOM.title })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: card.nom })).toHaveCount(0);
});

test.describe('mobile — 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('la feuille « Plus » ouvre Mes Souhaits sans débordement horizontal', async ({ page }) => {
    await page.goto('/releve');
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    const origin = new URL(page.url()).origin;

    const card = await fetchOwnedCard(page);
    // Une ligne réellement présente prouve que la mise en page étroite tient
    // avec son contenu, pas seulement sur un état vide.
    const added = await page.request.post('/api/v1/wishlist', {
      data: { category: card.category, refCode: card.refCode },
      headers: { origin },
    });
    expect(added.ok()).toBe(true);

    try {
      const more = page.getByRole('button', { name: 'Plus', exact: true });
      await expect(more).toBeVisible();
      await more.click();

      const sheet = page.getByRole('dialog', { name: 'Autres salles' });
      await expect(sheet).toBeVisible();

      const roomLink = sheet.getByRole('link', { name: WISHLIST_ROOM.title });
      await expect(roomLink).toBeVisible();
      const box = await roomLink.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

      await roomLink.click();
      await page.waitForURL(/\/souhaits$/);
      await expect(
        page.getByRole('heading', { level: 1, name: WISHLIST_ROOM.title }),
      ).toBeVisible();
      await expect(page.getByRole('listitem').filter({ hasText: card.nom })).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, 'Débordement horizontal sur /souhaits').toBeLessThanOrEqual(0);
    } finally {
      await page.request.delete(
        `/api/v1/wishlist/${encodeURIComponent(card.category)}/${encodeURIComponent(card.refCode)}`,
        { headers: { origin } },
      );
    }
  });
});

test.describe('sans session', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('la salle des Souhaits renvoie au Seuil', async ({ page }) => {
    await page.goto('/souhaits');

    await page.waitForURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  });
});
