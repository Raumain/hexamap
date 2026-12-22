import type { Page } from '@playwright/test';
import { COMPLETION_REWARDS } from '../../../apps/web/src/content/completion';
import { cleanupCompletionFixture, prepareCompletionFixture } from '../fixtures/completion-fixture';
import { expect, test } from '../fixtures/test';

// Phase P0.5 / B18 — les récompenses de complétion département/région dans L'Atlas.
//
// La fixture rend un département du référentiel E2E entièrement possédé par le
// compte du banc. La section liste alors les paliers 10/25/50/75/100 %, le
// bouton « Réclamer » appelle l'API, le succès annonce le total crédité et
// l'historique replié recueille les lignes réclamées — sans rechargement de la
// page.

test.describe.configure({ mode: 'serial' });

interface SessionSnapshot {
  id: string;
  currency: number;
}

async function readSession(page: Page): Promise<SessionSnapshot> {
  const response = await page.request.get('/api/auth/get-session');
  expect(response.ok()).toBe(true);
  const body = (await response.json()) as {
    user?: { id?: unknown; currency?: unknown } | null;
  };
  const id = body.user?.id;
  if (typeof id !== 'string' || id.length === 0) {
    throw new Error('Session E2E sans identifiant utilisateur.');
  }
  const currency = typeof body.user?.currency === 'number' ? body.user.currency : 0;
  return { id, currency };
}

function completionSection(page: Page) {
  return page.getByRole('region', { name: COMPLETION_REWARDS.title });
}

test('récompenses de complétion — réclamer met à jour l’écran et la bourse sans rechargement', async ({
  page,
}) => {
  await page.goto('/atlas');
  await expect(page.getByRole('heading', { level: 1, name: "L'Atlas" })).toBeVisible();

  const session = await readSession(page);
  const fixture = await prepareCompletionFixture(session.id);

  try {
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: "L'Atlas" })).toBeVisible();

    const section = completionSection(page);
    await expect(section).toBeVisible();
    await expect(section.getByText(COMPLETION_REWARDS.title)).toBeVisible();

    const row = section
      .getByRole('listitem')
      .filter({ hasText: fixture.code })
      .filter({ hasText: 'palier 100 %' });
    await expect(row).toBeVisible();
    await expect(row).toContainText(fixture.nom);
    await expect(row).toContainText('20 écus');

    const claimButton = row.getByRole('button', {
      name: COMPLETION_REWARDS.claim,
      exact: true,
    });
    await expect(claimButton).toBeEnabled();
    const box = await claimButton.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

    // Marqueur de document : s'il survit, l'écran ne s'est pas rechargé.
    await page.evaluate(() => {
      document.documentElement.dataset.completionMarker = 'survived';
    });

    const responsePromise = page.waitForResponse(
      (candidate) =>
        candidate.request().method() === 'POST' &&
        new URL(candidate.url()).pathname === '/api/v1/completion/rewards/claim',
    );
    await claimButton.click();

    const response = await responsePromise;
    expect(response.ok()).toBe(true);
    const claim = (await response.json()) as {
      claimed: Array<{
        kind: string;
        code: string;
        nom: string;
        tier: number;
        rewardEcus: number;
      }>;
      totalEcus: number;
    };
    expect(
      claim.claimed.some(
        (reward) =>
          reward.kind === 'DEPARTEMENT' &&
          reward.code === `${fixture.code}:100` &&
          reward.tier === 100,
      ),
    ).toBe(true);
    expect(claim.totalEcus).toBeGreaterThanOrEqual(50);

    // Le succès est annoncé dans la zone vivante, avec le total crédité.
    await expect(section.locator('[aria-live="polite"]')).toHaveText(
      COMPLETION_REWARDS.success(claim.totalEcus),
    );

    // Il n'y a plus rien à réclamer : la phrase calme remplace la liste.
    await expect(section.getByText(COMPLETION_REWARDS.empty)).toBeVisible();

    // L'historique est replié par défaut, puis nomme la récompense obtenue.
    const history = section.locator('details');
    await expect(history).toBeVisible();
    expect(await history.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(false);
    const summary = history.locator('summary');
    await expect(summary).toHaveText(
      new RegExp(COMPLETION_REWARDS.historySummary(claim.claimed.length).replace(/[()]/g, '\\$&')),
    );
    await summary.click();
    expect(await history.evaluate((node) => (node as HTMLDetailsElement).open)).toBe(true);
    await expect(history.getByText(fixture.nom).first()).toBeVisible();
    await expect(history.getByText(/^Obtenue le /).first()).toBeVisible();

    expect(await page.evaluate(() => document.documentElement.dataset.completionMarker)).toBe(
      'survived',
    );

    // La session (bourse) a été invalidée : le solde affiché suit le crédit.
    const expectedBalance = session.currency + claim.totalEcus;
    const balanceText = `${new Intl.NumberFormat('fr-FR').format(expectedBalance)} écus`;
    await expect(page.locator('aside').first().getByText(balanceText)).toBeVisible();
  } finally {
    await cleanupCompletionFixture(session.id, fixture);
  }
});

test.describe('mobile — 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('la section des récompenses ne déborde pas horizontalement', async ({ page }) => {
    await page.goto('/atlas');
    await expect(page.getByRole('heading', { level: 1, name: "L'Atlas" })).toBeVisible();

    const session = await readSession(page);
    const fixture = await prepareCompletionFixture(session.id);

    try {
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: "L'Atlas" })).toBeVisible();

      const section = completionSection(page);
      await expect(section).toBeVisible();
      const row = section
        .getByRole('listitem')
        .filter({ hasText: fixture.code })
        .filter({ hasText: 'palier 100 %' });
      await expect(row).toBeVisible();
      await expect(row).toContainText('20 écus');

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(
        overflow,
        'Débordement horizontal sur /atlas avec les récompenses',
      ).toBeLessThanOrEqual(0);
    } finally {
      await cleanupCompletionFixture(session.id, fixture);
    }
  });
});
