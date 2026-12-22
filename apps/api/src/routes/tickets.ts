import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { isAnonymousUser } from '../lib/guest-account';
import { HttpError, sendHttpError } from '../lib/http-error';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import { createTicketForGuest } from '../services/guest-discovery';
import {
  createTicketForRegistered,
  expireActiveTicket,
  loadCurrentTicket,
  scratchTicket,
} from '../services/ticket';

export { revealAdjacentBelvedere } from '../services/ticket';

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
]);

const kindSchema = t.Union([
  t.Literal('CARD'),
  t.Literal('TREASURE'),
  t.Literal('TWIN'),
  t.Literal('STATION'),
  t.Literal('BELVEDERE'),
  t.Literal('RENOVATION'),
]);

const maskedCardSchema = t.Object(
  {
    category: categorySchema,
    refCode: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    nom: t.String(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const maskedCellSchema = t.Object(
  {
    index: t.Integer(),
    revealed: t.Boolean(),
    distance: t.Union([t.Integer(), t.Null()]),
    kind: t.Union([kindSchema, t.Null()]),
    nom: t.Union([t.String(), t.Null()]),
    card: t.Union([maskedCardSchema, t.Null()]),
  },
  { additionalProperties: false },
);

export const maskedTicketSchema = t.Object(
  {
    id: t.String(),
    status: t.Union([t.Literal('ACTIVE'), t.Literal('EXHAUSTED'), t.Literal('EXPIRED')]),
    scrapesRemaining: t.Integer(),
    renovationPending: t.Boolean(),
    createdAt: t.String(),
    expiresAt: t.Union([t.String(), t.Null()]),
    cells: t.Array(maskedCellSchema),
    treasureFound: t.Boolean(),
    treasureIndex: t.Union([t.Integer(), t.Null()]),
  },
  { additionalProperties: false },
);

const scratchEffectSchema = t.Union([
  t.Literal('CARD_ADDED'),
  t.Literal('SCRAPES_ADDED'),
  t.Literal('ADJACENT_REVEALED'),
  t.Literal('RENOVATION_APPLIED'),
  t.Literal('RENOVATION_PENDING'),
  t.Literal('TREASURE_FOUND'),
  t.Literal('TICKET_EXHAUSTED'),
]);

export const ticketRoutes = new Elysia({ name: 'routes.tickets', prefix: '/tickets' })
  .use(authPlugin)
  .post(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        const ticket = isAnonymousUser(user)
          ? await createTicketForGuest(user.id)
          : await createTicketForRegistered(user.id);
        set.status = 201;
        return { ticket };
      } catch (error) {
        if (error instanceof HttpError) return sendHttpError(set, error);
        // Deux créations concurrentes peuvent percuter l'index unique partiel
        // `tickets_one_active_per_user` malgré le pré-contrôle (TOCTOU) : on
        // mappe la violation d'unicité Postgres en 409 plutôt qu'en 500.
        const pgCode = (error as { code?: string }).code;
        const pgMessage = error instanceof Error ? error.message : '';
        if (pgCode === '23505' || /tickets_one_active_per_user|duplicate key/i.test(pgMessage)) {
          set.status = 409;
          return { code: 'TICKET_ALREADY_ACTIVE', message: 'Un ticket est déjà en cours.' };
        }
        throw error;
      }
    },
    {
      response: {
        201: t.Object({ ticket: maskedTicketSchema }, { additionalProperties: false }),
        401: errorSchema,
        409: errorSchema,
        503: errorSchema,
      },
    },
  )
  .get(
    '/current',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const ticket = await loadCurrentTicket(user.id);
      if (!ticket) {
        set.status = 404;
        return { code: 'NO_ACTIVE_TICKET', message: 'Aucun ticket actif.' };
      }
      return { ticket };
    },
    {
      response: {
        200: t.Object({ ticket: maskedTicketSchema }, { additionalProperties: false }),
        401: errorSchema,
        404: errorSchema,
      },
    },
  )
  .post(
    '/:id/scratch',
    async ({ user, params, body, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }
      const isGuest = isAnonymousUser(user);

      try {
        return await scratchTicket(user.id, params.id, body.cellIndex, isGuest);
      } catch (error) {
        if (error instanceof HttpError && error.code === 'TICKET_EXPIRED') {
          // La transaction est annulée par la sortie en erreur : le marquage
          // `EXPIRED` fait dans `lockScratchableTicket` doit être réappliqué.
          await expireActiveTicket(params.id, user.id);
        }
        return sendHttpError(set, error);
      }
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Object({ cellIndex: t.Integer({ minimum: 0, maximum: 15 }) }),
      response: {
        200: t.Object(
          {
            ticket: maskedTicketSchema,
            revealed: t.Array(maskedCellSchema),
            effects: t.Array(scratchEffectSchema),
          },
          { additionalProperties: false },
        ),
        401: errorSchema,
        404: errorSchema,
        409: errorSchema,
        422: errorSchema,
        503: errorSchema,
      },
    },
  );
