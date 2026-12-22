import type { BrowserContext } from '@playwright/test';
import { createDb, sql } from '../../db/src/index';
import { MELT_DAILY_CAP_DEFAULT, MELT_SIZE } from '../../shared/src/melt';
import { RARITY_LABELS } from '../../shared/src/rarity';
import { expect, test } from '../fixtures/test';

// P1.4 — la fonte des doublons.
//
// Le compte principal du banc sert de support : les cartes semées portent le
// préfixe `E2E-MELT-RARE-` et un `acquired_at` en 2025, antérieur à toute carte
// du compte. Les exemplaires éligibles ajoutés sont ainsi consommés en priorité,
// et le compteur de la rareté baisse exactement de MELT_SIZE (cinq). Le journal
// `duplicate_melt_events` est purgé avant et après pour rendre le banc rejouable.

const REF_PREFIX = 'E2E-MELT-RARE-';
const SEED_REFS = [
  { refCode: `${REF_PREFIX}1`, copies: 4 },
  { refCode: `${REF_PREFIX}2`, copies: 4 },
  { refCode: `${REF_PREFIX}3`, copies: 3 },
  { refCode: `${REF_PREFIX}4`, copies: 3 },
] as const;
const SEED_CATEGORY = 'COMMUNE';
const SEED_RARITY = 'RARE';
const SEED_SCORE = 750;

interface MeltRarityView {
  rarity: string;
  eligible: number;
  required: number;
  canMelt: boolean;
}

interface MeltStateView {
  enabled: boolean;
  dailyCap: number;
  usedToday: number;
  remainingToday: number;
  rarities: MeltRarityView[];
}

interface ChargesView {
  charges: number;
  bonusCharges: number;
  cap: number;
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('[e2e] DATABASE_URL est absente : la fonte ne peut pas semer.');
  return url;
}

async function sessionUserId(context: BrowserContext): Promise<string> {
  const response = await context.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as { user: { id: string } | null };
  expect(body.user?.id).toBeTruthy();
  return body.user?.id ?? '';
}

async function clearSeededCards(userId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', userId)
      .where('ref_code', 'like', `${REF_PREFIX}%`)
      .execute();
  } finally {
    await db.destroy();
  }
}

async function clearMeltEvents(userId: string): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    await db.deleteFrom('duplicate_melt_events').where('user_id', '=', userId).execute();
  } finally {
    await db.destroy();
  }
}

async function seedMeltCards(userId: string): Promise<void> {
  await clearSeededCards(userId);
  const db = createDb(databaseUrl());
  const start = Date.UTC(2025, 0, 1, 0, 0, 0);
  let offset = 0;
  try {
    for (const group of SEED_REFS) {
      for (let copy = 0; copy < group.copies; copy += 1) {
        await db
          .insertInto('user_cards')
          .values({
            user_id: userId,
            category: SEED_CATEGORY,
            ref_code: group.refCode,
            rarity: SEED_RARITY,
            score: SEED_SCORE,
            acquired_at: new Date(start + offset * 60_000),
            locked: false,
          })
          .execute();
        offset += 1;
      }
    }
  } finally {
    await db.destroy();
  }
}

async function setMeltEnabled(enabled: boolean): Promise<void> {
  const db = createDb(databaseUrl());
  try {
    if (enabled) {
      await sql`update game_config set value = 'true'::jsonb where key = 'DUPLICATE_MELT_ENABLED'`.execute(
        db,
      );
    } else {
      await sql`update game_config set value = 'false'::jsonb where key = 'DUPLICATE_MELT_ENABLED'`.execute(
        db,
      );
    }
  } finally {
    await db.destroy();
  }
}

async function meltState(request: BrowserContext['request']): Promise<MeltStateView> {
  const response = await request.get('/api/v1/atelier/melt');
  expect(response.ok()).toBe(true);
  return (await response.json()) as MeltStateView;
}

async function charges(request: BrowserContext['request']): Promise<ChargesView> {
  const response = await request.get('/api/v1/charges');
  expect(response.ok()).toBe(true);
  return (await response.json()) as ChargesView;
}

function eligibleText(eligible: number, required: number): string {
  const noun = eligible > 1 ? 'éligibles' : 'éligible';
  return `${eligible} ${noun} / ${required} requis`;
}

function meltButtonName(rarity: string): string {
  return `Fonte de ${MELT_SIZE} doubles ${rarity} → 1 charge`;
}

test.describe.configure({ mode: 'serial' });

