import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { setChallengeClock } from '@hexamap/api/lib/challenge-clock';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  CIRCLE_CODE_ALPHABET,
  CIRCLE_CODE_LENGTH,
  CIRCLE_MAX_MEMBERS,
  CIRCLE_WEEKLY_REWARD_ECUS,
  CIRCLE_WEEKLY_TARGET,
  CIRCLE_WEEKLY_TIERS,
  generateCircleCode,
  validateCircleEmblem,
  validateCircleName,
  weekStartParis,
} from '@hexamap/shared';
import * as migration0039 from '../../db/migrations/0039_circles';

const db = createDb(process.env.DATABASE_URL ?? '');
const migrationUp = migration0039.up as unknown as (exec: typeof db) => Promise<void>;

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const FIXED_NOW = new Date('2026-12-16T12:00:00Z');
const CURRENT_WEEK = '2026-12-14';
const PREVIOUS_WEEK = '2026-12-07';
const DEFAULT_PASSWORD = 'motdepasse-123';

const CIRCLE_CONFIG = {
  CIRCLES_ENABLED: true,
  CIRCLE_WEEKLY_TARGET: 50,
  CIRCLE_WEEKLY_REWARD_ECUS: 10,
} as const;

type SpecCategory = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE' | 'MONUMENT';
type SpecRarity = 'COMMUNE' | 'INHABITUELLE' | 'RARE' | 'EPIQUE' | 'LEGENDAIRE' | 'MYTHIQUE';

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface CircleMemberBody {
  id: string;
  pseudo: string | null;
  role: 'OWNER' | 'MEMBER';
  joinedAt: string;
}

interface CircleRarityCountsBody {
  epiques: number;
  legendaires: number;
  mythiques: number;
}

interface CircleTierBody {
  id: 'ECLAIREUR' | 'EXPLORATEUR' | 'MAITRE';
  label: string;
  distinctCards: number;
  epiques: number;
  legendaires: number;
  mythiques: number;
  rewardEcus: number;
  reached: boolean;
  claimed: boolean;
  claimable: boolean;
}

interface CircleWeeklyBody {
  weekStart: string;
  distinctCards: number;
  rarityCounts: CircleRarityCountsBody;
  target: number;
  claimable: boolean;
  claimed: boolean;
  rewardEcus: number;
  tiers: CircleTierBody[];
}

interface CircleBody {
  id: string;
  name: string;
  emblem: string;
  inviteCode: string;
  ownerId: string;
  members: CircleMemberBody[];
  weekly: CircleWeeklyBody;
}

interface MeBody {
  enabled: boolean;
  circle: CircleBody | null;
  leaderboardRank: number | null;
  maxMembers: number;
}

interface LeaderboardEntryBody {
  rank: number;
  id: string;
  name: string;
  emblem: string;
  members: number;
  distinctCards: number;
  rarityCounts: CircleRarityCountsBody;
  tiersReached: number;
  target: number;
}

interface LeaderboardBody {
  enabled: boolean;
  circle: LeaderboardEntryBody | null;
  leaderboard: LeaderboardEntryBody[];
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `${prefix}-${crypto.randomUUID().slice(0, 5)}`;
  const email = `circles-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password: DEFAULT_PASSWORD, name: 'Spec', pseudo }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string; pseudo?: string } };
  createdUserIds.push(body.user.id);
  return {
    cookie: extractSessionCookie(res),
    userId: body.user.id,
    pseudo: body.user.pseudo ?? pseudo,
  };
}

async function signInGuest(): Promise<Player> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-in/anonymous`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: '{}',
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string; isAnonymous?: boolean } };
  expect(body.user.isAnonymous).toBe(true);
  createdUserIds.push(body.user.id);
  return {
    cookie: extractSessionCookie(res),
    userId: body.user.id,
    pseudo: 'Invite',
  };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

function jsonBody(body: unknown, method = 'POST'): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function setConfig(key: string, value: unknown): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', key)
    .execute();
}

async function resetConfig(): Promise<void> {
  for (const [key, value] of Object.entries(CIRCLE_CONFIG)) {
    await setConfig(key, value);
  }
}

async function getMe(player: Player, query = ''): Promise<Response> {
  return authFetch(`/api/v1/circles/me${query}`, {}, player.cookie);
}

async function createCircle(
  player: Player,
  body: { name: string; emblem: string } = { name: 'Les Arpenteurs', emblem: '🧭' },
): Promise<Response> {
  return authFetch('/api/v1/circles', jsonBody(body), player.cookie);
}

async function joinCircle(player: Player, inviteCode: string): Promise<Response> {
  return authFetch('/api/v1/circles/join', jsonBody({ inviteCode }), player.cookie);
}

async function leaveCircle(player: Player): Promise<Response> {
  return authFetch('/api/v1/circles/leave', { method: 'POST' }, player.cookie);
}

async function claimReward(player: Player, body?: Record<string, unknown>): Promise<Response> {
  return authFetch(
    '/api/v1/circles/weekly/claim',
    body ? jsonBody(body) : { method: 'POST' },
    player.cookie,
  );
}

async function insertCards(
  userId: string,
  entries: Array<{
    refCode: string;
    category?: SpecCategory;
    rarity?: SpecRarity;
    acquiredAt?: Date;
  }>,
): Promise<void> {
  if (entries.length === 0) return;
  await db
    .insertInto('user_cards')
    .values(
      entries.map((entry) => {
        const category = entry.category ?? 'COMMUNE';
        return {
          user_id: userId,
          category,
          ref_code: entry.refCode,
          rarity: category === 'MONUMENT' ? null : (entry.rarity ?? 'RARE'),
          score: category === 'MONUMENT' ? null : 750,
          acquired_at: entry.acquiredAt ?? FIXED_NOW,
        };
      }),
    )
    .execute();
}

async function firstMonumentCode(): Promise<string> {
  const row = await db.selectFrom('ref_monuments').select('code').limit(1).executeTakeFirst();
  return row?.code ?? 'MONUMENT-SPEC';
}

