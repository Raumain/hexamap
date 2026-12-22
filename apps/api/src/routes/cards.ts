import { parseCollectionSearch } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import {
  listUserCards,
  listUserCollection,
  loadCardDetailForUser,
  loadCollectionStats,
} from '../services/cards';
import { badgeSchema } from './schemas';

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const categorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
  t.Literal('MONUMENT'),
]);

/** Origine du score, orthogonale à `source` (§4.2). `UNKNOWN` n'est écrit que par le rattrapage. */
const kindSchema = t.Union([
  t.Literal('BASE'),
  t.Literal('RENOVATED'),
  t.Literal('CRAFT'),
  t.Literal('UNKNOWN'),
]);

/** Plafond de `limit` sur `GET /cards`, aligné sur la taille de page du client (1 000). */
const CARDS_LIMIT_MAX = 1000;
/** Plafond de `limit` sur `GET /collection/cards`, la page du Cadastre (100 par défaut). */
const COLLECTION_LIMIT_MAX = 200;

const cardFields = {
  id: t.String(),
  category: categorySchema,
  refCode: t.String(),
  nom: t.String(),
  codePostal: t.Union([t.String(), t.Null()]),
  blasonUrl: t.Union([t.String(), t.Null()]),
  blasonCredit: t.Union([t.String(), t.Null()]),
  rarity: t.Union([raritySchema, t.Null()]),
  score: t.Union([t.Integer(), t.Null()]),
  acquiredAt: t.String(),
  source: t.Union([
    t.Literal('TICKET'),
    t.Literal('MARKET'),
    t.Literal('REWARD'),
    t.Literal('CRAFT'),
    t.Literal('BASE'),
  ]),
  kind: kindSchema,
  locked: t.Boolean(),
  usedInTableaux: t.Boolean(),
  engaged: t.Boolean(),
  badge: t.Union([badgeSchema, t.Null()]),
};

const cardSchema = t.Object(cardFields, { additionalProperties: false });

const collectionCardSchema = t.Object(
  { ...cardFields, exemplaireCount: t.Integer() },
  { additionalProperties: false },
);

const rarityCountSchema = t.Object(
  { rarity: raritySchema, count: t.Integer() },
  { additionalProperties: false },
);
const categoryCountSchema = t.Object(
  { category: categorySchema, count: t.Integer() },
  { additionalProperties: false },
);

const statsSchema = t.Object(
  {
    total: t.Integer(),
    byRarity: t.Array(rarityCountSchema),
    byCategory: t.Array(categoryCountSchema),
  },
  { additionalProperties: false },
);

const collectionCardsSchema = t.Object(
  {
    items: t.Array(collectionCardSchema),
    total: t.Integer(),
    nextOffset: t.Union([t.Integer(), t.Null()]),
    sort: t.String(),
    totalCards: t.Integer(),
    byCategory: t.Array(categoryCountSchema),
  },
  { additionalProperties: false },
);

const ownerSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.Union([t.String(), t.Null()]),
    // Le titre est déjà résolu en libellé par le service : jamais une clé.
    title: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const rueCommuneSchema = t.Object(
  {
    codeInsee: t.String(),
    nom: t.String(),
    codeDepartement: t.String(),
    nomDepartement: t.String(),
    codeRegion: t.String(),
    nomRegion: t.String(),
  },
  { additionalProperties: false },
);

const detailSchema = t.Object(
  {
    population: t.Union([t.Integer(), t.Null()]),
    nbCommunes: t.Union([t.Integer(), t.Null()]),
    latitude: t.Union([t.Number(), t.Null()]),
    longitude: t.Union([t.Number(), t.Null()]),
    codeDepartement: t.Union([t.String(), t.Null()]),
    nomDepartement: t.Union([t.String(), t.Null()]),
    codeRegion: t.Union([t.String(), t.Null()]),
    nomRegion: t.Union([t.String(), t.Null()]),
    communes: t.Union([t.Array(rueCommuneSchema), t.Null()]),
    description: t.Optional(t.Union([t.String(), t.Null()])),
    edition: t.Optional(t.Union([t.String(), t.Null()])),
    imageUrl: t.Optional(t.Union([t.String(), t.Null()])),
    imageCredit: t.Optional(t.Union([t.String(), t.Null()])),
  },
  { additionalProperties: false },
);

