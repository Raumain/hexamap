import type { Page } from '@playwright/test';
import { createDb } from '../../db/src/index';
import { isReferralCode } from '../../shared/src/referral';
import { expect, test } from '../fixtures/test';

// Phase 6 — mise en scène de la révélation et partage.
//
// Le compte de démonstration (storageState du globalSetup) porte les parcours
// authentifiés ; le cas anonyme ouvre son propre contexte. Le son est observé
// par un espion sur `AudioContext.prototype.createOscillator` : aucun haut-parleur
// n'est requis, et le moteur réel continue de fonctionner.

const TIMEOUT = 30_000;
const REFERRAL_LINK = /\/register\?ref=([a-km-np-z2-9]{10})$/;
const SOUND_KEY = 'hexamap.sound';

// Bruit déjà documenté par le banc (certificat de l'AC interne, 404 attendu de
// `/tickets/current` sans bordereau actif).
const EXPECTED_CONSOLE_NOISE = new Set([
  'An SSL certificate error occurred when fetching the script.',
  'Failed to load resource: the server responded with a status of 404 ()',
]);

interface AudioSpyState {
  oscillators: number;
}

async function installAudioSpy(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const holder = window as unknown as { __revealAudioSpy?: { oscillators: number } };
    holder.__revealAudioSpy = { oscillators: 0 };
    const Original =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Original) return;
    const originalCreateOscillator = Original.prototype.createOscillator;
    Original.prototype.createOscillator = function (this: AudioContext) {
      if (holder.__revealAudioSpy) holder.__revealAudioSpy.oscillators += 1;
      return originalCreateOscillator.call(this);
    };
  });
}

async function oscillatorCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (window as unknown as { __revealAudioSpy?: AudioSpyState }).__revealAudioSpy?.oscillators ??
      0,
  );
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !EXPECTED_CONSOLE_NOISE.has(message.text())) {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    const status = response.status();
    if (status < 400) return;
    const pathname = new URL(response.url()).pathname;
    if (status === 404 && pathname === '/api/v1/tickets/current') return;
    errors.push(`HTTP ${status} ${pathname}`);
  });
  return errors;
}

async function sessionUserId(page: Page): Promise<string | null> {
  const response = await page.request.get('/api/auth/get-session');
  if (!response.ok()) return null;
  const body = (await response.json()) as { user?: { id?: string } | null };
  return body.user?.id ?? null;
}

/**
 * Un compte neuf peut avoir épuisé son carnet pendant le globalSetup. On ne
 * touche à la base que lorsque le solde est réellement vide, et on crédite le
 * second seau (hors plafond) d'une unité pour ouvrir un bordereau.
 */
async function ensureScratchCharge(page: Page): Promise<void> {
  const current = await page.request.get('/api/v1/tickets/current');
  if (current.status() !== 404) return;

  const chargesResponse = await page.request.get('/api/v1/charges');
  if (chargesResponse.ok()) {
    const charges = (await chargesResponse.json()) as {
      charges?: number;
      bonusCharges?: number;
    };
    if ((charges.charges ?? 0) + (charges.bonusCharges ?? 0) > 0) return;
  }

  const url = process.env.DATABASE_URL;
  const userId = await sessionUserId(page);
  if (!url || !userId) {
    throw new Error('[e2e] Impossible de créditer une charge pour le bordereau de révélation.');
  }

  const db = createDb(url);
  try {
    await db
      .updateTable('user_scratch_charges')
      .set({ bonus_charges: 2 })
      .where('user_id', '=', userId)
      .execute();
  } finally {
    await db.destroy();
  }
}

async function openScratchableTicket(page: Page): Promise<void> {
  await ensureScratchCharge(page);
  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();

  const resume = page.getByRole('link', { name: 'Reprendre mon ticket' });
  const obtain = page.getByRole('button', { name: /Obtenir un ticket/ });
  await expect(resume.or(obtain).first()).toBeVisible({ timeout: TIMEOUT });

  if ((await resume.count()) > 0) {
    await resume.first().click();
  } else {
    await obtain.first().click();
  }

  await expect(page.getByRole('group', { name: 'Grille du ticket' })).toBeVisible({
    timeout: TIMEOUT,
  });
}

