import type { Rarity } from '@hexamap/db';
import {
  COMMUNE_INSEE_CODE,
  COMMUNE_PAGE_RARITIES,
  type GeoCommunePoolEntry,
  type GeoStats,
  isCommunePage,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import type { Executor } from './draw';

/**
 * Les pages géographiques : le référentiel public, enrichi par le barème.
 *
 * **Aucune donnée personnelle n'est exposée.** `user_id` n'est lu que par
 * l'agrégat `count(distinct user_id)` sur `user_cards` (cartes `COMMUNE`
 * uniquement), aux côtés de `count(distinct ref_code)` : jamais un identifiant
 * dans une réponse, jamais `grid`, `treasure_index` ni `locked`. Ces deux maps
 * globales sont calculées en deux requêtes groupées, mises en cache dix
 * minutes, et un échec se dégrade en `stats: null` sans jamais répondre `500`.
 *
 * Les totaux viennent de `group by`, jamais d'un `count` par ligne : une région
 * de 900 communes se lit en trois instructions, pas en neuf cents.
 */

export interface GeoRarityCount {
  rarity: Rarity;
  count: number;
}

export interface GeoCommune {
  code: string;
  nom: string;
  population: number;
  rarity: Rarity;
  score: number;
}

export interface GeoDepartmentSummary {
  code: string;
  nom: string;
  population: number;
  communes: number;
  byRarity: GeoRarityCount[];
}

export interface GeoRegionSummary {
  code: string;
  nom: string;
  departments: number;
  communes: number;
  byRarity: GeoRarityCount[];
}

export interface GeoRegionDetail {
  code: string;
  nom: string;
  byRarity: GeoRarityCount[];
  departments: GeoDepartmentSummary[];
  topCommunes: GeoCommune[];
  stats: GeoStats | null;
}

export interface GeoDepartmentDetail {
  code: string;
  nom: string;
  population: number;
  region: { code: string; nom: string };
  byRarity: GeoRarityCount[];
  topCommunes: GeoCommune[];
  neighbours: Array<{ code: string; nom: string }>;
  stats: GeoStats | null;
}

/** Une fiche commune de l'échantillon public, avec son territoire et ses voisines. */
export interface GeoCommuneDetail {
  code: string;
  nom: string;
  population: number;
  rarity: Rarity;
  score: number;
  departement: { code: string; nom: string };
  region: { code: string; nom: string };
  neighbours: GeoCommune[];
}

/** Borne du voisinage : six communes suffisent à la fiche et à son maillage. */
const COMMUNE_NEIGHBOURS_LIMIT = 6;

/** Les six paliers, dans l'ordre du domaine : une réponse ne varie pas d'ordre. */
const RARITY_ORDER: readonly Rarity[] = [
  'COMMUNE',
  'INHABITUELLE',
  'RARE',
  'EPIQUE',
  'LEGENDAIRE',
  'MYTHIQUE',
];

/* ------------------------------------------------------------------------- *
 * Les agrégats de découverte : deux maps globales, deux requêtes groupées.
 * ------------------------------------------------------------------------- */

const STATS_TTL_MS = 10 * 60 * 1000;
const EMPTY_STATS: GeoStats = { players: 0, communesDiscovered: 0 };

export interface GeoStatsMaps {
  byDepartment: Map<string, GeoStats>;
  byRegion: Map<string, GeoStats>;
}

interface CachedStats {
  at: number;
  maps: GeoStatsMaps;
}

let statsCache: CachedStats | null = null;
let statsPending: Promise<GeoStatsMaps> | null = null;
let statsGeneration = 0;

async function aggregateBy(
  column: 'code_departement' | 'code_region',
): Promise<Map<string, GeoStats>> {
  const rows = await db
    .selectFrom('user_cards as uc')
    .innerJoin('ref_communes as c', 'c.code_insee', 'uc.ref_code')
    .where('uc.category', '=', 'COMMUNE')
    .select(`c.${column} as code`)
    .select((eb) => eb.fn.count<string>('uc.user_id').distinct().as('players'))
    .select((eb) => eb.fn.count<string>('uc.ref_code').distinct().as('communesDiscovered'))
    .groupBy(`c.${column}`)
    .execute();

  return new Map(
    rows.map((row) => [
      row.code,
      {
        players: Number(row.players),
        communesDiscovered: Number(row.communesDiscovered),
      },
    ]),
  );
}

async function loadStatsMaps(): Promise<GeoStatsMaps> {
  const [byDepartment, byRegion] = await Promise.all([
    aggregateBy('code_departement'),
    aggregateBy('code_region'),
  ]);
  return { byDepartment, byRegion };
}

/**
 * Les lectures d'agrégat, groupées pour qu'une panne puisse être simulée sans
 * toucher au référentiel : la spec de dégradation remplace celle-ci et attend
 * `stats: null`, jamais un `500`.
 */
const statsSource = { loadStatsMaps };

/** Remplace temporairement la lecture des agrégats ; renvoie la restauration. Réservé aux specs. */
export function setGeoStatsSource(overrides: Partial<typeof statsSource>): () => void {
  const saved = { ...statsSource };
  Object.assign(statsSource, overrides);
  resetGeoStatsCache();
  return () => {
    Object.assign(statsSource, saved);
    resetGeoStatsCache();
  };
}

/** Vide le cache et la promesse en cours : au déploiement, et dans les specs qui sèment des cartes. */
export function resetGeoStatsCache(): void {
  statsGeneration += 1;
  statsCache = null;
  statsPending = null;
}

function loadStatsMapsCached(): Promise<GeoStatsMaps> {
  const now = Date.now();
  if (statsCache !== null && now - statsCache.at < STATS_TTL_MS) {
    return Promise.resolve(statsCache.maps);
  }
  // Une seule paire de requêtes à froid : les appelants simultanés partagent la
  // promesse en cours plutôt que de relancer l'agrégat (pas de thundering herd).
  if (statsPending !== null) return statsPending;

  const generation = statsGeneration;
  const pending = statsSource.loadStatsMaps().then(
    (maps) => {
      if (statsGeneration === generation) {
        statsCache = { at: Date.now(), maps };
        statsPending = null;
      }
      return maps;
    },
    (error) => {
      // Un échec n'est jamais mis en cache : la requête suivante réessaie.
      if (statsGeneration === generation) statsPending = null;
      throw error;
    },
  );
  statsPending = pending;
  return pending;
}

async function statsFor(scope: 'region' | 'departement', code: string): Promise<GeoStats | null> {
  try {
    const maps = await loadStatsMapsCached();
    const value = scope === 'region' ? maps.byRegion.get(code) : maps.byDepartment.get(code);
    return value ?? EMPTY_STATS;
  } catch (error) {
    console.warn('[geo] agrégat des cartes indisponible', error);
    return null;
  }
}

function sortRarities(rows: Array<{ rarete: Rarity; count: string }>): GeoRarityCount[] {
  const byRarity = new Map(rows.map((row) => [row.rarete, Number(row.count)]));
  return RARITY_ORDER.flatMap((rarity) => {
    const count = byRarity.get(rarity);
    return count === undefined ? [] : [{ rarity, count }];
  });
}

function totalOf(rows: GeoRarityCount[]): number {
  return rows.reduce((sum, row) => sum + row.count, 0);
}

export async function listRegions(): Promise<GeoRegionSummary[]> {
  const [regions, departmentCounts, communeCounts] = await Promise.all([
    db.selectFrom('ref_regions').select(['code', 'nom']).orderBy('nom', 'asc').execute(),
    db
      .selectFrom('ref_departements')
      .select(['code_region'])
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .groupBy('code_region')
      .execute(),
    db
      .selectFrom('ref_communes')
      .select(['code_region', 'rarete'])
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .groupBy(['code_region', 'rarete'])
      .execute(),
  ]);

  const departmentsByRegion = new Map(
    departmentCounts.map((row) => [row.code_region, Number(row.count)]),
  );
  const raritiesByRegion = new Map<string, Array<{ rarete: Rarity; count: string }>>();
  for (const row of communeCounts) {
    const list = raritiesByRegion.get(row.code_region) ?? [];
    list.push({ rarete: row.rarete, count: row.count });
    raritiesByRegion.set(row.code_region, list);
  }

  return regions.map((region) => {
    const byRarity = sortRarities(raritiesByRegion.get(region.code) ?? []);
    return {
      code: region.code,
      nom: region.nom,
      departments: departmentsByRegion.get(region.code) ?? 0,
      communes: totalOf(byRarity),
      byRarity,
    };
  });
}

export async function loadRegion(code: string): Promise<GeoRegionDetail> {
  const region = await db
    .selectFrom('ref_regions')
    .select(['code', 'nom'])
    .where('code', '=', code)
    .executeTakeFirst();

  if (region === undefined) {
    throw new HttpError(404, 'REGION_NOT_FOUND', "Cette région n'existe pas dans le référentiel.");
  }

  const [departments, communeCounts, topCommunes, stats] = await Promise.all([
    db
      .selectFrom('ref_departements')
      .select(['code', 'nom', 'population'])
      .where('code_region', '=', code)
      .orderBy('nom', 'asc')
      .execute(),
    db
      .selectFrom('ref_communes')
      .select(['code_departement', 'rarete'])
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('code_region', '=', code)
      .groupBy(['code_departement', 'rarete'])
      .execute(),
    db
      .selectFrom('ref_communes')
      .select(['code_insee', 'nom', 'population', 'rarete', 'score_base'])
      .where('code_region', '=', code)
      .orderBy('score_base', 'desc')
      .orderBy('code_insee', 'asc')
      .limit(10)
      .execute(),
    statsFor('region', code),
  ]);

  const byDepartment = new Map<string, Array<{ rarete: Rarity; count: string }>>();
  for (const row of communeCounts) {
    const list = byDepartment.get(row.code_departement) ?? [];
    list.push({ rarete: row.rarete, count: row.count });
    byDepartment.set(row.code_departement, list);
  }

  const departmentSummaries = departments.map((department) => {
    const byRarity = sortRarities(byDepartment.get(department.code) ?? []);
    return {
      code: department.code,
      nom: department.nom,
      population: department.population,
      communes: totalOf(byRarity),
      byRarity,
    };
  });

  return {
    code: region.code,
    nom: region.nom,
    byRarity: communeCounts.length === 0 ? [] : sortRarities(communeCounts),
    departments: departmentSummaries,
    topCommunes: topCommunes.map(toCommune),
    stats,
  };
}

export async function loadDepartment(code: string): Promise<GeoDepartmentDetail> {
  const department = await db
    .selectFrom('ref_departements')
    .select(['code', 'nom', 'population', 'code_region'])
    .where('code', '=', code)
    .executeTakeFirst();

  if (department === undefined) {
    throw new HttpError(
      404,
      'DEPARTEMENT_NOT_FOUND',
      "Ce département n'existe pas dans le référentiel.",
    );
  }

  const [region, rarityRows, topCommunes, neighbours, stats] = await Promise.all([
    db
      .selectFrom('ref_regions')
      .select(['code', 'nom'])
      .where('code', '=', department.code_region)
      .executeTakeFirst(),
    db
      .selectFrom('ref_communes')
      .select(['rarete'])
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('code_departement', '=', code)
      .groupBy('rarete')
      .execute(),
    db
      .selectFrom('ref_communes')
      .select(['code_insee', 'nom', 'population', 'rarete', 'score_base'])
      .where('code_departement', '=', code)
      .orderBy('score_base', 'desc')
      .orderBy('code_insee', 'asc')
      .limit(20)
      .execute(),
    db
      .selectFrom('ref_departements')
      .select(['code', 'nom'])
      .where('code_region', '=', department.code_region)
      .where('code', '!=', code)
      .orderBy('nom', 'asc')
      .execute(),
    statsFor('departement', code),
  ]);

  if (region === undefined) {
    throw new HttpError(404, 'REGION_NOT_FOUND', 'La région de ce département est absente.');
  }

  return {
    code: department.code,
    nom: department.nom,
    population: department.population,
    region,
    byRarity: sortRarities(rarityRows),
    topCommunes: topCommunes.map(toCommune),
    neighbours,
    stats,
  };
}

function toCommune(row: {
  code_insee: string;
  nom: string;
  population: number;
  rarete: Rarity;
  score_base: number;
}): GeoCommune {
  return {
    code: row.code_insee,
    nom: row.nom,
    population: row.population,
    rarity: row.rarete,
    score: row.score_base,
  };
}

/**
 * Une fiche commune : deux lectures bornées au plus — la commune et ses parents
 * (un `where code_insee = …`, clé primaire), puis ses voisines les plus proches
 * (un seul tri sur `ref_communes`, `limit 6`, aucun N+1). Une commune inconnue
 * ou hors échantillon (`isCommunePage`) répond `404` : aucune page mince n'est
 * jamais servie.
 */
export async function loadCommunePage(code: string): Promise<GeoCommuneDetail> {
  if (!COMMUNE_INSEE_CODE.test(code)) {
    throw new HttpError(404, 'COMMUNE_NOT_FOUND', "Cette commune n'a pas de fiche publique.");
  }

  const row = await db
    .selectFrom('ref_communes as c')
    .innerJoin('ref_departements as d', 'd.code', 'c.code_departement')
    .innerJoin('ref_regions as r', 'r.code', 'c.code_region')
    .select([
      'c.code_insee',
      'c.nom',
      'c.population',
      'c.rarete',
      'c.score_base',
      'c.latitude',
      'c.longitude',
      'd.code as departement_code',
      'd.nom as departement_nom',
      'r.code as region_code',
      'r.nom as region_nom',
    ])
    .where('c.code_insee', '=', code)
    .executeTakeFirst();

  if (row === undefined || !isCommunePage(row.code_insee, row.rarete)) {
    throw new HttpError(404, 'COMMUNE_NOT_FOUND', "Cette commune n'a pas de fiche publique.");
  }

  // Une commune sans coordonnées n'a pas de voisinage calculable : la fiche
  // reste valide, sans inventer de distance. Le tri utilise la clé primaire en
  // second pour rester total et déterministe.
  let neighbours: GeoCommune[] = [];
  if (row.latitude !== null && row.longitude !== null) {
    const cosLatitude = Math.cos((row.latitude * Math.PI) / 180);
    const rows = await db
      .selectFrom('ref_communes')
      .select(['code_insee', 'nom', 'population', 'rarete', 'score_base'])
      .where('code_insee', '!=', row.code_insee)
      .where('latitude', 'is not', null)
      .where('longitude', 'is not', null)
      .orderBy(
        sql`power(latitude - ${row.latitude}, 2) + power((longitude - ${row.longitude}) * ${cosLatitude}, 2)`,
        'asc',
      )
      .orderBy('code_insee', 'asc')
      .limit(COMMUNE_NEIGHBOURS_LIMIT)
      .execute();
    neighbours = rows.map(toCommune);
  }

  return {
    code: row.code_insee,
    nom: row.nom,
    population: row.population,
    rarity: row.rarete,
    score: row.score_base,
    departement: { code: row.departement_code, nom: row.departement_nom },
    region: { code: row.region_code, nom: row.region_nom },
    neighbours,
  };
}

/**
 * Les codes INSEE qui portent une fiche publique — l'échantillon exact du
 * sitemap et du prérendu. La requête est bornée par la rareté (`rarete in …`),
 * puis `isCommunePage` vérifie rareté et format INSEE pour écarter les fixtures
 * non publiques.
 */
export async function listCommunePageCodes(): Promise<string[]> {
  const rows = await db
    .selectFrom('ref_communes')
    .select(['code_insee', 'rarete'])
    .where('rarete', 'in', [...COMMUNE_PAGE_RARITIES])
    .orderBy('code_insee', 'asc')
    .execute();
  return rows
    .filter((row) => isCommunePage(row.code_insee, row.rarete))
    .map((row) => row.code_insee);
}

/**
 * Le pool des Défis du Cadastre : toutes les communes peuplées, avec le nom de
 * leur département. Tri stable par `code_insee`, aucune fonction aléatoire SQL :
 * le tirage reste dans `createQuestionSet`.
 */
export async function loadChallengeCommunes(exec: Executor): Promise<GeoCommunePoolEntry[]> {
  const rows = await exec
    .selectFrom('ref_communes')
    .innerJoin('ref_departements', 'ref_departements.code', 'ref_communes.code_departement')
    .select((eb) => [
      eb.ref('ref_communes.code_insee').as('code_insee'),
      eb.ref('ref_communes.nom').as('nom'),
      eb.ref('ref_communes.code_departement').as('code_departement'),
      eb.ref('ref_communes.code_region').as('code_region'),
      eb.ref('ref_communes.population').as('population'),
      eb.ref('ref_departements.nom').as('code_departement_nom'),
    ])
    .where('ref_communes.population', '>', 0)
    .orderBy('ref_communes.code_insee', 'asc')
    .execute();

  return rows.map((row) => ({
    codeInsee: row.code_insee,
    nom: row.nom,
    codeDepartement: row.code_departement,
    codeDepartementNom: row.code_departement_nom,
    population: row.population,
  }));
}

/** Les codes des pages géographiques, pour le sitemap : deux colonnes, aucune jointure. */
export async function listGeoIndex(): Promise<{
  regions: Array<{ code: string }>;
  departements: Array<{ code: string }>;
}> {
  const [regions, departements] = await Promise.all([
    db.selectFrom('ref_regions').select('code').orderBy('code', 'asc').execute(),
    db.selectFrom('ref_departements').select('code').orderBy('code', 'asc').execute(),
  ]);

  return { regions, departements };
}
