import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { consumeCharge, creditBonusCharges, readCharges } from '@hexamap/api/services/charges';
import { runPushSweep } from '@hexamap/api/services/push';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);

const REGEN = 1_200_000;

interface ChargeBody {
  charges: number;
  bonusCharges: number;
  cap: number;
  nextChargeAt: string | null;
  regenMs: number;
}

const createdUserIds: string[] = [];

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<{ cookie: string; userId: string }> {
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-b-${crypto.randomUUID().slice(0, 6)}`,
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

async function seedLedger(
  userId: string,
  charges: number,
  bonusCharges: number,
  lastRegenAt: Date,
): Promise<void> {
  await db
    .insertInto('user_scratch_charges')
    .values({ user_id: userId, charges, bonus_charges: bonusCharges, last_regen_at: lastRegenAt })
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet({
        charges,
        bonus_charges: bonusCharges,
        last_regen_at: lastRegenAt,
      }),
    )
    .execute();
}

async function ledgerRow(userId: string): Promise<{ charges: number; bonus_charges: number }> {
  return db
    .selectFrom('user_scratch_charges')
    .select(['charges', 'bonus_charges'])
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
}

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Archi §2.6 — le second seau de charges', () => {
  it('crédite un bonus sans plafond de seau : 6 + 3 = 9 grattages disponibles', async () => {
    const { userId } = await signUp();

    await creditBonusCharges(db, userId, 3);
    const snapshot = await readCharges(db, userId);
    const row = await ledgerRow(userId);

    expect(snapshot.charges).toBe(6);
    expect(snapshot.bonusCharges).toBe(3);
    expect(row.charges).toBe(6);
    expect(row.bonus_charges).toBe(3);
  });

  it('cumule deux crédits sans jamais tronquer', async () => {
    const { userId } = await signUp();

    await creditBonusCharges(db, userId, 3);
    await creditBonusCharges(db, userId, 3);

    const snapshot = await readCharges(db, userId);
    expect(snapshot.bonusCharges).toBe(6);
    expect(snapshot.charges).toBe(6);
  });

  it('consomme le bonus avant le seau normal sans réarmer le compte à rebours', async () => {
    const { userId } = await signUp();
    const stored = new Date(Date.now() - 1_000);
    await seedLedger(userId, 2, 1, stored);

    const before = await readCharges(db, userId);
    const spent = await consumeCharge(db, userId);
    const row = await ledgerRow(userId);

    expect(row.charges).toBe(2);
    expect(row.bonus_charges).toBe(0);
    expect(spent.charges).toBe(2);
    expect(spent.bonusCharges).toBe(0);
    // La dépense bonus ne touche pas `last_regen_at` : l'échéance reste celle d'avant.
    expect(spent.nextChargeAt?.toISOString()).toBe(before.nextChargeAt?.toISOString());
  });

  it('consomme le seau normal après épuisement du bonus et arme alors le compte à rebours', async () => {
    const { userId } = await signUp();
    await seedLedger(userId, 6, 1, new Date());

    const bonus = await consumeCharge(db, userId);
    expect(bonus.bonusCharges).toBe(0);
    expect(bonus.charges).toBe(6);
    expect(bonus.nextChargeAt).toBeNull();

    const normal = await consumeCharge(db, userId);
    expect(normal.charges).toBe(5);
    expect(normal.bonusCharges).toBe(0);
    if (normal.nextChargeAt === null) throw new Error('compte à rebours non armé');
    expect(normal.nextChargeAt.getTime()).toBeGreaterThanOrEqual(Date.now() + REGEN - 5_000);
  });

  it('nextChargeAt ignore le bonus : un carnet normal vide garde son horloge', async () => {
    const { userId } = await signUp();
    const stored = new Date(Date.now() - 60_000);
    await seedLedger(userId, 0, 4, stored);

    const snapshot = await readCharges(db, userId);

    expect(snapshot.charges).toBe(0);
    expect(snapshot.bonusCharges).toBe(4);
    expect(snapshot.nextChargeAt?.getTime()).toBe(stored.getTime() + REGEN);
  });

  it('expose bonusCharges dans GET /api/v1/charges', async () => {
    const { cookie, userId } = await signUp();
    await creditBonusCharges(db, userId, 2);

    const res = await authFetch('/api/v1/charges', {}, cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as ChargeBody;

    expect(body.charges).toBe(6);
    expect(body.bonusCharges).toBe(2);
    expect(body.cap).toBe(6);
    expect(body.regenMs).toBe(REGEN);
  });

  it('La Sonnette reste muette quand charges = 0 mais bonusCharges > 0', async () => {
    const { userId } = await signUp();
    const endpoint = `https://push.example.com/${prefix}/${crypto.randomUUID()}`;
    await seedLedger(userId, 0, 3, new Date('2000-01-01T00:00:00.000Z'));
    await db
      .insertInto('push_subscriptions')
      .values({
        user_id: userId,
        endpoint,
        p256dh: 'cle-publique',
        auth: 'secret',
      })
      .execute();

    const touched: string[] = [];
    await runPushSweep({
      db,
      sender: async (subscription) => {
        touched.push(subscription.endpoint);
        return 'SENT';
      },
      now: new Date('2026-12-03T12:00:00.000Z'),
    });

    // La suite tourne en parallèle d'autres fichiers : on ne juge que **notre** abonnement.
    expect(touched).not.toContain(endpoint);
  });

  it('La Sonnette sonne encore quand les deux seaux sont vides', async () => {
    const { userId } = await signUp();
    const endpoint = `https://push.example.com/${prefix}/${crypto.randomUUID()}`;
    await seedLedger(userId, 0, 0, new Date('2000-01-01T00:00:00.000Z'));
    await db
      .insertInto('push_subscriptions')
      .values({
        user_id: userId,
        endpoint,
        p256dh: 'cle-publique',
        auth: 'secret',
      })
      .execute();

    const touched: string[] = [];
    await runPushSweep({
      db,
      sender: async (subscription) => {
        touched.push(subscription.endpoint);
        return 'SENT';
      },
      now: new Date('2026-12-03T12:00:00.000Z'),
    });

    expect(touched).toContain(endpoint);
  });
});