async function scratchOneCell(page: Page): Promise<boolean> {
  const scratchable = page.getByRole('button', { name: /^Case \d+, non révélée$/ });
  const before = await scratchable.count();
  if (before === 0) return false;

  const cell = scratchable.first();
  await cell.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => scratchable.count(), { timeout: 15_000 }).toBeLessThan(before);
  return true;
}

async function dismissCelebration(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  if ((await dialog.count()) === 0) return;
  const close = dialog.getByRole('button', { name: 'Fermer' });
  if ((await close.count()) > 0) await close.first().click();
  await expect(dialog).toBeHidden();
}

async function openFirstRevealedCardModal(page: Page): Promise<void> {
  const board = page.getByRole('group', { name: 'Grille du ticket' });
  const opener = board
    .locator('div:has(> button[aria-haspopup="dialog"]):has(article)')
    .locator('> button[aria-haspopup="dialog"]')
    .first();
  await expect(opener).toBeVisible();
  await opener.click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

async function installNativeShare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    interface Payload {
      text: string;
      title: string;
      fileCount: number;
    }
    const holder = window as unknown as {
      __revealShared?: Payload;
      __revealShareCalls?: number;
    };
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (payload: { files?: File[]; text?: string; title?: string }) => {
        holder.__revealShareCalls = (holder.__revealShareCalls ?? 0) + 1;
        holder.__revealShared = {
          text: payload.text ?? '',
          title: payload.title ?? '',
          fileCount: payload.files?.length ?? 0,
        };
      },
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => undefined,
      },
    });
  });
}

/* ── 1. Setup : silence au chargement, réglage visible ───────────────────── */

test('révélation — aucun son au chargement et réglage sonore visible dans Mon compte', async ({
  page,
}) => {
  await installAudioSpy(page);
  const errors = watchErrors(page);

  await page.goto('/releve');
  await expect(page.getByRole('heading', { name: 'Le relevé topographique' })).toBeVisible();
  expect(await oscillatorCount(page), 'Aucun son au chargement du Relevé').toBe(0);

  await page.goto('/compte');
  await expect(page.getByRole('heading', { level: 1, name: 'Mon compte' })).toBeVisible();
  const toggle = page.getByRole('button', { name: /retours sonores/i });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await oscillatorCount(page), 'Aucun son au chargement du compte').toBe(0);
  expect(
    await page.evaluate((key) => window.localStorage.getItem(key), SOUND_KEY),
    'La préférence est absente par défaut',
  ).toBeNull();

  expect(errors).toEqual([]);
});

/* ── 2. Happy path : animation de révélation et silence par défaut ────────── */

test('révélation — une case révélée reçoit sa classe d’animation, sans son si le réglage est inactif', async ({
  page,
}) => {
  await installAudioSpy(page);
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await openScratchableTicket(page);
  const board = page.getByRole('group', { name: 'Grille du ticket' });
  const animatedBefore = await board.locator('.reveal-plate').count();

  const scratched = await scratchOneCell(page);
  expect(scratched, 'Un bordereau actif doit offrir une case à gratter').toBe(true);

  await expect
    .poll(() => board.locator('.reveal-plate').count(), { timeout: 15_000 })
    .toBeGreaterThan(animatedBefore);

  const animationName = await board
    .locator('.reveal-plate')
    .first()
    .evaluate((node) => getComputedStyle(node).animationName);
  expect(animationName).toContain('reveal-plate');
  expect(await oscillatorCount(page), 'Réglage inactif : aucun son de révélation').toBe(0);

  await dismissCelebration(page);
  const opener = board
    .locator('div:has(> button[aria-haspopup="dialog"])')
    .locator('> button[aria-haspopup="dialog"]')
    .first();
  await expect(opener).toBeVisible();
  await opener.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 2 })).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();

  expect(errors).toEqual([]);
});

