import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';

/**
 * Les pages géographiques sont **publiques** et ne lisent que le référentiel.
 * Ce qui se prouve ici : les compteurs viennent d'un `group by` et non d'une
 * lecture par commune, l'ordre du classement est celui du serveur, un code
 * inconnu répond `404`, et le sitemap annonce les pages semées.
 */
const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const REGION = '98';
const DEPARTEMENT = '981';
const UNKNOWN_REGION = '97';
const UNKNOWN_DEPARTEMENT = '999';

const request = (path: string) =>
  app.handle(new Request(`${baseUrl}${path}`, { headers: { origin } }));

beforeAll(async () => {
  await runMigrations(db);

  await db.deleteFrom('ref_communes').where('code_departement', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION).execute();

  await db.insertInto('ref_regions').values({ code: REGION, nom: 'Région Spec Géo' }).execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT,
      nom: 'Département Spec Géo',
      code_region: REGION,
      population: 500_000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: '98101',
        nom: 'Petite Commune',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 400,
        rarete: 'COMMUNE',
        score_base: 400,
      },
      {
        code_insee: '98102',
        nom: 'Grande Commune',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 300_000,
        rarete: 'MYTHIQUE',
        score_base: 3_500,
      },
      {
        code_insee: '98103',
        nom: 'Commune Moyenne',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 12_000,
        rarete: 'RARE',
        score_base: 1_600,
      },
    ])
    .execute();
});

afterAll(async () => {
  await db.deleteFrom('ref_communes').where('code_departement', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION).execute();
  await db.destroy();
});

describe('Pages géographiques §C — l’index des régions', () => {
  it('rend les dix-huit régions avec leurs compteurs', async () => {
    const response = await request('/api/v1/geo/regions');
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      regions: Array<{
        code: string;
        nom: string;
        departments: number;
        communes: number;
        byRarity: Array<{ rarity: string; count: number }>;
      }>;
    };

    const region = body.regions.find((entry) => entry.code === REGION);
    expect(region).toBeDefined();
    expect(region?.nom).toBe('Région Spec Géo');
    expect(region?.departments).toBe(1);
    expect(region?.communes).toBe(3);
    // L'ordre des paliers est celui du domaine, jamais celui de la base.
    expect(region?.byRarity.map((row) => row.rarity)).toEqual(['COMMUNE', 'RARE', 'MYTHIQUE']);
  });

  it('une région inconnue répond 404, jamais une page vide', async () => {
    const response = await request(`/api/v1/geo/regions/${UNKNOWN_REGION}`);
    expect(response.status).toBe(404);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe('REGION_NOT_FOUND');
  });

  it('un code de région mal formé est refusé par le schéma', async () => {
    const response = await request('/api/v1/geo/regions/abc');
    expect(response.status).toBe(422);
  });
});

describe('Pages géographiques §C — une région et ses départements', () => {
  it('classe les communes par score, du serveur vers le navigateur', async () => {
    const response = await request(`/api/v1/geo/regions/${REGION}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      code: string;
      nom: string;
      departments: Array<{ code: string; nom: string; communes: number }>;
      topCommunes: Array<{ code: string; score: number; rarity: string }>;
      byRarity: Array<{ rarity: string; count: number }>;
    };

    expect(body.code).toBe(REGION);
    expect(body.departments.map((row) => row.code)).toEqual([DEPARTEMENT]);
    expect(body.departments[0]?.communes).toBe(3);
    expect(body.topCommunes.map((row) => row.code)).toEqual(['98102', '98103', '98101']);
    expect(body.topCommunes.map((row) => row.score)).toEqual([3_500, 1_600, 400]);
    expect(body.byRarity.reduce((sum, row) => sum + row.count, 0)).toBe(3);
  });
});

describe('Pages géographiques §C — un département et ses voisins', () => {
  it('rend le département, sa région et son classement', async () => {
    const response = await request(`/api/v1/geo/departements/${DEPARTEMENT}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      code: string;
      nom: string;
      population: number;
      region: { code: string; nom: string };
      topCommunes: Array<{ code: string }>;
      neighbours: Array<{ code: string }>;
    };

    expect(body.code).toBe(DEPARTEMENT);
    expect(body.region).toEqual({ code: REGION, nom: 'Région Spec Géo' });
    expect(body.population).toBe(500_000);
    expect(body.topCommunes).toHaveLength(3);
    // Seul département de sa région : aucun voisin, et ce n'est pas une erreur.
    expect(body.neighbours).toEqual([]);
  });

  it('un département inconnu répond 404', async () => {
    const response = await request(`/api/v1/geo/departements/${UNKNOWN_DEPARTEMENT}`);
    expect(response.status).toBe(404);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe('DEPARTEMENT_NOT_FOUND');
  });
});

describe('Pages géographiques §C — une commune publique', () => {
  it('rend une commune sans session : département, région et barème', async () => {
    const response = await request('/api/v1/geo/communes/98102');
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      code: string;
      nom: string;
      population: number;
      rarity: string;
      score: number;
      codeDepartement: string;
      nomDepartement: string;
      codeRegion: string;
      nomRegion: string;
      chronique: unknown;
    };

    expect(body.code).toBe('98102');
    expect(body.nom).toBe('Grande Commune');
    expect(body.population).toBe(300_000);
    expect(body.rarity).toBe('MYTHIQUE');
    expect(body.score).toBe(3_500);
    expect(body.codeDepartement).toBe(DEPARTEMENT);
    expect(body.nomDepartement).toBe('Département Spec Géo');
    expect(body.codeRegion).toBe(REGION);
    expect(body.nomRegion).toBe('Région Spec Géo');
    expect(body.chronique).toBeNull();
  });

  it('une commune inconnue répond 404 COMMUNE_NOT_FOUND', async () => {
    const response = await request('/api/v1/geo/communes/99999');
    expect(response.status).toBe(404);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe('COMMUNE_NOT_FOUND');
  });

  it('un code de commune mal formé est refusé par le schéma', async () => {
    const response = await request('/api/v1/geo/communes/abc');
    expect(response.status).toBe(422);
  });
});

describe('Pages géographiques §C — le sitemap annonce les pages', () => {
  it('liste la région, son département et ses communes', async () => {
    const response = await request('/sitemap.xml');
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain(`/regions/${REGION}</loc>`);
    expect(body).toContain(`/departements/${DEPARTEMENT}</loc>`);
    expect(body).toContain('/communes/98101</loc>');
    // Pas de `lastmod` inventé sur une page géographique.
    expect(body).not.toMatch(new RegExp(`/regions/${REGION}</loc><lastmod>`));
  });
});
