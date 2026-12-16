import { expect, type Page, test } from '@playwright/test';
import { createDb, sql } from '../../db/src/index';
import { readAccountFixture } from './fixtures/auth';

// P2 — Le Passeport du cartographe et la commune de cœur.
//
// Le compte principal du banc sert de support : le fichier prépare une commune
// de référence préfixée, ajoute, modifie et supprime une étape, choisit la
// commune de cœur sur `/compte`, vérifie la vitrine publique puis la navigation
// mobile à 390 px. Tout est nettoyé en `finally`/`afterAll`.

const FIXTURE = {
  region: 'E2E-PASS-R1',
  department: 'E2E-PASS-D1',
  commune: 'E2E-PASS-C1',
  communeNom: 'Commune E2E Passeport',
} as const;

const NOTE = 'Balade E2E au fil de l’eau';
const NOTE_UPDATED = 'Balade E2E modifiée';

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL est absente : le Passeport ne peut pas semer.');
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
    await db.deleteFrom('travel_entries').where('user_id', '=', userId).execute();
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
    await db.deleteFrom('travel_entries').where('code_insee', '=', FIXTURE.commune).execute();
    await db.deleteFrom('ref_communes').where('code_insee', '=', FIXTURE.commune).execute();
    await db.deleteFrom('ref_departements').where('code', '=', FIXTURE.department).execute();
    await db.deleteFrom('ref_regions').where('code', '=', FIXTURE.region).execute();

    await db
      .insertInto('ref_regions')
      .values({
        code: FIXTURE.region,
        nom: 'Région E2E Passeport',
        path_d: 'M10 10L20 10L20 20L10 20Z',
      })
      .execute();
    await db
      .insertInto('ref_departements')
      .values({
        code: FIXTURE.department,
        nom: 'Département E2E Passeport',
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
    await db.deleteFrom('travel_entries').where('code_insee', '=', FIXTURE.commune).execute();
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

test.describe('Le Passeport du cartographe', () => {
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

  test('passeport — ajouter, modifier et supprimer une étape, puis choisir la commune de cœur', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/passeport', { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('heading', { level: 1, name: 'Mon Passeport' })).toBeVisible();
    await expect(page.getByText('Aucune commune visitée pour le moment.')).toBeVisible();

    // 1. Recherche, sélection, date et note : l'étape est ajoutée.
    await page.getByLabel('Rechercher une commune').fill('Commune E2E Passeport');
    await page.getByRole('button', { name: FIXTURE.communeNom, exact: true }).click();
    await page.getByLabel('Date de visite').fill('2026-01-15');
    await page.getByLabel('Note (facultative)').fill(NOTE);
    await page.getByRole('button', { name: /Ajouter/ }).click();

    const list = page.getByRole('list', { name: 'Liste des communes visitées' });
    await expect(list.getByRole('heading', { name: FIXTURE.communeNom })).toBeVisible();
    await expect(list.getByText(NOTE)).toBeVisible();
    await expect(page.getByText('1 commune', { exact: true })).toBeVisible();
    await expect(page.getByText('1 département', { exact: true })).toBeVisible();
    await expect(page.getByText('1 région', { exact: true })).toBeVisible();

    // 2. Modification : l'upsert remplace la date et la note sans doublon.
    await page.getByRole('button', { name: `Modifier ${FIXTURE.communeNom}` }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Modifier une étape' })).toBeVisible();
    await page.getByLabel('Date de visite').fill('2026-01-16');
    await page.getByLabel('Note (facultative)').fill(NOTE_UPDATED);
    await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();

    await expect(page.getByText(NOTE_UPDATED)).toBeVisible();
    await expect(page.getByText('16 janvier 2026')).toBeVisible();
    await expect(list.getByRole('listitem')).toHaveCount(1);

    // 3. Suppression : la liste redevient vide et les compteurs retombent à zéro.
    await page.getByRole('button', { name: `Supprimer ${FIXTURE.communeNom}` }).click();
    await expect(page.getByText('Aucune commune visitée pour le moment.')).toBeVisible();
    await expect(page.getByText('0 commune', { exact: true })).toBeVisible();

    // 4. Commune de cœur sur /compte.
    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeVisible();
    const coeurSection = page.getByRole('region', { name: 'Commune de cœur' });
    await expect(coeurSection).toBeVisible();
    await expect(coeurSection).toContainText('Aucune commune de cœur choisie.');

    await page.getByLabel('Rechercher une commune de cœur').fill('Commune E2E Passeport');
    await page.getByRole('button', { name: `Choisir ${FIXTURE.communeNom}` }).click();
    await expect(coeurSection).toContainText(FIXTURE.communeNom);
    await expect(page.getByText(`Commune de cœur : ${FIXTURE.communeNom}.`)).toBeVisible();

    // 5. La vitrine publique affiche la commune de cœur.
    await page.goto(`/players/${userId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await expect(page.getByText('Commune de cœur', { exact: true })).toBeVisible();
    await expect(page.getByText(FIXTURE.communeNom, { exact: true })).toBeVisible();

    // 6. Retrait de la commune de cœur.
    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Retirer la commune de cœur' }).click();
    await expect(page.getByRole('region', { name: 'Commune de cœur' })).toContainText(
      'Aucune commune de cœur choisie.',
    );
  });

  test('passeport — accessible depuis la feuille mobile et sans débordement à 390 px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/releve', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Plus', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Autres salles' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('link', { name: 'Mon Passeport' }).click();

    await expect(page).toHaveURL(/\/passeport$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Mon Passeport' })).toBeVisible();
    await expectNoOverflow(page);

    await page.goto('/compte', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Commune de cœur' })).toBeVisible();
    await expectNoOverflow(page);
  });
});
