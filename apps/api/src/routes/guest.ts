import { Elysia, t } from 'elysia';
import { db } from '../db';
import { isAnonymousUser } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body';
import { authPlugin } from '../middleware/auth';
import {
  claimGuest,
  clearGuestClaimCookieHeader,
  extractGuestClaimCookie,
  GUEST_CLAIM_COOKIE_TTL_MS,
  getGuestState,
  serializeGuestClaimCookie,
  signGuestClaimToken,
  verifyGuestClaimToken,
} from '../services/guest-discovery';
import { expireStaleTicket, loadMaskedTicket } from '../services/ticket';
import { maskedTicketSchema } from './tickets';

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const stateSchema = t.Object(
  {
    enabled: t.Boolean(),
    isGuest: t.Boolean(),
    ticketsCreated: t.Integer(),
    ticketsRemaining: t.Integer(),
    cardsCount: t.Integer(),
    claimable: t.Boolean(),
  },
  { additionalProperties: false },
);

const claimSchema = t.Object(
  {
    claimed: t.Boolean(),
    alreadyClaimed: t.Boolean(),
    cardsTransferred: t.Integer(),
  },
  { additionalProperties: false },
);

function failure(error: unknown): { status: number; body: { code: string; message: string } } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { code: error.code, message: error.message } };
  }
  throw error;
}

export const guestRoutes = new Elysia({ name: 'routes.guest', prefix: '/guest' })
  .use(authPlugin)
  .get(
    '/state',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      try {
        const state = await getGuestState(db, user.id);
        if (state.isGuest) {
          const expiresAt = new Date(Date.now() + GUEST_CLAIM_COOKIE_TTL_MS);
          set.headers['set-cookie'] = serializeGuestClaimCookie(
            signGuestClaimToken(user.id, expiresAt),
          );
        }
        return state;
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
        403: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/ticket',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      if (!isAnonymousUser(user)) {
        set.status = 403;
        return {
          code: 'GUEST_NOT_REGISTERED',
          message: 'Créez un compte pour accéder à cette salle.',
        };
      }
      try {
        await expireStaleTicket(db, user.id);
        const row = await db
          .selectFrom('tickets')
          .select('id')
          .where('user_id', '=', user.id)
          .where('status', '=', 'ACTIVE')
          .orderBy('created_at', 'desc')
          .executeTakeFirst();
        if (!row) return { ticket: null };
        return { ticket: await loadMaskedTicket(db, row.id, user.id) };
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: t.Object(
          { ticket: t.Union([maskedTicketSchema, t.Null()]) },
          { additionalProperties: false },
        ),
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        503: errorSchema,
      },
    },
  )
  .post(
    '/claim',
    async ({ user, request, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      if (isAnonymousUser(user)) {
        set.status = 403;
        return {
          code: 'GUEST_NOT_REGISTERED',
          message: 'Créez un compte pour accéder à cette salle.',
        };
      }

      const token = extractGuestClaimCookie(request.headers.get('cookie'));
      const verified = verifyGuestClaimToken(token);
      if (!verified) {
        set.status = 404;
        return {
          code: 'GUEST_SESSION_NOT_FOUND',
          message: 'Session d’essai introuvable ou expirée.',
        };
      }

      try {
        const result = await db
          .transaction()
          .execute((trx) => claimGuest(trx, verified.guestUserId, user.id));
        // Invalidation après le commit : une résolution concurrente ne peut plus
        // relire l'ancien propriétaire et recacher sa page partagée.
        if (result.claimed) invalidatePlayerSeoCache();
        set.headers['set-cookie'] = clearGuestClaimCookieHeader();
        return result;
      } catch (error) {
        const { status, body } = failure(error);
        set.status = status;
        return body;
      }
    },
    {
      response: {
        200: claimSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
        409: errorSchema,
      },
    },
  );
