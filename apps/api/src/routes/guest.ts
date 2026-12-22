import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { isAnonymousUser } from '../lib/guest-account';
import { sendHttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body-loader';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import {
  claimGuestForUser,
  clearGuestClaimCookieHeader,
  extractGuestClaimCookie,
  GUEST_CLAIM_COOKIE_TTL_MS,
  getGuestStateForUser,
  serializeGuestClaimCookie,
  signGuestClaimToken,
  verifyGuestClaimToken,
} from '../services/guest-discovery';
import { loadCurrentTicket } from '../services/ticket';
import { maskedTicketSchema } from './schemas';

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
        const state = await getGuestStateForUser(user.id);
        if (state.isGuest) {
          const expiresAt = new Date(Date.now() + GUEST_CLAIM_COOKIE_TTL_MS);
          set.headers['set-cookie'] = serializeGuestClaimCookie(
            signGuestClaimToken(user.id, expiresAt),
          );
        }
        return state;
      } catch (error) {
        return sendHttpError(set, error);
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
        return { ticket: await loadCurrentTicket(user.id) };
      } catch (error) {
        return sendHttpError(set, error);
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
        const result = await claimGuestForUser(verified.guestUserId, user.id);
        // Invalidation après le commit : une résolution concurrente ne peut plus
        // relire l'ancien propriétaire et recacher sa page partagée.
        if (result.claimed) invalidatePlayerSeoCache();
        set.headers['set-cookie'] = clearGuestClaimCookieHeader();
        return result;
      } catch (error) {
        return sendHttpError(set, error);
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
