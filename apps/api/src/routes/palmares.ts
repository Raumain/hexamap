import { type IsoWeek, PALMARES_LIMIT_DEFAULT, PALMARES_LIMIT_MAX } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';
import { loadPalmares, loadPalmaresDay, loadPalmaresTheme } from '../services/palmares';
import { badgeSchema } from './cards';

export const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

const unauthorized = { code: 'UNAUTHORIZED', message: 'Non authentifié' };

const categorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
]);

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

export const palmaresCardSchema = t.Object(
  {
    // `null` pour une carte fusionnée : le web n'a alors aucun lien à construire.
    cardId: t.Union([t.String(), t.Null()]),
    category: categorySchema,
    refCode: t.String(),
    nom: t.String(),
    rarity: raritySchema,
    score: t.Integer(),
    blasonUrl: t.Union([t.String(), t.Null()]),
    blasonCredit: t.Union([t.String(), t.Null()]),
    badge: t.Union([badgeSchema, t.Null()]),
  },
  { additionalProperties: false },
);

export const playerSchema = t.Object(
  {
    id: t.String(),
    pseudo: t.String(),
    profilePublic: t.Boolean(),
    // Le titre est déjà résolu en libellé par le service : jamais une clé.
    title: t.Union([t.String(), t.Null()]),
  },
  { additionalProperties: false },
);

const palmaresEntrySchema = t.Object(
  {
    rank: t.Integer(),
    tableauId: t.String(),
    name: t.String(),
    score: t.Integer(),
    createdAt: t.String(),
    yours: t.Boolean(),
    player: playerSchema,
    cards: t.Array(palmaresCardSchema),
    card: t.Union([palmaresCardSchema, t.Null()]),
  },
  { additionalProperties: false },
);

const palmaresThemeSlotSchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
]);

const palmaresThemeConstraintSchema = t.Object(
  {
    slot: palmaresThemeSlotSchema,
    letters: t.Array(t.String()),
  },
  { additionalProperties: false },
);

const palmaresThemeSchema = t.Object(
  { constraints: t.Array(palmaresThemeConstraintSchema) },
  { additionalProperties: false },
);

/**
 * Une seule forme pour les trois échelles. `week` et ses bornes sont toujours
 * présents — un jour appartient à une semaine ISO —, `day` et ses bornes ne le
 * sont que pour `period=day`, et `theme` n'est renseigné que pour `period=theme`.
 * Le type Eden reste ainsi compatible avec le classement hebdomadaire déjà
 * consommé par le web.
 */
const palmaresSchema = t.Object(
  {
    period: t.Union([t.Literal('week'), t.Literal('day'), t.Literal('theme')]),
    week: t.String(),
    weekStart: t.String(),
    weekEnd: t.String(),
    day: t.Union([t.String(), t.Null()]),
    dayStart: t.Union([t.String(), t.Null()]),
    dayEnd: t.Union([t.String(), t.Null()]),
    current: t.Boolean(),
    theme: t.Union([palmaresThemeSchema, t.Null()]),
    total: t.Integer(),
    items: t.Array(palmaresEntrySchema),
  },
  { additionalProperties: false },
);

/**
 * Le Palmarès du jeu, à trois échelles.
 *
 * - `period=week` (défaut) : une entrée par joueur, son meilleur tableau éligible
 *   de la semaine ISO, lu depuis `tableaux.score` figé ;
 * - `period=theme` : la même semaine filtrée par le thème hebdomadaire stocké,
 *   qualification vérifiée avant le choix du meilleur tableau par joueur ;
 * - `period=day` : tous les joueurs ayant gratté le jour UTC, chacun avec sa
 *   meilleure carte lue par `ticket_reveals`, triés par score décroissant. Aucun
 *   plafond : `limit` ne s'applique qu'à la semaine. Seul le règlement se
 *   restreint aux ex æquo du sommet, et il ne lit jamais cette route.
 *
 * `422` n'est **pas** dans la table `response` : il vient de la validation de
 * `query` par Elysia (`limit` hors `1..100`), avant tout accès à la base, et
 * `packages/spec/src/palmares.spec.ts` le fige.
 */
export const palmaresRoutes = new Elysia({ name: 'routes.palmares', prefix: '/palmares' })
  .use(authPlugin)
  .get(
    '/',
    async ({ user, query, set }) => {
      if (!user) {
        set.status = 401;
        return unauthorized;
      }

      if (query.period === 'day') {
        return loadPalmaresDay(new Date(), user.id);
      }

      const hasYear = query.year !== undefined;
      const hasWeek = query.week !== undefined;
      if (hasYear !== hasWeek) {
        set.status = 400;
        return {
          code: 'PALMARES_INVALID_WEEK',
          message: 'Indiquez l’année et la semaine, ou ni l’une ni l’autre.',
        };
      }

      let isoWeek: IsoWeek | null = null;
      if (query.year !== undefined && query.week !== undefined) {
        isoWeek = { year: query.year, week: query.week };
      }

      try {
        const limit = query.limit ?? PALMARES_LIMIT_DEFAULT;
        if (query.period === 'theme') {
          return await loadPalmaresTheme(isoWeek, limit, user.id);
        }
        return await loadPalmares(isoWeek, limit, user.id);
      } catch (error) {
        if (error instanceof HttpError) {
          set.status = error.status;
          return { code: error.code, message: error.message };
        }
        throw error;
      }
    },
    {
      query: t.Object({
        period: t.Optional(t.Union([t.Literal('week'), t.Literal('day'), t.Literal('theme')])),
        year: t.Optional(t.Integer({ minimum: 1970, maximum: 2999 })),
        week: t.Optional(t.Integer({ minimum: 1, maximum: 53 })),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: PALMARES_LIMIT_MAX })),
      }),
      response: {
        200: palmaresSchema,
        400: errorSchema,
        401: errorSchema,
      },
    },
  );
