import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { sendHttpError } from '../lib/http-error';
import { writtenCards } from '../lib/tableau-projection';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import { loadTableauCandidates } from '../services/tableau-candidates';
import { listTableauxForUser } from '../services/tableau-list';
import { previewTableau } from '../services/tableau-preview';
import { createTableau, deleteTableau, updateTableau } from '../services/tableaux';
import { badgeSchema } from './cards';
import { unlockedSecretSchema } from './secrets';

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

const slotSchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
]);

const linkKeySchema = t.Union([
  t.Literal('region-departement'),
  t.Literal('departement-commune'),
  t.Literal('commune-rue'),
]);

const slotCardSchema = t.Object(
  {
    id: t.String(),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    locked: t.Boolean(),
  },
  { additionalProperties: false },
);

const tableauCardSchema = t.Object(
  { ...slotCardSchema.properties, slot: slotSchema },
  { additionalProperties: false },
);

/** Carte d'un tableau listé : sa planche, plus le badge de concours qu'elle porte. */
const listedSlotCardSchema = t.Object(
  { ...tableauCardSchema.properties, badge: t.Union([badgeSchema, t.Null()]) },
  { additionalProperties: false },
);

const nullableListedSlotCardSchema = t.Union([listedSlotCardSchema, t.Null()]);

const linkResultSchema = t.Object(
  { key: linkKeySchema, valid: t.Boolean(), label: t.String() },
  { additionalProperties: false },
);

const alignmentSchema = t.Object(
  {
    links: t.Integer(),
    multiplier: t.Number(),
    breakdown: t.Array(linkResultSchema),
  },
  { additionalProperties: false },
);

const geographySchema = t.Object(
  {
    regionCode: t.Union([t.String(), t.Null()]),
    departementCode: t.Union([t.String(), t.Null()]),
    departementRegionCode: t.Union([t.String(), t.Null()]),
    communeInsee: t.Union([t.String(), t.Null()]),
    communeDepartementCode: t.Union([t.String(), t.Null()]),
    rueOdonymeId: t.Union([t.String(), t.Null()]),
    rueInCommune: t.Boolean(),
  },
  { additionalProperties: false },
);

const eligibilitySchema = t.Object(
  { eligible: t.Boolean(), retryFromPeriod: t.Union([t.String(), t.Null()]) },
  { additionalProperties: false },
);

/** Un tableau écrit : le score figé et l'éligibilité de sa composition. */
const tableauSchema = t.Object(
  {
    id: t.String(),
    name: t.String(),
    createdAt: t.String(),
    cards: t.Object(
      {
        region: tableauCardSchema,
        departement: tableauCardSchema,
        commune: tableauCardSchema,
        rue: tableauCardSchema,
      },
      { additionalProperties: false },
    ),
    alignment: alignmentSchema,
    total: t.Integer(),
    eligibility: eligibilitySchema,
    // Additif : les secrets débloqués par **cette** écriture, tableau vide sinon.
    unlocked: t.Array(unlockedSecretSchema),
  },
  { additionalProperties: false },
);

const tableauResponseSchema = t.Object({ tableau: tableauSchema }, { additionalProperties: false });

