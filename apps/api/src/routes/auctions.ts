import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import {
  cancelAuction,
  createAuction,
  getAuction,
  getMyAuctions,
  listOpenAuctions,
  placeBid,
  settleDueAuctions,
} from '../services/auctions';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const categorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
  t.Literal('MONUMENT'),
]);

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const auctionStatusSchema = t.Union([
  t.Literal('OPEN'),
  t.Literal('SOLD'),
  t.Literal('CANCELLED'),
  t.Literal('EXPIRED'),
]);

const auctionCardSchema = t.Object(
  {
    category: categorySchema,
    refCode: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    nom: t.String(),
  },
  { additionalProperties: false },
);

const auctionSellerSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const auctionSchema = t.Object(
  {
    id: t.String(),
    card: auctionCardSchema,
    seller: auctionSellerSchema,
    startPrice: t.Integer(),
    minIncrement: t.Integer(),
    currentPrice: t.Union([t.Integer(), t.Null()]),
    currentBidderPseudo: t.Union([t.String(), t.Null()]),
    bidCount: t.Integer(),
    status: auctionStatusSchema,
    endsAt: t.String(),
    myBid: t.Union([t.Integer(), t.Null()]),
    isSeller: t.Boolean(),
    isWinning: t.Boolean(),
  },
  { additionalProperties: false },
);

const auctionBidSchema = t.Object(
  {
    id: t.String(),
    bidderPseudo: t.Union([t.String(), t.Null()]),
    amount: t.Integer(),
    createdAt: t.String(),
    isViewer: t.Boolean(),
  },
  { additionalProperties: false },
);

const listResponseSchema = t.Object(
  { enabled: t.Boolean(), auctions: t.Array(auctionSchema) },
  { additionalProperties: false },
);

const mineResponseSchema = t.Object(
  {
    enabled: t.Boolean(),
    selling: t.Array(auctionSchema),
    bidding: t.Array(auctionSchema),
    balance: t.Integer(),
  },
  { additionalProperties: false },
);

const detailResponseSchema = t.Object(
  { auction: auctionSchema, bids: t.Array(auctionBidSchema) },
  { additionalProperties: false },
);

const createResponseSchema = t.Object({ auction: auctionSchema }, { additionalProperties: false });

const bidResponseSchema = t.Object(
  { auction: auctionSchema, balance: t.Integer() },
  { additionalProperties: false },
);

const cancelResponseSchema = t.Object(
  { cancelled: t.Literal(true) },
  { additionalProperties: false },
);

const createBodySchema = t.Object(
  {
    userCardId: t.String({ format: 'uuid' }),
    startPrice: t.Integer({ minimum: 1, maximum: 1_000_000 }),
    minIncrement: t.Integer({ minimum: 1, maximum: 1_000_000 }),
    // Les bornes vivent dans `game_config` : le service rend 422 AUCTION_INVALID_DURATION.
    durationHours: t.Integer(),
  },
  { additionalProperties: false },
);

const bidBodySchema = t.Object(
  { amount: t.Integer({ minimum: 1, maximum: 1_000_000 }) },
  { additionalProperties: false },
);

const listQuerySchema = t.Object({
  category: t.Optional(categorySchema),
  rarity: t.Optional(raritySchema),
  limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
  offset: t.Optional(t.Integer({ minimum: 0 })),
});

function isInvalidBigintInput(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === '22P02' || error.code === '22003')
  );
}

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

function idFailure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (isInvalidBigintInput(error)) {
    return { status: 404, body: { code: 'AUCTION_NOT_FOUND', message: 'Enchère introuvable.' } };
  }
  return failure(error);
}

/**
 * Enchères encadrées (`.docs/02-database.md` §4.25).
 *
 * Le règlement est déclenché paresseusement en tête de chaque requête : une
 * lecture constate les enchères échues avant de répondre. `GET /mine` est
 * déclaré avant `GET /:id` pour que « mine » ne soit pas pris pour un id.
 */
export const auctionRoutes = new Elysia({ name: 'routes.auctions', prefix: '/market/auctions' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const now = new Date();
        await settleDueAuctions(db, now);
        return await listOpenAuctions(db, user.id, now, {
          category: query.category,
          rarity: query.rarity,
          limit: query.limit,
          offset: query.offset,
        });
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      query: listQuerySchema,
      response: {
        200: listResponseSchema,
        401: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/mine',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const now = new Date();
        await settleDueAuctions(db, now);
        return await getMyAuctions(db, user.id, now);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: mineResponseSchema,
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
        const now = new Date();
        await settleDueAuctions(db, now);
        const auction = await db
          .transaction()
          .execute((trx) => createAuction(trx, user.id, body, now));
        set.status = 201;
        return { auction };
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: createBodySchema,
      response: {
        201: createResponseSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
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
        return await getAuction(db, params.id, user.id, new Date());
      } catch (error) {
        const { status, body } = idFailure(error);
        set.status = status;
        return body;
      }
    },
    {
      params: t.Object({ id: t.String({ pattern: '^[0-9]+$' }) }),
      response: {
        200: detailResponseSchema,
        401: errorSchema,
        404: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/:id/bids',
    async ({ user, params, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const now = new Date();
        await settleDueAuctions(db, now);
        const result = await db
          .transaction()
          .execute((trx) => placeBid(trx, params.id, user.id, body.amount, now));
        return result;
      } catch (error) {
        const { status, body: payload } = idFailure(error);
        set.status = status;
        return payload;
      }
    },
    {
      params: t.Object({ id: t.String({ pattern: '^[0-9]+$' }) }),
      body: bidBodySchema,
      response: {
        200: bidResponseSchema,
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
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
        const now = new Date();
        await settleDueAuctions(db, now);
        return await db.transaction().execute((trx) => cancelAuction(trx, params.id, user.id, now));
      } catch (error) {
        const { status, body } = idFailure(error);
        set.status = status;
        return body;
      }
    },
    {
      params: t.Object({ id: t.String({ pattern: '^[0-9]+$' }) }),
      response: {
        200: cancelResponseSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  );
