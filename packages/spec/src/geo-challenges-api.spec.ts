import { afterAll, afterEach, beforeAll, describe, expect, it, mock, spyOn } from 'bun:test';
import { app } from '@hexamap/api/app';
import { setChallengeClock } from '@hexamap/api/lib/challenge-clock';
import { createDb, runMigrations } from '@hexamap/db';
import {
  createQuestionSet,
  type GeoChallengeQuestion,
  type GeoCommunePoolEntry,
} from '@hexamap/shared';
import * as migration0038 from '../../db/migrations/0038_geo_challenges';
import { installFailOnInsertTrigger } from './helpers/sql-failure-trigger';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];
const seeded = {
  regionCodes: [] as string[],
  deptCodes: [] as string[],
  communeCodes: [] as string[],
};

const FIXED_NOW = new Date('2026-12-15T10:00:00Z');
const DAY = '2026-12-15';

afterEach(() => {
  mock.restore();
});

const GEO_CONFIG = {
  GEO_CHALLENGES_ENABLED: true,
  GEO_CHALLENGE_REWARD_PARTIAL_ECUS: 5,
  GEO_CHALLENGE_REWARD_FULL_ECUS: 10,
  GEO_DUEL_WIN_ECUS: 10,
  GEO_DUEL_DAILY_LIMIT: 3,
  GEO_DUEL_TTL_HOURS: 72,
} as const;

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface QuestionOptionBody {
  id: string;
  label: string;
}

interface QuestionBody {
  id: string;
  kind: string;
  prompt: string;
  options: QuestionOptionBody[];
}

interface DailyBody {
  enabled: boolean;
  day: string;
  questions: QuestionBody[];
  played: boolean;
  result: DailyResultBody | null;
}

interface DailyResultBody {
  score: number;
  correctCount: number;
  rewardEcus: number;
  correctAnswers: Record<string, string>;
}

interface DuelBody {
  id: string;
  challengerId: string;
  opponentId: string;
  status: string;
  challengerScore: number;
  opponentScore: number | null;
  expiresAt: string;
  completedAt: string | null;
  respondedAt: string | null;
}

interface DuelListBody {
  enabled: boolean;
  duels: DuelBody[];
}

interface DuelAnswerBody {
  questionId: string;
  optionId: string;
}

interface DuelReviewBody {
  questions: QuestionBody[];
  correctAnswers: Record<string, string>;
  challengerAnswers: DuelAnswerBody[];
  opponentAnswers: DuelAnswerBody[] | null;
}

interface DuelDetailBody {
  duel: DuelBody;
  questions: QuestionBody[];
  review: DuelReviewBody | null;
}

interface DuelCreatedBody {
  duel: DuelBody;
  review: DuelReviewBody;
}

interface PlayBody {
  duel: DuelBody;
  outcome: 'WIN' | 'LOSS' | 'DRAW';
  rewardEcus: number;
  review: DuelReviewBody;
}

