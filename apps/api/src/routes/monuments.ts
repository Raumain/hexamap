import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { drawMonument, getMonumentsState } from '../services/monuments';

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const monumentSchema = t.Object(
  {
    code: t.String(),
    nom: t.String(),
    codeDepartement: t.String(),
    codeRegion: t.String(),
    departementNom: t.Union([t.String(), t.Null()]),
    regionNom: t.Union([t.String(), t.Null()]),
    description: t.String(),
    rarete: raritySchema,
    scoreBase: t.Integer(),
    edition: t.Union([t.String(), t.Null()]),
    imageUrl: t.Union([t.String(), t.Null()]),
    imageCredit: t.Union([t.String(), t.Null()]),
    availableFrom: t.Union([t.String(), t.Null()]),
    availableTo: t.Union([t.String(), t.Null()]),
    owned: t.Boolean(),
  },
  { additionalProperties: false },
);

const stateSchema = t.Object(
  {
    enabled: t.Boolean(),
    fragments: t.Integer(),
    drawCost: t.Integer(),
    monuments: t.Array(monumentSchema),
  },
  { additionalProperties: false },
);

const drawResultSchema = t.Object(
  {
    monument: monumentSchema,
    cardId: t.String(),
    fragments: t.Integer(),
  },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Monuments du Patrimoine : catalogue et ouverture de carnet. */
export const monumentRoutes = new Elysia({ name: 'routes.monuments', prefix: '/monuments' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getMonumentsState(db, user.id);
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
    '/draw',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await drawMonument(db, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: drawResultSchema,
        401: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  );
