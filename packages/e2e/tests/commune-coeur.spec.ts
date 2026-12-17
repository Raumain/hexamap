import { expect, type Page, test } from '@playwright/test';
import { createDb, sql } from '../../db/src/index';
import { readAccountFixture } from './fixtures/auth';

// P2 — La commune de cœur.
//
// Le compte principal du banc sert de support : le fichier prépare une commune
// de référence préfixée, choisit la commune de cœur sur `/compte`, vérifie la
// vitrine publique, la retire puis contrôle l'affichage mobile à 390 px. Tout
// est nettoyé en `finally`/`afterAll`.

const FIXTURE = {
  region: 'E2E-CC-R1',
  department: 'E2E-CC-D1',
  commune: 'E2E-CC-C1',
  communeNom: 'Commune E2E Cœur',
} as const;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('[e2e] DATABASE_URL est absente : la commune de cœur ne peut pas semer.');
  }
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

async function cleanupAccount(userId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .updateTable('user_profiles')
      .set({ commune_coeur_code: null })
      .where('user_id', '=', userId)
      .execute();
  } finally {
    await db.destroy();
  }
}

async function ensureFixture(): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db.deleteFrom('ref_communes').where('code_insee', '=', FIXTURE.commune).execute();
    await db.deleteFrom('ref_departements').where('code', '=', FIXTURE.department).execute();
    await db.deleteFrom('ref_regions').where('code', '=', FIXTURE.region).execute();

    await db
      .insertInto('ref_regions')
      .values({
        code: FIXTURE.region,
        nom: 'Région E2E Cœur',
        path_d: 'M10 10L20 10L20 20L10 20Z',
      })
      .execute();
    await db
      .insertInto('ref_departements')
      .values({
        code: FIXTURE.department,
        nom: 'Département E2E Cœur',
        code_region: FIXTURE.region,
        population: 100_000,
        path_d: 'M12 12L18 12L18 18L12 18Z',
      })
      .execute();
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: FIXTURE.commune,
        nom: FIXTURE.communeNom,
        code_departement: FIXTURE.department,
        code_region: FIXTURE.region,
        population: 100_000,
        rarete: 'COMMUNE',
        score_base: 100,
        path_d: 'M13 13L17 13L17 17L13 17Z',
      })
      .execute();
  } finally {
    await db.destroy();
  }
}

async function removeFixture(): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db.deleteFrom('ref_communes').where('code_insee', '=', FIXTURE.commune).execute();
    await db.deleteFrom('ref_departements').where('code', '=', FIXTURE.department).execute();
    await db.deleteFrom('ref_regions').where('code', '=', FIXTURE.region).execute();
  } finally {
    await db.destroy();
  }
}

async function expectNoOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, 'La salle ne doit pas déborder horizontalement').toBeLessThanOrEqual(0);
}

test.describe.configure({ mode: 'serial' });

test.describe('La commune de cœur', () => {
  let userId = '';

  test.beforeAll(async () => {
    await ensureFixture();
    userId = await accountUserId();
    await cleanupAccount(userId);
  });

  test.afterAll(async () => {
    if (userId) await cleanupAccount(userId);
    await removeFixture();
  });

  test('commune de cœur — choisir sur /compte, afficher sur la vitrine, puis retirer', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeVisible();

    const coeurSection = page.getByRole('region', { name: 'Commune de cœur' });
    await expect(coeurSection).toBeVisible();
    await expect(coeurSection).toContainText('Aucune commune de cœur choisie.');

    // 1. Recherche et choix de la commune de cœur.
    await page.getByLabel('Rechercher une commune de cœur').fill('Commune E2E Cœur');
    await page.getByRole('button', { name: `Choisir ${FIXTURE.communeNom}` }).click();
    await expect(coeurSection).toContainText(FIXTURE.communeNom);
    await expect(page.getByText(`Commune de cœur : ${FIXTURE.communeNom}.`)).toBeVisible();

    // 2. La vitrine publique affiche la commune de cœur.
    await page.goto(`/players/${userId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(page.getByText('Commune de cœur', { exact: true })).toBeVisible();
    await expect(page.getByText(FIXTURE.communeNom, { exact: true })).toBeVisible();

    // 3. Retrait de la commune de cœur.
    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Retirer la commune de cœur' }).click();
    await expect(page.getByRole('region', { name: 'Commune de cœur' })).toContainText(
      'Aucune commune de cœur choisie.',
    );
  });

  test('commune de cœur — accessible sur /compte et sans débordement à 390 px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Commune de cœur' })).toBeVisible();
    await expect(page.getByLabel('Rechercher une commune de cœur')).toBeVisible();
    await expectNoOverflow(page);
  });
});
