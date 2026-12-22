import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { GeoDuelStatus } from '@hexamap/db';
import {
  createQuestionSet,
  dailyReward,
  type GeoChallengeQuestion,
  type GeoQuestionAnswer,
  type GeoQuestionPublic,
  parisDayKey,
  toGeoQuestionPublic,
  validateAnswers,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { env } from '../env';
import { challengeNow } from '../lib/challenge-clock';
import { HttpError } from '../lib/http-error';
import { readGeoChallengesConfig } from './config';
import type { Executor } from './draw';
import { blockCondition, pairCondition } from './friends';
import { loadChallengeCommunes } from './geo';
import { emitNotification } from './notifications';

/**
 * Les Défis du Cadastre : défi quotidien et duels asynchrones.
 *
 * Toute la vérité est recalculée serveur à partir du pool `ref_*` et du seed
 * (la date pour le défi du jour, un UUID pour un duel). Les réponses et la
 * bonne option ne quittent jamais le service avant validation.
 */

export interface GeoDailyResultView {
  score: number;
  correctCount: number;
  rewardEcus: number;
  correctAnswers: Record<string, string>;
}

export interface GeoDailyDisabledView {
  enabled: false;
  day: string;
  questions: [];
  played: false;
  result: null;
}

export interface GeoDailyEnabledView {
  enabled: true;
  day: string;
  questions: GeoQuestionPublic[];
  played: boolean;
  result: GeoDailyResultView | null;
}

export type GeoDailyView = GeoDailyDisabledView | GeoDailyEnabledView;

export interface GeoDuelView {
  id: string;
  challengerId: string;
  opponentId: string;
  challengerPseudo: string | null;
  opponentPseudo: string | null;
  status: GeoDuelStatus;
  challengerScore: number;
  opponentScore: number | null;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  completedAt: string | null;
}

export interface GeoDuelListDisabledView {
  enabled: false;
  duels: [];
}

export interface GeoDuelListEnabledView {
  enabled: true;
  duels: GeoDuelView[];
}

export type GeoDuelListView = GeoDuelListDisabledView | GeoDuelListEnabledView;

/**
 * Correction d'un duel : questions publiques (jamais la bonne option dans les
 * options), table de correction et réponses des deux camps. `opponentAnswers`
 * vaut `null` tant que l'adversaire n'a pas joué.
 */
export interface GeoDuelReview {
  questions: GeoQuestionPublic[];
  correctAnswers: Record<string, string>;
  challengerAnswers: GeoQuestionAnswer[];
  opponentAnswers: GeoQuestionAnswer[] | null;
}

export interface GeoDuelDetailView {
  duel: GeoDuelView;
  questions: GeoQuestionPublic[];
  review: GeoDuelReview | null;
}

export interface GeoDuelPreviewView {
  questions: GeoQuestionPublic[];
  token: string;
}

export interface GeoDuelCreateResult {
  duel: GeoDuelView;
  review: GeoDuelReview;
}

export interface GeoDuelPlayResult {
  duel: GeoDuelView;
  outcome: 'WIN' | 'LOSS' | 'DRAW';
  rewardEcus: number;
  review: GeoDuelReview;
}

interface GeoDuelRow {
  id: string;
  challenger_id: string;
  opponent_id: string;
  seed: string;
  status: GeoDuelStatus;
  challenger_score: number;
  opponent_score: number | null;
  created_at: Date;
  expires_at: Date;
  responded_at: Date | null;
  completed_at: Date | null;
  challenger_answers: unknown;
  opponent_answers: unknown;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNullableIso(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function challengesDisabled(): HttpError {
  return new HttpError(503, 'GEO_CHALLENGES_DISABLED', 'Les défis du Cadastre sont désactivés.');
}

function invalidAnswer(): HttpError {
  return new HttpError(422, 'CHALLENGE_INVALID_ANSWER', 'Réponse de défi invalide.');
}

function duelNotFound(): HttpError {
  return new HttpError(404, 'DUEL_NOT_FOUND', 'Ce duel est introuvable.');
}

function parseDuelId(duelId: string): string {
  if (!/^\d+$/.test(duelId)) throw duelNotFound();
  return duelId;
}

/** Durée de validité d'un aperçu de duel : le temps de répondre aux trois questions. */
const DUEL_PREVIEW_TTL_MS = 15 * 60 * 1000;
const DUEL_PREVIEW_DOMAIN = 'hexamap:duel-preview:v1:';

interface DuelPreviewPayload {
  v: 1;
  c: string;
  o: string;
  s: string;
  e: number;
}

function signPreviewPayload(payload: string): string {
  return createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`${DUEL_PREVIEW_DOMAIN}${payload}`)
    .digest('base64url');
}

/**
 * L'aperçu d'un duel signe son seed, son créateur, son adversaire et son
 * échéance : le client ne choisit jamais le seed (pas de tirage sur mesure),
 * mais le serveur retrouve le jeu de questions exact qu'il a montré au
 * créateur lorsqu'il reçoit ses réponses.
 */
export function signDuelPreviewToken(
  challengerId: string,
  opponentId: string,
  seed: string,
  expiresAtMs: number,
): string {
  const payload: DuelPreviewPayload = {
    v: 1,
    c: challengerId,
    o: opponentId,
    s: seed,
    e: Math.floor(expiresAtMs / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${encoded}.${signPreviewPayload(encoded)}`;
}

function verifyDuelPreviewToken(
  token: string,
  challengerId: string,
  opponentId: string,
  now: Date,
): { seed: string } | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;

  const expected = signPreviewPayload(encoded);
  const givenBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    givenBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(givenBuffer, expectedBuffer)
  ) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof payload !== 'object' || payload === null) return null;
  const record = payload as Record<string, unknown>;
  if (
    record.v !== 1 ||
    typeof record.c !== 'string' ||
    typeof record.o !== 'string' ||
    typeof record.s !== 'string' ||
    typeof record.e !== 'number'
  ) {
    return null;
  }
  if (record.c !== challengerId || record.o !== opponentId) return null;
  if (record.e * 1000 <= now.getTime()) return null;
  return { seed: record.s };
}

function duelPreviewInvalid(): HttpError {
  return new HttpError(
    422,
    'CHALLENGE_INVALID_PREVIEW',
    'L’aperçu du défi est invalide ou expiré. Rouvrez le défi.',
  );
}

/** Vérifie qu'un duel oppose deux joueurs distincts, amis acceptés et non bloqués. */
async function assertDuelAllowed(
  exec: Executor,
  challengerId: string,
  opponentId: string,
): Promise<void> {
  if (challengerId === opponentId) {
    throw new HttpError(409, 'DUEL_SELF', 'Vous ne pouvez pas vous défier vous-même.');
  }

  const opponent = await exec
    .selectFrom('user')
    .select('id')
    .where('id', '=', opponentId)
    .executeTakeFirst();
  if (!opponent) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Ce joueur est introuvable.');
  }

  const relation = await exec
    .selectFrom('friendships')
    .select('status')
    .where((eb) => pairCondition(eb, challengerId, opponentId))
    .executeTakeFirst();
  const blocked = await exec
    .selectFrom('blocks')
    .select('blocker_id')
    .where((eb) => blockCondition(eb, challengerId, opponentId))
    .limit(1)
    .executeTakeFirst();
  if (relation?.status !== 'ACCEPTED' || blocked) {
    throw new HttpError(
      403,
      'FRIEND_REQUIRED',
      'Seule une amitié acceptée permet de lancer un défi.',
    );
  }
}

async function assertDuelDailyLimit(
  exec: Executor,
  challengerId: string,
  limit: number,
  now: Date,
): Promise<void> {
  const day = parisDayKey(now);
  const openToday = await exec
    .selectFrom('geo_duels')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('challenger_id', '=', challengerId)
    .where('status', '=', 'PENDING')
    .where(sql<boolean>`(created_at at time zone 'Europe/Paris')::date = ${day}::date`)
    .executeTakeFirst();
  if (Number(openToday?.count ?? 0) >= limit) {
    throw new HttpError(
      409,
      'DUEL_DAILY_LIMIT',
      'Vous avez atteint la limite de défis ouverts pour aujourd’hui.',
    );
  }
}

/** Range les réponses validées dans l'ordre des questions du duel. */
function normalizeAnswers(
  questions: readonly GeoChallengeQuestion[],
  answers: readonly GeoQuestionAnswer[],
): GeoQuestionAnswer[] {
  const byQuestion = new Map(answers.map((answer) => [answer.questionId, answer.optionId]));
  return questions.map((question) => ({
    questionId: question.id,
    optionId: byQuestion.get(question.id) ?? '',
  }));
}

/** Relit une colonne jsonb de réponses avec une validation tolérante. */
function parseStoredAnswers(value: unknown): GeoQuestionAnswer[] {
  if (!Array.isArray(value)) return [];
  const answers: GeoQuestionAnswer[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.questionId !== 'string' || typeof record.optionId !== 'string') continue;
    answers.push({ questionId: record.questionId, optionId: record.optionId });
  }
  return answers;
}

function parseStoredOpponentAnswers(value: unknown): GeoQuestionAnswer[] | null {
  if (value === null || value === undefined) return null;
  const parsed = parseStoredAnswers(value);
  return parsed.length > 0 ? parsed : null;
}

function toDuelReview(
  questions: readonly GeoChallengeQuestion[],
  challengerAnswersRaw: unknown,
  opponentAnswersRaw: unknown,
): GeoDuelReview {
  const correctAnswers: Record<string, string> = {};
  for (const question of questions) correctAnswers[question.id] = question.correctOptionId;
  return {
    questions: questions.map(toGeoQuestionPublic),
    correctAnswers,
    challengerAnswers: parseStoredAnswers(challengerAnswersRaw),
    opponentAnswers: parseStoredOpponentAnswers(opponentAnswersRaw),
  };
}

async function loadPseudos(exec: Executor, userIds: string[]): Promise<Map<string, string | null>> {
  if (userIds.length === 0) return new Map();
  const rows = await exec
    .selectFrom('user')
    .select(['id', 'pseudo'])
    .where('id', 'in', userIds)
    .execute();
  return new Map(rows.map((row) => [row.id, row.pseudo]));
}

async function toDuelView(exec: Executor, row: GeoDuelRow): Promise<GeoDuelView> {
  const pseudos = await loadPseudos(exec, [row.challenger_id, row.opponent_id]);
  return {
    id: row.id,
    challengerId: row.challenger_id,
    opponentId: row.opponent_id,
    challengerPseudo: pseudos.get(row.challenger_id) ?? null,
    opponentPseudo: pseudos.get(row.opponent_id) ?? null,
    status: row.status,
    challengerScore: row.challenger_score,
    opponentScore: row.opponent_score,
    createdAt: toIso(row.created_at),
    expiresAt: toIso(row.expires_at),
    respondedAt: toNullableIso(row.responded_at),
    completedAt: toNullableIso(row.completed_at),
  };
}

async function toDuelViews(exec: Executor, rows: GeoDuelRow[]): Promise<GeoDuelView[]> {
  if (rows.length === 0) return [];
  const userIds = [...new Set(rows.flatMap((row) => [row.challenger_id, row.opponent_id]))];
  const pseudos = await loadPseudos(exec, userIds);
  return rows.map((row) => ({
    id: row.id,
    challengerId: row.challenger_id,
    opponentId: row.opponent_id,
    challengerPseudo: pseudos.get(row.challenger_id) ?? null,
    opponentPseudo: pseudos.get(row.opponent_id) ?? null,
    status: row.status,
    challengerScore: row.challenger_score,
    opponentScore: row.opponent_score,
    createdAt: toIso(row.created_at),
    expiresAt: toIso(row.expires_at),
    respondedAt: toNullableIso(row.responded_at),
    completedAt: toNullableIso(row.completed_at),
  }));
}

/**
 * Crédit idempotent : une seule ligne de grand-livre par joueur et par raison.
 * Le solde est augmenté atomiquement dans la même transaction que l'insertion.
 */
export async function creditEcusIdempotent(
  exec: Executor,
  userId: string,
  delta: number,
  reason: string,
): Promise<boolean> {
  if (!Number.isFinite(delta) || delta <= 0) return false;

  const existing = await exec
    .selectFrom('currency_ledger')
    .select('id')
    .where('user_id', '=', userId)
    .where('reason', '=', reason)
    .executeTakeFirst();
  if (existing) return false;

  await exec.insertInto('currency_ledger').values({ user_id: userId, delta, reason }).execute();
  await exec
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) + ${delta}` })
    .where('id', '=', userId)
    .execute();
  return true;
}

/** Passe les duels `PENDING` dont l'échéance est atteinte à `EXPIRED`. */
export async function expireDueDuels(exec: Executor, now: Date = challengeNow()): Promise<number> {
  const updated = await exec
    .updateTable('geo_duels')
    .set({ status: 'EXPIRED' })
    .where('status', '=', 'PENDING')
    .where('expires_at', '<=', now)
    .executeTakeFirst();
  return Number(updated.numUpdatedRows);
}

async function readDailyQuestions(exec: Executor, seed: string): Promise<GeoChallengeQuestion[]> {
  const pool = await loadChallengeCommunes(exec);
  return createQuestionSet(seed, pool);
}

/** `GET /challenges/daily` : questions publiques du jour et résultat éventuel. */
export async function getDailyChallenge(
  exec: Executor,
  userId: string,
  now: Date = challengeNow(),
): Promise<GeoDailyView> {
  const day = parisDayKey(now);
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) {
    return { enabled: false, day, questions: [], played: false, result: null };
  }

  await expireDueDuels(exec, now);
  const questions = await readDailyQuestions(exec, day);
  const publicQuestions = questions.map(toGeoQuestionPublic);

  const attempt = await exec
    .selectFrom('geo_challenge_attempts')
    .select(['score', 'reward_ecus'])
    .where('user_id', '=', userId)
    .where('challenge_date', '=', day)
    .executeTakeFirst();

  if (!attempt) {
    return {
      enabled: true,
      day,
      questions: publicQuestions,
      played: false,
      result: null,
    };
  }

  const correctAnswers: Record<string, string> = {};
  for (const question of questions) correctAnswers[question.id] = question.correctOptionId;

  return {
    enabled: true,
    day,
    questions: publicQuestions,
    played: true,
    result: {
      score: attempt.score,
      correctCount: attempt.score,
      rewardEcus: attempt.reward_ecus,
      correctAnswers,
    },
  };
}

/**
 * `POST /challenges/daily` : le joueur est verrouillé (`FOR UPDATE`), la clé
 * primaire `(user_id, challenge_date)` garantit un seul essai, et le crédit
 * suit l'insertion réelle de la tentative.
 */
export async function submitDailyChallenge(
  exec: Executor,
  userId: string,
  answers: readonly GeoQuestionAnswer[],
  now: Date = challengeNow(),
): Promise<GeoDailyResultView> {
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) throw challengesDisabled();

  const day = parisDayKey(now);
  await expireDueDuels(exec, now);
  const questions = await readDailyQuestions(exec, day);
  const validation = validateAnswers(questions, answers);
  if (!validation) throw invalidAnswer();

  const locked = await exec
    .selectFrom('user')
    .select('id')
    .where('id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
  if (!locked) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  }

  const rewardEcus = dailyReward(validation.correctCount, {
    partialEcus: config.rewardPartialEcus,
    fullEcus: config.rewardFullEcus,
  });

  const inserted = await exec
    .insertInto('geo_challenge_attempts')
    .values({
      user_id: userId,
      challenge_date: day,
      score: validation.correctCount,
      reward_ecus: rewardEcus,
      completed_at: now,
    })
    .onConflict((oc) => oc.columns(['user_id', 'challenge_date']).doNothing())
    .returning('score')
    .executeTakeFirst();

  if (!inserted) {
    throw new HttpError(409, 'CHALLENGE_ALREADY_PLAYED', 'Le défi du jour a déjà été joué.');
  }

  if (rewardEcus > 0) {
    await creditEcusIdempotent(exec, userId, rewardEcus, `GEO_CHALLENGE:${day}`);
  }

  // Le défi quotidien ne crédite plus de fragment de patrimoine : les seules
  // sources sont les quêtes complètes et la 1re place du Palmarès Thème.

  return {
    score: validation.correctCount,
    correctCount: validation.correctCount,
    rewardEcus,
    correctAnswers: validation.correctAnswers,
  };
}

