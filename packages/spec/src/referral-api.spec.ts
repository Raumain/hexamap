import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { qualifyReferral } from '@hexamap/api/services/referral';
import { createDb, runMigrations } from '@hexamap/db';
import { isReferralCode } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

interface SummaryBody {
  code: string;
  invited: number;
  qualified: number;
  rewarded: number;
  rewardedThisMonth: number;
  remainingThisMonth: number;
  rewardEcus: number;
  bonusCharges: number;
  minTickets: number;
  payoutsEnabled: boolean;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<{ cookie: string; userId: string; pseudo: string }> {
  const pseudo = `${prefix}-${label}-${crypto.randomUUID().slice(0, 6)}`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email: `referral-${prefix}-${crypto.randomUUID()}@hexamap.test`,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id, pseudo };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function insertRawUser(label: string): Promise<string> {
  const id = crypto.randomUUID();
  const now = new Date();
  await db
    .insertInto('user')
    .values({
      id,
      name: 'Spec',
      email: `referral-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
      pseudo: `${prefix}-raw-${label}-${crypto.randomUUID().slice(0, 6)}`,
      currency: null,
    })
    .execute();
  createdUserIds.push(id);
  return id;
}

async function addTicketWithReveal(userId: string): Promise<void> {
  const ticket = await db
    .insertInto('tickets')
    .values({ user_id: userId, status: 'EXHAUSTED', grid: [], treasure_index: 0 })
    .returning('id')
    .executeTakeFirstOrThrow();
  await db
    .insertInto('ticket_reveals')
    .values({ ticket_id: ticket.id, cell_index: 0, card_user_id: null, distance: 0 })
    .execute();
}

async function grantTickets(userId: string, count: number): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    await addTicketWithReveal(userId);
  }
}

async function readLedger(userId: string, reason: string): Promise<{ delta: number }[]> {
  return db
    .selectFrom('currency_ledger')
    .select('delta')
    .where('user_id', '=', userId)
    .where('reason', '=', reason)
    .execute();
}

async function readCurrency(userId: string): Promise<number | null> {
  const row = await db
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirst();
  return row?.currency ?? null;
}

async function readBonusCharges(userId: string): Promise<number | undefined> {
  const row = await db
    .selectFrom('user_scratch_charges')
    .select('bonus_charges')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.bonus_charges;
}

async function readReferralRow(
  referredId: string,
): Promise<{ qualified_at: Date | null; rewarded_at: Date | null } | undefined> {
  return db
    .selectFrom('referrals')
    .select(['qualified_at', 'rewarded_at'])
    .where('referred_id', '=', referredId)
    .executeTakeFirst();
}

async function setPayoutsEnabled(value: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', 'REFERRAL_PAYOUTS_ENABLED')
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await setPayoutsEnabled(true);
});

afterAll(async () => {
  await setPayoutsEnabled(true);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
});

describe('le parrainage', () => {
  let referrer: { cookie: string; userId: string; pseudo: string };
  let referred: { cookie: string; userId: string; pseudo: string };

  it('GET /referral rend un code valide, stable, et une seule ligne en base', async () => {
    referrer = await signUp('referrer');

    const first = await authFetch('/api/v1/referral', {}, referrer.cookie);
    expect(first.status).toBe(200);
    const body = (await first.json()) as SummaryBody;
    expect(isReferralCode(body.code)).toBe(true);
    expect(body.invited).toBe(0);
    expect(body.qualified).toBe(0);
    expect(body.rewarded).toBe(0);
    expect(body.rewardedThisMonth).toBe(0);
    expect(body.remainingThisMonth).toBe(10);
    expect(body.payoutsEnabled).toBe(true);

    const second = await authFetch('/api/v1/referral', {}, referrer.cookie);
    const again = (await second.json()) as SummaryBody;
    expect(again.code).toBe(body.code);

    const rows = await db
      .selectFrom('user_referral_codes')
      .select((exec) => exec.fn.countAll<string>().as('total'))
      .where('user_id', '=', referrer.userId)
      .executeTakeFirstOrThrow();
    expect(Number(rows.total)).toBe(1);
  });

  it('réclame un code, une seule fois, et refuse soi-même, l’inconnu et le compte ancien', async () => {
    referred = await signUp('referred');
    const code = (
      (await (await authFetch('/api/v1/referral', {}, referrer.cookie)).json()) as SummaryBody
    ).code;

    const claim = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      },
      referred.cookie,
    );
    expect(claim.status).toBe(200);
    expect(await claim.json()).toEqual({ claimed: true, referrerPseudo: referrer.pseudo });

    const replay = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      },
      referred.cookie,
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ claimed: false, referrerPseudo: referrer.pseudo });

    const self = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      },
      referrer.cookie,
    );
    expect(self.status).toBe(409);
    expect(((await self.json()) as { code: string }).code).toBe('REFERRAL_SELF');

    const unknown = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: 'zzzzzzzzzz' }),
      },
      referred.cookie,
    );
    expect(unknown.status).toBe(404);
    expect(((await unknown.json()) as { code: string }).code).toBe('REFERRAL_CODE_NOT_FOUND');

    const invalid = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: 'AAA' }),
      },
      referred.cookie,
    );
    expect(invalid.status).toBe(422);
    expect(((await invalid.json()) as { code: string }).code).toBe('REFERRAL_CODE_INVALID');

    const upper = await signUp('upper');
    const upperClaim = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: code.toUpperCase() }),
      },
      upper.cookie,
    );
    expect(upperClaim.status).toBe(200);
    expect(await upperClaim.json()).toEqual({ claimed: true, referrerPseudo: referrer.pseudo });

    const old = await signUp('old');
    await db
      .updateTable('user')
      .set({ createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) })
      .where('id', '=', old.userId)
      .execute();
    const oldClaim = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      },
      old.cookie,
    );
    expect(oldClaim.status).toBe(409);
    expect(((await oldClaim.json()) as { code: string }).code).toBe('REFERRAL_WINDOW_CLOSED');
  });

  it('qualifie à six tickets distincts, paie une seule fois, et ne rejoue pas', async () => {
    await grantTickets(referred.userId, 5);
    const before = await db
      .transaction()
      .execute((trx) => qualifyReferral(trx, referred.userId, new Date()));
    expect(before).toBeNull();
    expect(await readReferralRow(referred.userId)).toMatchObject({
      qualified_at: null,
      rewarded_at: null,
    });

    const currencyBefore = await readCurrency(referrer.userId);
    await addTicketWithReveal(referred.userId);
    const qualified = await db
      .transaction()
      .execute((trx) => qualifyReferral(trx, referred.userId, new Date()));
    expect(qualified).toEqual({ referrerId: referrer.userId, rewarded: true });

    const row = await readReferralRow(referred.userId);
    expect(row?.qualified_at).not.toBeNull();
    expect(row?.rewarded_at).not.toBeNull();

    expect(await readLedger(referrer.userId, `REFERRAL:${referred.userId}`)).toEqual([
      { delta: 50 },
    ]);
    // Le solde affiché et le marché lisent `"user".currency` : la colonne suit le grand-livre.
    expect(await readCurrency(referrer.userId)).toBe((currencyBefore ?? 0) + 50);
    expect(await readBonusCharges(referred.userId)).toBe(1);

    const notifications = await db
      .selectFrom('notifications')
      .select(['kind', 'payload'])
      .where('user_id', '=', referrer.userId)
      .where('kind', '=', 'REFERRAL_REWARDED')
      .execute();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.payload).toMatchObject({
      playerId: referred.userId,
      ecus: 50,
      bonusCharges: 1,
    });

    const currencyAfterReward = await readCurrency(referrer.userId);
    const replay = await db
      .transaction()
      .execute((trx) => qualifyReferral(trx, referred.userId, new Date()));
    expect(replay).toBeNull();
    expect(await readLedger(referrer.userId, `REFERRAL:${referred.userId}`)).toHaveLength(1);
    // Un rejeu ne réinsère ni ne recrédite la colonne.
    expect(await readCurrency(referrer.userId)).toBe(currencyAfterReward);
    expect(await readBonusCharges(referred.userId)).toBe(1);
  });

  it('qualifie sans payer quand le plafond mensuel est atteint', async () => {
    const capped = await insertRawUser('cap-referrer');
    const follower = await insertRawUser('cap-follower');

    for (let index = 0; index < 10; index += 1) {
      const priorFollower = await insertRawUser(`cap-prior-${index}`);
      await db
        .insertInto('referrals')
        .values({
          referred_id: priorFollower,
          referrer_id: capped,
          code: 'zzzzzzzzzz',
          rewarded_at: new Date(),
        })
        .execute();
    }

    await db
      .insertInto('referrals')
      .values({ referred_id: follower, referrer_id: capped, code: 'zzzzzzzzzz' })
      .execute();
    await grantTickets(follower, 6);

    const result = await db
      .transaction()
      .execute((trx) => qualifyReferral(trx, follower, new Date()));
    expect(result).toEqual({ referrerId: capped, rewarded: false });

    const row = await readReferralRow(follower);
    expect(row?.qualified_at).not.toBeNull();
    expect(row?.rewarded_at).toBeNull();
    expect(await readLedger(capped, `REFERRAL:${follower}`)).toHaveLength(0);
    expect(await readCurrency(capped)).toBeNull();
    expect(await readBonusCharges(follower)).toBeUndefined();
  });

  it('ne paie rien quand l’interrupteur est fermé, et le rétablit', async () => {
    const referrerOff = await insertRawUser('off-referrer');
    const followerOff = await insertRawUser('off-follower');
    await db
      .insertInto('referrals')
      .values({ referred_id: followerOff, referrer_id: referrerOff, code: 'zzzzzzzzzz' })
      .execute();
    await grantTickets(followerOff, 6);

    await setPayoutsEnabled(false);
    try {
      const result = await db
        .transaction()
        .execute((trx) => qualifyReferral(trx, followerOff, new Date()));
      expect(result).toEqual({ referrerId: referrerOff, rewarded: false });

      const row = await readReferralRow(followerOff);
      expect(row?.qualified_at).not.toBeNull();
      expect(row?.rewarded_at).toBeNull();
      expect(await readLedger(referrerOff, `REFERRAL:${followerOff}`)).toHaveLength(0);
      expect(await readCurrency(referrerOff)).toBeNull();
      expect(await readBonusCharges(followerOff)).toBeUndefined();
    } finally {
      await setPayoutsEnabled(true);
    }
  });
});
