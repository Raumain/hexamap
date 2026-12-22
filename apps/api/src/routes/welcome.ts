import { Elysia, t } from 'elysia';
import { db } from '../db';
import { errorSchema } from '../lib/error-schema';
import { sendHttpError } from '../lib/http-error';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import { claimWelcomeGift, getWelcomeState } from '../services/welcome';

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
    '/claim',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db.transaction().execute((trx) => claimWelcomeGift(trx, user.id, new Date()));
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
