import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import type { Executor } from '@hexamap/api/services/draw';
import {
  evaluateEternelSecond,
  hasEternelSecond,
  isMeceneSale,
  isRevenantGap,
  REVENANT_GAP_MS,
  recordSessionActivity,
} from '@hexamap/api/services/secrets';
import { createDb, runMigrations } from '@hexamap/db';
import { addWeeks, currentWeekLabel } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const PAYOUTS_KEY = 'ACHIEVEMENT_PAYOUTS_ENABLED';

interface Account {
  cookie: string;
  userId: string;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<Account> {
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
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

async function setPayoutsEnabled(enabled: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value: enabled })
    .where('key', '=', PAYOUTS_KEY)
    .execute();
}

async function countSecrets(exec: Executor, userId: string, key: string): Promise<number> {
  const row = await exec
    .selectFrom('user_secrets')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .where('secret_key', '=', key)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function countSecretLedger(exec: Executor, userId: string): Promise<number> {
  const row = await exec
    .selectFrom('currency_ledger')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .where('reason', '=', 'SECRET')
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function insertWeeklyBadge(
  userId: string,
  label: string,
  badge: 'OR' | 'ARGENT' | 'BRONZE',
): Promise<void> {
  await db
    .insertInto('user_badges')
    .values({
      user_id: userId,
      period_kind: 'WEEK',
      period_label: label,
      badge_key: badge,
      source_tableau_id: null,
      source_card_id: null,
    })
    .execute();
}

async function insertCard(userId: string, rarity: 'LEGENDAIRE' | 'RARE'): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
      rarity,
      score: 100,
      locked: false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function giveCurrency(userId: string, amount: number): Promise<void> {
  await db
    .insertInto('currency_ledger')
    .values({ user_id: userId, delta: amount, reason: 'SPEC_GRANT' })
    .execute();
  await db.updateTable('user').set({ currency: amount }).where('id', '=', userId).execute();
}

async function listAndBuy(
  seller: Account,
  buyer: Account,
  cardId: string,
  price: number,
): Promise<void> {
  const listed = await authFetch(
    '/api/v1/market/listings',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userCardId: cardId, price }),
    },
    seller.cookie,
  );
  expect(listed.status).toBe(201);
  const { listing } = (await listed.json()) as { listing: { id: string } };

  const bought = await authFetch(
    `/api/v1/market/listings/${listing.id}/buy`,
    { method: 'POST' },
    buyer.cookie,
  );
  expect(bought.status).toBe(200);
}

