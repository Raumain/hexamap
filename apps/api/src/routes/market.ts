import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { sendHttpError } from '../lib/http-error';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import {
  buyListing,
  cancelListing,
  createListing,
  listMarketListings,
  listSellerListings,
} from '../services/market';
import { badgeSchema } from './cards';
import { unlockedSecretSchema } from './secrets';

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

const statusSchema = t.Union([t.Literal('OPEN'), t.Literal('SOLD'), t.Literal('CANCELLED')]);

const sellerSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.Union([t.String(), t.Null()]),
    // Le titre est déjà résolu en libellé par le service : jamais une clé.
    title: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const marketCardSchema = t.Object(
  {
    id: t.String(),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    rarity: raritySchema,
    score: t.Integer(),
    usedInTableaux: t.Boolean(),
    badge: t.Union([badgeSchema, t.Null()]),
  },
  { additionalProperties: false },
);

const listingSchema = t.Object(
  {
    id: t.String(),
    price: t.Integer(),
    status: statusSchema,
    createdAt: t.String(),
    soldAt: t.Union([t.String(), t.Null()]),
    buyerId: t.Union([t.String(), t.Null()]),
    seller: sellerSchema,
    card: marketCardSchema,
  },
  { additionalProperties: false },
);

export const marketRoutes = new Elysia({ name: 'routes.market', prefix: '/market' })
  .use(authPlugin)
  .get(
    '/listings',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const { items, total } = await listMarketListings({
        category: query.category,
        rarity: query.rarity,
        limit: query.limit ?? 20,
        offset: query.offset ?? 0,
      });

      return { items, total };
    },
    {
      query: t.Object({
        category: t.Optional(categorySchema),
        rarity: t.Optional(raritySchema),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
        offset: t.Optional(t.Integer({ minimum: 0 })),
      }),
      response: {
        200: t.Object(
          { items: t.Array(listingSchema), total: t.Integer() },
          { additionalProperties: false },
        ),
        401: errorSchema,
      },
    },
  )
  .get(
    '/listings/mine',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const { items, total } = await listSellerListings(user.id, {
        limit: query.limit ?? 20,
        offset: query.offset ?? 0,
      });

      return { items, total };
    },
    {
      query: t.Object({
        limit: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
        offset: t.Optional(t.Integer({ minimum: 0 })),
      }),
      response: {
        200: t.Object(
          { items: t.Array(listingSchema), total: t.Integer() },
          { additionalProperties: false },
        ),
        401: errorSchema,
      },
    },
  )
  .post(
    '/listings',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const listing = await createListing(user.id, {
          userCardId: body.userCardId,
          price: body.price,
        });
        set.status = 201;
        return { listing };
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      body: t.Object({
        userCardId: t.String({ format: 'uuid' }),
        price: t.Integer({ minimum: 1, maximum: 1_000_000 }),
      }),
      response: {
        201: t.Object({ listing: listingSchema }, { additionalProperties: false }),
        400: errorSchema,
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
      },
    },
  )
  .post(
    '/listings/:id/buy',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await buyListing(params.id, user.id);
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      response: {
        200: t.Object(
          {
            listing: listingSchema,
            balance: t.Integer(),
            // Un achat peut débloquer un easter egg (le Cadastre) : le tableau
            // est vide quand rien n'a été acquis.
            unlocked: t.Array(unlockedSecretSchema),
          },
          { additionalProperties: false },
        ),
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
      },
    },
  )
  .delete(
    '/listings/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const listing = await cancelListing(params.id, user.id);
        return { listing };
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      response: {
        200: t.Object({ listing: listingSchema }, { additionalProperties: false }),
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
      },
    },
  );
