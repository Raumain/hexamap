import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { claimReferral, getReferralMilestones, readReferralSummary } from '../services/referral';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const summarySchema = t.Object(
  {
    code: t.String(),
    invited: t.Integer(),
    qualified: t.Integer(),
    rewarded: t.Integer(),
    rewardedThisMonth: t.Integer(),
    remainingThisMonth: t.Integer(),
    rewardEcus: t.Integer(),
    bonusCharges: t.Integer(),
    minTickets: t.Integer(),
    payoutsEnabled: t.Boolean(),
  },
  { additionalProperties: false },
);

const claimSchema = t.Object(
  { claimed: t.Boolean(), referrerPseudo: t.Union([t.String(), t.Null()]) },
  { additionalProperties: false },
);

const milestoneDefinitionSchema = t.Object(
  {
    key: t.String(),
    label: t.String(),
    description: t.String(),
    rewardKind: t.Union([t.Literal('ECUS'), t.Literal('CHARGES')]),
    rewardAmount: t.Integer(),
  },
  { additionalProperties: false },
);

const milestoneStateSchema = t.Object(
  {
    key: t.String(),
    reached: t.Boolean(),
    awardedAt: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const milestoneFollowerSchema = t.Object(
  {
    referredId: t.String(),
    pseudo: t.String(),
    milestones: t.Array(milestoneStateSchema),
  },
  { additionalProperties: false },
);

const milestonesSchema = t.Object(
  {
    enabled: t.Boolean(),
    milestones: t.Array(milestoneDefinitionSchema),
    followers: t.Array(milestoneFollowerSchema),
  },
  { additionalProperties: false },
);

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/**
 * Le parrainage — le lien unique du joueur et sa réclamation.
 *
 * `GET /referral` crée le code **paresseusement** à la première lecture : un
 * joueur qui ne partage pas ne consomme pas de ligne. `POST /referral/claim` est
 * une réclamation explicite, appelée après l'inscription réussie ; le premier
 * code réclamé gagne, et un compte plus vieux que la fenêtre est refusé.
 */
export const referralRoutes = new Elysia({ name: 'routes.referral', prefix: '/referral' })
  .use(authPlugin)
  .get(
    '/milestones',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getReferralMilestones(db, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: milestonesSchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await db
          .transaction()
          .execute((trx) => readReferralSummary(trx, user.id, new Date()));
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: summarySchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/claim',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await db
          .transaction()
          .execute((trx) => claimReferral(trx, user.id, body.code, new Date()));
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: t.Object({ code: t.String({ minLength: 1, maxLength: 32 }) }),
      response: {
        200: claimSchema,
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  );
