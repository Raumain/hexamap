import { Elysia, status, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { deleteEntry, listPassport, upsertEntry } from '../services/passport';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const passportEntrySchema = t.Object(
  {
    codeInsee: t.String(),
    nom: t.String(),
    codeDepartement: t.String(),
    departementNom: t.String(),
    codeRegion: t.String(),
    regionNom: t.String(),
    visitedOn: t.String(),
    note: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const statsSchema = t.Object(
  {
    communes: t.Integer(),
    departements: t.Integer(),
    regions: t.Integer(),
  },
  { additionalProperties: false },
);

const passportResponseSchema = t.Object(
  {
    entries: t.Array(passportEntrySchema),
    stats: statsSchema,
    maxEntries: t.Integer(),
  },
  { additionalProperties: false },
);

const entryResultSchema = t.Object(
  { entry: passportEntrySchema, stats: statsSchema },
  { additionalProperties: false },
);

const deleteResultSchema = t.Object(
  { deleted: t.Boolean(), stats: statsSchema },
  { additionalProperties: false },
);

const upsertBodySchema = t.Object(
  {
    codeInsee: t.String(),
    visitedOn: t.String(),
    note: t.Optional(t.Union([t.String(), t.Null()])),
  },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const upsertBodyKeys = new Set(['codeInsee', 'visitedOn', 'note']);

function hasUnknownBodyKey(body: unknown, allowed: Set<string>): boolean {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return false;
  return Object.keys(body).some((key) => !allowed.has(key));
}

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Passeport du cartographe — salle privée, réservée aux comptes enregistrés. */
export const passportRoutes = new Elysia({ name: 'routes.passport', prefix: '/passport' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await listPassport(db, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: passportResponseSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  )
  .post(
    '/entries',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await upsertEntry(db, user.id, body);
      } catch (error) {
        const { status, body: errorBody } = failure(error);
        set.status = status;
        return errorBody;
      }
    },
    {
      body: upsertBodySchema,
      transform({ body }) {
        // Elysia normalise (filtre) les propriétés inconnues avant la validation :
        // on refuse explicitement un corps qui porte une clé hors schéma.
        if (hasUnknownBodyKey(body, upsertBodyKeys)) {
          throw status(422, { code: 'VALIDATION', message: 'Corps invalide.' });
        }
      },
      response: {
        200: entryResultSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
      },
    },
  )
  .delete(
    '/entries/:codeInsee',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await deleteEntry(db, user.id, params.codeInsee);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      params: t.Object({ codeInsee: t.String({ minLength: 1 }) }),
      response: {
        200: deleteResultSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  );
