import { Elysia, t } from 'elysia';
import { db } from '../db';
import { errorSchema } from '../lib/error-schema';
import { sendHttpError } from '../lib/http-error';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import { claimCompletionRewards, getCompletionRewards } from '../services/completion-rewards';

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
        return sendHttpError(set, error);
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
        return sendHttpError(set, error);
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
