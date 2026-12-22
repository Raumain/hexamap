import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { sendHttpError } from '../lib/http-error';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import { readUserCharges } from '../services/charges';

const chargeSnapshotSchema = t.Object(
  {
    charges: t.Integer(),
    bonusCharges: t.Integer(),
    cap: t.Integer(),
    nextChargeAt: t.Union([t.String(), t.Null()]),
    regenMs: t.Integer(),
  },
  { additionalProperties: false },
);

export const chargeRoutes = new Elysia({ name: 'routes.charges', prefix: '/charges' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const charges = await readUserCharges(user.id);
        return {
          charges: charges.charges,
          bonusCharges: charges.bonusCharges,
          cap: charges.cap,
          nextChargeAt: charges.nextChargeAt === null ? null : charges.nextChargeAt.toISOString(),
          regenMs: charges.regenMs,
        };
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      response: {
        200: chargeSnapshotSchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  );