export const tableauRoutes = new Elysia({ name: 'routes.tableaux', prefix: '/tableaux' })
  .use(authPlugin)
  .get(
    '/preview',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await previewTableau(user.id, {
          REGION: query.regionCardId,
          DEPARTEMENT: query.departementCardId,
          COMMUNE: query.communeCardId,
          RUE: query.rueCardId,
        });
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      query: t.Object({
        regionCardId: t.Optional(t.String({ format: 'uuid' })),
        departementCardId: t.Optional(t.String({ format: 'uuid' })),
        communeCardId: t.Optional(t.String({ format: 'uuid' })),
        rueCardId: t.Optional(t.String({ format: 'uuid' })),
      }),
      response: {
        200: t.Object(
          {
            geography: geographySchema,
            alignment: alignmentSchema,
            total: t.Union([t.Integer(), t.Null()]),
            complete: t.Boolean(),
          },
          { additionalProperties: false },
        ),
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  )
  .get(
    '/candidates',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await loadTableauCandidates(user.id, query.slot, {
          REGION: query.regionCardId,
          DEPARTEMENT: query.departementCardId,
          COMMUNE: query.communeCardId,
          RUE: query.rueCardId,
        });
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      query: t.Object({
        slot: slotSchema,
        regionCardId: t.Optional(t.String({ format: 'uuid' })),
        departementCardId: t.Optional(t.String({ format: 'uuid' })),
        communeCardId: t.Optional(t.String({ format: 'uuid' })),
        rueCardId: t.Optional(t.String({ format: 'uuid' })),
      }),
      response: {
        200: t.Object(
          { slot: slotSchema, considered: t.Boolean(), cardIds: t.Array(t.String()) },
          { additionalProperties: false },
        ),
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
      },
    },
  )
  .get(
    '/',
    async ({ user, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      try {
        return await listTableauxForUser(user.id);
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      response: {
        200: t.Object(
          {
            items: t.Array(
              t.Object(
                {
                  id: t.String(),
                  name: t.String(),
                  createdAt: t.String(),
                  complete: t.Boolean(),
                  total: t.Integer(),
                  alignment: alignmentSchema,
                  eligibility: eligibilitySchema,
                  badge: t.Union([badgeSchema, t.Null()]),
                  cards: t.Object(
                    {
                      region: nullableListedSlotCardSchema,
                      departement: nullableListedSlotCardSchema,
                      commune: nullableListedSlotCardSchema,
                      rue: nullableListedSlotCardSchema,
                    },
                    { additionalProperties: false },
                  ),
                },
                { additionalProperties: false },
              ),
            ),
          },
          { additionalProperties: false },
        ),
        400: errorSchema,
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
        const result = await createTableau(user.id, {
          name: body.name,
          regionCardId: body.regionCardId,
          departementCardId: body.departementCardId,
          communeCardId: body.communeCardId,
          rueCardId: body.rueCardId,
        });

        set.status = 201;
        return {
          tableau: {
            ...result.tableau,
            cards: writtenCards(result.noms, result.cards),
          },
        };
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1, maxLength: 80 })),
        regionCardId: t.String({ format: 'uuid' }),
        departementCardId: t.String({ format: 'uuid' }),
        communeCardId: t.String({ format: 'uuid' }),
        rueCardId: t.String({ format: 'uuid' }),
      }),
      response: {
        201: tableauResponseSchema,
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
        503: errorSchema,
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
        const result = await updateTableau(user.id, params.id, body);
        return {
          tableau: {
            ...result.tableau,
            cards: writtenCards(result.noms, result.cards),
          },
        };
      } catch (error) {
        return sendHttpError(set, error);
      }
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      body: t.Object({
        name: t.Optional(t.String({ minLength: 1, maxLength: 80 })),
        regionCardId: t.Optional(t.String({ format: 'uuid' })),
        departementCardId: t.Optional(t.String({ format: 'uuid' })),
        communeCardId: t.Optional(t.String({ format: 'uuid' })),
        rueCardId: t.Optional(t.String({ format: 'uuid' })),
      }),
      response: {
        200: tableauResponseSchema,
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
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

      const removed = await deleteTableau(user.id, params.id);

      if (!removed) {
        set.status = 404;
        return { code: 'TABLEAU_NOT_FOUND', message: 'Tableau introuvable.' };
      }

      // Ni la composition ni le badge ne sont effacés : la couronne et le trophée
      // survivent à la suppression du tableau (`tableau_compositions` référence
      // `user`, `user_badges.source_tableau_id` passe à `null`).
      set.status = 204;
      return;
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      response: {
        204: t.Void(),
        401: errorSchema,
        404: errorSchema,
      },
    },
  );
