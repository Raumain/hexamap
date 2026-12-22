import { currentWeekLabel, evaluateTableau, hasConstrainingSelection } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { sendHttpError } from '../lib/http-error';
import {
  badgesByTableau,
  type CardReferences,
  geographyOf,
  listedCards,
  writtenCards,
} from '../lib/tableau-projection';
import {
  assertSlotsMatch,
  filledSlots,
  indexCards,
  intersectCodes,
  isComplete,
  ownsAll,
  requestedSlots,
  type SlotIds,
  scoresOf,
  selectionOf,
} from '../lib/tableau-validation';
import { unauthorized } from '../lib/unauthorized';
import { authPlugin } from '../middleware/auth';
import type { PalmaresConfig } from '../services/config';
import {
  type CardRow,
  createTableau,
  deleteTableau,
  eligibilityOf,
  type ListedTableau,
  loadCandidateCardIds,
  loadCandidateConstraints,
  loadOwnedCardRows,
  loadTableauListBase,
  loadTableauPalmaresConfig,
  loadUserCompositionCrowns,
  resolveTableauGeography,
  signatureOfSelected,
  updateTableau,
} from '../services/tableaux';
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

const cardNotOwned = {
  code: 'CARD_NOT_OWNED',
  message: 'Carte introuvable dans votre collection.',
};

/** Contexte partagé par toutes les écritures d'une liste : une seule lecture. */
interface EnrichContext {
  cardsById: Map<string, CardRow>;
  refs: CardReferences;
  crowns: Map<string, string>;
  palmaresConfig: PalmaresConfig;
  targetWeek: string;
}

/** Écriture listée enrichie : sélection, géographie, évaluation, éligibilité. */
function enrichTableau(tableau: ListedTableau, context: EnrichContext) {
  const { cardsById, refs, crowns, palmaresConfig, targetWeek } = context;
  const cards = selectionOf(cardsById, {
    REGION: tableau.region_card_id ?? undefined,
    DEPARTEMENT: tableau.departement_card_id ?? undefined,
    COMMUNE: tableau.commune_card_id ?? undefined,
    RUE: tableau.rue_card_id ?? undefined,
  });
  const geography = geographyOf(cards, refs);
  const evaluation = evaluateTableau(scoresOf(cards), geography);
  const complete = isComplete(cards);
  const eligibility = eligibilityOf(
    crowns.get(signatureOfSelected(cards)) ?? null,
    targetWeek,
    palmaresConfig,
  );
  return { tableau, cards, evaluation, complete, eligibility };
}

export const tableauRoutes = new Elysia({ name: 'routes.tableaux', prefix: '/tableaux' })
  .use(authPlugin)
  .get(
    '/preview',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      const idsBySlot: SlotIds = {
        REGION: query.regionCardId,
        DEPARTEMENT: query.departementCardId,
        COMMUNE: query.communeCardId,
        RUE: query.rueCardId,
      };
      const ids = requestedSlots(idsBySlot).map(([, id]) => id);
      const byId = indexCards(await loadOwnedCardRows(user.id, ids));

      if (!ownsAll(ids, byId)) {
        set.status = 403;
        return cardNotOwned;
      }

      const cards = selectionOf(byId, idsBySlot);

      try {
        assertSlotsMatch(cards);
      } catch (error) {
        return sendHttpError(set, error);
      }

      const geography = await resolveTableauGeography(cards);
      const evaluation = evaluateTableau(scoresOf(cards), geography);
      const complete = isComplete(cards);

      return {
        geography,
        alignment: evaluation.alignment,
        total: complete ? evaluation.total : null,
        complete,
      };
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

      const slot = query.slot;

      // L'identifiant fourni pour l'emplacement visé est ignoré : le tiroir sert
      // aussi à remplacer une carte déjà posée, qui ne doit pas se contraindre
      // elle-même.
      const idsBySlot: SlotIds = {
        REGION: query.regionCardId,
        DEPARTEMENT: query.departementCardId,
        COMMUNE: query.communeCardId,
        RUE: query.rueCardId,
      };
      idsBySlot[slot] = undefined;

      const ids = requestedSlots(idsBySlot).map(([, id]) => id);
      const byId = indexCards(await loadOwnedCardRows(user.id, ids));

      if (!ownsAll(ids, byId)) {
        set.status = 403;
        return cardNotOwned;
      }

      const cards = selectionOf(byId, idsBySlot);

      try {
        assertSlotsMatch(cards);
      } catch (error) {
        return sendHttpError(set, error);
      }

      const filled = filledSlots(cards);
      if (!hasConstrainingSelection(slot, filled)) {
        return { slot, considered: false, cardIds: [] };
      }

      const geography = await resolveTableauGeography(cards);
      const allowed = intersectCodes(await loadCandidateConstraints(slot, filled, geography));

      // Une valeur géographique absente (ligne de référence manquante) rend la
      // comparaison impossible : l'ensemble est vide, mais `considered` reste vrai.
      if (allowed === null || allowed.size === 0) {
        return { slot, considered: true, cardIds: [] };
      }

      // Aucun filtre sur `locked` : cet endpoint décrit la compatibilité,
      // l'éligibilité (verrou, emplacement) reste au client.
      const cardIds = await loadCandidateCardIds(user.id, slot, [...allowed]);

      return { slot, considered: true, cardIds };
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

      const base = await loadTableauListBase(user.id);

      if (base.empty) {
        return { items: [] };
      }

      // Une seule lecture des badges de semaine pour toute la liste : la carte
      // `(user_id, period_kind)` borne le parcours, la Map évite un N+1.
      const badgesByTableauId = badgesByTableau(base.weekBadges);
      const cardsById = indexCards(base.cardRows);

      let palmaresConfig: PalmaresConfig;
      try {
        palmaresConfig = await loadTableauPalmaresConfig();
      } catch (error) {
        return sendHttpError(set, error);
      }
      const crowns = await loadUserCompositionCrowns(user.id);
      const targetWeek = currentWeekLabel();

      const enrichContext: EnrichContext = {
        cardsById,
        refs: base.references,
        crowns,
        palmaresConfig,
        targetWeek,
      };
      const enriched = base.tableaux.map((tableau) => enrichTableau(tableau, enrichContext));

      // Le total vient de la colonne **figée** à l'écriture : aucune lecture ne recalcule.
      enriched.sort(
        (a, b) =>
          b.tableau.score - a.tableau.score ||
          b.tableau.created_at.getTime() - a.tableau.created_at.getTime(),
      );

      const items = enriched.map(({ tableau, cards, evaluation, complete, eligibility }) => ({
        id: tableau.id,
        name: tableau.name,
        createdAt: tableau.created_at.toISOString(),
        complete,
        total: tableau.score,
        alignment: evaluation.alignment,
        eligibility,
        badge: badgesByTableauId.get(tableau.id) ?? null,
        cards: listedCards(cards, base.noms, base.cardBadges),
      }));

      return { items };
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