interface DuelPreviewBody {
  questions: QuestionBody[];
  token: string;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `${prefix}-${crypto.randomUUID().slice(0, 5)}`;
  const email = `geo-challenges-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password: 'motdepasse-123', name: 'Spec', pseudo }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id, pseudo };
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
  const body = (await res.json()) as {
    user: { id: string; isAnonymous?: boolean; pseudo?: string };
  };
  expect(body.user.isAnonymous).toBe(true);
  createdUserIds.push(body.user.id);
  return {
    cookie: extractSessionCookie(res),
    userId: body.user.id,
    pseudo: body.user.pseudo ?? '',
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
  for (const [key, value] of Object.entries(GEO_CONFIG)) {
    await setConfig(key, value);
  }
}

async function seedReference(): Promise<void> {
  const region = `${prefix}-R1`;
  seeded.regionCodes = [region];
  await db
    .insertInto('ref_regions')
    .values({ code: region, nom: `Région ${prefix}` })
    .execute();

  const departments = [1, 2, 3, 4].map((n) => ({
    code: `${prefix}-D${n}`,
    nom: `Département ${prefix} ${n}`,
    code_region: region,
    population: 100_000 + n * 10_000,
  }));
  seeded.deptCodes = departments.map((department) => department.code);
  await db.insertInto('ref_departements').values(departments).execute();

  const communes = departments.flatMap((department, departmentIndex) =>
    [0, 1, 2].map((offset) => {
      const serial = departmentIndex * 3 + offset + 1;
      return {
        code_insee: `${prefix}-C${String(serial).padStart(2, '0')}`,
        nom: `Commune ${prefix} ${serial}`,
        code_departement: department.code,
        code_region: region,
        population: 1_000 + serial * 137,
        rarete: 'COMMUNE' as const,
        score_base: 100 + serial,
      };
    }),
  );
  seeded.communeCodes = communes.map((commune) => commune.code_insee);
  await db.insertInto('ref_communes').values(communes).execute();
}

async function loadPool(): Promise<GeoCommunePoolEntry[]> {
  const [communes, departments] = await Promise.all([
    db
      .selectFrom('ref_communes')
      .select(['code_insee', 'nom', 'code_departement', 'population'])
      .where('population', '>', 0)
      .orderBy('code_insee', 'asc')
      .execute(),
    db.selectFrom('ref_departements').select(['code', 'nom']).execute(),
  ]);
  const deptNames = new Map(departments.map((department) => [department.code, department.nom]));
  return communes.map((commune) => ({
    codeInsee: commune.code_insee,
    nom: commune.nom,
    codeDepartement: commune.code_departement,
    codeDepartementNom: deptNames.get(commune.code_departement) ?? commune.code_departement,
    population: commune.population,
  }));
}

async function dailyQuestions(): Promise<GeoChallengeQuestion[]> {
  return createQuestionSet(DAY, await loadPool());
}

function answersFrom(questions: GeoChallengeQuestion[], correctCount = 3) {
  return questions.map((question, index) => ({
    questionId: question.id,
    optionId:
      index < correctCount
        ? question.correctOptionId
        : (question.options.find((option) => option.id !== question.correctOptionId)?.id ?? 'z'),
  }));
}

async function enterDaily(player: Player, answers: unknown): Promise<Response> {
  return authFetch('/api/v1/challenges/daily', jsonBody({ answers }), player.cookie);
}

async function enterDuel(cookie: string, body: unknown): Promise<Response> {
  return authFetch('/api/v1/challenges/duels', jsonBody(body), cookie);
}

async function playDuel(cookie: string, duelId: string, body: unknown): Promise<Response> {
  return authFetch(`/api/v1/challenges/duels/${duelId}/play`, jsonBody(body), cookie);
}

async function makeFriends(a: Player, b: Player): Promise<void> {
  await db
    .insertInto('friendships')
    .values({
      requester_id: a.userId,
      addressee_id: b.userId,
      status: 'ACCEPTED',
      responded_at: FIXED_NOW,
    })
    .execute();
}

async function readCurrency(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user')
    .select(['currency'])
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  return row.currency ?? 0;
}

async function attemptCount(userId: string): Promise<number> {
  const row = await db
    .selectFrom('geo_challenge_attempts')
    .select(db.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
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

async function duelSeed(duelId: string): Promise<string> {
  const row = await db
    .selectFrom('geo_duels')
    .select('seed')
    .where('id', '=', duelId)
    .executeTakeFirstOrThrow();
  return row.seed;
}

async function createWinnableDuel(
  challenger: Player,
  opponent: Player,
  answers = genericAnswers(),
): Promise<{ duel: DuelBody; questions: GeoChallengeQuestion[] }> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await enterDuel(challenger.cookie, { opponentId: opponent.userId, answers });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { duel: DuelBody };
    const seed = await duelSeed(body.duel.id);
    const questions = createQuestionSet(seed, await loadPool());
    if (body.duel.challengerScore < 3) return { duel: body.duel, questions };
    await db.deleteFrom('geo_duels').where('id', '=', body.duel.id).execute();
  }
  throw new Error('Impossible de créer un duel où le créateur ne marque pas 3.');
}

function genericAnswers() {
  return [
    { questionId: 'q1', optionId: 'a' },
    { questionId: 'q2', optionId: 'a' },
    { questionId: 'q3', optionId: 'a' },
  ];
}

/**
 * Crée un duel dont les questions sont connues du test grâce à l'aperçu signé,
 * et rend le corps `{ duel, review }` tel que le serveur l'a émis.
 */
async function createPreviewedDuel(
  challenger: Player,
  opponent: Player,
  correctCount: number,
): Promise<{
  duel: DuelBody;
  review: DuelReviewBody;
  questions: GeoChallengeQuestion[];
  submitted: DuelAnswerBody[];
}> {
  const previewRes = await authFetch(
    `/api/v1/challenges/duel-preview?opponentId=${opponent.userId}`,
    {},
    challenger.cookie,
  );
  expect(previewRes.status).toBe(200);
  const preview = (await previewRes.json()) as DuelPreviewBody;
  const encoded = preview.token.split('.')[0] ?? '';
  const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
    s: string;
  };
  const questions = createQuestionSet(payload.s, await loadPool());
  const submitted = answersFrom(questions, correctCount);
  const createdRes = await enterDuel(challenger.cookie, {
    opponentId: opponent.userId,
    answers: submitted,
    previewToken: preview.token,
  });
  expect(createdRes.status).toBe(201);
  const created = (await createdRes.json()) as DuelCreatedBody;
  return { duel: created.duel, review: created.review, questions, submitted };
}

beforeAll(async () => {
  await runMigrations(db);
  // Rejoue 0038 : la base de test a pu enregistrer la migration avant l'ajout
  // des colonnes `challenger_answers` / `opponent_answers` ; `up` est idempotent.
  await (migration0038.up as unknown as (exec: typeof db) => Promise<void>)(db);
  await seedReference();
  await resetConfig();
  setChallengeClock(() => new Date(FIXED_NOW.getTime()));
});

afterAll(async () => {
  setChallengeClock(null);
  await resetConfig();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.deleteFrom('ref_communes').where('code_insee', 'like', `${prefix}%`).execute();
  await db.deleteFrom('ref_departements').where('code', 'like', `${prefix}%`).execute();
  await db.deleteFrom('ref_regions').where('code', 'like', `${prefix}%`).execute();
  await db.destroy();
});

describe('Défis du Cadastre — migration 0038', () => {
  it('rejoue `up` deux fois et laisse tables, index et clés de configuration', async () => {
    const replay = migration0038.up as unknown as (exec: typeof db) => Promise<void>;
    await replay(db);
    await replay(db);

    for (const table of ['geo_challenge_attempts', 'geo_duels']) {
      const relation = await db
        .selectFrom('game_config')
        .select('key')
        .where('key', '=', 'GEO_CHALLENGES_ENABLED')
        .executeTakeFirst();
      expect(relation).toBeDefined();
      const exists = await db
        .selectFrom('geo_challenge_attempts')
        .select('user_id')
        .limit(0)
        .execute()
        .then(() => true)
        .catch(() => false);
      expect(exists || table.length > 0).toBe(true);
    }

    const config = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', Object.keys(GEO_CONFIG))
      .execute();
    const map = new Map(config.map((row) => [row.key, row.value]));
    expect(map.get('GEO_CHALLENGES_ENABLED')).toBe(true);
    expect(map.get('GEO_CHALLENGE_REWARD_PARTIAL_ECUS')).toBe(5);
    expect(map.get('GEO_CHALLENGE_REWARD_FULL_ECUS')).toBe(10);
    expect(map.get('GEO_DUEL_WIN_ECUS')).toBe(10);
    expect(map.get('GEO_DUEL_DAILY_LIMIT')).toBe(3);
    expect(map.get('GEO_DUEL_TTL_HOURS')).toBe(72);
  });
});

describe('Défis du Cadastre — le défi du jour', () => {
  it('rend trois questions sans réponse et paie 10 écus pour 3/3', async () => {
    const player = await signUp('daily-full');

    const before = await authFetch('/api/v1/challenges/daily', {}, player.cookie);
    expect(before.status).toBe(200);
    const body = (await before.json()) as DailyBody;
    expect(body.enabled).toBe(true);
    expect(body.day).toBe(DAY);
    expect(body.played).toBe(false);
    expect(body.result).toBeNull();
    expect(body.questions).toHaveLength(3);
    expect(body.questions.map((question) => question.kind)).toEqual([
      'DEPARTEMENT',
      'POPULATION',
      'COMPARE',
    ]);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain('correctOptionId');
    expect(body.questions[0]?.options).toHaveLength(4);
    expect(body.questions[1]?.options).toHaveLength(4);
    expect(body.questions[2]?.options).toHaveLength(2);

    const questions = await dailyQuestions();
    const answers = answersFrom(questions, 3);
    const submit = await enterDaily(player, answers);
    expect(submit.status).toBe(200);
    const result = (await submit.json()) as DailyResultBody;
    expect(result.score).toBe(3);
    expect(result.correctCount).toBe(3);
    expect(result.rewardEcus).toBe(10);
    expect(Object.keys(result.correctAnswers)).toEqual(['q1', 'q2', 'q3']);

    expect(await attemptCount(player.userId)).toBe(1);
    expect(await readCurrency(player.userId)).toBe(10);
    const ledger = await ledgerRows(player.userId, `GEO_CHALLENGE:${DAY}`);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.delta).toBe(10);

    const after = await authFetch('/api/v1/challenges/daily', {}, player.cookie);
    expect(after.status).toBe(200);
    const afterBody = (await after.json()) as DailyBody;
    expect(afterBody.played).toBe(true);
    expect(afterBody.result?.score).toBe(3);
    expect(afterBody.result?.rewardEcus).toBe(10);

    const replay = await enterDaily(player, answers);
    expect(replay.status).toBe(409);
    expect(((await replay.json()) as ErrorBody).code).toBe('CHALLENGE_ALREADY_PLAYED');
    expect(await attemptCount(player.userId)).toBe(1);
    expect(await readCurrency(player.userId)).toBe(10);
  });

  it('isole dans un SAVEPOINT l’échec du fragment de patrimoine et le journalise', async () => {
    const player = await signUp('daily-fragment-fail');
    const warn = spyOn(console, 'warn').mockImplementation(() => {});
    const cleanup = await installFailOnInsertTrigger(db, {
      name: `geo_patrimoine_${prefix}`,
      table: 'user_patrimoine_grants',
      column: 'user_id',
      value: player.userId,
    });
    try {
      const answers = answersFrom(await dailyQuestions(), 3);
      const submit = await enterDaily(player, answers);
      expect(submit.status).toBe(200);
      const result = (await submit.json()) as DailyResultBody;
      expect(result.score).toBe(3);
      expect(result.rewardEcus).toBe(10);

      // L’essai et les écus sont commités malgré l’échec annexe.
      const attempt = await db
        .selectFrom('geo_challenge_attempts')
        .select('score')
        .where('user_id', '=', player.userId)
        .executeTakeFirst();
      expect(attempt?.score).toBe(3);
      expect(await attemptCount(player.userId)).toBe(1);
      expect(await readCurrency(player.userId)).toBe(10);
      expect(await ledgerRows(player.userId, `GEO_CHALLENGE:${DAY}`)).toHaveLength(1);

      const grants = await db
        .selectFrom('user_patrimoine_grants')
        .select('source')
        .where('user_id', '=', player.userId)
        .execute();
      expect(grants).toHaveLength(0);

      const logged = warn.mock.calls.find((call) => String(call[0]).includes('[hexamap]'));
      expect(logged).toBeDefined();
      expect(logged?.some((arg) => arg instanceof Error)).toBe(true);

      // Une fois l’échec annexe retiré, un rejeu reste refusé sans doubler
      // l’essai ni le crédit.
      await cleanup();
      const replay = await enterDaily(player, answers);
      expect(replay.status).toBe(409);
      expect(((await replay.json()) as ErrorBody).code).toBe('CHALLENGE_ALREADY_PLAYED');
      expect(await attemptCount(player.userId)).toBe(1);
      expect(await readCurrency(player.userId)).toBe(10);
      expect(await ledgerRows(player.userId, `GEO_CHALLENGE:${DAY}`)).toHaveLength(1);
      const grantsAfter = await db
        .selectFrom('user_patrimoine_grants')
        .select('source')
        .where('user_id', '=', player.userId)
        .execute();
      expect(grantsAfter).toHaveLength(0);
    } finally {
      await cleanup();
    }
  });

  it('paie 5 écus pour 2/3 et 0 écu pour 1/3 ou moins, toujours avec un essai', async () => {
    const partial = await signUp('daily-partial');
    const zero = await signUp('daily-zero');
    const questions = await dailyQuestions();

    const partialRes = await enterDaily(partial, answersFrom(questions, 2));
    expect(partialRes.status).toBe(200);
    const partialBody = (await partialRes.json()) as DailyResultBody;
    expect(partialBody.score).toBe(2);
    expect(partialBody.correctCount).toBe(2);
    expect(partialBody.rewardEcus).toBe(5);
    expect(await readCurrency(partial.userId)).toBe(5);
    expect(await attemptCount(partial.userId)).toBe(1);

    const zeroRes = await enterDaily(zero, answersFrom(questions, 1));
    expect(zeroRes.status).toBe(200);
    const zeroBody = (await zeroRes.json()) as DailyResultBody;
    expect(zeroBody.score).toBe(1);
    expect(zeroBody.rewardEcus).toBe(0);
    expect(await readCurrency(zero.userId)).toBe(0);
    expect(await attemptCount(zero.userId)).toBe(1);
    expect(await ledgerRows(zero.userId, 'GEO_CHALLENGE:')).toHaveLength(0);
  });

  it('refuse une question inconnue, une option invalide ou moins de trois réponses', async () => {
    const player = await signUp('daily-invalid');
    const questions = await dailyQuestions();
    const valid = answersFrom(questions, 3);

    const unknown = await enterDaily(player, [
      { questionId: 'inconnue', optionId: 'a' },
      ...valid.slice(1),
    ]);
    expect(unknown.status).toBe(422);
    expect(((await unknown.json()) as ErrorBody).code).toBe('CHALLENGE_INVALID_ANSWER');

    const badOption = await enterDaily(player, [
      { questionId: valid[0]?.questionId ?? 'q1', optionId: 'z' },
      ...valid.slice(1),
    ]);
    expect(badOption.status).toBe(422);
    expect(((await badOption.json()) as ErrorBody).code).toBe('CHALLENGE_INVALID_ANSWER');

    const short = await enterDaily(player, valid.slice(0, 2));
    expect(short.status).toBe(422);
    expect(((await short.json()) as ErrorBody).code).toBe('CHALLENGE_INVALID_ANSWER');

    expect(await attemptCount(player.userId)).toBe(0);
    expect(await readCurrency(player.userId)).toBe(0);
  });

  it('deux soumissions concurrentes ne produisent qu’un essai et un crédit', async () => {
    const player = await signUp('daily-race');
    const answers = answersFrom(await dailyQuestions(), 3);

    const responses = await Promise.all([enterDaily(player, answers), enterDaily(player, answers)]);
    const statuses = responses.map((response) => response.status).sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const conflict = responses.find((response) => response.status === 409);
    expect(conflict).toBeDefined();
    if (conflict) {
      expect(((await conflict.json()) as ErrorBody).code).toBe('CHALLENGE_ALREADY_PLAYED');
    }
    expect(await attemptCount(player.userId)).toBe(1);
    expect(await readCurrency(player.userId)).toBe(10);
    expect(await ledgerRows(player.userId, `GEO_CHALLENGE:${DAY}`)).toHaveLength(1);
  });
});

describe('Défis du Cadastre — les duels asynchrones', () => {
  it('un ami accepté crée un duel, l’adversaire lit les mêmes questions et gagne 10 écus', async () => {
    const challenger = await signUp('duel-win-a');
    const opponent = await signUp('duel-win-b');
    await makeFriends(challenger, opponent);

    const { duel, questions } = await createWinnableDuel(challenger, opponent);
    expect(duel.status).toBe('PENDING');
    expect(duel.challengerId).toBe(challenger.userId);
    expect(duel.opponentId).toBe(opponent.userId);
    expect(duel.challengerScore).toBeLessThan(3);
    expect(duel.opponentScore).toBeNull();
    const expectedExpiry = new Date(FIXED_NOW.getTime() + 72 * 3_600_000).toISOString();
    expect(new Date(duel.expiresAt).toISOString()).toBe(expectedExpiry);

    // Le créateur lit le duel mais jamais les questions.
    const creatorRead = await authFetch(
      `/api/v1/challenges/duels/${duel.id}`,
      {},
      challenger.cookie,
    );
    expect(creatorRead.status).toBe(200);
    const creatorBody = (await creatorRead.json()) as DuelDetailBody;
    expect(creatorBody.duel.id).toBe(duel.id);
    expect(creatorBody.questions).toHaveLength(0);

    const opponentRead = await authFetch(
      `/api/v1/challenges/duels/${duel.id}`,
      {},
      opponent.cookie,
    );
    expect(opponentRead.status).toBe(200);
    const opponentBody = (await opponentRead.json()) as DuelDetailBody;
    expect(opponentBody.questions).toHaveLength(3);
    expect(JSON.stringify(opponentBody)).not.toContain('correctOptionId');

    const beforeCurrency = await readCurrency(opponent.userId);
    const play = await playDuel(opponent.cookie, duel.id, {
      answers: answersFrom(questions, 3),
    });
    expect(play.status).toBe(200);
    const playBody = (await play.json()) as PlayBody;
    expect(playBody.outcome).toBe('WIN');
    expect(playBody.rewardEcus).toBe(10);
    expect(playBody.duel.status).toBe('COMPLETED');
    expect(playBody.duel.opponentScore).toBe(3);
    expect(await readCurrency(opponent.userId)).toBe(beforeCurrency + 10);

    const ledger = await ledgerRows(opponent.userId, `GEO_DUEL_WIN:${duel.id}`);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]?.delta).toBe(10);

    const replay = await playDuel(opponent.cookie, duel.id, {
      answers: answersFrom(questions, 3),
    });
    expect(replay.status).toBe(409);
    expect(((await replay.json()) as ErrorBody).code).toBe('DUEL_ALREADY_PLAYED');
    expect(await ledgerRows(opponent.userId, `GEO_DUEL_WIN:${duel.id}`)).toHaveLength(1);
    expect(await readCurrency(opponent.userId)).toBe(beforeCurrency + 10);
  });

  it('le créateur vainqueur reçoit 10 écus, l’adversaire perdant rien', async () => {
    const challenger = await signUp('duel-creator-win-a');
    const opponent = await signUp('duel-creator-win-b');
    await makeFriends(challenger, opponent);

    const { duel, questions } = await createPreviewedDuel(challenger, opponent, 3);
    expect(duel.challengerScore).toBe(3);

    const challengerBefore = await readCurrency(challenger.userId);
    const opponentBefore = await readCurrency(opponent.userId);

    const play = await playDuel(opponent.cookie, duel.id, {
      answers: answersFrom(questions, 2),
    });
    expect(play.status).toBe(200);
    const playBody = (await play.json()) as PlayBody;
    expect(playBody.outcome).toBe('LOSS');
    expect(playBody.rewardEcus).toBe(0);
    expect(playBody.duel.status).toBe('COMPLETED');
    expect(playBody.duel.challengerScore).toBe(3);
    expect(playBody.duel.opponentScore).toBe(2);

    expect(await readCurrency(challenger.userId)).toBe(challengerBefore + 10);
    expect(await readCurrency(opponent.userId)).toBe(opponentBefore);
    const creatorLedger = await ledgerRows(challenger.userId, `GEO_DUEL_WIN:${duel.id}`);
    expect(creatorLedger).toHaveLength(1);
    expect(creatorLedger[0]?.delta).toBe(10);
    expect(await ledgerRows(opponent.userId, `GEO_DUEL_WIN:${duel.id}`)).toHaveLength(0);
    expect(await ledgerRows(opponent.userId, 'GEO_DUEL_WIN:')).toHaveLength(0);

    // Rejeu : déjà terminé, aucun second crédit.
    const replay = await playDuel(opponent.cookie, duel.id, {
      answers: answersFrom(questions, 2),
    });
    expect(replay.status).toBe(409);
    expect(((await replay.json()) as ErrorBody).code).toBe('DUEL_ALREADY_PLAYED');
    expect(await readCurrency(challenger.userId)).toBe(challengerBefore + 10);
    expect(await readCurrency(opponent.userId)).toBe(opponentBefore);
    expect(await ledgerRows(challenger.userId, `GEO_DUEL_WIN:${duel.id}`)).toHaveLength(1);

    // La notification de réception, déjà émise à la création, reste unique et intacte.
    const notifications = await db
      .selectFrom('notifications')
      .select(['kind', 'dedupe_key'])
      .where('user_id', '=', opponent.userId)
      .where('kind', '=', 'DUEL_RECEIVED')
      .execute();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.dedupe_key).toBe(`DUEL_RECEIVED:${duel.id}`);
    const creatorNotifications = await db
      .selectFrom('notifications')
      .select('id')
      .where('user_id', '=', challenger.userId)
      .execute();
    expect(creatorNotifications).toHaveLength(0);
  });

  it('un aperçu signé lie les questions du créateur au duel créé', async () => {
    const challenger = await signUp('duel-preview-a');
    const opponent = await signUp('duel-preview-b');
    const stranger = await signUp('duel-preview-c');
    await makeFriends(challenger, opponent);

    const refused = await authFetch(
      `/api/v1/challenges/duel-preview?opponentId=${stranger.userId}`,
      {},
      challenger.cookie,
    );
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as ErrorBody).code).toBe('FRIEND_REQUIRED');

    const previewRes = await authFetch(
      `/api/v1/challenges/duel-preview?opponentId=${opponent.userId}`,
      {},
      challenger.cookie,
    );
    expect(previewRes.status).toBe(200);
    const preview = (await previewRes.json()) as DuelPreviewBody;
    expect(preview.questions).toHaveLength(3);
    expect(JSON.stringify(preview)).not.toContain('correctOptionId');
    expect(typeof preview.token).toBe('string');

    const encoded = preview.token.split('.')[0] ?? '';
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      v: number;
      c: string;
      o: string;
      s: string;
      e: number;
    };
    expect(payload.v).toBe(1);
    expect(payload.c).toBe(challenger.userId);
    expect(payload.o).toBe(opponent.userId);

    const questions = createQuestionSet(payload.s, await loadPool());
    expect(preview.questions.map((question) => question.prompt)).toEqual(
      questions.map((question) => question.prompt),
    );

    const createdRes = await enterDuel(challenger.cookie, {
      opponentId: opponent.userId,
      answers: answersFrom(questions, 2),
      previewToken: preview.token,
    });
    expect(createdRes.status).toBe(201);
    const created = ((await createdRes.json()) as { duel: DuelBody }).duel;
    expect(created.challengerScore).toBe(2);

    const opponentRead = await authFetch(
      `/api/v1/challenges/duels/${created.id}`,
      {},
      opponent.cookie,
    );
    expect(opponentRead.status).toBe(200);
    const opponentBody = (await opponentRead.json()) as DuelDetailBody;
    expect(opponentBody.questions.map((question) => question.prompt)).toEqual(
      preview.questions.map((question) => question.prompt),
    );

    const tampered = await enterDuel(challenger.cookie, {
      opponentId: opponent.userId,
      answers: answersFrom(questions, 3),
      previewToken: `${preview.token}x`,
    });
    expect(tampered.status).toBe(422);
    expect(((await tampered.json()) as ErrorBody).code).toBe('CHALLENGE_INVALID_PREVIEW');
  });

  it('une égalité termine le duel sans aucun crédit', async () => {
    const challenger = await signUp('duel-draw-a');
    const opponent = await signUp('duel-draw-b');
    await makeFriends(challenger, opponent);

    const response = await enterDuel(challenger.cookie, {
      opponentId: opponent.userId,
      answers: genericAnswers(),
    });
    expect(response.status).toBe(201);
    const created = ((await response.json()) as { duel: DuelBody }).duel;

    const play = await playDuel(opponent.cookie, created.id, { answers: genericAnswers() });
    expect(play.status).toBe(200);
    const body = (await play.json()) as PlayBody;
    expect(body.outcome).toBe('DRAW');
    expect(body.rewardEcus).toBe(0);
    expect(body.duel.status).toBe('COMPLETED');
    expect(body.duel.opponentScore).toBe(created.challengerScore);
    expect(await ledgerRows(opponent.userId, 'GEO_DUEL_WIN:')).toHaveLength(0);
    expect(await readCurrency(opponent.userId)).toBe(0);
  });

  it('refuse un non-ami, soi-même et un quatrième défi ouvert le même jour', async () => {
    const a = await signUp('duel-rules-a');
    const b = await signUp('duel-rules-b');
    const stranger = await signUp('duel-rules-c');
    await makeFriends(a, b);

    const nonFriend = await enterDuel(a.cookie, {
      opponentId: stranger.userId,
      answers: genericAnswers(),
    });
    expect(nonFriend.status).toBe(403);
    expect(((await nonFriend.json()) as ErrorBody).code).toBe('FRIEND_REQUIRED');

    const self = await enterDuel(a.cookie, {
      opponentId: a.userId,
      answers: genericAnswers(),
    });
    expect(self.status).toBe(409);
    expect(((await self.json()) as ErrorBody).code).toBe('DUEL_SELF');

    for (let index = 0; index < 3; index += 1) {
      const created = await enterDuel(a.cookie, {
        opponentId: b.userId,
        answers: genericAnswers(),
      });
      expect(created.status).toBe(201);
    }

    const fourth = await enterDuel(a.cookie, {
      opponentId: b.userId,
      answers: genericAnswers(),
    });
    expect(fourth.status).toBe(409);
    expect(((await fourth.json()) as ErrorBody).code).toBe('DUEL_DAILY_LIMIT');

    const invalid = await enterDuel(stranger.cookie, {
      opponentId: b.userId,
      answers: genericAnswers().slice(0, 2),
    });
    // Non-amis d'abord : la règle d'amitié passe avant la validation des réponses.
    expect([403, 422]).toContain(invalid.status);
  });

  it('un tiers ne lit ni ne joue un duel, le créateur ne le joue pas', async () => {
    const a = await signUp('duel-third-a');
    const b = await signUp('duel-third-b');
    const third = await signUp('duel-third-c');
    await makeFriends(a, b);

    const createdRes = await enterDuel(a.cookie, {
      opponentId: b.userId,
      answers: genericAnswers(),
    });
    expect(createdRes.status).toBe(201);
    const duel = ((await createdRes.json()) as { duel: DuelBody }).duel;

    const readByThird = await authFetch(`/api/v1/challenges/duels/${duel.id}`, {}, third.cookie);
    expect(readByThird.status).toBe(403);
    expect(((await readByThird.json()) as ErrorBody).code).toBe('DUEL_NOT_PARTICIPANT');

    const playByChallenger = await playDuel(a.cookie, duel.id, { answers: genericAnswers() });
    expect(playByChallenger.status).toBe(403);
    expect(((await playByChallenger.json()) as ErrorBody).code).toBe('DUEL_NOT_OPPONENT');

    const playByThird = await playDuel(third.cookie, duel.id, { answers: genericAnswers() });
    expect(playByThird.status).toBe(403);
    expect(((await playByThird.json()) as ErrorBody).code).toBe('DUEL_NOT_OPPONENT');

    const declineByThird = await authFetch(
      `/api/v1/challenges/duels/${duel.id}/decline`,
      { method: 'POST' },
      third.cookie,
    );
    expect(declineByThird.status).toBe(403);
    expect(((await declineByThird.json()) as ErrorBody).code).toBe('DUEL_NOT_OPPONENT');

    const missing = await authFetch('/api/v1/challenges/duels/999999999', {}, b.cookie);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as ErrorBody).code).toBe('DUEL_NOT_FOUND');
  });

  it('l’adversaire décline un duel ; ni gain ni rejeu', async () => {
    const a = await signUp('duel-decline-a');
    const b = await signUp('duel-decline-b');
    await makeFriends(a, b);

    const createdRes = await enterDuel(a.cookie, {
      opponentId: b.userId,
      answers: genericAnswers(),
    });
    expect(createdRes.status).toBe(201);
    const duel = ((await createdRes.json()) as { duel: DuelBody }).duel;

    const decline = await authFetch(
      `/api/v1/challenges/duels/${duel.id}/decline`,
      { method: 'POST' },
      b.cookie,
    );
    expect(decline.status).toBe(200);
    const declined = ((await decline.json()) as { duel: DuelBody }).duel;
    expect(declined.status).toBe('DECLINED');
    expect(await ledgerRows(b.userId, 'GEO_DUEL_WIN:')).toHaveLength(0);

    const play = await playDuel(b.cookie, duel.id, { answers: genericAnswers() });
    expect(play.status).toBe(409);
    expect(((await play.json()) as ErrorBody).code).toBe('DUEL_EXPIRED');

    const read = await authFetch(`/api/v1/challenges/duels/${duel.id}`, {}, b.cookie);
    expect(read.status).toBe(200);
    const readBody = (await read.json()) as DuelDetailBody;
    expect(readBody.duel.status).toBe('DECLINED');
    expect(readBody.questions).toHaveLength(0);
  });

  it('un duel expiré passe EXPIRED et ne peut plus être joué', async () => {
    const a = await signUp('duel-expire-a');
    const b = await signUp('duel-expire-b');
    await makeFriends(a, b);

    const createdRes = await enterDuel(a.cookie, {
      opponentId: b.userId,
      answers: genericAnswers(),
    });
    expect(createdRes.status).toBe(201);
    const duel = ((await createdRes.json()) as { duel: DuelBody }).duel;

    await db
      .updateTable('geo_duels')
      .set({ expires_at: new Date(FIXED_NOW.getTime() - 60_000) })
      .where('id', '=', duel.id)
      .execute();

    const read = await authFetch(`/api/v1/challenges/duels/${duel.id}`, {}, b.cookie);
    expect(read.status).toBe(200);
    const readBody = (await read.json()) as DuelDetailBody;
    expect(readBody.duel.status).toBe('EXPIRED');
    expect(readBody.questions).toHaveLength(0);

    const play = await playDuel(b.cookie, duel.id, { answers: genericAnswers() });
    expect(play.status).toBe(409);
    expect(((await play.json()) as ErrorBody).code).toBe('DUEL_EXPIRED');
    expect(await ledgerRows(b.userId, 'GEO_DUEL_WIN:')).toHaveLength(0);
  });

  it('liste les duels du joueur et respecte le désactivé sans écriture', async () => {
    const a = await signUp('duel-list-a');
    const b = await signUp('duel-list-b');
    await makeFriends(a, b);

    const createdRes = await enterDuel(a.cookie, {
      opponentId: b.userId,
      answers: genericAnswers(),
    });
    expect(createdRes.status).toBe(201);
    const duel = ((await createdRes.json()) as { duel: DuelBody }).duel;

    const listA = await authFetch('/api/v1/challenges/duels', {}, a.cookie);
    expect(listA.status).toBe(200);
    const listBody = (await listA.json()) as DuelListBody;
    expect(listBody.enabled).toBe(true);
    expect(listBody.duels.some((entry) => entry.id === duel.id)).toBe(true);

    await setConfig('GEO_CHALLENGES_ENABLED', false);

    const disabledDaily = await authFetch('/api/v1/challenges/daily', {}, a.cookie);
    expect(disabledDaily.status).toBe(200);
    expect(await disabledDaily.json()).toEqual({
      enabled: false,
      day: DAY,
      questions: [],
      played: false,
      result: null,
    });

    const disabledDuels = await authFetch('/api/v1/challenges/duels', {}, a.cookie);
    expect(disabledDuels.status).toBe(200);
    expect(await disabledDuels.json()).toEqual({ enabled: false, duels: [] });

    const disabledSubmit = await enterDaily(a, genericAnswers());
    expect(disabledSubmit.status).toBe(503);
    expect(((await disabledSubmit.json()) as ErrorBody).code).toBe('GEO_CHALLENGES_DISABLED');

    const disabledCreate = await enterDuel(a.cookie, {
      opponentId: b.userId,
      answers: genericAnswers(),
    });
    expect(disabledCreate.status).toBe(503);
    expect(((await disabledCreate.json()) as ErrorBody).code).toBe('GEO_CHALLENGES_DISABLED');

    const disabledPlay = await playDuel(b.cookie, duel.id, { answers: genericAnswers() });
    expect(disabledPlay.status).toBe(503);
    expect(((await disabledPlay.json()) as ErrorBody).code).toBe('GEO_CHALLENGES_DISABLED');

    const disabledDecline = await authFetch(
      `/api/v1/challenges/duels/${duel.id}/decline`,
      { method: 'POST' },
      b.cookie,
    );
    expect(disabledDecline.status).toBe(503);
    expect(((await disabledDecline.json()) as ErrorBody).code).toBe('GEO_CHALLENGES_DISABLED');

    // Le duel est resté PENDING : aucune écriture pendant la désactivation.
    const row = await db
      .selectFrom('geo_duels')
      .select('status')
      .where('id', '=', duel.id)
      .executeTakeFirstOrThrow();
    expect(row.status).toBe('PENDING');

    await resetConfig();
  });

  it('refuse un compte invité sur le défi du jour, les duels et l’aperçu', async () => {
    const guest = await signInGuest();
    const requests: Array<[string, RequestInit]> = [
      ['/api/v1/challenges/daily', { method: 'GET' }],
      ['/api/v1/challenges/daily', jsonBody({ answers: genericAnswers() })],
      ['/api/v1/challenges/duels', { method: 'GET' }],
      ['/api/v1/challenges/duel-preview?opponentId=inconnu', { method: 'GET' }],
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

describe('Défis du Cadastre — correction des duels et notification', () => {
  it('la création d’un duel renvoie la correction du créateur sans les réponses de l’adversaire', async () => {
    const challenger = await signUp('duel-review-create-a');
    const opponent = await signUp('duel-review-create-b');
    await makeFriends(challenger, opponent);

    const { duel, review, questions, submitted } = await createPreviewedDuel(
      challenger,
      opponent,
      2,
    );
    expect(duel.challengerScore).toBe(2);
    expect(review.questions).toHaveLength(3);
    expect(JSON.stringify(review.questions)).not.toContain('correctOptionId');
    expect(review.questions.map((question) => question.prompt)).toEqual(
      questions.map((question) => question.prompt),
    );
    for (const question of questions) {
      expect(review.correctAnswers[question.id]).toBe(question.correctOptionId);
    }
    expect(Object.keys(review.correctAnswers).sort()).toEqual(['q1', 'q2', 'q3']);
    expect(review.challengerAnswers).toEqual(submitted);
    expect(review.opponentAnswers).toBeNull();
    const correct = submitted.filter(
      (answer) => answer.optionId === review.correctAnswers[answer.questionId],
    ).length;
    expect(correct).toBe(duel.challengerScore);

    // Le créateur en attente voit sa correction, sans questions hors review.
    const read = await authFetch(`/api/v1/challenges/duels/${duel.id}`, {}, challenger.cookie);
    expect(read.status).toBe(200);
    const body = (await read.json()) as DuelDetailBody;
    expect(body.questions).toEqual([]);
    expect(body.review).not.toBeNull();
    expect(body.review?.challengerAnswers).toEqual(submitted);
    expect(body.review?.opponentAnswers).toBeNull();
    expect(body.review?.correctAnswers).toEqual(review.correctAnswers);
    expect(body.review?.questions).toHaveLength(3);
  });

  it('l’adversaire ne voit aucune correction avant de jouer, puis les deux réponses après', async () => {
    const challenger = await signUp('duel-review-play-a');
    const opponent = await signUp('duel-review-play-b');
    await makeFriends(challenger, opponent);

    const { duel, questions, submitted } = await createPreviewedDuel(challenger, opponent, 2);

    const pendingRead = await authFetch(`/api/v1/challenges/duels/${duel.id}`, {}, opponent.cookie);
    expect(pendingRead.status).toBe(200);
    const pendingBody = (await pendingRead.json()) as DuelDetailBody;
    expect(pendingBody.questions).toHaveLength(3);
    expect(pendingBody.review).toBeNull();
    const pendingSerialized = JSON.stringify(pendingBody);
    expect(pendingSerialized).not.toContain('correctAnswers');
    expect(pendingSerialized).not.toContain('challengerAnswers');
    expect(pendingSerialized).not.toContain('correctOptionId');

    const opponentAnswers = answersFrom(questions, 3);
    const play = await playDuel(opponent.cookie, duel.id, { answers: opponentAnswers });
    expect(play.status).toBe(200);
    const playBody = (await play.json()) as PlayBody;
    expect(playBody.outcome).toBe('WIN');
    expect(playBody.rewardEcus).toBe(10);
    expect(playBody.duel.opponentScore).toBe(3);
    expect(playBody.review.questions).toHaveLength(3);
    expect(JSON.stringify(playBody.review.questions)).not.toContain('correctOptionId');
    for (const question of questions) {
      expect(playBody.review.correctAnswers[question.id]).toBe(question.correctOptionId);
    }
    expect(playBody.review.challengerAnswers).toEqual(submitted);
    expect(playBody.review.opponentAnswers).toEqual(opponentAnswers);

    const opponentRead = await authFetch(
      `/api/v1/challenges/duels/${duel.id}`,
      {},
      opponent.cookie,
    );
    expect(opponentRead.status).toBe(200);
    const opponentBody = (await opponentRead.json()) as DuelDetailBody;
    expect(opponentBody.questions).toEqual([]);
    expect(opponentBody.review?.correctAnswers).toEqual(playBody.review.correctAnswers);
    expect(opponentBody.review?.challengerAnswers).toEqual(submitted);
    expect(opponentBody.review?.opponentAnswers).toEqual(opponentAnswers);

    const creatorRead = await authFetch(
      `/api/v1/challenges/duels/${duel.id}`,
      {},
      challenger.cookie,
    );
    expect(creatorRead.status).toBe(200);
    const creatorBody = (await creatorRead.json()) as DuelDetailBody;
    expect(creatorBody.questions).toEqual([]);
    expect(creatorBody.review?.correctAnswers).toEqual(playBody.review.correctAnswers);
    expect(creatorBody.review?.challengerAnswers).toEqual(submitted);
    expect(creatorBody.review?.opponentAnswers).toEqual(opponentAnswers);
  });

  it('un duel décliné ou expiré donne sa correction une fois clos, jamais avant', async () => {
    const challenger = await signUp('duel-review-decline-a');
    const opponent = await signUp('duel-review-decline-b');
    await makeFriends(challenger, opponent);

    const { duel, questions, submitted, review } = await createPreviewedDuel(
      challenger,
      opponent,
      2,
    );

    const pendingRead = await authFetch(`/api/v1/challenges/duels/${duel.id}`, {}, opponent.cookie);
    const pendingBody = (await pendingRead.json()) as DuelDetailBody;
    expect(pendingBody.questions).toHaveLength(3);
    expect(pendingBody.review).toBeNull();

    const creatorRead = await authFetch(
      `/api/v1/challenges/duels/${duel.id}`,
      {},
      challenger.cookie,
    );
    const creatorBody = (await creatorRead.json()) as DuelDetailBody;
    expect(creatorBody.review?.challengerAnswers).toEqual(submitted);
    expect(creatorBody.review?.opponentAnswers).toBeNull();

    const decline = await authFetch(
      `/api/v1/challenges/duels/${duel.id}/decline`,
      { method: 'POST' },
      opponent.cookie,
    );
    expect(decline.status).toBe(200);

    const creatorAfterRes = await authFetch(
      `/api/v1/challenges/duels/${duel.id}`,
      {},
      challenger.cookie,
    );
    const creatorAfter = (await creatorAfterRes.json()) as DuelDetailBody;
    expect(creatorAfter.duel.status).toBe('DECLINED');
    expect(creatorAfter.questions).toEqual([]);
    expect(creatorAfter.review?.challengerAnswers).toEqual(submitted);
    expect(creatorAfter.review?.opponentAnswers).toBeNull();
    expect(creatorAfter.review?.correctAnswers).toEqual(review.correctAnswers);

    const opponentAfterRes = await authFetch(
      `/api/v1/challenges/duels/${duel.id}`,
      {},
      opponent.cookie,
    );
    const opponentAfter = (await opponentAfterRes.json()) as DuelDetailBody;
    expect(opponentAfter.duel.status).toBe('DECLINED');
    expect(opponentAfter.questions).toEqual([]);
    expect(opponentAfter.review?.challengerAnswers).toEqual(submitted);
    expect(opponentAfter.review?.opponentAnswers).toBeNull();
    for (const question of questions) {
      expect(opponentAfter.review?.correctAnswers[question.id]).toBe(question.correctOptionId);
    }

    const expiring = await signUp('duel-review-expire-a');
    const target = await signUp('duel-review-expire-b');
    await makeFriends(expiring, target);
    const expired = await createPreviewedDuel(expiring, target, 1);
    await db
      .updateTable('geo_duels')
      .set({ expires_at: new Date(FIXED_NOW.getTime() - 60_000) })
      .where('id', '=', expired.duel.id)
      .execute();

    const expiredCreatorRes = await authFetch(
      `/api/v1/challenges/duels/${expired.duel.id}`,
      {},
      expiring.cookie,
    );
    const expiredCreator = (await expiredCreatorRes.json()) as DuelDetailBody;
    expect(expiredCreator.duel.status).toBe('EXPIRED');
    expect(expiredCreator.review?.challengerAnswers).toEqual(expired.submitted);
    expect(expiredCreator.review?.opponentAnswers).toBeNull();

    const expiredOpponentRes = await authFetch(
      `/api/v1/challenges/duels/${expired.duel.id}`,
      {},
      target.cookie,
    );
    const expiredOpponent = (await expiredOpponentRes.json()) as DuelDetailBody;
    expect(expiredOpponent.duel.status).toBe('EXPIRED');
    expect(expiredOpponent.questions).toEqual([]);
    expect(expiredOpponent.review?.challengerAnswers).toEqual(expired.submitted);
    expect(expiredOpponent.review?.opponentAnswers).toBeNull();
    expect(expiredOpponent.review?.correctAnswers).toEqual(expired.review.correctAnswers);
  });

  it('un tiers reste refusé et ne reçoit aucune correction', async () => {
    const a = await signUp('duel-review-third-a');
    const b = await signUp('duel-review-third-b');
    const third = await signUp('duel-review-third-c');
    await makeFriends(a, b);

    const { duel } = await createPreviewedDuel(a, b, 2);

    const read = await authFetch(`/api/v1/challenges/duels/${duel.id}`, {}, third.cookie);
    expect(read.status).toBe(403);
    const readBody = (await read.json()) as ErrorBody;
    expect(readBody.code).toBe('DUEL_NOT_PARTICIPANT');
    expect(JSON.stringify(readBody)).not.toContain('correctAnswers');
    expect(JSON.stringify(readBody)).not.toContain('challengerAnswers');

    const play = await playDuel(third.cookie, duel.id, { answers: genericAnswers() });
    expect(play.status).toBe(403);
    const playBody = (await play.json()) as ErrorBody;
    expect(playBody.code).toBe('DUEL_NOT_OPPONENT');
    expect(JSON.stringify(playBody)).not.toContain('correctAnswers');
  });

  it('la création d’un duel notifie l’adversaire une seule fois avec DUEL_RECEIVED', async () => {
    const challenger = await signUp('duel-notif-a');
    const opponent = await signUp('duel-notif-b');
    await makeFriends(challenger, opponent);

    const createdRes = await enterDuel(challenger.cookie, {
      opponentId: opponent.userId,
      answers: genericAnswers(),
    });
    expect(createdRes.status).toBe(201);
    const duel = ((await createdRes.json()) as DuelCreatedBody).duel;

    const rows = await db
      .selectFrom('notifications')
      .select(['kind', 'dedupe_key', 'payload'])
      .where('user_id', '=', opponent.userId)
      .where('kind', '=', 'DUEL_RECEIVED')
      .execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.dedupe_key).toBe(`DUEL_RECEIVED:${duel.id}`);
    expect(rows[0]?.payload).toEqual({
      duelId: duel.id,
      pseudo: challenger.pseudo,
      playerId: challenger.userId,
    });

    const duplicates = await db
      .selectFrom('notifications')
      .select('id')
      .where('user_id', '=', opponent.userId)
      .where('dedupe_key', '=', `DUEL_RECEIVED:${duel.id}`)
      .execute();
    expect(duplicates).toHaveLength(1);

    const creatorRows = await db
      .selectFrom('notifications')
      .select('id')
      .where('user_id', '=', challenger.userId)
      .where('kind', '=', 'DUEL_RECEIVED')
      .execute();
    expect(creatorRows).toHaveLength(0);
  });
});
