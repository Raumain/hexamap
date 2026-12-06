import { Elysia, t } from 'elysia';
import { HttpError } from '../lib/http-error';
import { listRegions, loadDepartment, loadRegion } from '../services/geo';

/**
 * Les pages géographiques, **publiques** : un moteur n'a pas de session, et le
 * référentiel ne contient aucune donnée de joueur. Les codes sont validés par la
 * forme avant toute lecture ; un code inconnu répond `404`, jamais une page vide.
 */

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const rarityCountSchema = t.Object(
  { rarity: raritySchema, count: t.Integer() },
  { additionalProperties: false },
);

const communeSchema = t.Object(
  {
    code: t.String(),
    nom: t.String(),
    population: t.Integer(),
    rarity: raritySchema,
    score: t.Integer(),
  },
  { additionalProperties: false },
);

const departmentSummarySchema = t.Object(
  {
    code: t.String(),
    nom: t.String(),
    population: t.Integer(),
    communes: t.Integer(),
    byRarity: t.Array(rarityCountSchema),
  },
  { additionalProperties: false },
);

const regionSummarySchema = t.Object(
  {
    code: t.String(),
    nom: t.String(),
    departments: t.Integer(),
    communes: t.Integer(),
    byRarity: t.Array(rarityCountSchema),
  },
  { additionalProperties: false },
);

const regionDetailSchema = t.Object(
  {
    code: t.String(),
    nom: t.String(),
    byRarity: t.Array(rarityCountSchema),
    departments: t.Array(departmentSummarySchema),
    topCommunes: t.Array(communeSchema),
  },
  { additionalProperties: false },
);

const departmentDetailSchema = t.Object(
  {
    code: t.String(),
    nom: t.String(),
    population: t.Integer(),
    region: t.Object({ code: t.String(), nom: t.String() }, { additionalProperties: false }),
    byRarity: t.Array(rarityCountSchema),
    topCommunes: t.Array(communeSchema),
    neighbours: t.Array(
      t.Object({ code: t.String(), nom: t.String() }, { additionalProperties: false }),
    ),
  },
  { additionalProperties: false },
);

const errorSchema = t.Object(
  { code: t.String(), message: t.String() },
  { additionalProperties: false },
);

function toError(error: unknown): { status: 404; body: { code: string; message: string } } | null {
  if (error instanceof HttpError) {
    return { status: 404, body: { code: error.code, message: error.message } };
  }
  return null;
}

export const geoRoutes = new Elysia({ name: 'routes.geo' })
  .get('/geo/regions', async () => ({ regions: await listRegions() }), {
    response: {
      200: t.Object({ regions: t.Array(regionSummarySchema) }, { additionalProperties: false }),
    },
  })
  .get(
    '/geo/regions/:code',
    async ({ params, set }) => {
      try {
        return await loadRegion(params.code);
      } catch (error) {
        const mapped = toError(error);
        if (mapped === null) throw error;
        set.status = mapped.status;
        return mapped.body;
      }
    },
    {
      params: t.Object({ code: t.String({ pattern: '^[0-9]{2}$' }) }),
      response: { 200: regionDetailSchema, 404: errorSchema },
    },
  )
  .get(
    '/geo/departements/:code',
    async ({ params, set }) => {
      try {
        return await loadDepartment(params.code);
      } catch (error) {
        const mapped = toError(error);
        if (mapped === null) throw error;
        set.status = mapped.status;
        return mapped.body;
      }
    },
    {
      params: t.Object({ code: t.String({ pattern: '^([0-9]{2,3}|2[AB])$' }) }),
      response: { 200: departmentDetailSchema, 404: errorSchema },
    },
  );
