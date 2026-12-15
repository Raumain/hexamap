import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import {
  createDuel,
  declineDuel,
  getDailyChallenge,
  getDuel,
  listDuels,
  playDuel,
  previewDuel,
  submitDailyChallenge,
} from '../services/geo-challenges';

const kindSchema = t.Union([
  t.Literal('DEPARTEMENT'),
  t.Literal('POPULATION'),
  t.Literal('COMPARE'),
]);

const statusSchema = t.Union([
  t.Literal('PENDING'),
  t.Literal('COMPLETED'),
  t.Literal('DECLINED'),
  t.Literal('EXPIRED'),
]);

const outcomeSchema = t.Union([t.Literal('WIN'), t.Literal('LOSS'), t.Literal('DRAW')]);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const optionSchema = t.Object(
  { id: t.String(), label: t.String() },
  { additionalProperties: false },
);

const questionSchema = t.Object(
  {
    id: t.String(),
    kind: kindSchema,
    prompt: t.String(),
    options: t.Array(optionSchema),
  },
  { additionalProperties: false },
);

const answerSchema = t.Object(
  { questionId: t.String({ minLength: 1 }), optionId: t.String({ minLength: 1 }) },
  { additionalProperties: false },
);

const answersBodySchema = t.Object(
  { answers: t.Array(answerSchema) },
  { additionalProperties: false },
);

const dailyResultSchema = t.Object(
  {
    score: t.Integer(),
    correctCount: t.Integer(),
    rewardEcus: t.Integer(),
    correctAnswers: t.Record(t.String(), t.String()),
  },
  { additionalProperties: false },
);

const dailySchema = t.Object(
  {
    enabled: t.Boolean(),
    day: t.String(),
    questions: t.Array(questionSchema),
    played: t.Boolean(),
    result: t.Union([dailyResultSchema, t.Null()]),
  },
  { additionalProperties: false },
);

const duelSchema = t.Object(
  {
    id: t.String(),
    challengerId: t.String(),
    opponentId: t.String(),
    challengerPseudo: t.Union([t.String(), t.Null()]),
    opponentPseudo: t.Union([t.String(), t.Null()]),
    status: statusSchema,
    challengerScore: t.Integer(),
    opponentScore: t.Union([t.Integer(), t.Null()]),
    createdAt: t.String(),
    expiresAt: t.String(),
    respondedAt: t.Union([t.String(), t.Null()]),
    completedAt: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const duelListSchema = t.Object(
  {
    enabled: t.Boolean(),
    duels: t.Array(duelSchema),
  },
  { additionalProperties: false },
);

const duelReviewSchema = t.Object(
  {
    questions: t.Array(questionSchema),
    correctAnswers: t.Record(t.String(), t.String()),
    challengerAnswers: t.Array(answerSchema),
    opponentAnswers: t.Union([t.Array(answerSchema), t.Null()]),
  },
  { additionalProperties: false },
);

const duelDetailSchema = t.Object(
  {
    duel: duelSchema,
    questions: t.Array(questionSchema),
    review: t.Union([duelReviewSchema, t.Null()]),
  },
  { additionalProperties: false },
);

const duelOnlySchema = t.Object({ duel: duelSchema }, { additionalProperties: false });

const duelCreatedSchema = t.Object(
  {
    duel: duelSchema,
    review: duelReviewSchema,
  },
  { additionalProperties: false },
);

const duelPreviewSchema = t.Object(
  {
    questions: t.Array(questionSchema),
    token: t.String(),
  },
  { additionalProperties: false },
);

const duelPlaySchema = t.Object(
  {
    duel: duelSchema,
    outcome: outcomeSchema,
    rewardEcus: t.Integer(),
    review: duelReviewSchema,
  },
  { additionalProperties: false },
);

const createDuelBodySchema = t.Object(
  {
    opponentId: t.String({ minLength: 1 }),
    answers: t.Array(answerSchema),
    // Jeton signé remis par `GET /duel-preview` : il porte le seed tiré par le
    // serveur et le jeu exact montré au créateur. Absent, le serveur tire un
    // seed neuf (les specs historiques postent sans aperçu).
    previewToken: t.Optional(t.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);

const duelPreviewQuerySchema = t.Object({ opponentId: t.String({ minLength: 1 }) });
const duelParamsSchema = t.Object({ id: t.String() });

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Défis du Cadastre : défi quotidien et duels asynchrones. */
export const challengeRoutes = new Elysia({ name: 'routes.challenges', prefix: '/challenges' })
  .use(authPlugin)
  .get(
    '/daily',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getDailyChallenge(db, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: dailySchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/daily',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db
          .transaction()
          .execute((trx) => submitDailyChallenge(trx, user.id, body.answers));
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: answersBodySchema,
      response: {
        200: dailyResultSchema,
        401: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/duels',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await listDuels(db, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: duelListSchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/duel-preview',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await previewDuel(db, user.id, query.opponentId);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      query: duelPreviewQuerySchema,
      response: {
        200: duelPreviewSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/duels/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getDuel(db, params.id, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      params: duelParamsSchema,
      response: {
        200: duelDetailSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/duels',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const result = await db
          .transaction()
          .execute((trx) =>
            createDuel(trx, user.id, body.opponentId, body.answers, body.previewToken),
          );
        set.status = 201;
        return result;
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: createDuelBodySchema,
      response: {
        201: duelCreatedSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/duels/:id/play',
    async ({ user, params, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db
          .transaction()
          .execute((trx) => playDuel(trx, params.id, user.id, body.answers));
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      params: duelParamsSchema,
      body: answersBodySchema,
      response: {
        200: duelPlaySchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/duels/:id/decline',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db.transaction().execute((trx) => declineDuel(trx, params.id, user.id));
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      params: duelParamsSchema,
      response: {
        200: duelOnlySchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  );
