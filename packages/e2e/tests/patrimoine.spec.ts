import type { APIRequestContext, Page } from '@playwright/test';
import { PATRIMOINE } from '../../../apps/web/src/content/patrimoine';
import { createDb, sql } from '../../db/src/index';
import { expect, test } from '../fixtures/test';
import { readAccountFixture } from './fixtures/auth';

// P1.5b — Le Patrimoine et la planche Monument.
//
// Le compte principal du banc sert de support : le test prépare exactement
// 5 fragments, ouvre un carnet, vérifie la planche Monument, la fiche
// détaillée, le compteur et le rendu mobile 390 px. Tout est nettoyé en
// `finally` pour rendre le banc rejouable.

interface MonumentView {
  code: string;
  nom: string;
  codeDepartement: string;
  codeRegion: string;
  departementNom: string | null;
  regionNom: string | null;
  description: string;
  edition: string | null;
  imageCredit: string | null;
  owned: boolean;
}

interface MonumentsStateView {
  enabled: boolean;
  fragments: number;
  drawCost: number;
  monuments: MonumentView[];
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL est absente : le Patrimoine ne peut pas semer.');
  return url;
}

async function accountUserId(): Promise<string> {
  const account = readAccountFixture();
  const db = createDb(databaseUrl());
  try {
    const result = await sql<{ id: string }>`
      select id from "user" where email = ${account.email}
    `.execute(db);
    const id = result.rows[0]?.id;
    if (!id) throw new Error(`[e2e] Compte ${account.email} introuvable en base.`);
    return id;
  } finally {
    await db.destroy();
  }
}

async function cleanupPatrimoine(userId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', userId)
      .where('category', '=', 'MONUMENT')
      .execute();
    await db.deleteFrom('user_patrimoine').where('user_id', '=', userId).execute();
    await db.deleteFrom('user_patrimoine_grants').where('user_id', '=', userId).execute();
  } finally {
    await db.destroy();
  }
}

async function seedFragments(userId: string, fragments: number): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await sql`
      insert into user_patrimoine (user_id, fragments, updated_at)
      values (${userId}, ${fragments}, now())
      on conflict (user_id) do update
      set fragments = ${fragments}, updated_at = now()
    `.execute(db);
  } finally {
    await db.destroy();
  }
}

async function monumentsState(request: APIRequestContext): Promise<MonumentsStateView> {
  const response = await request.get('/api/v1/monuments');
  expect(response.ok()).toBe(true);
  return (await response.json()) as MonumentsStateView;
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, 'La salle ne doit pas déborder horizontalement').toBeLessThanOrEqual(0);
}

test.describe.configure({ mode: 'serial' });