/* ── 3. Préférence : persistance, mise en œuvre immédiate, sans autoplay ──── */

test('révélation — le réglage persiste et le son ne part qu’au grattage suivant', async ({
  page,
}) => {
  await installAudioSpy(page);
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await page.goto('/compte');
  const toggle = page.getByRole('button', { name: /retours sonores/i });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate((key) => window.localStorage.getItem(key), SOUND_KEY),
    'La préférence est écrite dans la clé unifiée',
  ).toBe('true');

  await page.reload();
  await expect(page.getByRole('button', { name: /retours sonores/i })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(
    await page.evaluate((key) => window.localStorage.getItem(key), SOUND_KEY),
    'La préférence survit au rechargement',
  ).toBe('true');
  expect(await oscillatorCount(page), 'Aucun son au chargement après activation').toBe(0);

  await openScratchableTicket(page);
  expect(await oscillatorCount(page), 'Aucun autoplay à l’ouverture du bordereau').toBe(0);

  const maxAttempts = 6;
  let sounded = false;
  for (let attempt = 0; attempt < maxAttempts && !sounded; attempt += 1) {
    const scratched = await scratchOneCell(page);
    if (!scratched) break;
    try {
      await expect.poll(() => oscillatorCount(page), { timeout: 5_000 }).toBeGreaterThan(0);
      sounded = true;
    } catch {
      sounded = false;
    }
  }

  expect(sounded, 'Le premier grattage après activation joue le ton de révélation').toBe(true);
  expect(errors).toEqual([]);
});

/* ── 4. Mouvement réduit ─────────────────────────────────────────────────── */

test('révélation — prefers-reduced-motion retire l’animation et le son, la modale reste lisible', async ({
  page,
}) => {
  await installAudioSpy(page);
  const errors = watchErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((key) => {
    try {
      window.localStorage.setItem(key, 'true');
    } catch {
      // Stockage refusé : la préférence reste silencieuse.
    }
  }, SOUND_KEY);

  await openScratchableTicket(page);
  const board = page.getByRole('group', { name: 'Grille du ticket' });
  await expect(board).toBeVisible();
  expect(
    await board.locator('.reveal-plate').count(),
    'Aucune classe animée sous mouvement réduit',
  ).toBe(0);

  const scratched = await scratchOneCell(page);
  expect(scratched).toBe(true);

  expect(
    await board.locator('.reveal-plate').count(),
    'La case révélée reste sans classe d’animation sous mouvement réduit',
  ).toBe(0);

  const animationName = await board
    .locator('.reveal-halo')
    .first()
    .evaluate((node) => getComputedStyle(node).animationName);
  expect(animationName).toBe('none');
  expect(await oscillatorCount(page), 'Mouvement réduit : aucun son de révélation').toBe(0);

  await dismissCelebration(page);
  await openFirstRevealedCardModal(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 2 })).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toBeHidden();

  expect(errors).toEqual([]);
});

/* ── 5. Partage depuis la modale d'une carte révélée ─────────────────────── */

test('révélation — le partage depuis la modale conserve le lien de parrainage', async ({
  page,
}) => {
  await installAudioSpy(page);
  await installNativeShare(page);
  const errors = watchErrors(page);

  await openScratchableTicket(page);
  await dismissCelebration(page);
  await openFirstRevealedCardModal(page);

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const share = dialog.getByRole('button', { name: /Partager cette carte/ });
  await expect(share).toBeVisible();
  await share.click();

  const readShareCalls = () =>
    page.evaluate(
      () => (window as unknown as { __revealShareCalls?: number }).__revealShareCalls ?? 0,
    );
  await expect.poll(readShareCalls, { timeout: 15_000 }).toBe(1);

  const shared = await page.evaluate(
    () =>
      (window as unknown as { __revealShared?: { text: string; fileCount: number } })
        .__revealShared ?? null,
  );
  expect(shared).not.toBeNull();
  expect(shared?.fileCount).toBe(1);
  const text = shared?.text ?? '';
  expect(text, 'Le partage ne lie jamais /card/:id').not.toContain('/card/');
  const match = REFERRAL_LINK.exec(text);
  expect(match, 'L’invitation finit par le lien de parrainage').not.toBeNull();
  expect(isReferralCode(match?.[1] ?? ''), 'Code de parrainage valide').toBe(true);

  await expect(dialog.getByRole('status')).toHaveText('');
  expect(errors).toEqual([]);
});