/** `GET /challenges/duels` : les duels du joueur, expirations balayées au passage. */
export async function listDuels(
  exec: Executor,
  userId: string,
  now: Date = challengeNow(),
): Promise<GeoDuelListView> {
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) return { enabled: false, duels: [] };

  await expireDueDuels(exec, now);
  const rows = await exec
    .selectFrom('geo_duels')
    .selectAll()
    .where((eb) => eb.or([eb('challenger_id', '=', userId), eb('opponent_id', '=', userId)]))
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(100)
    .execute();

  return { enabled: true, duels: await toDuelViews(exec, rows) };
}

/** `GET /challenges/duels/:id` : questions réservées à l'adversaire d'un duel `PENDING`. */
export async function getDuel(
  exec: Executor,
  duelIdInput: string,
  viewerId: string,
  now: Date = challengeNow(),
): Promise<GeoDuelDetailView> {
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) throw challengesDisabled();

  const duelId = parseDuelId(duelIdInput);
  await expireDueDuels(exec, now);
  const row = await exec
    .selectFrom('geo_duels')
    .selectAll()
    .where('id', '=', duelId)
    .executeTakeFirst();
  if (!row) throw duelNotFound();

  if (viewerId !== row.challenger_id && viewerId !== row.opponent_id) {
    throw new HttpError(403, 'DUEL_NOT_PARTICIPANT', 'Ce duel ne vous concerne pas.');
  }

  let questions: GeoQuestionPublic[] = [];
  let review: GeoDuelReview | null = null;
  if (viewerId === row.opponent_id && row.status === 'PENDING') {
    // L'adversaire n'a pas encore répondu : questions sans correction.
    const full = await readDailyQuestions(exec, row.seed);
    questions = full.map(toGeoQuestionPublic);
  } else {
    // Le créateur a déjà répondu ; l'adversaire ne reçoit la correction
    // qu'une fois le duel terminé, refusé ou expiré.
    const full = await readDailyQuestions(exec, row.seed);
    review = toDuelReview(full, row.challenger_answers, row.opponent_answers);
  }

  return { duel: await toDuelView(exec, row), questions, review };
}

