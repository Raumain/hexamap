import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { claimCompletionRewards, getCompletionRewards } from '../services/completion-rewards';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const kindSchema = t.Union([t.Literal('DEPARTEMENT'), t.Literal('REGION')]);

const tierSchema = t.Union([
  t.Literal(10),
  t.Literal(25),
  t.Literal(50),
  t.Literal(75),
  t.Literal(100),
]);

const eligibleSchema = t.Object(
  {
    kind: kindSchema,
    code: t.String(),
    nom: t.String(),
    tier: tierSchema,
    rewardEcus: t.Integer(),
  },
  { additionalProperties: false },
);

const claimedSchema = t.Object(
  {
    kind: kindSchema,
    code: t.String(),
    nom: t.String(),
    tier: tierSchema,
    rewardEcus: t.Integer(),
    claimedAt: t.String(),
  },
  { additionalProperties: false },
);

const stateSchema = t.Object(
  {
    enabled: t.Boolean(),
    eligible: t.Array(eligibleSchema),
    claimed: t.Array(claimedSchema),
  },
  { additionalProperties: false },
);

const claimSchema = t.Object(
  {
    claimed: t.Array(eligibleSchema),
    totalEcus: t.Integer(),
  },
  { additionalProperties: false },
);

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Récompenses de complétion département/région. */
export const completionRewardRoutes = new Elysia({
  name: 'routes.completion-rewards',
  prefix: '/completion',
})
  .use(authPlugin)
  .get(
    '/rewards',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getCompletionRewards(db, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: stateSchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/rewards/claim',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db
          .transaction()
          .execute((trx) => claimCompletionRewards(trx, user.id, new Date()));
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: claimSchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  );
