import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { listRegions, loadCommuneSeo, loadDepartment, loadRegion } from '../services/geo';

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

const chroniqueSchema = t.Object(
  {
    resume: t.String(),
    faits: t.Array(
      t.Object({ label: t.String(), valeur: t.String() }, { additionalProperties: false }),
    ),
    sourceTitre: t.Union([t.String(), t.Null()]),
    sourceUrl: t.String(),
    licence: t.String(),
  },
  { additionalProperties: false },
);

const communeSeoDetailSchema = t.Object(
  {
    code: t.String(),
    nom: t.String(),
    population: t.Integer(),
    rarity: raritySchema,
    score: t.Integer(),
    codeDepartement: t.String(),
    nomDepartement: t.String(),
    codeRegion: t.String(),
    nomRegion: t.String(),
    chronique: t.Union([chroniqueSchema, t.Null()]),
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
  )
  .get(
    '/geo/communes/:code',
    async ({ params, set }) => {
      try {
        const commune = await loadCommuneSeo(db, params.code);
        if (commune === null) {
          throw new HttpError(
            404,
            'COMMUNE_NOT_FOUND',
            "Cette commune n'existe pas dans le référentiel.",
          );
        }
        return commune;
      } catch (error) {
        const mapped = toError(error);
        if (mapped === null) throw error;
        set.status = mapped.status;
        return mapped.body;
      }
    },
    {
      params: t.Object({ code: t.String({ pattern: '^([0-9]{5}|2[AB][0-9]{3})$' }) }),
      response: { 200: communeSeoDetailSchema, 404: errorSchema },
    },
  );
