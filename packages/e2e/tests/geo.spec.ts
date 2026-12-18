import { expect, test } from '@playwright/test';
import { createDb } from '../../db/src/index';

// Les pages géographiques se prouvent dans un navigateur : un lien qui mène
// quelque part, un classement dans l'ordre du serveur, et une page qui tient à
// 390 px. Le référentiel semé est **numérique** — la route refuse un code qui ne
// l'est pas, et les fixtures `E2E-*` du banc ne sont pas des codes de région.

const REGION = '96';
const DEPARTEMENT = '961';

const db = createDb(process.env.DATABASE_URL ?? '');

test.beforeAll(async () => {
  await db.deleteFrom('ref_communes').where('code_departement', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION).execute();

  await db
    .insertInto('ref_regions')
    .values({
      code: REGION,
      nom: 'Région E2E Géo',
      path_d: 'M10 10L20 10L20 20L10 20Z',
    })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT,
      nom: 'Département E2E Géo',
      code_region: REGION,
      population: 480_000,
      path_d: 'M12 12L18 12L18 18L12 18Z',
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: '96101',
        nom: 'Petite Commune E2E',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 350,
        rarete: 'COMMUNE',
        score_base: 400,
        path_d: 'M13 13L14 13L14 14L13 14Z',
      },
      {
        code_insee: '96102',
        nom: 'Grande Commune E2E',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 260_000,
        rarete: 'MYTHIQUE',
        score_base: 3_500,
        path_d: 'M14 14L15 14L15 15L14 15Z',
      },
      {
        code_insee: '96103',
        nom: 'Commune Moyenne E2E',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 9_000,
        rarete: 'RARE',
        score_base: 1_600,
        path_d: 'M15 15L16 15L16 16L15 16Z',
      },
    ])
    .execute();
});

test.afterAll(async () => {
  await db.deleteFrom('ref_communes').where('code_departement', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION).execute();
  await db.destroy();
});

test('geo — une région mène à ses communes, sans session', async ({ page }) => {
  await page.goto('/regions');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Les régions de France');

  const region = page.getByRole('link', { name: 'Région E2E Géo' });
  await expect(region).toBeVisible();
  await region.click();

  await expect(page).toHaveURL(new RegExp(`/regions/${REGION}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Région E2E Géo');
  await expect(page.locator('[data-geo-stats]')).toContainText(
    'Aucun joueur n’a encore découvert de commune de cette région.',
  );

  // Le classement est celui du serveur : la plus cotée d'abord, jamais un tri
  // du navigateur.
  const communes = page.locator('[data-geo-communes] > li');
  await expect(communes).toHaveCount(3);
  await expect(communes.first()).toContainText('Grande Commune E2E');

  await page.getByRole('link', { name: 'Département E2E Géo' }).click();

  await expect(page).toHaveURL(new RegExp(`/departements/${DEPARTEMENT}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Département E2E Géo');
  await expect(page.locator('[data-geo-stats]')).toContainText(
    'Aucun joueur n’a encore découvert de commune de ce département.',
  );
  await expect(page).toHaveTitle(/Département E2E Géo/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    new RegExp(`/departements/${DEPARTEMENT}$`),
  );

  await page.screenshot({ path: 'test-results/geo-departement-1280.png', fullPage: true });
});

test('geo — la page tient à 390 px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/departements/${DEPARTEMENT}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Département E2E Géo');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow, 'La page ne doit pas déborder horizontalement').toBe(false);

  await page.screenshot({ path: 'test-results/geo-departement-390.png', fullPage: true });
});