/* ── 6. Mode anonyme ─────────────────────────────────────────────────────── */

test.describe('révélation — mode anonyme', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('aucune erreur console, réglage visible et silence par défaut', async ({ page }) => {
    await installAudioSpy(page);
    const errors = watchErrors(page);

    await page.goto('/decouverte', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Découverte sans compte' })).toBeVisible();
    const grid = page.getByRole('group', { name: 'Grille du ticket' });
    await expect(grid).toHaveCount(0);
    await page.getByRole('button', { name: 'Essayer gratuitement' }).click();
    await expect(grid).toBeVisible({ timeout: TIMEOUT });

    const toggle = page.getByRole('button', { name: /retours sonores/i });
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(
      await page.evaluate((key) => window.localStorage.getItem(key), SOUND_KEY),
      'Aucune préférence écrite sans geste',
    ).toBeNull();
    expect(await oscillatorCount(page), 'Aucun son au chargement de la découverte').toBe(0);

    const scratchable = page.getByRole('button', { name: /^Case \d+, non révélée$/ });
    if ((await scratchable.count()) > 0) {
      const before = await scratchable.count();
      const cell = scratchable.first();
      await cell.focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => scratchable.count(), { timeout: 15_000 }).toBeLessThan(before);
    }

    expect(await oscillatorCount(page), 'La découverte sans compte reste silencieuse').toBe(0);
    expect(errors).toEqual([]);
  });
});

/* ── 7. Réarmement après échec de grattage (B12) ─────────────────────────── */

async function failFirstScratch(page: Page): Promise<() => number> {
  let calls = 0;
  await page.context().route('**/api/v1/tickets/*/scratch', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    calls += 1;
    if (calls === 1) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'SCRATCH_FAILED',
          message: 'Échec simulé du grattage',
        }),
      });
      return;
    }
    await route.continue();
  });
  return () => calls;
}

async function expectScratchRecovery(page: Page, scratchRequests: () => number): Promise<void> {
  const scratchable = page.getByRole('button', { name: /^Case \d+, non révélée$/ });
  const before = await scratchable.count();
  expect(before).toBeGreaterThan(0);
  const cell = scratchable.first();
  await cell.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Échec simulé du grattage')).toBeVisible({ timeout: TIMEOUT });
  expect(await scratchable.count()).toBe(before);

  const canvas = cell.locator('canvas').first();
  await expect
    .poll(() => canvas.evaluate((node) => (node as HTMLCanvasElement).style.opacity), {
      timeout: TIMEOUT,
    })
    .not.toBe('0');

  await cell.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => scratchable.count(), { timeout: 15_000 }).toBeLessThan(before);
  expect(scratchRequests()).toBe(2);
}

test.describe('réarmement après échec de grattage', () => {
  test.use({ serviceWorkers: 'block' });

  test('ticket — la case reste réactivable au clavier sans double requête', async ({ page }) => {
    await openScratchableTicket(page);
    const scratchRequests = await failFirstScratch(page);
    await expectScratchRecovery(page, scratchRequests);
  });

  test.describe('mode anonyme', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('/decouverte — la case reste réactivable au clavier sans double requête', async ({
      page,
    }) => {
      const scratchRequests = await failFirstScratch(page);
      await page.goto('/decouverte', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Découverte sans compte' })).toBeVisible();
      await page.getByRole('button', { name: 'Essayer gratuitement' }).click();
      await expect(page.getByRole('group', { name: 'Grille du ticket' })).toBeVisible({
        timeout: TIMEOUT,
      });
      await expectScratchRecovery(page, scratchRequests);
    });
  });
});
