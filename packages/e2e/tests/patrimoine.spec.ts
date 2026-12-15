import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { PATRIMOINE } from '../../../apps/web/src/content/patrimoine';
import { createDb, sql } from '../../db/src/index';
import { RARITY_LABELS } from '../../shared/src/rarity';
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
  rarete: string;
  scoreBase: number;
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

async function setMonumentsEnabled(enabled: boolean): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await sql`
      update game_config
      set value = ${enabled}::text::jsonb
      where key = 'MONUMENTS_ENABLED'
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

      const drawButton = page.getByRole('button', { name: PATRIMOINE.draw });
      await expect(drawButton).toBeEnabled();
      await drawButton.click();

      const status = page.getByRole('status').filter({ hasText: 'Nouveau monument obtenu' });
      await expect(status).toBeVisible();
      await expect(drawSection).toContainText(PATRIMOINE.fragmentsLabel(0, 5));

      const ownedPlate = grid.locator('article.exhibit[data-owned="true"]');
      await expect(ownedPlate).toHaveCount(1);
      const name = (await ownedPlate.locator('h3').textContent())?.trim() ?? '';
      expect(name.length, 'Le monument obtenu doit être nommé').toBeGreaterThan(0);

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
      await expect(dialog).toContainText(
        RARITY_LABELS[monument.rarete as keyof typeof RARITY_LABELS],
      );
      await expect(dialog).toContainText(new Intl.NumberFormat('fr-FR').format(monument.scoreBase));
      await expect(dialog.getByText(/Édition 2026/)).toHaveCount(0);

      await dialog.getByRole('button', { name: PATRIMOINE.detailClose }).click();
      await expect(dialog).toBeHidden();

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

  test('patrimoine — l’état désactivé reste lisible et bloque l’ouverture', async ({ page }) => {
    await setMonumentsEnabled(false);
    try {
      await page.goto('/patrimoine', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: PATRIMOINE.disabledTitle })).toBeVisible();
      await expect(page.getByRole('button', { name: PATRIMOINE.draw })).toBeDisabled();
      await expect(
        page.getByRole('list', { name: PATRIMOINE.gridAriaLabel }).getByRole('listitem'),
      ).toHaveCount(24);
    } finally {
      await setMonumentsEnabled(true);
    }
  });
});