const marketStatusSchema = t.Union([t.Literal('OPEN'), t.Literal('SOLD'), t.Literal('CANCELLED')]);

const chroniqueFaitSchema = t.Object(
  { label: t.String(), valeur: t.String() },
  { additionalProperties: false },
);

/** La chronique exposée : le crédit porte sa licence, jamais `fetched_at` ni `wikidata_id`. */
const chroniqueSchema = t.Object(
  {
    resume: t.String(),
    faits: t.Array(chroniqueFaitSchema),
    sourceTitre: t.Union([t.String(), t.Null()]),
    sourceUrl: t.String(),
    licence: t.String(),
  },
  { additionalProperties: false },
);

const listingSummarySchema = t.Object(
  {
    id: t.String(),
    price: t.Integer(),
    status: marketStatusSchema,
    createdAt: t.String(),
  },
  { additionalProperties: false },
);

const cardDetailSchema = t.Object(
  {
    card: t.Object(
      {
        id: t.String(),
        category: categorySchema,
        refCode: t.String(),
        nom: t.String(),
        rarity: t.Union([raritySchema, t.Null()]),
        score: t.Union([t.Integer(), t.Null()]),
        acquiredAt: t.String(),
        source: t.Union([
          t.Literal('TICKET'),
          t.Literal('MARKET'),
          t.Literal('REWARD'),
          t.Literal('CRAFT'),
          t.Literal('BASE'),
        ]),
        kind: kindSchema,
        locked: t.Boolean(),
        usedInTableaux: t.Boolean(),
        engaged: t.Boolean(),
        blasonUrl: t.Union([t.String(), t.Null()]),
        blasonCredit: t.Union([t.String(), t.Null()]),
        owner: ownerSchema,
        detail: detailSchema,
        listing: t.Union([listingSummarySchema, t.Null()]),
        badge: t.Union([badgeSchema, t.Null()]),
        badges: t.Array(badgeSchema),
        chronique: t.Union([chroniqueSchema, t.Null()]),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
);

export const cardRoutes = new Elysia({ name: 'routes.cards' })
  .use(authPlugin)
  .get(
    '/cards',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const limit = Math.max(query.limit ?? 20, 1);
      const offset = query.offset ?? 0;
      return listUserCards(user.id, {
        category: query.category,
        rarity: query.rarity,
        limit,
        offset,
      });
    },
    {
      query: t.Object({
        category: t.Optional(categorySchema),
        rarity: t.Optional(raritySchema),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: CARDS_LIMIT_MAX })),
        offset: t.Optional(t.Integer({ minimum: 0 })),
      }),
      response: {
        200: t.Object(
          { items: t.Array(cardSchema), total: t.Integer() },
          { additionalProperties: false },
        ),
        401: errorSchema,
      },
    },
  )
  .get(
    '/collection/cards',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      return listUserCollection(user.id, {
        ...parseCollectionSearch(query),
        sort: query.sort ?? '',
        limit: query.limit ?? 100,
        offset: query.offset ?? 0,
      });
    },
    {
      query: t.Object({
        categorie: t.Optional(t.String()),
        rarete: t.Optional(t.String()),
        q: t.Optional(t.String()),
        sort: t.Optional(t.String()),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: COLLECTION_LIMIT_MAX })),
        offset: t.Optional(t.Integer({ minimum: 0 })),
      }),
      response: {
        200: collectionCardsSchema,
        401: errorSchema,
      },
    },
  )
  .get(
    '/collection/stats',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      return loadCollectionStats(user.id);
    },
    {
      response: {
        200: statsSchema,
        401: errorSchema,
      },
    },
  )
  .get(
    '/cards/:id',
    async ({ user, params, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const result = await loadCardDetailForUser(user.id, params.id);

      // La fiche est résolue par le service ; la route ne traduit que les refus.
      if (result.kind === 'not-found') {
        set.status = 404;
        return { code: 'CARD_NOT_FOUND', message: 'Carte introuvable.' };
      }

      if (result.kind === 'not-visible') {
        set.status = 403;
        return { code: 'CARD_NOT_VISIBLE', message: "Cette carte n'est pas exposée." };
      }

      return { card: result.card };
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      response: {
        200: cardDetailSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
      },
    },
  );
