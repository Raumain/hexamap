import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { recordQuestEvent } from '@hexamap/api/services/quests';
import { awardReferralMilestone, qualifyReferral } from '@hexamap/api/services/referral';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface MilestonesBody {
  enabled: boolean;
  milestones: Array<{
    key: string;
    label: string;
    description: string;
    rewardKind: string;
    rewardAmount: number;
  }>;
  followers: Array<{
    referredId: string;
    pseudo: string;
    milestones: Array<{ key: string; reached: boolean; awardedAt: string | null }>;
  }>;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `${prefix}-${label.slice(0, 4)}-${crypto.randomUUID().slice(0, 5)}`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email: `milestones-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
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

async function qualifyFollower(referrer: Player, follower: Player): Promise<void> {
  const summary = await authFetch('/api/v1/referral', {}, referrer.cookie);
  const { code } = (await summary.json()) as { code: string };
  const claim = await authFetch(
    '/api/v1/referral/claim',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    },
    follower.cookie,
  );
  expect(claim.status).toBe(200);

  for (let index = 0; index < 6; index += 1) {
    await addTicketWithReveal(follower.userId);
  }
  const qualified = await db
    .transaction()
    .execute((trx) => qualifyReferral(trx, follower.userId, new Date()));
  expect(qualified?.rewarded).toBe(true);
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

async function readLedger(userId: string, reason: string) {
  return db
    .selectFrom('currency_ledger')
    .select(['delta', 'reason'])
    .where('user_id', '=', userId)
    .where('reason', '=', reason)
    .execute();
}

async function setEnabled(value: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', 'REFERRAL_MILESTONES_ENABLED')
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

describe('P0.6 — parrainage progressif', () => {
  let referrer: Player;
  let follower: Player;

  it('liste les paliers non atteints d’un filleul qualifié', async () => {
    referrer = await signUp('referrer');
    follower = await signUp('follower');
    await qualifyFollower(referrer, follower);

    const res = await authFetch('/api/v1/referral/milestones', {}, referrer.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as MilestonesBody;
    expect(body.enabled).toBe(true);
    expect(
      body.milestones.map((entry) => [entry.key, entry.rewardKind, entry.rewardAmount]),
    ).toEqual([
      ['FIRST_TABLEAU', 'ECUS', 100],
      ['STREAK_7', 'CHARGES', 1],
    ]);
    expect(body.followers).toHaveLength(1);
    expect(body.followers[0]?.referredId).toBe(follower.userId);
    expect(body.followers[0]?.pseudo).toBe(follower.pseudo);
    expect(body.followers[0]?.milestones.map((entry) => [entry.key, entry.reached])).toEqual([
      ['FIRST_TABLEAU', false],
      ['STREAK_7', false],
    ]);

    const summary = await authFetch('/api/v1/referral', {}, referrer.cookie);
    const summaryBody = (await summary.json()) as Record<string, unknown>;
    expect(summaryBody.code).toBeString();
    expect(summaryBody).not.toHaveProperty('followers');
  });

  it('crédite FIRST_TABLEAU une seule fois au parrain et notifie', async () => {
    const before = await readCurrency(referrer.userId);
    const awarded = await db
      .transaction()
      .execute((trx) => awardReferralMilestone(trx, follower.userId, 'FIRST_TABLEAU'));
    expect(awarded).toBe(true);
    expect(await readCurrency(referrer.userId)).toBe(before + 100);
    expect(
      await readLedger(referrer.userId, `REFERRAL_MILESTONE:${follower.userId}:FIRST_TABLEAU`),
    ).toEqual([
      {
        reason: `REFERRAL_MILESTONE:${follower.userId}:FIRST_TABLEAU`,
        delta: 100,
      },
    ]);
    const rows = await db
      .selectFrom('referral_milestones')
      .select(['milestone'])
      .where('referred_id', '=', follower.userId)
      .execute();
    expect(rows).toEqual([{ milestone: 'FIRST_TABLEAU' }]);

    const notifications = await db
      .selectFrom('notifications')
      .select(['kind', 'payload'])
      .where('user_id', '=', referrer.userId)
      .where('kind', '=', 'REFERRAL_MILESTONE')
      .execute();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.payload).toMatchObject({
      playerId: follower.userId,
      milestone: 'FIRST_TABLEAU',
      ecus: 100,
    });

    const replay = await db
      .transaction()
      .execute((trx) => awardReferralMilestone(trx, follower.userId, 'FIRST_TABLEAU'));
    expect(replay).toBe(false);
    expect(await readCurrency(referrer.userId)).toBe(before + 100);
    expect(
      await readLedger(referrer.userId, `REFERRAL_MILESTONE:${follower.userId}:FIRST_TABLEAU`),
    ).toHaveLength(1);

    const view = await authFetch('/api/v1/referral/milestones', {}, referrer.cookie);
    const body = (await view.json()) as MilestonesBody;
    const first = body.followers[0]?.milestones.find((entry) => entry.key === 'FIRST_TABLEAU');
    expect(first?.reached).toBe(true);
    expect(first?.awardedAt).not.toBeNull();
  });

  it('crédite STREAK_7 une seule fois en charges bonus au parrain', async () => {
    const before = await readBonusCharges(referrer.userId);
    const awarded = await db
      .transaction()
      .execute((trx) => awardReferralMilestone(trx, follower.userId, 'STREAK_7'));
    expect(awarded).toBe(true);
    expect(await readBonusCharges(referrer.userId)).toBe(before + 1);

    const replay = await db
      .transaction()
      .execute((trx) => awardReferralMilestone(trx, follower.userId, 'STREAK_7'));
    expect(replay).toBe(false);
    expect(await readBonusCharges(referrer.userId)).toBe(before + 1);
  });

  it('reste unique sous deux appels concurrents', async () => {
    const p = await signUp('race-p');
    const f = await signUp('race-f');
    await qualifyFollower(p, f);
    const before = await readCurrency(p.userId);
    const results = await Promise.all([
      db.transaction().execute((trx) => awardReferralMilestone(trx, f.userId, 'FIRST_TABLEAU')),
      db.transaction().execute((trx) => awardReferralMilestone(trx, f.userId, 'FIRST_TABLEAU')),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await readCurrency(p.userId)).toBe(before + 100);
    expect(await readLedger(p.userId, `REFERRAL_MILESTONE:${f.userId}:FIRST_TABLEAU`)).toHaveLength(
      1,
    );
    const notifications = await db
      .selectFrom('notifications')
      .select('id')
      .where('user_id', '=', p.userId)
      .where('kind', '=', 'REFERRAL_MILESTONE')
      .execute();
    expect(notifications).toHaveLength(1);
  });

  it('ne crédite rien pour un non-filleul ou un parrainage non retenu par le plafond', async () => {
    const stranger = await signUp('stranger');
    expect(
      await db
        .transaction()
        .execute((trx) => awardReferralMilestone(trx, stranger.userId, 'FIRST_TABLEAU')),
    ).toBe(false);

    const p = await signUp('capped-p');
    const f = await signUp('capped-f');
    await db
      .insertInto('referrals')
      .values({
        referred_id: f.userId,
        referrer_id: p.userId,
        code: 'zzzzzzzzzz',
        qualified_at: new Date(),
        rewarded_at: null,
      })
      .execute();
    expect(
      await db
        .transaction()
        .execute((trx) => awardReferralMilestone(trx, f.userId, 'FIRST_TABLEAU')),
    ).toBe(false);
    expect(await readLedger(p.userId, `REFERRAL_MILESTONE:${f.userId}:FIRST_TABLEAU`)).toHaveLength(
      0,
    );
  });

  it('désactivé : aucun nouveau crédit, mais les paliers déjà atteints restent lisibles', async () => {
    const p = await signUp('disabled-p');
    const f = await signUp('disabled-f');
    await qualifyFollower(p, f);
    await setEnabled(false);
    try {
      expect(
        await db
          .transaction()
          .execute((trx) => awardReferralMilestone(trx, f.userId, 'FIRST_TABLEAU')),
      ).toBe(false);
      expect(
        await readLedger(p.userId, `REFERRAL_MILESTONE:${f.userId}:FIRST_TABLEAU`),
      ).toHaveLength(0);

      const oldView = await authFetch('/api/v1/referral/milestones', {}, referrer.cookie);
      expect(oldView.status).toBe(200);
      const oldBody = (await oldView.json()) as MilestonesBody;
      expect(oldBody.enabled).toBe(false);
      expect(
        oldBody.followers[0]?.milestones.find((entry) => entry.key === 'FIRST_TABLEAU')?.reached,
      ).toBe(true);

      const newView = await authFetch('/api/v1/referral/milestones', {}, p.cookie);
      expect(newView.status).toBe(200);
      const newBody = (await newView.json()) as MilestonesBody;
      expect(newBody.enabled).toBe(false);
      expect(newBody.followers[0]?.milestones.every((entry) => !entry.reached)).toBe(true);
    } finally {
      await setEnabled(true);
    }
  });

  it('déclenche STREAK_7 depuis la série de quêtes du filleul', async () => {
    const p = await signUp('streak-p');
    const f = await signUp('streak-f');
    await qualifyFollower(p, f);

    const days = [
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
    ];
    for (const day of days) {
      await recordQuestEvent(db, f.userId, 'SCRATCH_TICKETS', 1, new Date(`${day}T11:00:00Z`));
    }

    const rows = await db
      .selectFrom('referral_milestones')
      .select('milestone')
      .where('referred_id', '=', f.userId)
      .execute();
    expect(rows).toEqual([{ milestone: 'STREAK_7' }]);
    expect(await readBonusCharges(p.userId)).toBeGreaterThanOrEqual(1);
  });

  it('protège la route par session et n’expose pas les filleuls d’un autre parrain', async () => {
    expect((await authFetch('/api/v1/referral/milestones')).status).toBe(401);

    const other = await signUp('other');
    const view = await authFetch('/api/v1/referral/milestones', {}, other.cookie);
    expect(view.status).toBe(200);
    const body = (await view.json()) as MilestonesBody;
    expect(body.followers).toHaveLength(0);
  });
});
