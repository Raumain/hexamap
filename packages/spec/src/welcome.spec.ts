import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { claimWelcomeGift } from '@hexamap/api/services/welcome';
import { createDb, runMigrations } from '@hexamap/db';
import { WELCOME_DEFAULT_BONUS_CHARGES, WELCOME_DEFAULT_ECUS } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<{ cookie: string; userId: string }> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email: `welcome-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-${label}-${crypto.randomUUID().slice(0, 6)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function setEnabled(value: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', 'WELCOME_GIFT_ENABLED')
    .execute();
}

async function readCurrency(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirst();
  return row?.currency ?? 0;
}

async function readBonusCharges(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_scratch_charges')
    .select('bonus_charges')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.bonus_charges ?? 0;
}

async function readWelcomeLedger(userId: string) {
  return db
    .selectFrom('currency_ledger')
    .select(['delta', 'reason'])
    .where('user_id', '=', userId)
    .where('reason', '=', `WELCOME_GIFT:${userId}`)
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  await setEnabled(true);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('P0.3 — le carnet de bienvenue suit le contrat', () => {
  it('les constantes du carnet sont celles du contrat', () => {
    expect(WELCOME_DEFAULT_ECUS).toBe(100);
    expect(WELCOME_DEFAULT_BONUS_CHARGES).toBe(2);
  });
});

describe('P0.3 — API du carnet de bienvenue', () => {
  it('rend l’état initial sans créditer, puis réclame une seule fois', async () => {
    const player = await signUp('claim');

    const initial = await authFetch('/api/v1/welcome', {}, player.cookie);
    expect(initial.status).toBe(200);
    expect(await initial.json()).toEqual({
      enabled: true,
      eligible: true,
      ecus: 100,
      bonusCharges: 2,
    });
    expect(await readCurrency(player.userId)).toBe(0);
    expect(await readWelcomeLedger(player.userId)).toHaveLength(0);

    const claim = await authFetch('/api/v1/welcome/claim', { method: 'POST' }, player.cookie);
    expect(claim.status).toBe(200);
    expect(await claim.json()).toEqual({ granted: true, ecus: 100, bonusCharges: 2 });

    expect(await readCurrency(player.userId)).toBe(100);
    expect(await readBonusCharges(player.userId)).toBe(2);
    expect(await readWelcomeLedger(player.userId)).toEqual([
      { delta: 100, reason: `WELCOME_GIFT:${player.userId}` },
    ]);
    const grants = await db
      .selectFrom('user_welcome_grants')
      .select('user_id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(grants).toHaveLength(1);

    const after = await authFetch('/api/v1/welcome', {}, player.cookie);
    const afterBody = (await after.json()) as { eligible: boolean };
    expect(afterBody.eligible).toBe(false);

    const second = await authFetch('/api/v1/welcome/claim', { method: 'POST' }, player.cookie);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ granted: false, ecus: 100, bonusCharges: 2 });
    expect(await readCurrency(player.userId)).toBe(100);
    expect(await readBonusCharges(player.userId)).toBe(2);
    expect(await readWelcomeLedger(player.userId)).toHaveLength(1);
  });

  it('reste idempotent sous deux réclamations concurrentes', async () => {
    const player = await signUp('race');
    const results = await Promise.all([
      db.transaction().execute((trx) => claimWelcomeGift(trx, player.userId)),
      db.transaction().execute((trx) => claimWelcomeGift(trx, player.userId)),
    ]);
    expect(results.filter((result) => result.granted)).toHaveLength(1);
    expect(results.filter((result) => !result.granted)).toHaveLength(1);
    expect(await readCurrency(player.userId)).toBe(100);
    expect(await readBonusCharges(player.userId)).toBe(2);
    expect(await readWelcomeLedger(player.userId)).toHaveLength(1);
  });

  it('désactivé : état vide exact et 503 sans écriture', async () => {
    const player = await signUp('disabled');
    await setEnabled(false);
    try {
      const state = await authFetch('/api/v1/welcome', {}, player.cookie);
      expect(state.status).toBe(200);
      expect(await state.json()).toEqual({
        enabled: false,
        eligible: false,
        ecus: 0,
        bonusCharges: 0,
      });

      const claim = await authFetch('/api/v1/welcome/claim', { method: 'POST' }, player.cookie);
      expect(claim.status).toBe(503);
      expect(((await claim.json()) as { code: string }).code).toBe('WELCOME_GIFT_DISABLED');
      expect(await readCurrency(player.userId)).toBe(0);
      expect(await readWelcomeLedger(player.userId)).toHaveLength(0);
      const grants = await db
        .selectFrom('user_welcome_grants')
        .select('user_id')
        .where('user_id', '=', player.userId)
        .execute();
      expect(grants).toHaveLength(0);
    } finally {
      await setEnabled(true);
    }
  });

  it('refuse sans session', async () => {
    const get = await authFetch('/api/v1/welcome');
    expect(get.status).toBe(401);
    const post = await authFetch('/api/v1/welcome/claim', { method: 'POST' });
    expect(post.status).toBe(401);
  });
});
