import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import {
  addWishlistItem,
  findWishMatches,
  getWishlist,
  removeWishlistItem,
} from '../services/wishlist';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
  t.Null(),
]);

const categorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
]);

const entrySchema = t.Object(
  {
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    rarity: raritySchema,
    createdAt: t.String(),
  },
  { additionalProperties: false },
);

const matchSchema = t.Object(
  {
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    friendId: t.String(),
    pseudo: t.String(),
    copies: t.Integer(),
  },
  { additionalProperties: false },
);

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

function parseCursor(cursor: string | undefined): number {
  if (cursor === undefined || cursor === '') return 0;
  if (!/^\d+$/.test(cursor)) {
    throw new HttpError(422, 'WISHLIST_CURSOR_INVALID', 'Curseur de pagination invalide.');
  }
  const value = Number(cursor);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new HttpError(422, 'WISHLIST_CURSOR_INVALID', 'Curseur de pagination invalide.');
  }
  return value;
}

/** Mes Souhaits : CRUD borné à 20 entrées, matching troc et alertes marché. */
export const wishlistRoutes = new Elysia({ name: 'routes.wishlist', prefix: '/wishlist' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await getWishlist(db, user.id);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: t.Object(
          {
            items: t.Array(entrySchema),
            limit: t.Integer(),
          },
          { additionalProperties: false },
        ),
        401: errorSchema,
        503: errorSchema,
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
        return await db
          .transaction()
          .execute((trx) => addWishlistItem(trx, user.id, body.category, body.refCode));
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: t.Object({
        category: t.String({ minLength: 1, maxLength: 32 }),
        refCode: t.String({ minLength: 1, maxLength: 64 }),
      }),
      response: {
        200: t.Object({ added: t.Boolean(), item: entrySchema }, { additionalProperties: false }),
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  )
  .delete(
    '/:category/:refCode',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await removeWishlistItem(db, user.id, params.category, params.refCode);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      params: t.Object({
        category: t.String({ minLength: 1, maxLength: 32 }),
        refCode: t.String({ minLength: 1, maxLength: 64 }),
      }),
      response: {
        200: t.Object({ removed: t.Boolean() }, { additionalProperties: false }),
        401: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/matches',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const limit = query.limit ?? 20;
        const offset = parseCursor(query.cursor);
        const all = await findWishMatches(db, user.id);
        const items = all.slice(offset, offset + limit);
        const nextCursor =
          offset + items.length < all.length ? String(offset + items.length) : null;
        return { items, nextCursor };
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      query: t.Object({
        limit: t.Optional(t.Integer({ minimum: 1, maximum: 50 })),
        cursor: t.Optional(t.String({ maxLength: 32 })),
      }),
      response: {
        200: t.Object(
          {
            items: t.Array(matchSchema),
            nextCursor: t.Union([t.String(), t.Null()]),
          },
          { additionalProperties: false },
        ),
        401: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  );
