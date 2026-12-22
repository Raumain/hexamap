import { Elysia, t } from 'elysia';
import { authPlugin } from '../middleware/auth';
import {
  listRefCommunes,
  listRefDepartements,
  listRefOdonymes,
  listRefRegions,
} from '../services/ref';

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const regionSchema = t.Object({ code: t.String(), nom: t.String() });

const departementSchema = t.Object({
  code: t.String(),
  nom: t.String(),
  codeRegion: t.String(),
});

const communeSchema = t.Object({
  codeInsee: t.String(),
  nom: t.String(),
  codeDepartement: t.String(),
  codeRegion: t.String(),
  population: t.Integer(),
  rarete: raritySchema,
});

const odonymeSchema = t.Object({
  id: t.String(),
  nom: t.String(),
  nbCommunes: t.Integer(),
  rarete: raritySchema,
});

export const refRoutes = new Elysia({ name: 'routes.ref', prefix: '/ref' })
  .use(authPlugin)
  .get('/regions', async () => ({ items: await listRefRegions() }), {
    response: { 200: t.Object({ items: t.Array(regionSchema) }) },
  })
  .get('/departements', async ({ query }) => ({ items: await listRefDepartements(query.region) }), {
    query: t.Object({ region: t.Optional(t.String()) }),
    response: { 200: t.Object({ items: t.Array(departementSchema) }) },
  })
  .get(
    '/communes',
    async ({ query }) => {
      const limit = Math.min(query.limit ?? 20, 50);
      const items = await listRefCommunes({
        q: query.q,
        departement: query.departement,
        limit,
      });
      return { items };
    },
    {
      query: t.Object({
        q: t.Optional(t.String()),
        departement: t.Optional(t.String()),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: 50 })),
      }),
      response: { 200: t.Object({ items: t.Array(communeSchema) }) },
    },
  )
  .get(
    '/odonymes',
    async ({ query }) => {
      const limit = Math.min(query.limit ?? 20, 50);
      const items = await listRefOdonymes({ q: query.q, limit });
      return { items };
    },
    {
      query: t.Object({
        q: t.Optional(t.String()),
        limit: t.Optional(t.Integer({ minimum: 1, maximum: 50 })),
      }),
      response: { 200: t.Object({ items: t.Array(odonymeSchema) }) },
    },
  );