test.describe('Le Patrimoine', () => {
  test('patrimoine — ouvrir un carnet révèle un monument et sa fiche', async ({ page }) => {
    const userId = await accountUserId();
    await cleanupPatrimoine(userId);
    await seedFragments(userId, 5);

    try {
      // Le drapeau est semé par la migration 0042 : le test vérifie son état réel.
      const initial = await monumentsState(page.request);
      expect(initial.enabled, 'MONUMENTS_ENABLED doit être actif sur le banc').toBe(true);
      expect(initial.fragments).toBe(5);
      expect(initial.drawCost).toBe(5);
      expect(initial.monuments).toHaveLength(24);

      // Entrée par le rail desktop.
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto('/releve', { waitUntil: 'domcontentloaded' });
      await page.getByRole('link', { name: 'Le Patrimoine' }).first().click();
      await expect(page).toHaveURL(/\/patrimoine$/);
      await expect(page.getByRole('heading', { level: 1, name: PATRIMOINE.title })).toBeVisible();

      const drawSection = page.getByRole('region', { name: PATRIMOINE.fragmentsTitle });
      await expect(drawSection).toContainText(PATRIMOINE.fragmentsLabel(5, 5));

      const grid = page.getByRole('list', { name: PATRIMOINE.gridAriaLabel });
      await expect(grid.getByRole('listitem')).toHaveCount(24);
      await expect(grid.getByText(/Édition 2026/)).toHaveCount(0);
      await expect(page.getByText(/édition 2026/i)).toHaveCount(0);

      // Aucun monument possédé : aucun overlay et aucune couche jour.
      await expect(grid.locator('[data-monument-toggle="overlay"]')).toHaveCount(0);
      await expect(grid.locator('.monument-art--day')).toHaveCount(0);
      await expect(grid.locator('article.exhibit[data-owned="false"]').first()).toHaveAttribute(
        'data-monument-mode',
        'night',
      );

      // Un monument non possédé ouvre un contrôle désactivé et expliqué.
      await grid
        .getByRole('button', { name: new RegExp(`${PATRIMOINE.missingBadge}$`) })
        .first()
        .click();
      const lockedDialog = page.getByRole('dialog');
      await expect(lockedDialog).toBeVisible();
      const lockedControl = lockedDialog.getByRole('group', {
        name: PATRIMOINE.mode.groupLabel,
      });
      await expect(lockedControl).toBeVisible();
      await expect(
        lockedControl.getByRole('button', { name: PATRIMOINE.mode.night }),
      ).toBeDisabled();
      await expect(lockedControl.getByRole('button', { name: PATRIMOINE.mode.day })).toBeDisabled();
      await expect(lockedDialog.getByText(PATRIMOINE.mode.lockedHint)).toBeVisible();
      await expect(lockedDialog.locator('article.exhibit')).toHaveAttribute(
        'data-monument-mode',
        'night',
      );
      await expect(lockedDialog.locator('.monument-art--day')).toHaveCount(0);
      await lockedDialog.getByRole('button', { name: PATRIMOINE.detailClose }).click();
      await expect(lockedDialog).toBeHidden();

      const drawButton = page.getByRole('button', { name: PATRIMOINE.draw });
      await expect(drawButton).toBeEnabled();
      await drawButton.click();

      // La révélation modale s'ouvre : carnet scellé, puis carte révélée.
      const reveal = page.locator('[data-monument-reveal]');
      await expect(reveal).toBeVisible();
      await expect(reveal.getByRole('button', { name: PATRIMOINE.reveal.skip })).toBeVisible();
      await expect(reveal).toHaveAttribute('data-reveal-phase', 'revealed', { timeout: 6000 });
      const revealedCard = reveal.locator('[data-monument-reveal-card] article.exhibit');
      await expect(revealedCard).toBeVisible();
      await expect(reveal.getByRole('dialog')).toContainText(PATRIMOINE.reveal.revealedTitle);
      const revealedName = (await revealedCard.locator('h3').textContent())?.trim() ?? '';
      expect(revealedName.length, 'Le monument révélé doit être nommé').toBeGreaterThan(0);
      const continueButton = reveal.getByRole('button', { name: PATRIMOINE.reveal.continue });
      await expect(continueButton).toBeVisible();
      await expect(continueButton).toBeFocused();
      await continueButton.click();
      await expect(reveal).toBeHidden();

      const status = page.getByRole('status').filter({ hasText: 'Nouveau monument obtenu' });
      await expect(status).toBeVisible();
      await expect(drawSection).toContainText(PATRIMOINE.fragmentsLabel(0, 5));

      const ownedPlate = grid.locator('article.exhibit[data-owned="true"]');
      await expect(ownedPlate).toHaveCount(1);
      await expect(grid.locator('[data-monument-toggle="overlay"]')).toHaveCount(1);
      await expect(ownedPlate).toHaveAttribute('data-monument-mode', 'night');
      await expect(ownedPlate.locator('.monument-art--night')).toHaveCount(1);
      await expect(ownedPlate.locator('.monument-art--day')).toHaveCount(1);
      await expect(ownedPlate.getByRole('img', { name: 'Monument' })).toBeVisible();
      const name = (await ownedPlate.locator('h3').textContent())?.trim() ?? '';
      expect(name.length, 'Le monument obtenu doit être nommé').toBeGreaterThan(0);
      expect(name, 'La carte révélée est celle de la grille').toBe(revealedName);

      // La planche Monument compacte respecte le budget DOM.
      const nodes = await ownedPlate.evaluate((element) => {
        const descendants = element.querySelectorAll('*').length;
        const svgInternals = element.querySelectorAll('svg *').length;
        return descendants + 1 - svgInternals;
      });
      expect(nodes, `Planche Monument « ${name} » : ${nodes} nœuds`).toBeLessThanOrEqual(18);

      // Les données serveur du monument obtenu complètent les assertions de la fiche.
      const afterDraw = await monumentsState(page.request);
      expect(afterDraw.fragments).toBe(0);
      const monument = afterDraw.monuments.find((entry) => entry.owned && entry.nom === name);
      expect(
        monument,
        'GET /monuments doit marquer le monument obtenu comme possédé',
      ).toBeDefined();
      if (!monument) return;
      expect(monument).not.toHaveProperty('rarete');
      expect(monument).not.toHaveProperty('scoreBase');

      const ownedButton = grid.getByRole('button', {
        name: `${PATRIMOINE.openDetail(name)} — ${PATRIMOINE.ownedBadge}`,
      });
      await ownedButton.click();

      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('heading', { level: 2, name })).toBeVisible();
      await expect(dialog).toContainText(PATRIMOINE.descriptionLabel);
      await expect(dialog).toContainText(monument.description);
      await expect(dialog).toContainText(monument.departementNom ?? monument.codeDepartement);
      await expect(dialog).toContainText(monument.regionNom ?? monument.codeRegion);
      await expect(dialog.getByRole('img', { name: 'Monument' })).toBeVisible();
      await expect(dialog.getByText(/Rareté/i)).toHaveCount(0);
      await expect(dialog.getByText(/\bScore\b/i)).toHaveCount(0);
      await expect(dialog.getByText(/Édition 2026/)).toHaveCount(0);

      const dialogControl = dialog.getByRole('group', { name: PATRIMOINE.mode.groupLabel });
      await expect(dialogControl).toBeVisible();
      const dayButton = dialogControl.getByRole('button', { name: PATRIMOINE.mode.day });
      await expect(dayButton).toBeEnabled();
      await expect(
        dialogControl.getByRole('button', { name: PATRIMOINE.mode.night }),
      ).toHaveAttribute('aria-pressed', 'true');

      const dayLayer = dialog.locator('.monument-art--day');
      await expect(dayLayer).toHaveCount(1);
      const dayLayerOpacityMotion = await dayLayer.evaluate((element) => {
        const style = getComputedStyle(element);
        return { property: style.transitionProperty, duration: style.transitionDuration };
      });
      const opacityMotionProperties = dayLayerOpacityMotion.property
        .split(',')
        .map((part) => part.trim());
      const opacityMotionDurations = dayLayerOpacityMotion.duration
        .split(',')
        .map((part) => parseFloat(part));
      // Contrat « opacité seule » : aucun transform animé, seul l'opacité fond.
      expect(opacityMotionProperties).toEqual(['opacity']);
      expect(opacityMotionDurations[0] ?? 0).toBeGreaterThan(0);

      await dayButton.click();
      await expect(dialog.locator('article.exhibit')).toHaveAttribute('data-monument-mode', 'day');
      await expect(ownedPlate).toHaveAttribute('data-monument-mode', 'day');
      await expect(dayButton).toHaveAttribute('aria-pressed', 'true');
      await expect
        .poll(() => dayLayer.evaluate((element) => getComputedStyle(element).opacity))
        .toBe('1');

      const storedMode = await page.evaluate(() =>
        window.localStorage.getItem('hexamap.monument-mode'),
      );
      expect(storedMode).not.toBeNull();
      expect((JSON.parse(storedMode ?? '{}') as Record<string, string>)[monument.code]).toBe('day');

      await dialog.getByRole('button', { name: PATRIMOINE.detailClose }).click();
      await expect(dialog).toBeHidden();

      // La préférence survit au rechargement : la carte possédée reste en jour.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 1, name: PATRIMOINE.title })).toBeVisible();
      const reloadedGrid = page.getByRole('list', { name: PATRIMOINE.gridAriaLabel });
      const reloadedOwned = reloadedGrid.locator('article.exhibit[data-owned="true"]');
      await expect(reloadedOwned).toHaveCount(1);
      await expect(reloadedOwned).toHaveAttribute('data-monument-mode', 'day');
      await expect(reloadedOwned.locator('.monument-art--day')).toHaveCount(1);

      // Retour Nuit via l'overlay, sans ouvrir la fiche.
      const overlay = reloadedGrid.locator('[data-monument-toggle="overlay"]');
      await expect(overlay).toHaveCount(1);
      await expect(overlay).toHaveAttribute('aria-label', PATRIMOINE.mode.toggleLabel);
      await expect(overlay).toHaveAttribute('aria-pressed', 'true');
      await overlay.click();
      await expect(overlay).toHaveAttribute('aria-label', PATRIMOINE.mode.toggleLabel);
      await expect(overlay).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(reloadedOwned).toHaveAttribute('data-monument-mode', 'night');
      await expect
        .poll(() =>
          reloadedOwned
            .locator('.monument-art--day')
            .evaluate((element) => getComputedStyle(element).opacity),
        )
        .toBe('0');
      await expect
        .poll(() => page.evaluate(() => window.localStorage.getItem('hexamap.monument-mode')))
        .not.toContain(monument.code);

      // Plus de fragments : l'ouverture suivante est bloquée et expliquée.
      await expect(drawButton).toBeDisabled();
      await expect(drawSection).toContainText(PATRIMOINE.insufficient(0, 5));

      // 390 px : aucun débordement, cible tactile ≥ 44 px.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 1, name: PATRIMOINE.title })).toBeVisible();
      await expect(grid.getByRole('listitem')).toHaveCount(24);
      await expectNoOverflow(page);

      const box = await drawButton.boundingBox();
      expect(
        box?.height ?? 0,
        'Le bouton d’ouverture mesure au moins 44 px',
      ).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: 'test-results/patrimoine-390.png', fullPage: true });

      // Entrée par la feuille « Plus » mobile depuis une autre salle.
      await page.goto('/releve', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Plus', exact: true }).click();
      const sheet = page.getByRole('dialog', { name: 'Autres salles' });
      await expect(sheet).toBeVisible();
      const sheetLink = sheet.getByRole('link', { name: 'Le Patrimoine' });
      const sheetBox = await sheetLink.boundingBox();
      expect(
        sheetBox?.height ?? 0,
        'La cible de la feuille mobile fait au moins 44 px',
      ).toBeGreaterThanOrEqual(44);
      await sheetLink.click();
      await expect(page).toHaveURL(/\/patrimoine$/);
      await expect(page.getByRole('heading', { level: 1, name: PATRIMOINE.title })).toBeVisible();
    } finally {
      await cleanupPatrimoine(userId);
    }
  });

  test('patrimoine — Passer l’animation saute à la révélation sans perdre le résultat', async ({
    page,
  }) => {
    const userId = await accountUserId();
    await cleanupPatrimoine(userId);
    await seedFragments(userId, 5);

    try {
      await page.goto('/patrimoine', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 1, name: PATRIMOINE.title })).toBeVisible();
      await page.getByRole('button', { name: PATRIMOINE.draw }).click();

      const reveal = page.locator('[data-monument-reveal]');
      await expect(reveal).toBeVisible();
      await reveal.getByRole('button', { name: PATRIMOINE.reveal.skip }).click();
      await expect(reveal).toHaveAttribute('data-reveal-phase', 'revealed');
      await expect(reveal.locator('[data-monument-reveal-card] article.exhibit')).toBeVisible();

      const continueButton = reveal.getByRole('button', { name: PATRIMOINE.reveal.continue });
      await expect(continueButton).toBeVisible();
      await expect(continueButton).toBeFocused();
      await continueButton.click();
      await expect(reveal).toBeHidden();
      await expect(
        page.getByRole('status').filter({ hasText: 'Nouveau monument obtenu' }),
      ).toBeVisible();
    } finally {
      await cleanupPatrimoine(userId);
    }
  });

  test('patrimoine — mouvement réduit : la révélation démarre dévoilée', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const userId = await accountUserId();
    await cleanupPatrimoine(userId);
    await seedFragments(userId, 5);

    try {
      await page.goto('/patrimoine', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 1, name: PATRIMOINE.title })).toBeVisible();
      await page.getByRole('button', { name: PATRIMOINE.draw }).click();

      const reveal = page.locator('[data-monument-reveal]');
      await expect(reveal).toBeVisible();
      await expect(reveal).toHaveAttribute('data-reveal-phase', 'revealed');
      await expect(reveal.getByRole('button', { name: PATRIMOINE.reveal.skip })).toHaveCount(0);
      await expect(reveal.locator('[data-monument-reveal-card] article.exhibit')).toBeVisible();
      await expect(reveal.getByRole('button', { name: PATRIMOINE.reveal.continue })).toBeFocused();
      const animationName = await reveal
        .locator('.monument-reveal-card')
        .evaluate((element) => getComputedStyle(element).animationName);
      expect(animationName).toBe('none');

      await page.keyboard.press('Escape');
      await expect(reveal).toBeHidden();
    } finally {
      await cleanupPatrimoine(userId);
    }
  });

  test('patrimoine — l’état désactivé reste lisible et bloque l’ouverture', async ({ page }) => {
    // On neutralise le drapeau côté réponse seulement : `game_config` reste
    // intact pour les autres workers qui lisent la même base.
    await page.route('**/api/v1/monuments', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const state = (await response.json()) as MonumentsStateView;
      await route.fulfill({ response, json: { ...state, enabled: false } });
    });

    await page.goto('/patrimoine', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: PATRIMOINE.disabledTitle })).toBeVisible();
    await expect(page.getByRole('button', { name: PATRIMOINE.draw })).toBeDisabled();
    await expect(
      page.getByRole('list', { name: PATRIMOINE.gridAriaLabel }).getByRole('listitem'),
    ).toHaveCount(24);
  });
});