describe('Easter eggs — lot 5b', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await setPayoutsEnabled(true);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
    }
    await db.destroy();
  });

  describe("L'Éternel second", () => {
    it('trois semaines ARGENT consécutives débloquent une seule fois', async () => {
      const account = await signUp();
      const week = currentWeekLabel();
      await insertWeeklyBadge(account.userId, addWeeks(week, -2), 'ARGENT');
      await insertWeeklyBadge(account.userId, addWeeks(week, -1), 'ARGENT');
      await insertWeeklyBadge(account.userId, week, 'ARGENT');

      expect(await hasEternelSecond(db, account.userId, week)).toBe(true);

      await db.transaction().execute((trx) => evaluateEternelSecond(trx, account.userId, week));
      expect(await countSecrets(db, account.userId, 'ETERNEL_SECOND')).toBe(1);
      expect(await countSecretLedger(db, account.userId)).toBe(1);

      // Une seconde évaluation ne repaie ni n'insère.
      await db.transaction().execute((trx) => evaluateEternelSecond(trx, account.userId, week));
      expect(await countSecrets(db, account.userId, 'ETERNEL_SECOND')).toBe(1);
      expect(await countSecretLedger(db, account.userId)).toBe(1);
    });

    it('deux ARGENT et une semaine OR ne débloquent rien', async () => {
      const account = await signUp();
      const week = currentWeekLabel();
      await insertWeeklyBadge(account.userId, addWeeks(week, -2), 'ARGENT');
      await insertWeeklyBadge(account.userId, addWeeks(week, -1), 'ARGENT');
      await insertWeeklyBadge(account.userId, week, 'OR');

      expect(await hasEternelSecond(db, account.userId, week)).toBe(false);
      await db.transaction().execute((trx) => evaluateEternelSecond(trx, account.userId, week));
      expect(await countSecrets(db, account.userId, 'ETERNEL_SECOND')).toBe(0);
      expect(await countSecretLedger(db, account.userId)).toBe(0);
    });

    it('un trou entre deux ARGENT ne débloque rien', async () => {
      const account = await signUp();
      const week = currentWeekLabel();
      await insertWeeklyBadge(account.userId, addWeeks(week, -3), 'ARGENT');
      await insertWeeklyBadge(account.userId, addWeeks(week, -1), 'ARGENT');
      await insertWeeklyBadge(account.userId, week, 'ARGENT');

      expect(await hasEternelSecond(db, account.userId, week)).toBe(false);
      await db.transaction().execute((trx) => evaluateEternelSecond(trx, account.userId, week));
      expect(await countSecrets(db, account.userId, 'ETERNEL_SECOND')).toBe(0);
    });
  });

  describe('Le Mécène', () => {
    it('légendaire à 1 écu débloque pour le vendeur, jamais pour l’acheteur', async () => {
      const seller = await signUp();
      const buyer = await signUp();
      await giveCurrency(buyer.userId, 10);
      const cardId = await insertCard(seller.userId, 'LEGENDAIRE');

      await listAndBuy(seller, buyer, cardId, 1);

      expect(await countSecrets(db, seller.userId, 'MECENE')).toBe(1);
      expect(await countSecretLedger(db, seller.userId)).toBe(1);
      expect(await countSecrets(db, buyer.userId, 'MECENE')).toBe(0);
      expect(await countSecretLedger(db, buyer.userId)).toBe(0);
    });

    it('légendaire à 2 écus ne débloque rien', async () => {
      const seller = await signUp();
      const buyer = await signUp();
      await giveCurrency(buyer.userId, 10);
      const cardId = await insertCard(seller.userId, 'LEGENDAIRE');

      await listAndBuy(seller, buyer, cardId, 2);

      expect(await countSecrets(db, seller.userId, 'MECENE')).toBe(0);
    });

    it('rare à 1 écu ne débloque rien', async () => {
      const seller = await signUp();
      const buyer = await signUp();
      await giveCurrency(buyer.userId, 10);
      const cardId = await insertCard(seller.userId, 'RARE');

      await listAndBuy(seller, buyer, cardId, 1);

      expect(await countSecrets(db, seller.userId, 'MECENE')).toBe(0);
    });

    it('le prédicat ne retient que la légendaire à un écu', () => {
      expect(isMeceneSale({ rarity: 'LEGENDAIRE', price: 1 })).toBe(true);
      expect(isMeceneSale({ rarity: 'LEGENDAIRE', price: 2 })).toBe(false);
      expect(isMeceneSale({ rarity: 'RARE', price: 1 })).toBe(false);
    });
  });

  describe('Le Revenant', () => {
    it('un retour après 31 jours débloque une fois et met last_seen_at à jour', async () => {
      const account = await signUp();
      const now = new Date();
      const previous = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);
      await db
        .updateTable('user')
        .set({ last_seen_at: previous })
        .where('id', '=', account.userId)
        .execute();

      expect(isRevenantGap(previous, now)).toBe(true);

      await db.transaction().execute((trx) => recordSessionActivity(trx, account.userId, now));
      expect(await countSecrets(db, account.userId, 'REVENANT')).toBe(1);
      expect(await countSecretLedger(db, account.userId)).toBe(1);

      const row = await db
        .selectFrom('user')
        .select('last_seen_at')
        .where('id', '=', account.userId)
        .executeTakeFirstOrThrow();
      expect(row.last_seen_at).not.toBeNull();
      expect(new Date(row.last_seen_at as Date).getTime()).toBe(now.getTime());

      // Une activité immédiate ne repaie pas.
      await db.transaction().execute((trx) => recordSessionActivity(trx, account.userId, now));
      expect(await countSecrets(db, account.userId, 'REVENANT')).toBe(1);
      expect(await countSecretLedger(db, account.userId)).toBe(1);
    });

    it('29 jours ne débloquent rien', async () => {
      const account = await signUp();
      const now = new Date();
      const previous = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
      await db
        .updateTable('user')
        .set({ last_seen_at: previous })
        .where('id', '=', account.userId)
        .execute();

      expect(isRevenantGap(previous, now)).toBe(false);
      await db.transaction().execute((trx) => recordSessionActivity(trx, account.userId, now));
      expect(await countSecrets(db, account.userId, 'REVENANT')).toBe(0);
    });

    it('une première visite (last_seen_at nul) ne débloque rien mais l’écrit', async () => {
      const account = await signUp();
      await db
        .updateTable('user')
        .set({ last_seen_at: null })
        .where('id', '=', account.userId)
        .execute();

      const now = new Date();
      expect(isRevenantGap(null, now)).toBe(false);

      await db.transaction().execute((trx) => recordSessionActivity(trx, account.userId, now));
      expect(await countSecrets(db, account.userId, 'REVENANT')).toBe(0);

      const row = await db
        .selectFrom('user')
        .select('last_seen_at')
        .where('id', '=', account.userId)
        .executeTakeFirstOrThrow();
      expect(row.last_seen_at).not.toBeNull();
    });

    it('le seuil est strictement de trente jours', () => {
      const now = new Date();
      const exactly = new Date(now.getTime() - REVENANT_GAP_MS);
      const over = new Date(now.getTime() - REVENANT_GAP_MS - 1);
      expect(isRevenantGap(exactly, now)).toBe(false);
      expect(isRevenantGap(over, now)).toBe(true);
    });
  });
});