/**
 * `GET /challenges/duel-preview` : questions du prochain duel et jeton signé.
 * Le créateur répond à ces trois questions avant de poster le duel ; le jeton
 * lie le seed au couple créateur/adversaire et expire après quinze minutes.
 */
export async function previewDuel(
  exec: Executor,
  challengerId: string,
  opponentId: string,
  now: Date = challengeNow(),
): Promise<GeoDuelPreviewView> {
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) throw challengesDisabled();

  await assertDuelAllowed(exec, challengerId, opponentId);
  await expireDueDuels(exec, now);
  await assertDuelDailyLimit(exec, challengerId, config.duelDailyLimit, now);

  const seed = randomUUID();
  const questions = await readDailyQuestions(exec, seed);
  return {
    questions: questions.map(toGeoQuestionPublic),
    token: signDuelPreviewToken(
      challengerId,
      opponentId,
      seed,
      now.getTime() + DUEL_PREVIEW_TTL_MS,
    ),
  };
}

/** `POST /challenges/duels` : crée un duel contre un ami accepté et non bloqué. */
export async function createDuel(
  exec: Executor,
  challengerId: string,
  opponentId: string,
  answers: readonly GeoQuestionAnswer[],
  previewToken?: string,
  now: Date = challengeNow(),
): Promise<GeoDuelCreateResult> {
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) throw challengesDisabled();

  await assertDuelAllowed(exec, challengerId, opponentId);
  await expireDueDuels(exec, now);
  await assertDuelDailyLimit(exec, challengerId, config.duelDailyLimit, now);

  let seed: string;
  if (previewToken !== undefined && previewToken.length > 0) {
    const verified = verifyDuelPreviewToken(previewToken, challengerId, opponentId, now);
    if (!verified) throw duelPreviewInvalid();
    seed = verified.seed;
  } else {
    seed = randomUUID();
  }
  const questions = await readDailyQuestions(exec, seed);
  const validation = validateAnswers(questions, answers);
  if (!validation) throw invalidAnswer();

  const expiresAt = new Date(now.getTime() + config.duelTtlHours * 3_600_000);
  const storedAnswers = normalizeAnswers(questions, answers);
  const inserted = await exec
    .insertInto('geo_duels')
    .values({
      challenger_id: challengerId,
      opponent_id: opponentId,
      seed,
      status: 'PENDING',
      challenger_score: validation.correctCount,
      opponent_score: null,
      created_at: now,
      expires_at: expiresAt,
      responded_at: null,
      completed_at: null,
      challenger_answers: storedAnswers,
      opponent_answers: null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

  const pseudos = await loadPseudos(exec, [challengerId]);
  await emitNotification(exec, {
    userId: opponentId,
    kind: 'DUEL_RECEIVED',
    ref: inserted.id,
    payload: {
      duelId: inserted.id,
      pseudo: pseudos.get(challengerId) ?? null,
      playerId: challengerId,
    },
  });

  return {
    duel: await toDuelView(exec, inserted),
    review: toDuelReview(questions, storedAnswers, null),
  };
}

/** Crédite le vainqueur réel du duel (adversaire si `WIN`, créateur si `LOSS`). */
async function creditDuelWinner(
  exec: Executor,
  duelId: string,
  challengerId: string,
  opponentId: string,
  outcome: 'WIN' | 'LOSS' | 'DRAW',
  amount: number,
): Promise<void> {
  const winnerId = outcome === 'WIN' ? opponentId : outcome === 'LOSS' ? challengerId : null;
  if (winnerId === null) return;
  await creditEcusIdempotent(exec, winnerId, amount, `GEO_DUEL_WIN:${duelId}`);
}

/** `POST /challenges/duels/:id/play` : seul l'adversaire joue un duel `PENDING`. */
export async function playDuel(
  exec: Executor,
  duelIdInput: string,
  opponentId: string,
  answers: readonly GeoQuestionAnswer[],
  now: Date = challengeNow(),
): Promise<GeoDuelPlayResult> {
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) throw challengesDisabled();

  const duelId = parseDuelId(duelIdInput);
  await expireDueDuels(exec, now);
  const row = await exec
    .selectFrom('geo_duels')
    .selectAll()
    .where('id', '=', duelId)
    .forUpdate()
    .executeTakeFirst();
  if (!row) throw duelNotFound();

  if (opponentId !== row.opponent_id) {
    throw new HttpError(403, 'DUEL_NOT_OPPONENT', 'Seul l’adversaire peut jouer ce duel.');
  }

  if (row.status === 'COMPLETED') {
    throw new HttpError(409, 'DUEL_ALREADY_PLAYED', 'Ce duel a déjà été joué.');
  }
  if (row.status !== 'PENDING' || row.expires_at.getTime() <= now.getTime()) {
    throw new HttpError(409, 'DUEL_EXPIRED', 'Ce duel est expiré ou n’est plus ouvert.');
  }

  const questions = await readDailyQuestions(exec, row.seed);
  const validation = validateAnswers(questions, answers);
  if (!validation) throw invalidAnswer();

  const opponentScore = validation.correctCount;
  const outcome =
    opponentScore > row.challenger_score
      ? 'WIN'
      : opponentScore < row.challenger_score
        ? 'LOSS'
        : 'DRAW';
  const rewardEcus = outcome === 'WIN' ? config.duelWinEcus : 0;

  const storedOpponentAnswers = normalizeAnswers(questions, answers);
  const updated = await exec
    .updateTable('geo_duels')
    .set({
      status: 'COMPLETED',
      opponent_score: opponentScore,
      opponent_answers: storedOpponentAnswers,
      responded_at: now,
      completed_at: now,
    })
    .where('id', '=', duelId)
    .where('status', '=', 'PENDING')
    .returningAll()
    .executeTakeFirst();
  if (!updated) {
    throw new HttpError(409, 'DUEL_ALREADY_PLAYED', 'Ce duel a déjà été joué.');
  }

  await creditDuelWinner(exec, duelId, row.challenger_id, opponentId, outcome, config.duelWinEcus);

  return {
    duel: await toDuelView(exec, updated),
    outcome,
    rewardEcus,
    review: toDuelReview(questions, updated.challenger_answers, storedOpponentAnswers),
  };
}

