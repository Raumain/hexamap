import { Elysia, t } from 'elysia';
import { errorSchema } from '../lib/error-schema';
import { authPlugin } from '../middleware/auth';
import {
  loadDictionaryEntity,
  loadDictionaryLinks,
  searchDictionary,
} from '../services/dictionary';

/**
 * Le dictionnaire du référentiel — une lecture complète, réservée au développement.
 *
 * Aucune donnée de joueur, aucun tirage : les entités et leurs liens. Les volumes
 * (1 017 779 odonymes, 34 869 communes) interdisent toute liste complète : chaque
 * surface est paginée et le total est compté côté serveur.
 */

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

const entitySummarySchema = t.Object({
  category: categorySchema,
  refCode: t.String(),
  nom: t.String(),
  rarete: t.Union([raritySchema, t.Null()]),
  scoreBase: t.Union([t.Integer(), t.Null()]),
  population: t.Union([t.Integer(), t.Null()]),
  nbCommunes: t.Union([t.Integer(), t.Null()]),
  codeDepartement: t.Union([t.String(), t.Null()]),
  departementNom: t.Union([t.String(), t.Null()]),
  codeRegion: t.Union([t.String(), t.Null()]),
  regionNom: t.Union([t.String(), t.Null()]),
});

const rarityRowSchema = t.Object({
  rarity: raritySchema,
  score: t.Integer(),
  origin: t.Union([t.Literal('TIRAGE'), t.Literal('RENOVATION')]),
  fusion: t.Union([t.Object({ target: raritySchema, score: t.Integer() }), t.Null()]),
});

const linkKindSchema = t.Union([t.Literal('COMMUNE'), t.Literal('RUE'), t.Literal('DEPARTEMENT')]);

const paginationQuery = {
  limit: t.Optional(t.Integer({ minimum: 1, maximum: 50 })),
  offset: t.Optional(t.Integer({ minimum: 0 })),
};

const DEFAULT_LIMIT = 25;

export const dictionaryRoutes = new Elysia({ name: 'routes.dictionary', prefix: '/dictionary' })
  .use(authPlugin)
  .get(
    '/search',
    async ({ query }) => {
      const limit = query.limit ?? DEFAULT_LIMIT;
      const offset = query.offset ?? 0;
      const page = await searchDictionary(query.category, {
        q: query.q ?? '',
        limit,
        offset,
      });
      return { items: page.items, total: page.total, limit, offset };
    },
    {
      query: t.Object({
        category: categorySchema,
        q: t.Optional(t.String()),
        ...paginationQuery,
      }),
      response: {
        200: t.Object({
          items: t.Array(entitySummarySchema),
          total: t.Integer(),
          limit: t.Integer(),
          offset: t.Integer(),
        }),
      },
    },
  )
  .get(
    '/:category/:refCode',
    async ({ params }) => loadDictionaryEntity(params.category, params.refCode),
    {
      params: t.Object({ category: categorySchema, refCode: t.String() }),
      response: {
        200: t.Object({ entity: entitySummarySchema, rarityRows: t.Array(rarityRowSchema) }),
        404: errorSchema,
      },
    },
  )
  .get(
    '/:category/:refCode/links',
    async ({ params, query }) => {
      const limit = query.limit ?? DEFAULT_LIMIT;
      const offset = query.offset ?? 0;
      return loadDictionaryLinks(params.category, params.refCode, {
        q: query.q ?? '',
        limit,
        offset,
      });
    },
    {
      params: t.Object({ category: categorySchema, refCode: t.String() }),
      query: t.Object({ q: t.Optional(t.String()), ...paginationQuery }),
      response: {
        200: t.Object({
          kind: linkKindSchema,
          total: t.Integer(),
          limit: t.Integer(),
          offset: t.Integer(),
          items: t.Array(entitySummarySchema),
        }),
        404: errorSchema,
      },
    },
  );
