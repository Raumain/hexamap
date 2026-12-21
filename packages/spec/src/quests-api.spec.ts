import { afterAll, afterEach, beforeAll, describe, expect, it, mock, spyOn } from 'bun:test';
import { app } from '@hexamap/api/app';
import { HttpError } from '@hexamap/api/lib/http-error';
import { claimDailyQuest, getDailyQuests, recordQuestEvent } from '@hexamap/api/services/quests';
import { insertUserCard } from '@hexamap/api/services/ticket';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  DAILY_QUEST_KEYS,
  DAILY_QUESTS,
  type DailyQuestKey,
  dailyQuestTarget,
  parisDayKey,
} from '@hexamap/shared';
import { installFailOnInsertTrigger } from './helpers/sql-failure-trigger';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

interface QuestBody {
  key: string;
  target: number;
  progress: number;
  claimed: boolean;
  rewardEcus: number;
}

interface DailyBody {
  enabled: true;
  day: string;
  quests: QuestBody[];
  streak: { current: number; best: number; nextMilestoneIn: number; bonusCharges: number } | null;
  allBonusEcus: number;
  allBonusClaimed: boolean;
}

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
        email: `quests-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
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

async function readDaily(cookie: string): Promise<DailyBody> {
  const res = await authFetch('/api/v1/quests/daily', {}, cookie);
  expect(res.status).toBe(200);
  return (await res.json()) as DailyBody;
}

async function setConfig(key: string, value: unknown): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', key)
    .execute();
}

/** Donne au joueur une carte REGION : condition d’accès à SAVE_ONE_TABLEAU. */
async function seedRegionCard(userId: string): Promise<void> {
  await insertUserCard(
    db,
    userId,
    { category: 'REGION', ref_code: `${prefix}-REGION`, rarity: 'COMMUNE' },
    200,
    'BASE',
  );
}

/** Date d'inscription antérieure à la fenêtre E44 : compte établi, cinq quêtes. */
const ESTABLISHED_SIGNUP = new Date('2026-11-01T12:00:00Z');

/** Fixe la date d'inscription du compte pour tester l'ancienneté des quêtes. */
async function setSignupDate(userId: string, createdAt: Date): Promise<void> {
  await db.updateTable('user').set({ createdAt }).where('id', '=', userId).execute();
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

/** Instant à midi UTC du jour de Paris donné — jamais ambigu autour de minuit. */
function parisNoon(day: string): Date {
  return new Date(`${day}T11:00:00Z`);
}

function targetsFor(now: Date): Map<string, number> {
  const day = parisDayKey(now);
  return new Map(DAILY_QUEST_KEYS.map((key) => [key, dailyQuestTarget(key, day)]));
}

async function expectHttpError(
  promise: Promise<unknown>,
  status: HttpError['status'],
  code: string,
) {
  try {
    await promise;
    throw new Error(`L’appel aurait dû échouer avec ${status} ${code}.`);
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError);
    const http = error as HttpError;
    expect(http.status).toBe(status);
    expect(http.code).toBe(code);
  }
}

async function seedStationTicket(userId: string): Promise<string> {
  const grid = Array.from({ length: 16 }, () => ({ kind: 'STATION' }));
  const row = await db
    .insertInto('tickets')
    .values({
      user_id: userId,
      status: 'ACTIVE',
      grid,
      treasure_index: 0,
      scrapes_remaining: 4,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function scratchCell(ticketId: string, cookie: string, cellIndex: number): Promise<void> {
  const res = await authFetch(
    `/api/v1/tickets/${ticketId}/scratch`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cellIndex }),
    },
    cookie,
  );
  expect(res.status).toBe(200);
}

async function claimAllQuests(
  playerId: string,
  now: Date,
  keys: readonly DailyQuestKey[] = DAILY_QUEST_KEYS,
) {
  const claims = [];
  for (const key of keys) {
    claims.push(await db.transaction().execute((trx) => claimDailyQuest(trx, playerId, key, now)));
  }
  return claims;
}

beforeAll(async () => {
  await runMigrations(db);
});

afterEach(() => {
  mock.restore();
});

afterAll(async () => {
  await setConfig('DAILY_QUESTS_ENABLED', true);
  await setConfig('DAILY_STREAK_ENABLED', true);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('P0.2 — API des quêtes quotidiennes', () => {
  it('refuse sans session', async () => {
    const res = await authFetch('/api/v1/quests/daily');
    expect(res.status).toBe(401);
  });

  it('rend la journée de Paris avec les trois quêtes disponibles sans carte REGION le premier jour', async () => {
    const player = await signUp('initial');
    const res = await authFetch('/api/v1/quests/daily', {}, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as DailyBody;
    expect(body.enabled).toBe(true);
    expect(body.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.quests.map((quest) => quest.key)).toEqual([
      'SCRATCH_TICKETS',
      'FIND_LEGENDAIRE',
      'FIND_EPIQUES',
    ]);
    for (const quest of body.quests) {
      const definition = DAILY_QUESTS.find((entry) => entry.key === quest.key);
      expect(definition).toBeDefined();
      expect(quest.target).toBe(dailyQuestTarget(quest.key as never, body.day));
      expect(quest.target).toBeGreaterThanOrEqual(definition?.minTarget ?? 1);
      expect(quest.target).toBeLessThanOrEqual(definition?.maxTarget ?? quest.target);
      expect(quest.progress).toBe(0);
      expect(quest.claimed).toBe(false);
      expect(quest.rewardEcus).toBe(5);
    }
    expect(body.streak?.current).toBe(0);
    expect(body.allBonusEcus).toBe(10);
    expect(body.allBonusClaimed).toBe(false);
  });

  it('progresse, réclame, crédite le bonus complet et reste idempotent', async () => {
    const player = await signUp('claim');
    await setSignupDate(player.userId, ESTABLISHED_SIGNUP);
    await seedRegionCard(player.userId);
    const now = new Date('2026-12-14T23:30:00Z'); // 15 décembre à Paris
    const day = '2026-12-15';
    const targets = targetsFor(now);

    for (const key of DAILY_QUEST_KEYS) {
      const target = targets.get(key) ?? 1;
      await recordQuestEvent(db, player.userId, key, target, now);
    }
    // Un second événement ne dépasse jamais la cible.
    await recordQuestEvent(
      db,
      player.userId,
      'SCRATCH_TICKETS',
      (targets.get('SCRATCH_TICKETS') ?? 1) + 1,
      now,
    );

    const view = await getDailyQuests(db, player.userId, now);
    expect(view.enabled).toBe(true);
    if (!view.enabled) throw new Error('quêtes attendues activées');
    expect(view.day).toBe(day);
    expect(view.quests.map((quest) => quest.key)).toEqual([...DAILY_QUEST_KEYS]);
    expect(view.quests.map((quest) => quest.progress)).toEqual(
      DAILY_QUEST_KEYS.map((key) => targets.get(key) ?? 1),
    );
    expect(view.quests.map((quest) => quest.target)).toEqual(
      DAILY_QUEST_KEYS.map((key) => targets.get(key) ?? 1),
    );

    const claims = await claimAllQuests(player.userId, now);
    expect(claims.every((claim) => claim.rewardEcus === 5)).toBe(true);
    expect(claims.slice(0, -1).every((claim) => !claim.allBonusGranted)).toBe(true);
    expect(claims.at(-1)?.allBonusGranted).toBe(true);
    expect(claims.at(-1)?.allBonusEcus).toBe(10);

    await expectHttpError(
      db
        .transaction()
        .execute((trx) => claimDailyQuest(trx, player.userId, 'SCRATCH_TICKETS', now)),
      409,
      'QUEST_ALREADY_CLAIMED',
    );

    // 5 × 5 écus de quêtes + 10 écus de bonus complet.
    expect(await readCurrency(player.userId)).toBe(35);

    const ledger = await db
      .selectFrom('currency_ledger')
      .select(['reason', 'delta'])
      .where('user_id', '=', player.userId)
      .orderBy('reason', 'asc')
      .execute();
    const reasons = ledger.map((row) => row.reason);
    for (const key of DAILY_QUEST_KEYS) {
      expect(reasons).toContain(`DAILY_QUEST:${day}:${key}`);
    }
    expect(reasons).toContain(`DAILY_BONUS:${day}:ALL_QUESTS`);
    expect(
      ledger.filter((row) => row.reason.startsWith('DAILY_QUEST:')).every((row) => row.delta === 5),
    ).toBe(true);
    expect(ledger.find((row) => row.reason === `DAILY_BONUS:${day}:ALL_QUESTS`)?.delta).toBe(10);

    const bonuses = await db
      .selectFrom('user_daily_bonuses')
      .select('bonus_kind')
      .where('user_id', '=', player.userId)
      .where('day', '=', day)
      .where('bonus_kind', '=', 'ALL_QUESTS')
      .execute();
    expect(bonuses).toHaveLength(1);

    const after = await getDailyQuests(db, player.userId, now);
    expect(after.enabled).toBe(true);
    if (after.enabled) {
      expect(after.quests.every((quest) => quest.claimed)).toBe(true);
      expect(after.allBonusClaimed).toBe(true);
    }
  });

  it('calcule le bonus complet sur les quatre quêtes disponibles sans carte REGION', async () => {
    const player = await signUp('noregion');
    await setSignupDate(player.userId, ESTABLISHED_SIGNUP);
    const now = new Date('2026-12-14T23:30:00Z');
    const day = '2026-12-15';
    const targets = targetsFor(now);
    const availableKeys: DailyQuestKey[] = [
      'SCRATCH_TICKETS',
      'FIND_LEGENDAIRE',
      'FIND_EPIQUES',
      'CRAFT_CARDS',
    ];

    const initial = await getDailyQuests(db, player.userId, now);
    expect(initial.enabled).toBe(true);
    if (!initial.enabled) throw new Error('quêtes attendues activées');
    expect(initial.quests.map((quest) => quest.key)).toEqual(availableKeys);

    // Un événement sur une quête indisponible ne débloque pas le bonus à lui seul.
    await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, now);
    const afterUnavailable = await getDailyQuests(db, player.userId, now);
    if (!afterUnavailable.enabled) throw new Error('quêtes attendues activées');
    expect(afterUnavailable.allBonusClaimed).toBe(false);
    expect(await readCurrency(player.userId)).toBe(0);

    await expectHttpError(
      db
        .transaction()
        .execute((trx) => claimDailyQuest(trx, player.userId, 'SAVE_ONE_TABLEAU', now)),
      405,
      'QUEST_UNKNOWN',
    );

    for (const key of availableKeys) {
      const target = targets.get(key) ?? 1;
      await recordQuestEvent(db, player.userId, key, target, now);
    }
    const claims = await claimAllQuests(player.userId, now, availableKeys);
    expect(claims).toHaveLength(4);
    expect(claims.slice(0, -1).every((claim) => !claim.allBonusGranted)).toBe(true);
    expect(claims.at(-1)?.allBonusGranted).toBe(true);
    expect(claims.at(-1)?.allBonusEcus).toBe(10);

    // 4 × 5 écus de quêtes + 10 écus de bonus complet.
    expect(await readCurrency(player.userId)).toBe(30);

    const fragment = await db
      .selectFrom('user_patrimoine_grants')
      .select(['source', sql<string>`day::text`.as('day')])
      .where('user_id', '=', player.userId)
      .where('source', '=', 'QUESTS')
      .executeTakeFirst();
    expect(fragment?.day).toBe(day);

    const after = await getDailyQuests(db, player.userId, now);
    if (!after.enabled) throw new Error('quêtes attendues activées');
    expect(after.allBonusClaimed).toBe(true);
  });

  it('isole dans un SAVEPOINT l’échec du fragment de patrimoine des quêtes et le journalise', async () => {
    const player = await signUp('fragfail');
    await setSignupDate(player.userId, ESTABLISHED_SIGNUP);
    const now = new Date('2026-12-14T23:30:00Z');
    const targets = targetsFor(now);
    const availableKeys: DailyQuestKey[] = [
      'SCRATCH_TICKETS',
      'FIND_LEGENDAIRE',
      'FIND_EPIQUES',
      'CRAFT_CARDS',
    ];
    for (const key of availableKeys) {
      await recordQuestEvent(db, player.userId, key, targets.get(key) ?? 1, now);
    }

    const warn = spyOn(console, 'warn').mockImplementation(() => {});
    const cleanup = await installFailOnInsertTrigger(db, {
      name: `quests_patrimoine_${prefix}`,
      table: 'user_patrimoine_grants',
      column: 'user_id',
      value: player.userId,
    });
    try {
      const claims = await claimAllQuests(player.userId, now, availableKeys);
      expect(claims.at(-1)?.allBonusGranted).toBe(true);
      expect(claims.at(-1)?.allBonusEcus).toBe(10);

      // L’action principale est commitée : quêtes réclamées, bonus complet et
      // écus, malgré l’échec annexe.
      const claimed = await db
        .selectFrom('user_daily_quests')
        .select('quest_key')
        .where('user_id', '=', player.userId)
        .where('day', '=', '2026-12-15')
        .where('claimed_at', 'is not', null)
        .execute();
      expect(claimed).toHaveLength(4);
      expect(await readCurrency(player.userId)).toBe(30);
      const bonus = await db
        .selectFrom('user_daily_bonuses')
        .select('bonus_kind')
        .where('user_id', '=', player.userId)
        .where('bonus_kind', '=', 'ALL_QUESTS')
        .execute();
      expect(bonus).toHaveLength(1);

      const grantsBefore = await db
        .selectFrom('user_patrimoine_grants')
        .select('source')
        .where('user_id', '=', player.userId)
        .execute();
      expect(grantsBefore).toHaveLength(0);

      const logged = warn.mock.calls.find((call) => String(call[0]).includes('[hexamap]'));
      expect(logged).toBeDefined();
      expect(logged?.some((arg) => arg instanceof Error)).toBe(true);

      // Une fois l’échec disparu, un rejeu du calcul crédite le fragment une
      // seule fois (idempotence de `user_patrimoine_grants`).
      await cleanup();
      await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, now);
      await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, now);
      const grantsAfter = await db
        .selectFrom('user_patrimoine_grants')
        .select('source')
        .where('user_id', '=', player.userId)
        .where('source', '=', 'QUESTS')
        .execute();
      expect(grantsAfter).toHaveLength(1);
      const patrimoine = await db
        .selectFrom('user_patrimoine')
        .select('fragments')
        .where('user_id', '=', player.userId)
        .executeTakeFirst();
      expect(patrimoine?.fragments).toBe(1);
    } finally {
      await cleanup();
    }
  });

  it('isole dans un SAVEPOINT l’échec du palier de parrainage STREAK_7 et le journalise', async () => {
    const referrer = await signUp('mref');
    const follower = await signUp('mfoll');
    await db
      .insertInto('referrals')
      .values({
        referred_id: follower.userId,
        referrer_id: referrer.userId,
        code: `${prefix}ref`,
        qualified_at: new Date('2026-12-01T12:00:00Z'),
        rewarded_at: new Date('2026-12-01T12:00:00Z'),
      })
      .execute();
    for (const day of [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]) {
      await recordQuestEvent(db, follower.userId, 'SAVE_ONE_TABLEAU', 1, parisNoon(day));
    }

    const warn = spyOn(console, 'warn').mockImplementation(() => {});
    const cleanup = await installFailOnInsertTrigger(db, {
      name: `quests_milestone_${prefix}`,
      table: 'referral_milestones',
      column: 'referred_id',
      value: follower.userId,
    });
    try {
      await db
        .transaction()
        .execute((trx) =>
          recordQuestEvent(trx, follower.userId, 'SAVE_ONE_TABLEAU', 1, parisNoon('2026-12-07')),
        );

      // La série du septième jour est commitée malgré l’échec du palier annexe.
      const streak = await db
        .selectFrom('user_daily_streaks')
        .select(['current_streak', sql<string | null>`last_active_day::text`.as('last_active_day')])
        .where('user_id', '=', follower.userId)
        .executeTakeFirst();
      expect(streak?.current_streak).toBe(7);
      expect(streak?.last_active_day).toBe('2026-12-07');
      const bonuses = await db
        .selectFrom('user_daily_bonuses')
        .select('bonus_kind')
        .where('user_id', '=', follower.userId)
        .where('bonus_kind', '=', 'STREAK_7')
        .execute();
      expect(bonuses).toHaveLength(1);
      expect(await readBonusCharges(follower.userId)).toBe(1);

      const milestones = await db
        .selectFrom('referral_milestones')
        .select('milestone')
        .where('referred_id', '=', follower.userId)
        .execute();
      expect(milestones).toHaveLength(0);
      const logged = warn.mock.calls.find((call) => String(call[0]).includes('[hexamap]'));
      expect(logged).toBeDefined();
      expect(logged?.some((arg) => arg instanceof Error)).toBe(true);
    } finally {
      await cleanup();
    }
  });

  it('expose et rend réclamable SAVE_ONE_TABLEAU dès que le joueur possède une REGION', async () => {
    const player = await signUp('region');
    await setSignupDate(player.userId, ESTABLISHED_SIGNUP);
    await seedRegionCard(player.userId);
    const now = new Date();

    const daily = await readDaily(player.cookie);
    expect(daily.quests.map((quest) => quest.key)).toEqual([
      'SCRATCH_TICKETS',
      'FIND_LEGENDAIRE',
      'FIND_EPIQUES',
      'SAVE_ONE_TABLEAU',
      'CRAFT_CARDS',
    ]);

    await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, now);
    const claim = await db
      .transaction()
      .execute((trx) => claimDailyQuest(trx, player.userId, 'SAVE_ONE_TABLEAU', now));
    expect(claim.claimed).toBe(true);
    expect(claim.rewardEcus).toBe(5);
  });

  it('refuse une quête incomplète et une clé inconnue sans rien créditer', async () => {
    const player = await signUp('errors');
    const now = new Date('2026-12-14T23:30:00Z');
    const target = dailyQuestTarget('SCRATCH_TICKETS', '2026-12-15');
    await recordQuestEvent(db, player.userId, 'SCRATCH_TICKETS', target - 1, now);

    await expectHttpError(
      db
        .transaction()
        .execute((trx) => claimDailyQuest(trx, player.userId, 'SCRATCH_TICKETS', now)),
      409,
      'QUEST_NOT_COMPLETE',
    );
    await expectHttpError(
      db.transaction().execute((trx) => claimDailyQuest(trx, player.userId, 'NOPE', now)),
      405,
      'QUEST_UNKNOWN',
    );
    expect(await readCurrency(player.userId)).toBe(0);
  });

  it('la route POST réclame via la session et met le GET à jour', async () => {
    const player = await signUp('route');
    await seedRegionCard(player.userId);
    const now = new Date();
    await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, now);

    const res = await authFetch(
      '/api/v1/quests/daily/SAVE_ONE_TABLEAU/claim',
      { method: 'POST' },
      player.cookie,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { claimed: boolean; rewardEcus: number; day: string };
    expect(body.claimed).toBe(true);
    expect(body.rewardEcus).toBe(5);

    const view = await authFetch('/api/v1/quests/daily', {}, player.cookie);
    const viewBody = (await view.json()) as { quests: Array<{ key: string; claimed: boolean }> };
    expect(viewBody.quests.find((quest) => quest.key === 'SAVE_ONE_TABLEAU')?.claimed).toBe(true);
  });

  it('compte un ticket gratté une seule fois, même après plusieurs cases', async () => {
    const player = await signUp('tickets');
    const firstTicket = await seedStationTicket(player.userId);
    await scratchCell(firstTicket, player.cookie, 0);
    let daily = await readDaily(player.cookie);
    expect(daily.quests.find((quest) => quest.key === 'SCRATCH_TICKETS')?.progress).toBe(1);

    await scratchCell(firstTicket, player.cookie, 1);
    daily = await readDaily(player.cookie);
    expect(daily.quests.find((quest) => quest.key === 'SCRATCH_TICKETS')?.progress).toBe(1);

    await db
      .updateTable('tickets')
      .set({ status: 'EXHAUSTED', scrapes_remaining: 0 })
      .where('id', '=', firstTicket)
      .execute();
    const secondTicket = await seedStationTicket(player.userId);
    await scratchCell(secondTicket, player.cookie, 0);
    daily = await readDaily(player.cookie);
    expect(daily.quests.find((quest) => quest.key === 'SCRATCH_TICKETS')?.progress).toBe(2);
  });

  it('compte les légendaires et les épiques obtenues par une carte insérée', async () => {
    const player = await signUp('rarity');
    const before = await readDaily(player.cookie);
    const epicTarget = before.quests.find((quest) => quest.key === 'FIND_EPIQUES')?.target ?? 1;

    await insertUserCard(
      db,
      player.userId,
      { category: 'COMMUNE', ref_code: `${prefix}-leg`, rarity: 'LEGENDAIRE' },
      2000,
      'BASE',
    );
    await insertUserCard(
      db,
      player.userId,
      { category: 'COMMUNE', ref_code: `${prefix}-epic`, rarity: 'EPIQUE' },
      1250,
      'BASE',
    );
    await insertUserCard(
      db,
      player.userId,
      { category: 'COMMUNE', ref_code: `${prefix}-epic-2`, rarity: 'EPIQUE' },
      1250,
      'BASE',
    );

    const daily = await readDaily(player.cookie);
    expect(daily.quests.find((quest) => quest.key === 'FIND_LEGENDAIRE')?.progress).toBe(1);
    expect(daily.quests.find((quest) => quest.key === 'FIND_EPIQUES')?.progress).toBe(
      Math.min(2, epicTarget),
    );
  });

  it('compte une fusion et la carte obtenue à L’Atelier', async () => {
    const player = await signUp('craft');
    await setSignupDate(player.userId, ESTABLISHED_SIGNUP);
    const communeCode = `${prefix}-CRAFT`;
    const regionCode = `${prefix}-CRAFT-R`;
    const departementCode = `${prefix}-CRAFT-D`;
    await db.insertInto('ref_regions').values({ code: regionCode, nom: 'Région Fusion' }).execute();
    await db
      .insertInto('ref_departements')
      .values({
        code: departementCode,
        nom: 'Département Fusion',
        code_region: regionCode,
        population: 1000,
      })
      .execute();
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: communeCode,
        nom: 'Commune Fusion',
        code_departement: departementCode,
        code_region: regionCode,
        population: 5000,
        rarete: 'RARE',
        score_base: 750,
      })
      .execute();

    try {
      for (let index = 0; index < 3; index += 1) {
        await db
          .insertInto('user_cards')
          .values({
            user_id: player.userId,
            category: 'COMMUNE',
            ref_code: communeCode,
            rarity: 'RARE',
            score: 750,
          })
          .execute();
      }

      const res = await authFetch(
        '/api/v1/atelier/craft',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            category: 'COMMUNE',
            refCode: communeCode,
            rarity: 'RARE',
          }),
        },
        player.cookie,
      );
      expect(res.status).toBe(201);

      const daily = await readDaily(player.cookie);
      expect(daily.quests.find((quest) => quest.key === 'CRAFT_CARDS')?.progress).toBe(1);
      expect(daily.quests.find((quest) => quest.key === 'FIND_EPIQUES')?.progress).toBe(1);
    } finally {
      await db.deleteFrom('user_cards').where('user_id', '=', player.userId).execute();
      await db.deleteFrom('ref_communes').where('code_insee', '=', communeCode).execute();
      await db.deleteFrom('ref_departements').where('code', '=', departementCode).execute();
      await db.deleteFrom('ref_regions').where('code', '=', regionCode).execute();
    }
  });

  it('suit la série sur jours consécutifs, la remet à 1 après un trou, et paie le palier une fois', async () => {
    const player = await signUp('streak');
    const days = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ];

    for (const [index, day] of days.entries()) {
      await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, parisNoon(day));
      const view = await getDailyQuests(db, player.userId, parisNoon(day));
      expect(view.enabled).toBe(true);
      if (!view.enabled || view.streak === null) throw new Error('série attendue');
      expect(view.streak.current).toBe(index + 1);
    }

    expect(await readBonusCharges(player.userId)).toBe(1);
    const milestones = await db
      .selectFrom('user_daily_bonuses')
      .select('bonus_kind')
      .where('user_id', '=', player.userId)
      .where('bonus_kind', '=', 'STREAK_7')
      .execute();
    expect(milestones).toHaveLength(1);

    // Rejouer le même jour ne recrédite rien.
    await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, parisNoon('2026-12-07'));
    expect(await readBonusCharges(player.userId)).toBe(1);

    // Un jour manquant remet la série à 1.
    await recordQuestEvent(db, player.userId, 'SAVE_ONE_TABLEAU', 1, parisNoon('2026-12-09'));
    const afterGap = await getDailyQuests(db, player.userId, parisNoon('2026-12-09'));
    expect(afterGap.enabled).toBe(true);
    if (afterGap.enabled && afterGap.streak) {
      expect(afterGap.streak.current).toBe(1);
      expect(afterGap.streak.best).toBe(7);
    }
  });

  it('désactivé : GET rend la forme vide, réclamation en 503, aucun événement écrit', async () => {
    const player = await signUp('disabled');
    await setConfig('DAILY_QUESTS_ENABLED', false);
    try {
      const res = await authFetch('/api/v1/quests/daily', {}, player.cookie);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ enabled: false, quests: [], streak: null });

      await recordQuestEvent(db, player.userId, 'SCRATCH_TICKETS', 1, new Date());
      const rows = await db
        .selectFrom('user_daily_quests')
        .select('quest_key')
        .where('user_id', '=', player.userId)
        .execute();
      expect(rows).toHaveLength(0);

      const claim = await authFetch(
        '/api/v1/quests/daily/SCRATCH_TICKETS/claim',
        { method: 'POST' },
        player.cookie,
      );
      expect(claim.status).toBe(503);
      expect(((await claim.json()) as { code: string }).code).toBe('DAILY_QUESTS_DISABLED');
      expect(await readCurrency(player.userId)).toBe(0);
    } finally {
      await setConfig('DAILY_QUESTS_ENABLED', true);
    }
  });

  it('n’expose que la session authentifiée, jamais le joueur d’un autre', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bob');
    await seedRegionCard(alice.userId);
    await seedRegionCard(bob.userId);
    const now = new Date();
    await recordQuestEvent(db, alice.userId, 'SAVE_ONE_TABLEAU', 1, now);

    const aliceView = await authFetch('/api/v1/quests/daily', {}, alice.cookie);
    const aliceBody = (await aliceView.json()) as {
      quests: Array<{ key: string; progress: number; claimed: boolean }>;
    };
    expect(aliceBody.quests.find((quest) => quest.key === 'SAVE_ONE_TABLEAU')?.progress).toBe(1);

    const bobView = await authFetch('/api/v1/quests/daily', {}, bob.cookie);
    const body = (await bobView.json()) as {
      quests: Array<{ key: string; progress: number; claimed: boolean }>;
    };
    expect(body.quests.find((quest) => quest.key === 'SAVE_ONE_TABLEAU')?.progress).toBe(0);
    expect(body.quests.every((quest) => !quest.claimed)).toBe(true);
  });
});

describe('E44 — la quête CRAFT_CARDS est optionnelle la première semaine', () => {
  it('masque CRAFT_CARDS jusqu’à J+6, refuse le contournement et accorde le bonus sans elle', async () => {
    const player = await signUp('e44week');
    // Inscription le 9 décembre 2026 à Paris ; le 15 décembre à Paris = J+6.
    await setSignupDate(player.userId, new Date('2026-12-09T10:00:00Z'));
    const now = new Date('2026-12-14T23:30:00Z'); // 15 décembre à Paris
    const day = parisDayKey(now);
    expect(day).toBe('2026-12-15');
    const targets = targetsFor(now);
    const availableKeys: DailyQuestKey[] = ['SCRATCH_TICKETS', 'FIND_LEGENDAIRE', 'FIND_EPIQUES'];

    const view = await getDailyQuests(db, player.userId, now);
    expect(view.enabled).toBe(true);
    if (!view.enabled) throw new Error('quêtes attendues activées');
    expect(view.quests.map((quest) => quest.key)).toEqual(availableKeys);

    // La progression CRAFT_CARDS n'est pas enregistrée pendant la fenêtre.
    await recordQuestEvent(db, player.userId, 'CRAFT_CARDS', targets.get('CRAFT_CARDS') ?? 1, now);
    const hiddenProgress = await db
      .selectFrom('user_daily_quests')
      .select('quest_key')
      .where('user_id', '=', player.userId)
      .where('day', '=', day)
      .where('quest_key', '=', 'CRAFT_CARDS')
      .execute();
    expect(hiddenProgress).toHaveLength(0);

    // Même avec une ligne complète insérée de force, la réclamation est refusée.
    await db
      .insertInto('user_daily_quests')
      .values({
        user_id: player.userId,
        day,
        quest_key: 'CRAFT_CARDS',
        progress: dailyQuestTarget('CRAFT_CARDS', day),
        claimed_at: null,
      })
      .execute();
    await expectHttpError(
      db.transaction().execute((trx) => claimDailyQuest(trx, player.userId, 'CRAFT_CARDS', now)),
      405,
      'QUEST_UNKNOWN',
    );
    expect(await readCurrency(player.userId)).toBe(0);

    // La route HTTP refuse aussi la réclamation manuelle pour un compte neuf.
    const fresh = await signUp('e44route');
    const routeClaim = await authFetch(
      '/api/v1/quests/daily/CRAFT_CARDS/claim',
      { method: 'POST' },
      fresh.cookie,
    );
    expect(routeClaim.status).toBe(405);
    expect(((await routeClaim.json()) as { code: string }).code).toBe('QUEST_UNKNOWN');
    expect(await readCurrency(fresh.userId)).toBe(0);

    for (const key of availableKeys) {
      await recordQuestEvent(db, player.userId, key, targets.get(key) ?? 1, now);
    }
    const claims = await claimAllQuests(player.userId, now, availableKeys);
    expect(claims).toHaveLength(3);
    expect(claims.slice(0, -1).every((claim) => !claim.allBonusGranted)).toBe(true);
    expect(claims.at(-1)?.allBonusGranted).toBe(true);
    expect(claims.at(-1)?.allBonusEcus).toBe(10);
    // 3 × 5 écus de quêtes + 10 écus de bonus complet.
    expect(await readCurrency(player.userId)).toBe(25);

    const bonus = await db
      .selectFrom('user_daily_bonuses')
      .select('bonus_kind')
      .where('user_id', '=', player.userId)
      .where('day', '=', day)
      .where('bonus_kind', '=', 'ALL_QUESTS')
      .execute();
    expect(bonus).toHaveLength(1);

    const after = await getDailyQuests(db, player.userId, now);
    if (!after.enabled) throw new Error('quêtes attendues activées');
    expect(after.allBonusClaimed).toBe(true);
    expect(after.quests.map((quest) => quest.key)).toEqual(availableKeys);
  });

  it('réintroduit CRAFT_CARDS le 8e jour au changement de journée de Paris', async () => {
    const player = await signUp('e44bord');
    // Inscription le 1er décembre 2026 à 11:00 à Paris.
    await setSignupDate(player.userId, new Date('2026-12-01T10:00:00Z'));

    const j6 = new Date('2026-12-07T22:59:59Z'); // 7 décembre 23:59:59 à Paris
    const j7 = new Date('2026-12-07T23:00:00Z'); // 8 décembre 00:00 à Paris
    const j6View = await getDailyQuests(db, player.userId, j6);
    if (!j6View.enabled) throw new Error('quêtes attendues activées');
    expect(j6View.quests.map((quest) => quest.key)).not.toContain('CRAFT_CARDS');

    const j7View = await getDailyQuests(db, player.userId, j7);
    if (!j7View.enabled) throw new Error('quêtes attendues activées');
    expect(j7View.quests.map((quest) => quest.key)).toEqual([
      'SCRATCH_TICKETS',
      'FIND_LEGENDAIRE',
      'FIND_EPIQUES',
      'CRAFT_CARDS',
    ]);

    const target = dailyQuestTarget('CRAFT_CARDS', '2026-12-08');
    await recordQuestEvent(db, player.userId, 'CRAFT_CARDS', target, j7);
    const record = await db
      .selectFrom('user_daily_quests')
      .select(['progress', 'claimed_at'])
      .where('user_id', '=', player.userId)
      .where('day', '=', '2026-12-08')
      .where('quest_key', '=', 'CRAFT_CARDS')
      .executeTakeFirst();
    expect(record?.progress).toBe(target);
    const claim = await db
      .transaction()
      .execute((trx) => claimDailyQuest(trx, player.userId, 'CRAFT_CARDS', j7));
    expect(claim.claimed).toBe(true);
    expect(claim.rewardEcus).toBe(5);
  });
});