/** `POST /challenges/duels/:id/decline` : l'adversaire refuse un duel `PENDING`. */
export async function declineDuel(
  exec: Executor,
  duelIdInput: string,
  opponentId: string,
  now: Date = challengeNow(),
): Promise<{ duel: GeoDuelView }> {
  const config = await readGeoChallengesConfig(exec);
  if (!config.enabled) throw challengesDisabled();

  const duelId = parseDuelId(duelIdInput);
  await expireDueDuels(exec, now);
  const row = await exec
    .selectFrom('geo_duels')
    .selectAll()
    .where('id', '=', duelId)
    .forUpdate()
    .executeTakeFirst();
  if (!row) throw duelNotFound();

  if (opponentId !== row.opponent_id) {
    throw new HttpError(403, 'DUEL_NOT_OPPONENT', 'Seul l’adversaire peut refuser ce duel.');
  }
  if (row.status === 'COMPLETED') {
    throw new HttpError(409, 'DUEL_ALREADY_PLAYED', 'Ce duel a déjà été joué.');
  }
  if (row.status !== 'PENDING' || row.expires_at.getTime() <= now.getTime()) {
    throw new HttpError(409, 'DUEL_EXPIRED', 'Ce duel est expiré ou n’est plus ouvert.');
  }

  const updated = await exec
    .updateTable('geo_duels')
    .set({ status: 'DECLINED', responded_at: now })
    .where('id', '=', duelId)
    .where('status', '=', 'PENDING')
    .returningAll()
    .executeTakeFirst();
  if (!updated) {
    throw new HttpError(409, 'DUEL_EXPIRED', 'Ce duel est expiré ou n’est plus ouvert.');
  }

  return { duel: await toDuelView(exec, updated) };
}

