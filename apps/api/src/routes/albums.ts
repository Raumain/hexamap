import { Elysia, status, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import {
  addEntry,
  createAlbum,
  deleteAlbum,
  getAlbum,
  listAlbums,
  removeEntry,
  renameAlbum,
} from '../services/albums';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const albumCategorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
  t.Literal('MONUMENT'),
]);

const albumSummarySchema = t.Object(
  {
    id: t.String(),
    name: t.String(),
    entryCount: t.Integer(),
    updatedAt: t.String(),
  },
  { additionalProperties: false },
);

const albumEntrySchema = t.Object(
  {
    category: albumCategorySchema,
    refCode: t.String(),
    nom: t.String(),
    owned: t.Boolean(),
  },
  { additionalProperties: false },
);

const albumDetailSchema = t.Object(
  {
    id: t.String(),
    name: t.String(),
    entries: t.Array(albumEntrySchema),
  },
  { additionalProperties: false },
);

const listResponseSchema = t.Object(
  {
    albums: t.Array(albumSummarySchema),
    maxAlbums: t.Integer(),
  },
  { additionalProperties: false },
);

const albumMutationSchema = t.Object({ album: albumDetailSchema }, { additionalProperties: false });

const albumDetailResponseSchema = t.Object(
  {
    album: albumDetailSchema,
    maxEntries: t.Integer(),
  },
  { additionalProperties: false },
);

const deleteResponseSchema = t.Object({ deleted: t.Boolean() }, { additionalProperties: false });

const nameBodySchema = t.Object({ name: t.String() }, { additionalProperties: false });

const entryBodySchema = t.Object(
  { category: albumCategorySchema, refCode: t.String({ minLength: 1 }) },
  { additionalProperties: false },
);

const idParamsSchema = t.Object({ id: t.String({ minLength: 1 }) });

const entryParamsSchema = t.Object({
  id: t.String({ minLength: 1 }),
  category: albumCategorySchema,
  refCode: t.String({ minLength: 1 }),
});

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const nameBodyKeys = new Set(['name']);
const entryBodyKeys = new Set(['category', 'refCode']);

function hasUnknownBodyKey(body: unknown, allowed: Set<string>): boolean {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return true;
  return Object.keys(body).some((key) => !allowed.has(key));
}

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Albums personnalisés — salle privée, réservée aux comptes enregistrés. */
export const albumRoutes = new Elysia({ name: 'routes.albums', prefix: '/albums' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await listAlbums(db, user.id);
      } catch (error) {
        const { status: code, body } = failure(error);
        set.status = code;
        return body;
      }
    },
    {
      response: {
        200: listResponseSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  )
  .post(
    '/',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const result = await createAlbum(db, user.id, body.name);
        set.status = 201;
        return result;
      } catch (error) {
        const { status: code, body: errorBody } = failure(error);
        set.status = code;
        return errorBody;
      }
    },
    {
      body: nameBodySchema,
      transform({ body }) {
        if (hasUnknownBodyKey(body, nameBodyKeys)) {
          throw status(422, { code: 'VALIDATION', message: 'Corps invalide.' });
        }
      },
      response: {
        201: albumMutationSchema,
        401: errorSchema,
        403: errorSchema,
        409: errorSchema,
        422: errorSchema,
      },
    },
  )
  .get(
    '/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getAlbum(db, user.id, params.id);
      } catch (error) {
        const { status: code, body } = failure(error);
        set.status = code;
        return body;
      }
    },
    {
      params: idParamsSchema,
      response: {
        200: albumDetailResponseSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
      },
    },
  )
  .patch(
    '/:id',
    async ({ user, params, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await renameAlbum(db, user.id, params.id, body.name);
      } catch (error) {
        const { status: code, body: errorBody } = failure(error);
        set.status = code;
        return errorBody;
      }
    },
    {
      params: idParamsSchema,
      body: nameBodySchema,
      transform({ body }) {
        if (hasUnknownBodyKey(body, nameBodyKeys)) {
          throw status(422, { code: 'VALIDATION', message: 'Corps invalide.' });
        }
      },
      response: {
        200: albumMutationSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
      },
    },
  )
  .delete(
    '/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await deleteAlbum(db, user.id, params.id);
      } catch (error) {
        const { status: code, body } = failure(error);
        set.status = code;
        return body;
      }
    },
    {
      params: idParamsSchema,
      response: {
        200: deleteResponseSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
      },
    },
  )
  .post(
    '/:id/entries',
    async ({ user, params, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await addEntry(db, user.id, params.id, body.category, body.refCode);
      } catch (error) {
        const { status: code, body: errorBody } = failure(error);
        set.status = code;
        return errorBody;
      }
    },
    {
      params: idParamsSchema,
      body: entryBodySchema,
      transform({ body }) {
        if (hasUnknownBodyKey(body, entryBodyKeys)) {
          throw status(422, { code: 'VALIDATION', message: 'Corps invalide.' });
        }
      },
      response: {
        200: albumMutationSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
      },
    },
  )
  .delete(
    '/:id/entries/:category/:refCode',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await removeEntry(db, user.id, params.id, params.category, params.refCode);
      } catch (error) {
        const { status: code, body } = failure(error);
        set.status = code;
        return body;
      }
    },
    {
      params: entryParamsSchema,
      response: {
        200: albumMutationSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        422: errorSchema,
      },
    },
  );
