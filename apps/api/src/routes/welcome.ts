import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { claimWelcomeGift, getWelcomeState } from '../services/welcome';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const stateSchema = t.Object(
  {
    enabled: t.Boolean(),
    eligible: t.Boolean(),
    ecus: t.Integer(),
    bonusCharges: t.Integer(),
  },
  { additionalProperties: false },
);

const claimSchema = t.Object(
  {
    granted: t.Boolean(),
    ecus: t.Integer(),
    bonusCharges: t.Integer(),
  },
  { additionalProperties: false },
);

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Le carnet de bienvenue : état et réclamation explicite, idempotente. */
export const welcomeRoutes = new Elysia({ name: 'routes.welcome', prefix: '/welcome' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getWelcomeState(db, user.id);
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
    '/claim',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db.transaction().execute((trx) => claimWelcomeGift(trx, user.id, new Date()));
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
