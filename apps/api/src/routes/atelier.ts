import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { type CraftedCardView, craftCards, listCraftGroups } from '../services/atelier';
import { getMeltState, meltDuplicates } from '../services/melt';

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

const statusSchema = t.Union([t.Literal('READY'), t.Literal('NEAR'), t.Literal('BLOCKED')]);

const cardSchema = t.Object(
  {
    id: t.String(),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    rarity: raritySchema,
    score: t.Integer(),
    acquiredAt: t.String(),
    source: t.Union([
      t.Literal('TICKET'),
      t.Literal('MARKET'),
      t.Literal('REWARD'),
      t.Literal('CRAFT'),
      t.Literal('BASE'),
    ]),
    locked: t.Boolean(),
  },
  { additionalProperties: false },
);

const groupSchema = t.Object(
  {
    key: t.String(),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    rarity: raritySchema,
    targetRarity: raritySchema,
    score: t.Integer(),
    targetScore: t.Integer(),
    bonus: t.Integer(),
    total: t.Integer(),
    free: t.Integer(),
    blocked: t.Object(
      { listed: t.Integer(), traded: t.Integer(), tabled: t.Integer() },
      { additionalProperties: false },
    ),
    status: statusSchema,
    missing: t.Integer(),
  },
  { additionalProperties: false },
);

const groupsSchema = t.Object(
  {
    threshold: t.Integer(),
    groups: t.Array(groupSchema),
    summary: t.Object(
      { ready: t.Integer(), near: t.Integer(), blocked: t.Integer() },
      { additionalProperties: false },
    ),
    truncated: t.Boolean(),
  },
  { additionalProperties: false },
);

const craftBodySchema = t.Object(
  {
    category: categorySchema,
    refCode: t.String({ minLength: 1, maxLength: 128 }),
    rarity: raritySchema,
  },
  { additionalProperties: false },
);

const craftedTableauSchema = t.Object(
  {
    id: t.String({ format: 'uuid' }),
    previousScore: t.Integer(),
    score: t.Integer(),
  },
  { additionalProperties: false },
);

const craftResultSchema = t.Object(
  {
    craftedCard: cardSchema,
    consumed: t.Integer(),
    remaining: t.Integer(),
    bonus: t.Integer(),
    tableaux: t.Array(craftedTableauSchema),
  },
  { additionalProperties: false },
);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const meltRaritySchema = t.Object(
  {
    rarity: raritySchema,
    eligible: t.Integer(),
    required: t.Integer(),
    canMelt: t.Boolean(),
  },
  { additionalProperties: false },
);

const meltStateSchema = t.Object(
  {
    enabled: t.Boolean(),
    dailyCap: t.Integer(),
    usedToday: t.Integer(),
    remainingToday: t.Integer(),
    rarities: t.Array(meltRaritySchema),
  },
  { additionalProperties: false },
);

const meltBodySchema = t.Object(
  { rarity: t.String({ minLength: 1, maxLength: 32 }) },
  { additionalProperties: false },
);

const meltResultSchema = t.Object(
  {
    melted: t.Integer(),
    rarity: raritySchema,
    chargesGranted: t.Integer(),
    remainingEligible: t.Integer(),
    remainingToday: t.Integer(),
  },
  { additionalProperties: false },
);

const meltConflictSchema = t.Object(
  {
    code: t.String(),
    message: t.String(),
    eligible: t.Optional(t.Integer()),
    required: t.Optional(t.Integer()),
  },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

function meltFailure(error: HttpError): {
  code: string;
  message: string;
  eligible?: number;
  required?: number;
} {
  const body: {
    code: string;
    message: string;
    eligible?: number;
    required?: number;
  } = { code: error.code, message: error.message };
  if (typeof error.details?.eligible === 'number') body.eligible = error.details.eligible;
  if (typeof error.details?.required === 'number') body.required = error.details.required;
  return body;
}

/** Une carte produite est une carte normale : même forme que Le Cadastre. */
function toCraftedCard(card: CraftedCardView) {
  return {
    id: card.id,
    category: card.category,
    refCode: card.refCode,
    nom: card.nom,
    blasonUrl: card.blasonUrl,
    blasonCredit: card.blasonCredit,
    rarity: card.rarity,
    score: card.score,
    acquiredAt: card.acquiredAt,
    source: card.source,
    locked: card.locked,
  };
}

export const atelierRoutes = new Elysia({ name: 'routes.atelier', prefix: '/atelier' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      return listCraftGroups(user.id);
    },
    {
      response: {
        200: groupsSchema,
        401: errorSchema,
      },
    },
  )
  .post(
    '/craft',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const result = await craftCards(user.id, body);
        set.status = 201;
        return {
          craftedCard: toCraftedCard(result.craftedCard),
          consumed: result.consumed,
          remaining: result.remaining,
          bonus: result.bonus,
          tableaux: result.tableaux,
        };
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      body: craftBodySchema,
      response: {
        201: craftResultSchema,
        401: errorSchema,
        409: errorSchema,
      },
    },
  )
  .get(
    '/melt',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await getMeltState(db, user.id);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      response: {
        200: meltStateSchema,
        401: errorSchema,
        403: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/melt',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await meltDuplicates(db, user.id, body.rarity);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return meltFailure(error);
        }
        throw error;
      }
    },
    {
      body: meltBodySchema,
      response: {
        200: meltResultSchema,
        401: errorSchema,
        403: errorSchema,
        409: meltConflictSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  );
