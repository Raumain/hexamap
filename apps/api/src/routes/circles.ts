import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import {
  claimWeeklyReward,
  createCircle,
  getLeaderboard,
  getMyCircle,
  joinCircle,
  leaveCircle,
} from '../services/circles';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const roleSchema = t.Union([t.Literal('OWNER'), t.Literal('MEMBER')]);

const memberSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.Union([t.String(), t.Null()]),
    role: roleSchema,
    joinedAt: t.String(),
  },
  { additionalProperties: false },
);

const tierIdSchema = t.Union([
  t.Literal('ECLAIREUR'),
  t.Literal('EXPLORATEUR'),
  t.Literal('MAITRE'),
]);

const rarityCountsSchema = t.Object(
  {
    epiques: t.Integer(),
    legendaires: t.Integer(),
    mythiques: t.Integer(),
  },
  { additionalProperties: false },
);

const tierProgressSchema = t.Object(
  {
    id: tierIdSchema,
    label: t.String(),
    distinctCards: t.Integer(),
    epiques: t.Integer(),
    legendaires: t.Integer(),
    mythiques: t.Integer(),
    rewardEcus: t.Integer(),
    reached: t.Boolean(),
    claimed: t.Boolean(),
    claimable: t.Boolean(),
  },
  { additionalProperties: false },
);

const weeklySchema = t.Object(
  {
    weekStart: t.String(),
    distinctCards: t.Integer(),
    rarityCounts: rarityCountsSchema,
    target: t.Integer(),
    claimable: t.Boolean(),
    claimed: t.Boolean(),
    rewardEcus: t.Integer(),
    tiers: t.Array(tierProgressSchema),
  },
  { additionalProperties: false },
);

const circleSchema = t.Object(
  {
    id: t.String(),
    name: t.String(),
    emblem: t.String(),
    inviteCode: t.String(),
    ownerId: t.String(),
    members: t.Array(memberSchema),
    weekly: weeklySchema,
  },
  { additionalProperties: false },
);

const meSchema = t.Object(
  {
    enabled: t.Boolean(),
    circle: t.Union([circleSchema, t.Null()]),
    leaderboardRank: t.Union([t.Integer(), t.Null()]),
    maxMembers: t.Integer(),
  },
  { additionalProperties: false },
);

const circleEnvelopeSchema = t.Object({ circle: circleSchema }, { additionalProperties: false });

const leaveSchema = t.Object({ left: t.Literal(true) }, { additionalProperties: false });

const leaderboardEntrySchema = t.Object(
  {
    rank: t.Integer(),
    id: t.String(),
    name: t.String(),
    emblem: t.String(),
    members: t.Integer(),
    distinctCards: t.Integer(),
    rarityCounts: rarityCountsSchema,
    tiersReached: t.Integer(),
    target: t.Integer(),
  },
  { additionalProperties: false },
);

const leaderboardSchema = t.Object(
  {
    enabled: t.Boolean(),
    circle: t.Union([leaderboardEntrySchema, t.Null()]),
    leaderboard: t.Array(leaderboardEntrySchema),
  },
  { additionalProperties: false },
);

const rewardSchema = t.Object(
  {
    claimed: t.Literal(true),
    tierId: tierIdSchema,
    rewardEcus: t.Integer(),
    balance: t.Integer(),
  },
  { additionalProperties: false },
);

const createBodySchema = t.Object(
  { name: t.String(), emblem: t.String() },
  { additionalProperties: false },
);

const joinBodySchema = t.Object({ inviteCode: t.String() }, { additionalProperties: false });

const claimBodySchema = t.Optional(
  t.Object(
    { tierId: t.Optional(t.String()), weekStart: t.Optional(t.String()) },
    { additionalProperties: false },
  ),
);

const meQuerySchema = t.Object({ weekStart: t.Optional(t.String()) });

const leaderboardQuerySchema = t.Object({
  limit: t.Optional(t.Integer({ minimum: 1, maximum: 50 })),
  offset: t.Optional(t.Integer({ minimum: 0 })),
});

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

/** Cercles de cartographes : mon cercle, adhésion, classement, réclamation. */
export const circleRoutes = new Elysia({ name: 'routes.circles', prefix: '/circles' })
  .use(authPlugin)
  .get(
    '/me',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const weekStart = typeof query?.weekStart === 'string' ? query.weekStart : undefined;
        return await getMyCircle(db, user.id, undefined, { weekStart });
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      query: meQuerySchema,
      response: {
        200: meSchema,
        401: errorSchema,
        409: errorSchema,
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
        const result = await db.transaction().execute((trx) => createCircle(trx, user.id, body));
        set.status = 201;
        return result;
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: createBodySchema,
      response: {
        201: circleEnvelopeSchema,
        401: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/join',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db.transaction().execute((trx) => joinCircle(trx, user.id, body.inviteCode));
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: joinBodySchema,
      response: {
        200: circleEnvelopeSchema,
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/leave',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        return await db.transaction().execute((trx) => leaveCircle(trx, user.id));
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: leaveSchema,
        401: errorSchema,
        404: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/leaderboard',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const limit = typeof query?.limit === 'number' ? query.limit : 50;
        const offset = typeof query?.offset === 'number' ? query.offset : 0;
        return await getLeaderboard(db, user.id, limit, offset);
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      query: leaderboardQuerySchema,
      response: {
        200: leaderboardSchema,
        401: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/weekly/claim',
    async ({ user, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const weekStart = typeof body?.weekStart === 'string' ? body.weekStart : undefined;
        const tierId = typeof body?.tierId === 'string' ? body.tierId : undefined;
        return await db
          .transaction()
          .execute((trx) => claimWeeklyReward(trx, user.id, undefined, { weekStart, tierId }));
      } catch (error) {
        const { status, body: payload } = failure(error);
        set.status = status;
        return payload;
      }
    },
    {
      body: claimBodySchema,
      response: {
        200: rewardSchema,
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  );