function keysOf(count: number, label: string): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}-${label}-${index + 1}`);
}

async function readCurrency(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  return row.currency ?? 0;
}

async function ledgerRows(
  userId: string,
  reasonPrefix?: string,
): Promise<Array<{ delta: number; reason: string }>> {
  let query = db
    .selectFrom('currency_ledger')
    .select(['delta', 'reason'])
    .where('user_id', '=', userId);
  if (reasonPrefix) query = query.where('reason', 'like', `${reasonPrefix}%`);
  return query.execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await migrationUp(db);
  await resetConfig();
  setChallengeClock(() => new Date(FIXED_NOW.getTime()));
});

afterAll(async () => {
  setChallengeClock(null);
  await resetConfig();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('currency_ledger').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Cercles — migration 0039', () => {
  it('rejoue `up` deux fois et laisse tables et clés de configuration', async () => {
    await migrationUp(db);
    await migrationUp(db);

    const rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', Object.keys(CIRCLE_CONFIG))
      .execute();
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.value).toBe(CIRCLE_CONFIG[row.key as keyof typeof CIRCLE_CONFIG]);
    }

    expect(await db.selectFrom('circles').select('id').limit(0).execute()).toEqual([]);
    expect(await db.selectFrom('circle_members').select('user_id').limit(0).execute()).toEqual([]);
    expect(
      await db.selectFrom('circle_weekly_claims').select('user_id').limit(0).execute(),
    ).toEqual([]);

    const columns = await sql<{ column_name: string }>`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = 'circle_weekly_claims'
    `.execute(db);
    expect(columns.rows.map((row) => row.column_name)).toContain('tier');

    const primaryKey = await sql<{ column_name: string }>`
      select a.attname as column_name
      from pg_constraint c
      join unnest(c.conkey) with ordinality as k(attnum, ord) on true
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
      where c.conrelid = 'circle_weekly_claims'::regclass
        and c.contype = 'p'
      order by k.ord
    `.execute(db);
    expect(primaryKey.rows.map((row) => row.column_name)).toEqual([
      'circle_id',
      'week_start',
      'user_id',
      'tier',
    ]);
  });
});

describe('Cercles — règles pures', () => {
  it('expose les limites, les paliers et un alphabet de code sans caractères ambigus', () => {
    expect(CIRCLE_MAX_MEMBERS).toBe(10);
    expect(CIRCLE_WEEKLY_TARGET).toBe(500);
    expect(CIRCLE_WEEKLY_REWARD_ECUS).toBe(10);
    expect(CIRCLE_WEEKLY_TIERS).toEqual([
      {
        id: 'ECLAIREUR',
        label: 'Éclaireurs',
        distinctCards: 150,
        epiques: 3,
        legendaires: 0,
        mythiques: 0,
        rewardEcus: 10,
      },
      {
        id: 'EXPLORATEUR',
        label: 'Explorateurs',
        distinctCards: 300,
        epiques: 8,
        legendaires: 1,
        mythiques: 0,
        rewardEcus: 20,
      },
      {
        id: 'MAITRE',
        label: 'Maîtres cartographes',
        distinctCards: 500,
        epiques: 15,
        legendaires: 3,
        mythiques: 1,
        rewardEcus: 30,
      },
    ]);
    expect(CIRCLE_WEEKLY_TIERS.at(-1)?.distinctCards ?? 0).toBe(CIRCLE_WEEKLY_TARGET);
    expect(CIRCLE_WEEKLY_TIERS[0]?.rewardEcus ?? 0).toBe(CIRCLE_WEEKLY_REWARD_ECUS);
    expect(CIRCLE_CODE_ALPHABET).toBe('ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    expect(CIRCLE_CODE_LENGTH).toBe(6);
    for (const forbidden of ['I', 'O', '0', '1']) {
      expect(CIRCLE_CODE_ALPHABET).not.toContain(forbidden);
    }
  });

  it('génère un code de 6 caractères déterministe pour un même rng', () => {
    const sequence = [0, 0.1, 0.25, 0.5, 0.75, 0.999];
    const makeRng = () => {
      let index = 0;
      return () => sequence[index++ % sequence.length] ?? 0;
    };

    const first = generateCircleCode(makeRng());
    const second = generateCircleCode(makeRng());
    expect(first).toBe(second);
    expect(first).toHaveLength(6);
    expect(first).toMatch(/^[A-Z2-9]{6}$/);

    for (let attempt = 0; attempt < 500; attempt += 1) {
      const code = generateCircleCode(makeRng());
      expect(code).toMatch(/^[A-Z2-9]{6}$/);
      for (const char of code) expect(CIRCLE_CODE_ALPHABET).toContain(char);
    }
  });

  it('normalise et valide le nom d’un cercle (3 à 30 caractères)', () => {
    expect(validateCircleName('  Les   Arpenteurs  ')).toEqual({
      ok: true,
      name: 'Les Arpenteurs',
    });
    expect(validateCircleName('abc')).toEqual({ ok: true, name: 'abc' });
    expect(validateCircleName('a'.repeat(30))).toEqual({ ok: true, name: 'a'.repeat(30) });
    expect(validateCircleName('')).toEqual({ ok: false, problem: 'TOO_SHORT' });
    expect(validateCircleName('   ')).toEqual({ ok: false, problem: 'TOO_SHORT' });
    expect(validateCircleName('ab')).toEqual({ ok: false, problem: 'TOO_SHORT' });
    expect(validateCircleName('a'.repeat(31))).toEqual({ ok: false, problem: 'TOO_LONG' });
  });

  it('valide l’emblème par graphèmes (1 à 8)', () => {
    expect(validateCircleEmblem('🧭')).toEqual({ ok: true, emblem: '🧭' });
    expect(validateCircleEmblem('  🧭  ')).toEqual({ ok: true, emblem: '🧭' });
    expect(validateCircleEmblem('abcdefgh')).toEqual({ ok: true, emblem: 'abcdefgh' });
    expect(validateCircleEmblem('👨‍👩‍👧')).toEqual({ ok: true, emblem: '👨‍👩‍👧' });
    expect(validateCircleEmblem('')).toEqual({ ok: false, problem: 'TOO_SHORT' });
    expect(validateCircleEmblem('   ')).toEqual({ ok: false, problem: 'TOO_SHORT' });
    expect(validateCircleEmblem('abcdefghi')).toEqual({ ok: false, problem: 'TOO_LONG' });
    expect(validateCircleEmblem('🧭🧭🧭🧭🧭🧭🧭🧭🧭')).toEqual({
      ok: false,
      problem: 'TOO_LONG',
    });
  });

  it('calcule le lundi 00:00 Europe/Paris, y compris aux bords et aux changements d’heure', () => {
    // Mardi 15 décembre 2026 → lundi 14 décembre.
    expect(weekStartParis(new Date('2026-12-15T10:00:00Z'))).toBe('2026-12-14');
    // Dimanche soir heure de Paris (UTC+1, 23:30) → encore la semaine du 14.
    expect(weekStartParis(new Date('2026-12-20T22:30:00Z'))).toBe('2026-12-14');
    // Lundi 21 décembre 00:00 Paris = dimanche 20 23:00 UTC.
    expect(weekStartParis(new Date('2026-12-20T23:00:00Z'))).toBe('2026-12-21');
    // Lundi 14 décembre 00:00 Paris = dimanche 13 23:00 UTC.
    expect(weekStartParis(new Date('2026-12-13T23:00:00Z'))).toBe('2026-12-14');
    expect(weekStartParis(new Date('2026-12-13T22:59:59Z'))).toBe('2026-12-07');
    // Dimanche 20 décembre 23:59 Paris = 22:59 UTC.
    expect(weekStartParis(new Date('2026-12-20T22:59:59Z'))).toBe('2026-12-14');
    // Été (UTC+2) : lundi 15 juin 00:00 Paris = dimanche 14 22:00 UTC.
    expect(weekStartParis(new Date('2026-06-14T22:00:00Z'))).toBe('2026-06-15');
    expect(weekStartParis(new Date('2026-06-14T21:59:59Z'))).toBe('2026-06-08');
    // Passage à l'heure d'été le dimanche 29 mars 2026.
    expect(weekStartParis(new Date('2026-03-29T21:30:00Z'))).toBe('2026-03-23');
    expect(weekStartParis(new Date('2026-03-29T22:00:00Z'))).toBe('2026-03-30');
  });
});

describe('Cercles — API', () => {
  it('Setup : un joueur sans cercle lit enabled, circle null et la limite de 10 membres', async () => {
    const a = await signUp('setup-a');

    const res = await getMe(a);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      enabled: true,
      circle: null,
      leaderboardRank: null,
      maxMembers: 10,
    });
  });

  it('Happy path : créer, rejoindre, voir la progression hebdomadaire et quitter', async () => {
    const a = await signUp('happy-a');
    const b = await signUp('happy-b');
    const c = await signUp('happy-c');

    const created = await createCircle(a);
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { circle: CircleBody };
    const circle = createdBody.circle;
    expect(circle.name).toBe('Les Arpenteurs');
    expect(circle.emblem).toBe('🧭');
    expect(circle.inviteCode).toMatch(/^[A-Z2-9]{6}$/);
    expect(circle.ownerId).toBe(a.userId);
    expect(circle.members).toHaveLength(1);
    expect(circle.members[0]).toMatchObject({ id: a.userId, role: 'OWNER', pseudo: a.pseudo });
    expect(circle.weekly).toEqual({
      weekStart: CURRENT_WEEK,
      distinctCards: 0,
      rarityCounts: { epiques: 0, legendaires: 0, mythiques: 0 },
      target: 500,
      claimable: false,
      claimed: false,
      rewardEcus: 60,
      tiers: CIRCLE_WEEKLY_TIERS.map((tier) => ({
        ...tier,
        reached: false,
        claimed: false,
        claimable: false,
      })),
    });

    const joined = await joinCircle(b, ` ${circle.inviteCode.toLowerCase()} `);
    expect(joined.status).toBe(200);
    const joinedBody = (await joined.json()) as { circle: CircleBody };
    expect(joinedBody.circle.members).toHaveLength(2);
    expect(joinedBody.circle.members.find((member) => member.id === b.userId)?.role).toBe('MEMBER');

    // Progression : uniquement les cartes différentes acquises depuis lundi 00:00 Paris.
    const mondayStart = new Date('2026-12-13T23:00:00Z');
    const sundayBefore = new Date('2026-12-13T22:59:59Z');
    await insertCards(a.userId, [
      { refCode: `${prefix}-old`, rarity: 'EPIQUE', acquiredAt: sundayBefore },
      { refCode: `${prefix}-m1`, acquiredAt: mondayStart },
      { refCode: `${prefix}-m2` },
      { refCode: `${prefix}-m3`, category: 'DEPARTEMENT' },
    ]);
    await insertCards(b.userId, [
      { refCode: `${prefix}-m1` }, // doublon de carte (category, ref_code)
      { refCode: `${prefix}-m4` },
      { refCode: `${prefix}-m3`, category: 'REGION' }, // même code, autre catégorie
    ]);

    const meA = await getMe(a);
    expect(meA.status).toBe(200);
    const meABody = (await meA.json()) as MeBody;
    expect(meABody.enabled).toBe(true);
    expect(meABody.circle?.weekly.distinctCards).toBe(5);
    expect(meABody.circle?.weekly.rarityCounts).toEqual({
      epiques: 0,
      legendaires: 0,
      mythiques: 0,
    });
    expect(meABody.circle?.weekly.claimable).toBe(false);
    expect(meABody.leaderboardRank).toBe(1);

    const meB = await getMe(b);
    expect(meB.status).toBe(200);
    const meBBody = (await meB.json()) as MeBody;
    expect(meBBody.circle?.id).toBe(circle.id);
    expect(meBBody.circle?.weekly.distinctCards).toBe(5);

    const joinedC = await joinCircle(c, circle.inviteCode);
    expect(joinedC.status).toBe(200);
    expect(((await joinedC.json()) as { circle: CircleBody }).circle.members).toHaveLength(3);

    const left = await leaveCircle(c);
    expect(left.status).toBe(200);
    expect(await left.json()).toEqual({ left: true });

    const meC = await getMe(c);
    expect(meC.status).toBe(200);
    expect(await meC.json()).toEqual({
      enabled: true,
      circle: null,
      leaderboardRank: null,
      maxMembers: 10,
    });

    // La place est libérée : C peut revenir.
    const rejoinedC = await joinCircle(c, circle.inviteCode);
    expect(rejoinedC.status).toBe(200);
  });

  it('Edge case : valide nom, emblème, code, unicité d’appartenance et capacité 10', async () => {
    const owner = await signUp('cap-owner');
    const member = await signUp('cap-member');

    for (const [body, code] of [
      [{ name: '', emblem: '🧭' }, 'CIRCLE_INVALID_NAME'],
      [{ name: 'ab', emblem: '🧭' }, 'CIRCLE_INVALID_NAME'],
      [{ name: 'a'.repeat(31), emblem: '🧭' }, 'CIRCLE_INVALID_NAME'],
      [{ name: 'Valide', emblem: '' }, 'CIRCLE_INVALID_EMBLEM'],
      [{ name: 'Valide', emblem: 'abcdefghi' }, 'CIRCLE_INVALID_EMBLEM'],
    ] as const) {
      const res = await createCircle(owner, body);
      expect(res.status).toBe(422);
      expect(((await res.json()) as ErrorBody).code).toBe(code);
    }

    const circlesBefore = await db
      .selectFrom('circles')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('owner_id', '=', owner.userId)
      .executeTakeFirstOrThrow();
    expect(Number(circlesBefore.count)).toBe(0);

    const created = await createCircle(owner, { name: 'Les Dix', emblem: '🧭' });
    expect(created.status).toBe(201);
    const circle = ((await created.json()) as { circle: CircleBody }).circle;

    const invalidCode = await joinCircle(member, 'ZZZZZZ');
    expect(invalidCode.status).toBe(404);
    expect(((await invalidCode.json()) as ErrorBody).code).toBe('CIRCLE_CODE_NOT_FOUND');

    const joined = await joinCircle(member, circle.inviteCode);
    expect(joined.status).toBe(200);

    // Déjà membre : ni un autre cercle créé, ni un autre cercle rejoint.
    const secondCreate = await createCircle(member, { name: 'Autre cercle', emblem: '🗺' });
    expect(secondCreate.status).toBe(409);
    expect(((await secondCreate.json()) as ErrorBody).code).toBe('CIRCLE_ALREADY_MEMBER');

    const otherOwner = await signUp('cap-other-owner');
    const otherCircle = await createCircle(otherOwner, { name: 'Autre', emblem: '🗺' });
    expect(otherCircle.status).toBe(201);
    const otherCode = ((await otherCircle.json()) as { circle: CircleBody }).circle.inviteCode;
    const secondJoin = await joinCircle(member, otherCode);
    expect(secondJoin.status).toBe(409);
    expect(((await secondJoin.json()) as ErrorBody).code).toBe('CIRCLE_ALREADY_MEMBER');

    // Capacité : 10 membres au total (propriétaire compris), le 11e est refusé.
    for (let index = 0; index < 8; index += 1) {
      const filler = await signUp(`cap-fill-${index}`);
      const res = await joinCircle(filler, circle.inviteCode);
      expect(res.status).toBe(200);
    }
    const eleventh = await signUp('cap-eleventh');
    const full = await joinCircle(eleventh, circle.inviteCode);
    expect(full.status).toBe(409);
    expect(((await full.json()) as ErrorBody).code).toBe('CIRCLE_FULL');

    const count = await db
      .selectFrom('circle_members')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('circle_id', '=', circle.id)
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(10);
    const eleventhMe = await getMe(eleventh);
    expect(((await eleventhMe.json()) as MeBody).circle).toBeNull();
  });

  it('Edge case : le départ du propriétaire transmet au plus ancien ou supprime le cercle vide', async () => {
    const a = await signUp('leave-a');
    const b = await signUp('leave-b');
    const c = await signUp('leave-c');

    const created = await createCircle(a);
    const circle = ((await created.json()) as { circle: CircleBody }).circle;
    await joinCircle(b, circle.inviteCode);
    await joinCircle(c, circle.inviteCode);

    await db
      .updateTable('circle_members')
      .set({ joined_at: new Date(FIXED_NOW.getTime() - 7_200_000) })
      .where('circle_id', '=', circle.id)
      .where('user_id', '=', b.userId)
      .execute();
    await db
      .updateTable('circle_members')
      .set({ joined_at: new Date(FIXED_NOW.getTime() - 3_600_000) })
      .where('circle_id', '=', circle.id)
      .where('user_id', '=', c.userId)
      .execute();

    expect((await leaveCircle(a)).status).toBe(200);
    let ce = await getMe(b);
    let circleB = ((await ce.json()) as MeBody).circle;
    expect(circleB?.ownerId).toBe(b.userId);
    expect(circleB?.members.map((member) => [member.id, member.role]).sort()).toEqual(
      [
        [b.userId, 'OWNER'],
        [c.userId, 'MEMBER'],
      ].sort(),
    );

    // Second départ du propriétaire : C reste seule propriétaire.
    expect((await leaveCircle(b)).status).toBe(200);
    ce = await getMe(c);
    circleB = ((await ce.json()) as MeBody).circle;
    expect(circleB?.ownerId).toBe(c.userId);
    expect(circleB?.members).toEqual([expect.objectContaining({ id: c.userId, role: 'OWNER' })]);

    // Dernier membre : le cercle est supprimé en cascade.
    expect((await leaveCircle(c)).status).toBe(200);
    const remaining = await db
      .selectFrom('circles')
      .select('id')
      .where('id', '=', circle.id)
      .executeTakeFirst();
    expect(remaining).toBeUndefined();
    const members = await db
      .selectFrom('circle_members')
      .select('user_id')
      .where('circle_id', '=', circle.id)
      .execute();
    expect(members).toHaveLength(0);

    // Sans cercle : 404.
    const missing = await leaveCircle(c);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as ErrorBody).code).toBe('CIRCLE_NOT_FOUND');

    // Égalité de joined_at : l'ordre user_id départage.
    const d = await signUp('leave-d');
    const e = await signUp('leave-e');
    const f = await signUp('leave-f');
    const second = await createCircle(d, { name: 'Égalité', emblem: '⚖' });
    const secondCircle = ((await second.json()) as { circle: CircleBody }).circle;
    await joinCircle(e, secondCircle.inviteCode);
    await joinCircle(f, secondCircle.inviteCode);
    const expectedHeir = [e.userId, f.userId].sort()[0];
    if (!expectedHeir) throw new Error('Héritier attendu.');
    expect((await leaveCircle(d)).status).toBe(200);
    const heirRow = await db
      .selectFrom('circles')
      .select('owner_id')
      .where('id', '=', secondCircle.id)
      .executeTakeFirstOrThrow();
    expect(heirRow.owner_id).toBe(expectedHeir);
  });

  it('Happy path : réclamation unique du palier 1 par membre et par semaine', async () => {
    const a = await signUp('claim-a');
    const b = await signUp('claim-b');
    const created = await createCircle(a);
    const circle = ((await created.json()) as { circle: CircleBody }).circle;
    await joinCircle(b, circle.inviteCode);

    // 150 cartes différentes et 3 Épiques cette semaine : palier 1 atteint.
    await insertCards(a.userId, [
      ...keysOf(75, 'claim-a').map((refCode) => ({ refCode })),
      { refCode: `${prefix}-claim-a-ep-1`, rarity: 'EPIQUE' },
      { refCode: `${prefix}-claim-a-ep-2`, rarity: 'EPIQUE' },
      { refCode: `${prefix}-claim-a-ep-3`, rarity: 'EPIQUE' },
    ]);
    await insertCards(
      b.userId,
      keysOf(72, 'claim-b').map((refCode) => ({ refCode })),
    );

    const meBefore = (await (await getMe(a)).json()) as MeBody;
    expect(meBefore.circle?.weekly.distinctCards).toBe(150);
    expect(meBefore.circle?.weekly.rarityCounts).toEqual({
      epiques: 3,
      legendaires: 0,
      mythiques: 0,
    });
    expect(meBefore.circle?.weekly.claimable).toBe(true);
    expect(meBefore.circle?.weekly.claimed).toBe(false);
    expect(meBefore.circle?.weekly.target).toBe(500);
    expect(meBefore.circle?.weekly.rewardEcus).toBe(60);
    expect(
      meBefore.circle?.weekly.tiers.map((tier) => ({
        id: tier.id,
        reached: tier.reached,
        claimed: tier.claimed,
        claimable: tier.claimable,
      })),
    ).toEqual([
      { id: 'ECLAIREUR', reached: true, claimed: false, claimable: true },
      { id: 'EXPLORATEUR', reached: false, claimed: false, claimable: false },
      { id: 'MAITRE', reached: false, claimed: false, claimable: false },
    ]);

    // Palier inconnu : 422 sans écriture.
    const unknown = await claimReward(a, { tierId: 'GALAXIE' });
    expect(unknown.status).toBe(422);
    expect(((await unknown.json()) as ErrorBody).code).toBe('CIRCLE_TIER_UNKNOWN');
    expect(await ledgerRows(a.userId, 'CIRCLE_WEEKLY:')).toHaveLength(0);

    // Autre semaine : refusé sans crédit.
    const otherWeek = await claimReward(a, { weekStart: PREVIOUS_WEEK });
    expect(otherWeek.status).toBe(409);
    expect(((await otherWeek.json()) as ErrorBody).code).toBe('CIRCLE_WEEK_NOT_ACTIVE');
    const otherWeekMe = await getMe(a, `?weekStart=${PREVIOUS_WEEK}`);
    expect(otherWeekMe.status).toBe(409);
    expect(((await otherWeekMe.json()) as ErrorBody).code).toBe('CIRCLE_WEEK_NOT_ACTIVE');
    expect(await ledgerRows(a.userId, 'CIRCLE_WEEKLY:')).toHaveLength(0);
    expect(await readCurrency(a.userId)).toBe(0);

    // Sans tierId, le premier palier atteint non réclamé est crédité (compatibilité).
    const claimed = await claimReward(a);
    expect(claimed.status).toBe(200);
    expect(await claimed.json()).toEqual({
      claimed: true,
      tierId: 'ECLAIREUR',
      rewardEcus: 10,
      balance: 10,
    });
    expect(await readCurrency(a.userId)).toBe(10);

    const reason = `CIRCLE_WEEKLY:${circle.id}:${CURRENT_WEEK}:ECLAIREUR`;
    const ledger = await ledgerRows(a.userId, reason);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.delta).toBe(10);
    const claimRow = await db
      .selectFrom('circle_weekly_claims')
      .select(['circle_id', 'week_start', 'user_id', 'tier'])
      .where('circle_id', '=', circle.id)
      .where('user_id', '=', a.userId)
      .executeTakeFirst();
    expect(claimRow?.circle_id).toBe(circle.id);
    expect(claimRow?.user_id).toBe(a.userId);
    expect(claimRow?.tier).toBe('ECLAIREUR');
    expect(new Date(claimRow?.week_start ?? '').toISOString().slice(0, 10)).toBe(CURRENT_WEEK);

    const again = await claimReward(a);
    expect(again.status).toBe(409);
    expect(((await again.json()) as ErrorBody).code).toBe('CIRCLE_REWARD_ALREADY_CLAIMED');
    const againExplicit = await claimReward(a, { tierId: 'ECLAIREUR' });
    expect(againExplicit.status).toBe(409);
    expect(((await againExplicit.json()) as ErrorBody).code).toBe('CIRCLE_REWARD_ALREADY_CLAIMED');
    const notReached = await claimReward(a, { tierId: 'EXPLORATEUR' });
    expect(notReached.status).toBe(409);
    expect(((await notReached.json()) as ErrorBody).code).toBe('CIRCLE_GOAL_NOT_REACHED');
    expect(await ledgerRows(a.userId, reason)).toHaveLength(1);
    expect(await readCurrency(a.userId)).toBe(10);

    const meAfter = (await (await getMe(a)).json()) as MeBody;
    expect(meAfter.circle?.weekly).toMatchObject({ claimed: false, claimable: false });
    expect(
      meAfter.circle?.weekly.tiers.map((tier) => ({
        id: tier.id,
        claimed: tier.claimed,
        claimable: tier.claimable,
      })),
    ).toEqual([
      { id: 'ECLAIREUR', claimed: true, claimable: false },
      { id: 'EXPLORATEUR', claimed: false, claimable: false },
      { id: 'MAITRE', claimed: false, claimable: false },
    ]);

    // B réclame aussi sa propre récompense.
    const claimedB = await claimReward(b, { tierId: 'ECLAIREUR' });
    expect(claimedB.status).toBe(200);
    expect(await claimedB.json()).toEqual({
      claimed: true,
      tierId: 'ECLAIREUR',
      rewardEcus: 10,
      balance: 10,
    });
    expect(await ledgerRows(b.userId, reason)).toHaveLength(1);
  });

  it('Paliers : seuils de cartes différentes, raretés, doublons et monuments exclus', async () => {
    const makeSoloCircle = async (label: string) => {
      const owner = await signUp(label);
      const res = await createCircle(owner, { name: `Cercle ${label}`, emblem: '🗺' });
      expect(res.status).toBe(201);
      const body = ((await res.json()) as { circle: CircleBody }).circle;
      return { owner, circle: body };
    };
    const readWeekly = async (player: Player): Promise<CircleWeeklyBody> => {
      const res = await getMe(player);
      expect(res.status).toBe(200);
      const body = (await res.json()) as MeBody;
      if (!body.circle) throw new Error('Cercle attendu.');
      return body.circle.weekly;
    };
    const tierState = (weekly: CircleWeeklyBody) =>
      weekly.tiers.map((tier) => ({ id: tier.id, reached: tier.reached }));

    // Palier 1 : 149 cartes différentes avec 3 Épiques ne suffit pas ; 150 oui.
    const p1 = await makeSoloCircle('tier1-a');
    await insertCards(p1.owner.userId, [
      ...keysOf(146, 'tier1-a').map((refCode) => ({ refCode })),
      { refCode: `${prefix}-tier1-a-ep-1`, rarity: 'EPIQUE' },
      { refCode: `${prefix}-tier1-a-ep-2`, rarity: 'EPIQUE' },
      { refCode: `${prefix}-tier1-a-ep-3`, rarity: 'EPIQUE' },
    ]);
    let weekly = await readWeekly(p1.owner);
    expect(weekly.distinctCards).toBe(149);
    expect(weekly.rarityCounts).toEqual({ epiques: 3, legendaires: 0, mythiques: 0 });
    expect(tierState(weekly)).toEqual([
      { id: 'ECLAIREUR', reached: false },
      { id: 'EXPLORATEUR', reached: false },
      { id: 'MAITRE', reached: false },
    ]);

    await insertCards(p1.owner.userId, [{ refCode: `${prefix}-tier1-a-150` }]);
    weekly = await readWeekly(p1.owner);
    expect(weekly.distinctCards).toBe(150);
    expect(tierState(weekly)).toEqual([
      { id: 'ECLAIREUR', reached: true },
      { id: 'EXPLORATEUR', reached: false },
      { id: 'MAITRE', reached: false },
    ]);

    // Palier 1 : 150 cartes différentes et seulement 2 Épiques ne suffit pas.
    // Un doublon de la même carte Épique compte dans la rareté mais pas dans les cartes différentes.
    const p2 = await makeSoloCircle('tier1-b');
    await insertCards(p2.owner.userId, [
      ...keysOf(148, 'tier1-b').map((refCode) => ({ refCode })),
      { refCode: `${prefix}-tier1-b-ep-1`, rarity: 'EPIQUE' },
      { refCode: `${prefix}-tier1-b-ep-2`, rarity: 'EPIQUE' },
    ]);
    weekly = await readWeekly(p2.owner);
    expect(weekly.distinctCards).toBe(150);
    expect(weekly.rarityCounts).toEqual({ epiques: 2, legendaires: 0, mythiques: 0 });
    expect(tierState(weekly)[0]?.reached).toBe(false);

    await insertCards(p2.owner.userId, [{ refCode: `${prefix}-tier1-b-ep-1`, rarity: 'EPIQUE' }]);
    weekly = await readWeekly(p2.owner);
    expect(weekly.distinctCards).toBe(150);
    expect(weekly.rarityCounts).toEqual({ epiques: 3, legendaires: 0, mythiques: 0 });
    expect(tierState(weekly)[0]?.reached).toBe(true);

    // Palier 2 : 299 cartes différentes ne suffit pas ; 300 avec 8 Épiques et 1 Légendaire oui.
    const p3 = await makeSoloCircle('tier2');
    await insertCards(p3.owner.userId, [
      ...keysOf(290, 'tier2').map((refCode) => ({ refCode })),
      ...Array.from({ length: 8 }, (_, index) => ({
        refCode: `${prefix}-tier2-ep-${index + 1}`,
        rarity: 'EPIQUE' as const,
      })),
      { refCode: `${prefix}-tier2-leg-1`, rarity: 'LEGENDAIRE' },
    ]);
    weekly = await readWeekly(p3.owner);
    expect(weekly.distinctCards).toBe(299);
    expect(weekly.rarityCounts).toEqual({ epiques: 8, legendaires: 1, mythiques: 0 });
    expect(tierState(weekly)[1]?.reached).toBe(false);

    await insertCards(p3.owner.userId, [{ refCode: `${prefix}-tier2-300` }]);
    weekly = await readWeekly(p3.owner);
    expect(weekly.distinctCards).toBe(300);
    expect(tierState(weekly)).toEqual([
      { id: 'ECLAIREUR', reached: true },
      { id: 'EXPLORATEUR', reached: true },
      { id: 'MAITRE', reached: false },
    ]);

    // Palier 3 : 500 cartes différentes sans Mythique ne suffit pas ;
    // un monument Mythique est exclu des deux comptages ; une vraie Mythique qualifie.
    const p4 = await makeSoloCircle('tier3');
    await insertCards(p4.owner.userId, [
      ...keysOf(482, 'tier3').map((refCode) => ({ refCode })),
      ...Array.from({ length: 15 }, (_, index) => ({
        refCode: `${prefix}-tier3-ep-${index + 1}`,
        rarity: 'EPIQUE' as const,
      })),
      ...Array.from({ length: 3 }, (_, index) => ({
        refCode: `${prefix}-tier3-leg-${index + 1}`,
        rarity: 'LEGENDAIRE' as const,
      })),
    ]);
    weekly = await readWeekly(p4.owner);
    expect(weekly.distinctCards).toBe(500);
    expect(weekly.rarityCounts).toEqual({ epiques: 15, legendaires: 3, mythiques: 0 });
    expect(tierState(weekly)).toEqual([
      { id: 'ECLAIREUR', reached: true },
      { id: 'EXPLORATEUR', reached: true },
      { id: 'MAITRE', reached: false },
    ]);

    const monumentCode = await firstMonumentCode();
    await insertCards(p4.owner.userId, [
      {
        refCode: monumentCode,
        category: 'MONUMENT',
      },
    ]);
    weekly = await readWeekly(p4.owner);
    expect(weekly.distinctCards).toBe(500);
    expect(weekly.rarityCounts).toEqual({ epiques: 15, legendaires: 3, mythiques: 0 });
    expect(tierState(weekly)[2]?.reached).toBe(false);

    await insertCards(p4.owner.userId, [{ refCode: `${prefix}-tier3-myth-1`, rarity: 'MYTHIQUE' }]);
    weekly = await readWeekly(p4.owner);
    expect(weekly.distinctCards).toBe(501);
    expect(weekly.rarityCounts).toEqual({ epiques: 15, legendaires: 3, mythiques: 1 });
    expect(tierState(weekly)).toEqual([
      { id: 'ECLAIREUR', reached: true },
      { id: 'EXPLORATEUR', reached: true },
      { id: 'MAITRE', reached: true },
    ]);
  });

  it('Edge case : réclamation refusée avant le palier et concurrence sans double crédit', async () => {
    const earlyOwner = await signUp('early-owner');
    const earlyCreated = await createCircle(earlyOwner, { name: 'Pas prêt', emblem: '⏳' });
    const earlyCircle = ((await earlyCreated.json()) as { circle: CircleBody }).circle;
    await insertCards(earlyOwner.userId, [{ refCode: `${prefix}-early-1` }]);

    const early = await claimReward(earlyOwner);
    expect(early.status).toBe(409);
    expect(((await early.json()) as ErrorBody).code).toBe('CIRCLE_GOAL_NOT_REACHED');
    const earlyTier = await claimReward(earlyOwner, { tierId: 'ECLAIREUR' });
    expect(earlyTier.status).toBe(409);
    expect(((await earlyTier.json()) as ErrorBody).code).toBe('CIRCLE_GOAL_NOT_REACHED');
    expect(await ledgerRows(earlyOwner.userId, 'CIRCLE_WEEKLY:')).toHaveLength(0);
    const earlyClaims = await db
      .selectFrom('circle_weekly_claims')
      .select('user_id')
      .where('circle_id', '=', earlyCircle.id)
      .execute();
    expect(earlyClaims).toHaveLength(0);

    // Concurrence sur le même palier : un seul crédit.
    const race = await signUp('race-owner');
    const created = await createCircle(race, { name: 'Course', emblem: '🏁' });
    const circle = ((await created.json()) as { circle: CircleBody }).circle;
    await insertCards(race.userId, [
      ...keysOf(147, 'race').map((refCode) => ({ refCode })),
      { refCode: `${prefix}-race-ep-1`, rarity: 'EPIQUE' },
      { refCode: `${prefix}-race-ep-2`, rarity: 'EPIQUE' },
      { refCode: `${prefix}-race-ep-3`, rarity: 'EPIQUE' },
    ]);

    const responses = await Promise.all([
      claimReward(race, { tierId: 'ECLAIREUR' }),
      claimReward(race, { tierId: 'ECLAIREUR' }),
    ]);
    const statuses = responses.map((response) => response.status).sort((x, y) => x - y);
    expect(statuses).toEqual([200, 409]);
    const conflict = responses.find((response) => response.status === 409);
    expect(conflict).toBeDefined();
    if (conflict) {
      expect(((await conflict.json()) as ErrorBody).code).toBe('CIRCLE_REWARD_ALREADY_CLAIMED');
    }
    expect(await readCurrency(race.userId)).toBe(10);
    expect(
      await ledgerRows(race.userId, `CIRCLE_WEEKLY:${circle.id}:${CURRENT_WEEK}:ECLAIREUR`),
    ).toHaveLength(1);
    const claims = await db
      .selectFrom('circle_weekly_claims')
      .select('user_id')
      .where('circle_id', '=', circle.id)
      .execute();
    expect(claims).toHaveLength(1);
  });

  it('Réclamation : chaque palier une seule fois, y compris en concurrence sur des paliers différents', async () => {
    const owner = await signUp('tiers-owner');
    const created = await createCircle(owner, { name: 'Tous les paliers', emblem: '🧭' });
    const circle = ((await created.json()) as { circle: CircleBody }).circle;
    await insertCards(owner.userId, [
      ...keysOf(481, 'tiers').map((refCode) => ({ refCode })),
      ...Array.from({ length: 15 }, (_, index) => ({
        refCode: `${prefix}-tiers-ep-${index + 1}`,
        rarity: 'EPIQUE' as const,
      })),
      ...Array.from({ length: 3 }, (_, index) => ({
        refCode: `${prefix}-tiers-leg-${index + 1}`,
        rarity: 'LEGENDAIRE' as const,
      })),
      { refCode: `${prefix}-tiers-myth-1`, rarity: 'MYTHIQUE' },
    ]);

    const meBefore = (await (await getMe(owner)).json()) as MeBody;
    expect(meBefore.circle?.weekly.claimable).toBe(true);
    expect(meBefore.circle?.weekly.claimed).toBe(false);
    expect(meBefore.circle?.weekly.tiers.every((tier) => tier.claimable)).toBe(true);

    const claimsOrder = [
      { tierId: 'ECLAIREUR', reward: 10 },
      { tierId: 'MAITRE', reward: 30 },
      { tierId: 'EXPLORATEUR', reward: 20 },
    ] as const;
    let expectedBalance = 0;
    for (const entry of claimsOrder) {
      expectedBalance += entry.reward;
      const res = await claimReward(owner, { tierId: entry.tierId });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        claimed: true,
        tierId: entry.tierId,
        rewardEcus: entry.reward,
        balance: expectedBalance,
      });
      const reason = `CIRCLE_WEEKLY:${circle.id}:${CURRENT_WEEK}:${entry.tierId}`;
      const ledger = await ledgerRows(owner.userId, reason);
      expect(ledger).toHaveLength(1);
      expect(ledger[0]?.delta).toBe(entry.reward);
    }
    expect(await readCurrency(owner.userId)).toBe(60);
    expect(await ledgerRows(owner.userId, 'CIRCLE_WEEKLY:')).toHaveLength(3);

    for (const tierId of ['ECLAIREUR', 'EXPLORATEUR', 'MAITRE'] as const) {
      const again = await claimReward(owner, { tierId });
      expect(again.status).toBe(409);
      expect(((await again.json()) as ErrorBody).code).toBe('CIRCLE_REWARD_ALREADY_CLAIMED');
    }
    const againAll = await claimReward(owner);
    expect(againAll.status).toBe(409);
    expect(((await againAll.json()) as ErrorBody).code).toBe('CIRCLE_REWARD_ALREADY_CLAIMED');
    expect(await ledgerRows(owner.userId, 'CIRCLE_WEEKLY:')).toHaveLength(3);
    expect(await readCurrency(owner.userId)).toBe(60);

    const meAfter = (await (await getMe(owner)).json()) as MeBody;
    expect(meAfter.circle?.weekly).toMatchObject({ claimed: true, claimable: false });
    expect(meAfter.circle?.weekly.tiers.every((tier) => tier.claimed)).toBe(true);

    const storedTiers = await db
      .selectFrom('circle_weekly_claims')
      .select('tier')
      .where('circle_id', '=', circle.id)
      .where('user_id', '=', owner.userId)
      .execute();
    expect(storedTiers.map((row) => row.tier).sort()).toEqual([
      'ECLAIREUR',
      'EXPLORATEUR',
      'MAITRE',
    ]);

    // Concurrence sur les trois paliers à la fois : chacun est crédité une fois.
    const concurrent = await signUp('tiers-concurrent');
    const concurrentCreated = await createCircle(concurrent, { name: 'Concurrence', emblem: '⚡' });
    const concurrentCircle = ((await concurrentCreated.json()) as { circle: CircleBody }).circle;
    await insertCards(concurrent.userId, [
      ...keysOf(481, 'tiers-conc').map((refCode) => ({ refCode })),
      ...Array.from({ length: 15 }, (_, index) => ({
        refCode: `${prefix}-tiers-conc-ep-${index + 1}`,
        rarity: 'EPIQUE' as const,
      })),
      ...Array.from({ length: 3 }, (_, index) => ({
        refCode: `${prefix}-tiers-conc-leg-${index + 1}`,
        rarity: 'LEGENDAIRE' as const,
      })),
      { refCode: `${prefix}-tiers-conc-myth-1`, rarity: 'MYTHIQUE' },
    ]);

    const concurrentResponses = await Promise.all([
      claimReward(concurrent, { tierId: 'ECLAIREUR' }),
      claimReward(concurrent, { tierId: 'EXPLORATEUR' }),
      claimReward(concurrent, { tierId: 'MAITRE' }),
    ]);
    expect(concurrentResponses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect(await readCurrency(concurrent.userId)).toBe(60);
    expect(
      await ledgerRows(concurrent.userId, `CIRCLE_WEEKLY:${concurrentCircle.id}:${CURRENT_WEEK}:`),
    ).toHaveLength(3);
  });

  it('Classement : tri cartes différentes, taille, id, rang global et pagination', async () => {
    // Isole le test des cercles créés plus haut dans ce fichier.
    await db.deleteFrom('circles').where('owner_id', 'in', createdUserIds).execute();

    // C1 : 3 références, 3 membres. C2 : 3 références, 2 membres.
    // C3 : 3 références, 1 membre (id plus petit que C4). C4 : 3 références, 1 membre.
    // C5 : 2 références, 3 membres.
    const c1Owner = await signUp('lb-c1-owner');
    const c1Members = [await signUp('lb-c1-m1'), await signUp('lb-c1-m2')];
    const c2Owner = await signUp('lb-c2-owner');
    const c2Member = await signUp('lb-c2-m1');
    const c3Owner = await signUp('lb-c3-owner');
    const c4Owner = await signUp('lb-c4-owner');
    const c5Owner = await signUp('lb-c5-owner');
    const c5Members = [await signUp('lb-c5-m1'), await signUp('lb-c5-m2')];

    const makeCircle = async (owner: Player, members: Player[], name: string) => {
      const res = await createCircle(owner, { name, emblem: '🗺' });
      expect(res.status).toBe(201);
      const body = ((await res.json()) as { circle: CircleBody }).circle;
      for (const member of members) {
        expect((await joinCircle(member, body.inviteCode)).status).toBe(200);
      }
      return body;
    };

    const c1 = await makeCircle(c1Owner, c1Members, 'Cercle Un');
    const c2 = await makeCircle(c2Owner, [c2Member], 'Cercle Deux');
    const c3 = await makeCircle(c3Owner, [], 'Cercle Trois');
    const c4 = await makeCircle(c4Owner, [], 'Cercle Quatre');
    const c5 = await makeCircle(c5Owner, c5Members, 'Cercle Cinq');

    const addRefs = async (player: Player, count: number, label: string) => {
      await insertCards(
        player.userId,
        keysOf(count, label).map((refCode) => ({ refCode })),
      );
    };
    await addRefs(c1Owner, 3, 'lb-c1');
    await addRefs(c2Owner, 3, 'lb-c2');
    await addRefs(c3Owner, 3, 'lb-c3');
    await addRefs(c4Owner, 3, 'lb-c4');
    await addRefs(c5Owner, 2, 'lb-c5');

    // L'ordre entre C3 et C4 dépend de l'identifiant croissant.
    const oneMemberPair = [
      { circle: c3, id: c3.id },
      { circle: c4, id: c4.id },
    ].sort((left, right) => Number(left.id) - Number(right.id));
    const pairFirst = oneMemberPair[0];
    const pairSecond = oneMemberPair[1];
    if (!pairFirst || !pairSecond) throw new Error('Deux cercles à un membre attendus.');
    const expectedOrder = [c1, c2, pairFirst.circle, pairSecond.circle, c5];

    const lb = await authFetch('/api/v1/circles/leaderboard', {}, c1Owner.cookie);
    expect(lb.status).toBe(200);
    const lbBody = (await lb.json()) as LeaderboardBody;
    expect(lbBody.enabled).toBe(true);
    expect(lbBody.leaderboard.map((entry) => entry.id)).toEqual(
      expectedOrder.map((circle) => circle.id),
    );
    expect(lbBody.leaderboard.map((entry) => entry.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(lbBody.leaderboard.map((entry) => entry.distinctCards)).toEqual([3, 3, 3, 3, 2]);
    expect(lbBody.leaderboard.map((entry) => entry.members)).toEqual([3, 2, 1, 1, 3]);
    expect(lbBody.leaderboard[0]).toMatchObject({
      rank: 1,
      id: c1.id,
      name: 'Cercle Un',
      emblem: '🗺',
      members: 3,
      distinctCards: 3,
      rarityCounts: { epiques: 0, legendaires: 0, mythiques: 0 },
      tiersReached: 0,
      target: 500,
    });
    const firstEntry = lbBody.leaderboard[0];
    expect(firstEntry).toBeDefined();
    if (!firstEntry) throw new Error('Première entrée attendue.');
    expect(lbBody.circle).toEqual(firstEntry);

    // Pagination : les rangs restent globaux, même hors de la page.
    const page2 = await authFetch(
      '/api/v1/circles/leaderboard?limit=2&offset=2',
      {},
      c1Owner.cookie,
    );
    expect(page2.status).toBe(200);
    const page2Body = (await page2.json()) as LeaderboardBody;
    expect(page2Body.leaderboard.map((entry) => entry.rank)).toEqual([3, 4]);
    expect(page2Body.leaderboard.map((entry) => entry.id)).toEqual([
      pairFirst.circle.id,
      pairSecond.circle.id,
    ]);
    expect(page2Body.circle?.id).toBe(c1.id);
    expect(page2Body.circle?.rank).toBe(1);

    // Sans cercle : résumé lecteur null.
    const lone = await signUp('lb-lone');
    const loneLb = await authFetch('/api/v1/circles/leaderboard?limit=1', {}, lone.cookie);
    expect(loneLb.status).toBe(200);
    const loneBody = (await loneLb.json()) as LeaderboardBody;
    expect(loneBody.circle).toBeNull();
    expect(loneBody.leaderboard).toHaveLength(1);
  });

  it('Edge case : la désactivation coupe lectures et écritures', async () => {
    const a = await signUp('disabled-a');
    const created = await createCircle(a);
    const circle = ((await created.json()) as { circle: CircleBody }).circle;

    await setConfig('CIRCLES_ENABLED', false);
    try {
      const me = await getMe(a);
      expect(me.status).toBe(200);
      expect(await me.json()).toEqual({
        enabled: false,
        circle: null,
        leaderboardRank: null,
        maxMembers: 10,
      });

      const lb = await authFetch('/api/v1/circles/leaderboard', {}, a.cookie);
      expect(lb.status).toBe(200);
      expect(await lb.json()).toEqual({ enabled: false, circle: null, leaderboard: [] });

      const other = await signUp('disabled-b');
      const writes: Array<[Response, string]> = [
        [await createCircle(other, { name: 'Bloqué', emblem: '🚫' }), 'CIRCLES_DISABLED'],
        [await joinCircle(other, circle.inviteCode), 'CIRCLES_DISABLED'],
        [await leaveCircle(a), 'CIRCLES_DISABLED'],
        [await claimReward(a), 'CIRCLES_DISABLED'],
      ];
      for (const [response, code] of writes) {
        expect(response.status).toBe(503);
        expect(((await response.json()) as ErrorBody).code).toBe(code);
      }

      // Aucune écriture pendant la désactivation.
      const memberCount = await db
        .selectFrom('circle_members')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('circle_id', '=', circle.id)
        .executeTakeFirstOrThrow();
      expect(Number(memberCount.count)).toBe(1);
      const otherMembership = await db
        .selectFrom('circle_members')
        .select('user_id')
        .where('user_id', '=', other.userId)
        .executeTakeFirst();
      expect(otherMembership).toBeUndefined();
    } finally {
      await setConfig('CIRCLES_ENABLED', true);
    }
  });

  it('Edge case : suppression de compte du propriétaire, transfert et cascade SQL', async () => {
    process.env.ACCOUNT_DELETION_ENABLED = 'true';
    try {
      const owner = await signUp('del-owner');
      const older = await signUp('del-older');
      const newer = await signUp('del-newer');
      const created = await createCircle(owner, { name: 'Cercle à léguer', emblem: '🛡' });
      const circle = ((await created.json()) as { circle: CircleBody }).circle;
      await joinCircle(older, circle.inviteCode);
      await joinCircle(newer, circle.inviteCode);
      await db
        .updateTable('circle_members')
        .set({ joined_at: new Date(FIXED_NOW.getTime() - 7_200_000) })
        .where('circle_id', '=', circle.id)
        .where('user_id', '=', older.userId)
        .execute();
      await db
        .updateTable('circle_members')
        .set({ joined_at: new Date(FIXED_NOW.getTime() - 3_600_000) })
        .where('circle_id', '=', circle.id)
        .where('user_id', '=', newer.userId)
        .execute();

      const deleted = await authFetch(
        '/api/v1/account',
        jsonBody({ password: DEFAULT_PASSWORD, confirmation: owner.pseudo }, 'DELETE'),
        owner.cookie,
      );
      expect(deleted.status).toBe(200);
      expect(((await deleted.json()) as { deleted: boolean }).deleted).toBe(true);

      const circleRow = await db
        .selectFrom('circles')
        .select(['id', 'owner_id'])
        .where('id', '=', circle.id)
        .executeTakeFirstOrThrow();
      expect(circleRow.owner_id).toBe(older.userId);
      const members = await db
        .selectFrom('circle_members')
        .select(['user_id', 'role'])
        .where('circle_id', '=', circle.id)
        .execute();
      expect(members.map((row) => [row.user_id, row.role]).sort()).toEqual(
        [
          [older.userId, 'OWNER'],
          [newer.userId, 'MEMBER'],
        ].sort(),
      );

      // Propriétaire seul : le cercle disparaît sans orphelin.
      const solo = await signUp('del-solo');
      const soloCreated = await createCircle(solo, { name: 'Cercle solo', emblem: '🛡' });
      const soloCircle = ((await soloCreated.json()) as { circle: CircleBody }).circle;
      const soloDeleted = await authFetch(
        '/api/v1/account',
        jsonBody({ password: DEFAULT_PASSWORD, confirmation: solo.pseudo }, 'DELETE'),
        solo.cookie,
      );
      expect(soloDeleted.status).toBe(200);
      const soloRow = await db
        .selectFrom('circles')
        .select('id')
        .where('id', '=', soloCircle.id)
        .executeTakeFirst();
      expect(soloRow).toBeUndefined();

      // Suppression SQL directe : la cascade FK laisse la base propre, sans erreur.
      const doomed = await signUp('sql-owner');
      const survivor = await signUp('sql-member');
      const sqlCreated = await createCircle(doomed, { name: 'Cascade SQL', emblem: '💥' });
      const sqlCircle = ((await sqlCreated.json()) as { circle: CircleBody }).circle;
      await joinCircle(survivor, sqlCircle.inviteCode);

      await db.deleteFrom('user').where('id', '=', doomed.userId).execute();

      const sqlRow = await db
        .selectFrom('circles')
        .select('id')
        .where('id', '=', sqlCircle.id)
        .executeTakeFirst();
      expect(sqlRow).toBeUndefined();
      const orphanMembers = await db
        .selectFrom('circle_members')
        .select('user_id')
        .where('circle_id', '=', sqlCircle.id)
        .execute();
      expect(orphanMembers).toHaveLength(0);
      const survivorExists = await db
        .selectFrom('user')
        .select('id')
        .where('id', '=', survivor.userId)
        .executeTakeFirst();
      expect(survivorExists?.id).toBe(survivor.userId);
    } finally {
      process.env.ACCOUNT_DELETION_ENABLED = 'false';
    }
  });

  it('refuse un compte invité sur toutes les routes des cercles', async () => {
    const guest = await signInGuest();
    const requests: Array<[string, RequestInit]> = [
      ['/api/v1/circles/me', { method: 'GET' }],
      ['/api/v1/circles/leaderboard', { method: 'GET' }],
      ['/api/v1/circles', jsonBody({ name: 'Invité', emblem: '🧭' })],
      ['/api/v1/circles/join', jsonBody({ inviteCode: 'AAAAAA' })],
      ['/api/v1/circles/leave', { method: 'POST' }],
      ['/api/v1/circles/weekly/claim', { method: 'POST' }],
    ];
    for (const [path, init] of requests) {
      const response = await authFetch(path, init, guest.cookie);
      expect(response.status, `${init.method ?? 'GET'} ${path}`).toBe(403);
      expect(await response.json()).toEqual({
        code: 'GUEST_REGISTRATION_REQUIRED',
        message: 'Créez un compte pour accéder à cette salle.',
      });
    }
  });
});