/** Défi quotidien du joueur pour la route. */
export async function getDailyChallengeForUser(
  userId: string,
  now: Date = challengeNow(),
): Promise<GeoDailyView> {
  return getDailyChallenge(db, userId, now);
}

/** Soumission du défi quotidien pour la route, dans sa transaction. */
export async function submitDailyChallengeForUser(
  userId: string,
  answers: readonly GeoQuestionAnswer[],
  now: Date = challengeNow(),
): Promise<GeoDailyResultView> {
  return db.transaction().execute((trx) => submitDailyChallenge(trx, userId, answers, now));
}

/** Liste des duels du joueur pour la route. */
export async function listDuelsForUser(
  userId: string,
  now: Date = challengeNow(),
): Promise<GeoDuelListView> {
  return listDuels(db, userId, now);
}

/** Détail d'un duel pour la route. */
export async function getDuelForUser(
  duelId: string,
  viewerId: string,
  now: Date = challengeNow(),
): Promise<GeoDuelDetailView> {
  return getDuel(db, duelId, viewerId, now);
}

/** Aperçu d'un duel pour la route. */
export async function previewDuelForUser(
  challengerId: string,
  opponentId: string,
  now: Date = challengeNow(),
): Promise<GeoDuelPreviewView> {
  return previewDuel(db, challengerId, opponentId, now);
}

/** Création d'un duel pour la route, dans sa transaction. */
export async function createDuelForUser(
  challengerId: string,
  opponentId: string,
  answers: readonly GeoQuestionAnswer[],
  previewToken?: string,
  now: Date = challengeNow(),
): Promise<GeoDuelCreateResult> {
  return db
    .transaction()
    .execute((trx) => createDuel(trx, challengerId, opponentId, answers, previewToken, now));
}

/** Jeu d'un duel pour la route, dans sa transaction. */
export async function playDuelForUser(
  duelId: string,
  opponentId: string,
  answers: readonly GeoQuestionAnswer[],
  now: Date = challengeNow(),
): Promise<GeoDuelPlayResult> {
  return db.transaction().execute((trx) => playDuel(trx, duelId, opponentId, answers, now));
}

/** Refus d'un duel pour la route, dans sa transaction. */
export async function declineDuelForUser(
  duelId: string,
  opponentId: string,
  now: Date = challengeNow(),
): Promise<{ duel: GeoDuelView }> {
  return db.transaction().execute((trx) => declineDuel(trx, duelId, opponentId, now));
}