test.describe('La fonte des doublons', () => {
  test(`atelier — fondre ${MELT_SIZE} doubles RARE crédite une charge et met la salle à jour`, async ({
    page,
  }) => {
    const userId = await sessionUserId(page.context());
    await clearMeltEvents(userId);
    await seedMeltCards(userId);

    try {
      const before = await meltState(page.request);
      expect(before.enabled).toBe(true);
      const rareBefore = before.rarities.find((entry) => entry.rarity === SEED_RARITY);
      expect(rareBefore?.eligible ?? 0).toBeGreaterThanOrEqual(MELT_SIZE);
      if (!rareBefore) throw new Error('La rareté RARE doit être rendue par GET /atelier/melt.');
      const beforeCharges = await charges(page.request);

      await page.goto('/atelier', { waitUntil: 'domcontentloaded' });

      const section = page.getByRole('region', { name: 'Fondre les doublons' });
      await expect(section).toBeVisible();
      await expect(section).toContainText('premier exemplaire libre de chaque référence');

      const rareLabel = RARITY_LABELS.RARE;
      const rareRow = section.getByRole('region', { name: rareLabel, exact: true });
      await expect(rareRow).toBeVisible();
      await expect(rareRow).toContainText(eligibleText(rareBefore.eligible, rareBefore.required));
      await expect(section).toContainText(`Aujourd’hui : 0 fontes / ${MELT_DAILY_CAP_DEFAULT}`);

      // Une rareté insuffisante garde son bouton désactivé, et le refus serveur
      // porte bien `MELT_NOT_ENOUGH` sans rien écrire.
      const insufficient = before.rarities.find(
        (entry) => !entry.canMelt && entry.eligible < entry.required,
      );
      expect(insufficient, 'Une rareté insuffisante doit être présente.').toBeDefined();
      if (!insufficient) return;

      const insufficientLabel = RARITY_LABELS[insufficient.rarity as keyof typeof RARITY_LABELS];
      const insufficientRow = section.getByRole('region', {
        name: insufficientLabel,
        exact: true,
      });
      await expect(
        insufficientRow.getByRole('button', { name: meltButtonName(insufficientLabel) }),
      ).toBeDisabled();

      const refused = await page.request.post('/api/v1/atelier/melt', {
        data: { rarity: insufficient.rarity },
      });
      expect(refused.status()).toBe(409);
      expect(((await refused.json()) as { code: string }).code).toBe('MELT_NOT_ENOUGH');

      // Accessibilité clavier : le bouton se focalise, Entrée ouvre la
      // confirmation, Annuler referme sans écrire.
      const rareButton = rareRow.getByRole('button', { name: meltButtonName(rareLabel) });
      await expect(rareButton).toBeEnabled();
      await rareButton.focus();
      await expect(rareButton).toBeFocused();
      await page.keyboard.press('Enter');

      const confirmButton = rareRow.getByRole('button', {
        name: `Confirmer la fonte de ${MELT_SIZE} doubles ${rareLabel} en 1 charge`,
      });
      await expect(confirmButton).toBeVisible();
      await expect(rareRow).toContainText(
        `Fondre ${MELT_SIZE} doubles ${rareLabel} en 1 charge bonus ?`,
      );
      await rareRow.getByRole('button', { name: 'Annuler' }).click();
      await expect(rareButton).toBeVisible();

      // Fonte réelle en deux temps.
      await rareButton.click();
      await confirmButton.click();

      const status = page.getByRole('status').filter({ hasText: 'Fonte réussie' });
      await expect(status).toContainText(`${MELT_SIZE} doubles ${rareLabel} fondus`);
      await expect(status).toContainText('+1 charge');

      const afterEligible = rareBefore.eligible - MELT_SIZE;
      await expect(rareRow).toContainText(eligibleText(afterEligible, rareBefore.required));
      await expect(section).toContainText(`Aujourd’hui : 1 fonte / ${MELT_DAILY_CAP_DEFAULT}`);

      const after = await meltState(page.request);
      const rareAfter = after.rarities.find((entry) => entry.rarity === SEED_RARITY);
      expect(rareAfter?.eligible).toBe(afterEligible);
      expect(after.usedToday).toBe(1);
      expect(after.remainingToday).toBe(MELT_DAILY_CAP_DEFAULT - 1);

      const afterCharges = await charges(page.request);
      expect(afterCharges.bonusCharges).toBe(beforeCharges.bonusCharges + 1);

      const rareButtonAfter = rareRow.getByRole('button', { name: meltButtonName(rareLabel) });
      if (rareAfter?.canMelt) await expect(rareButtonAfter).toBeEnabled();
      else await expect(rareButtonAfter).toBeDisabled();

      // 390 px : pas de débordement horizontal, cible tactile ≥ 44 px.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(section).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(
        overflow,
        'La fonte ne doit pas déborder horizontalement à 390 px',
      ).toBeLessThanOrEqual(0);

      const rareRow390 = section.getByRole('region', { name: rareLabel, exact: true });
      const box = await rareRow390
        .getByRole('button', { name: meltButtonName(rareLabel) })
        .boundingBox();
      expect(
        box?.height ?? 0,
        'Le bouton de fonte doit mesurer au moins 44 px',
      ).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: 'test-results/melt-390.png', fullPage: true });
    } finally {
      await clearSeededCards(userId);
      await clearMeltEvents(userId);
    }
  });

  test('atelier — la fonte désactivée montre un état dédié', async ({ page }) => {
    await setMeltEnabled(false);
    try {
      await page.goto('/atelier', { waitUntil: 'domcontentloaded' });

      const section = page.getByRole('region', { name: 'Fondre les doublons' });
      await expect(section).toBeVisible();
      await expect(
        section.getByRole('heading', { name: 'La fonte des doublons est désactivée.' }),
      ).toBeVisible();
      await expect(section.getByRole('button', { name: /^Fonte de/ })).toHaveCount(0);
      await expect(section).not.toContainText('Aujourd’hui');
    } finally {
      await setMeltEnabled(true);
    }
  });
});
