import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { claimDailyQuest, getDailyQuests } from '../services/quests';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const questSchema = t.Object(
  {
    key: t.String(),
    target: t.Integer(),
    progress: t.Integer(),
    claimed: t.Boolean(),
    rewardEcus: t.Integer(),
  },
  { additionalProperties: false },
);

const streakSchema = t.Object(
  {
    current: t.Integer(),
    best: t.Integer(),
    nextMilestoneIn: t.Integer(),
    bonusCharges: t.Integer(),
  },
  { additionalProperties: false },
);

const disabledSchema = t.Object(
  {
    enabled: t.Literal(false),
    quests: t.Array(questSchema),
    streak: t.Null(),
  },
  { additionalProperties: false },
);

const enabledSchema = t.Object(
  {
    enabled: t.Literal(true),
    day: t.String(),
    quests: t.Array(questSchema),
    streak: t.Union([streakSchema, t.Null()]),
    allBonusEcus: t.Integer(),
    allBonusClaimed: t.Boolean(),
  },
  { additionalProperties: false },
);

const dailySchema = t.Union([disabledSchema, enabledSchema]);

const claimSchema = t.Object(
  {
    key: t.String(),
    day: t.String(),
    claimed: t.Literal(true),
    rewardEcus: t.Integer(),
    allBonusGranted: t.Boolean(),
    allBonusEcus: t.Integer(),
    streakBonusGranted: t.Boolean(),
    streakBonusCharges: t.Integer(),
  },
  { additionalProperties: false },
);

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Les quêtes quotidiennes et la série : lecture du jour et réclamation. */
export const questRoutes = new Elysia({ name: 'routes.quests', prefix: '/quests' })
  .use(authPlugin)
  .get(
    '/daily',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getDailyQuests(db, user.id, new Date());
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
    '/daily/:key/claim',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db
          .transaction()
          .execute((trx) => claimDailyQuest(trx, user.id, params.key, new Date()));
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      params: t.Object({ key: t.String() }),
      response: {
        200: claimSchema,
        401: errorSchema,
        405: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  );
