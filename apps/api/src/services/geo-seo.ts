import {
  COMMUNE_INSEE_CODE,
  COMMUNE_PAGE_RARITIES,
  communePageMeta,
  departementOgImagePath,
  isCommunePage,
  type Rarity,
  regionOgImagePath,
  type SeoPageMeta,
} from '@hexamap/shared';
import { db } from '../db';

/**
 * Le titre servi pour une page géographique.
 *
 * Une page de région doit s'appeler « Finistère — les communes et leur rareté — Hexamap »,
 * pas « Une région — Hexamap » : c'est la moitié de son intérêt. Le nom vit en
 * base, et `buildSeoHead` est synchrone — le descripteur est donc résolu **ici**,
 * avant l'injection, puis réutilisé.
 *
 * L'index (nom + nombre de communes, 119 lignes) est gardé **dix minutes** : un
 * import de référentiel ne change pas un nom en cours de journée, et une
 * navigation HTML ne doit pas coûter deux lectures.
 */

const CACHE_TTL_MS = 10 * 60 * 1000;

interface GeoName {
  nom: string;
  communes: number;
}

interface GeoIndex {
  at: number;
  regions: Map<string, GeoName>;
  departements: Map<string, GeoName>;
}

interface CommuneSeoInfo {
  code: string;
  nom: string;
  population: number;
  rarity: Rarity;
  score: number;
  departement: { code: string; nom: string };
  region: { code: string; nom: string };
}

interface CommuneIndex {
  at: number;
  byCode: Map<string, CommuneSeoInfo>;
}

let index: GeoIndex | null = null;
let communeIndex: CommuneIndex | null = null;

/** Vide l'index géographique mémorisé (déploiement, specs qui sèment le référentiel). */
export function resetGeoSeoCache(): void {
  index = null;
  communeIndex = null;
}

async function loadIndex(): Promise<GeoIndex> {
  if (index !== null && Date.now() - index.at < CACHE_TTL_MS) return index;

  const [regions, departements, counts] = await Promise.all([
    db.selectFrom('ref_regions').select(['code', 'nom']).execute(),
    db.selectFrom('ref_departements').select(['code', 'nom']).execute(),
    db
      .selectFrom('ref_communes')
      .select(['code_region', 'code_departement'])
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .groupBy(['code_region', 'code_departement'])
      .execute(),
  ]);

  const byRegion = new Map<string, number>();
  const byDepartement = new Map<string, number>();
  for (const row of counts) {
    const count = Number(row.count);
    byRegion.set(row.code_region, (byRegion.get(row.code_region) ?? 0) + count);
    byDepartement.set(row.code_departement, count);
  }

  index = {
    at: Date.now(),
    regions: new Map(
      regions.map((row) => [row.code, { nom: row.nom, communes: byRegion.get(row.code) ?? 0 }]),
    ),
    departements: new Map(
      departements.map((row) => [
        row.code,
        { nom: row.nom, communes: byDepartement.get(row.code) ?? 0 },
      ]),
    ),
  };

  return index;
}

/**
 * L'index des seules communes dotées d'une fiche : l'échantillon est borné par
 * `isCommunePage` (rareté `LEGENDAIRE` ou `MYTHIQUE` et code INSEE valide —
 * mesuré en base de dev : 42 codes INSEE valides, 33 LÉGENDAIRE et 9 MYTHIQUE ;
 * les 4 lignes de fixtures e2e à code non INSEE sont écartées) et mémorisé dix
 * minutes. Une URL hors échantillon ne touche donc pas la base après le premier
 * chargement.
 */
async function loadCommuneIndex(): Promise<CommuneIndex> {
  if (communeIndex !== null && Date.now() - communeIndex.at < CACHE_TTL_MS) return communeIndex;

  const rows = await db
    .selectFrom('ref_communes as c')
    .innerJoin('ref_departements as d', 'd.code', 'c.code_departement')
    .innerJoin('ref_regions as r', 'r.code', 'c.code_region')
    .select([
      'c.code_insee',
      'c.nom',
      'c.population',
      'c.rarete',
      'c.score_base',
      'd.code as departement_code',
      'd.nom as departement_nom',
      'r.code as region_code',
      'r.nom as region_nom',
    ])
    .where('c.rarete', 'in', [...COMMUNE_PAGE_RARITIES])
    .orderBy('c.code_insee', 'asc')
    .execute();

  const byCode = new Map<string, CommuneSeoInfo>();
  for (const row of rows) {
    if (!isCommunePage(row.code_insee, row.rarete)) continue;
    byCode.set(row.code_insee, {
      code: row.code_insee,
      nom: row.nom,
      population: row.population,
      rarity: row.rarete,
      score: row.score_base,
      departement: { code: row.departement_code, nom: row.departement_nom },
      region: { code: row.region_code, nom: row.region_nom },
    });
  }

  communeIndex = { at: Date.now(), byCode };
  return communeIndex;
}

function regionPage(code: string, name: GeoName): SeoPageMeta {
  return {
    path: '/regions/:code',
    title: `${name.nom} — les communes et leur rareté — Hexamap`,
    description: `${name.nom} — les ${name.communes} communes classées par rareté, et ses départements.`,
    indexable: true,
    breadcrumb: name.nom,
    ogImage: regionOgImagePath(code),
    ogImageAlt: `La région ${name.nom} sur Hexamap`,
  };
}

function departementPage(code: string, name: GeoName): SeoPageMeta {
  return {
    path: '/departements/:code',
    title: `${name.nom} — les communes du département et leur rareté — Hexamap`,
    description: `${name.nom} — les ${name.communes} communes du département classées par rareté, et ses départements voisins.`,
    indexable: true,
    breadcrumb: name.nom,
    ogImage: departementOgImagePath(code),
    ogImageAlt: `Le département ${name.nom} sur Hexamap`,
  };
}

const REGION_CODE = /^[0-9]{2}$/;
const DEPARTEMENT_CODE = /^([0-9]{2}|2A|2B)$/;

export type GeoSeoResolution =
  | { kind: 'not-geo' }
  | { kind: 'found'; page: SeoPageMeta }
  | { kind: 'not-found' }
  | { kind: 'unavailable' };

function decodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/**
 * Résout `/communes/:code` dans l'échantillon indexé : une commune hors
 * échantillon ou mal formée renvoie `not-found` (404 strict), une panne de base
 * `unavailable`.
 */
async function resolveCommuneSeoPage(pathname: string): Promise<GeoSeoResolution> {
  const match = /^\/communes\/([^/]+)$/.exec(pathname);
  const code = match === null ? null : decodeSegment(match[1] ?? '');
  if (code === null || !COMMUNE_INSEE_CODE.test(code)) return { kind: 'not-found' };

  try {
    const current = await loadCommuneIndex();
    const info = current.byCode.get(code);
    if (info === undefined) return { kind: 'not-found' };
    return { kind: 'found', page: communePageMeta(info) };
  } catch (error) {
    console.warn('[seo] index des communes indisponible', error);
    return { kind: 'unavailable' };
  }
}

/**
 * Résout une page géographique en distinguant une URL invalide ou absente
 * (`not-found`, à servir en 404) d'une panne de base (`unavailable`, qui laisse
 * la page en `noindex` sans la faire disparaître).
 */
export async function resolveGeoSeoPage(pathname: string): Promise<GeoSeoResolution> {
  // `/communes`, `/communes/` et toute forme surnuméraire sont des URL
  // inconnues : 404 strict, jamais une page vide indexable.
  if (pathname === '/communes' || pathname.startsWith('/communes/')) {
    return resolveCommuneSeoPage(pathname);
  }

  const region = /^\/regions\/([^/]+)$/.exec(pathname);
  const departement = /^\/departements\/([^/]+)$/.exec(pathname);

  if (region === null && departement === null) return { kind: 'not-geo' };

  const code = decodeSegment(region?.[1] ?? departement?.[1] ?? '');
  if (code === null) return { kind: 'not-found' };
  if (region !== null && !REGION_CODE.test(code)) return { kind: 'not-found' };
  if (departement !== null && !DEPARTEMENT_CODE.test(code)) return { kind: 'not-found' };

  try {
    const current = await loadIndex();
    if (region !== null) {
      const name = current.regions.get(code);
      return name === undefined
        ? { kind: 'not-found' }
        : { kind: 'found', page: regionPage(code, name) };
    }
    const name = current.departements.get(code);
    return name === undefined
      ? { kind: 'not-found' }
      : { kind: 'found', page: departementPage(code, name) };
  } catch (error) {
    // Une panne laisse la page en noindex plutôt que de la déclarer absente.
    console.warn('[seo] index géographique indisponible', error);
    return { kind: 'unavailable' };
  }
}

/**
 * Le descripteur d'un chemin géographique, ou `null` si le chemin n'en est pas
 * un ou si la page est indisponible — l'appelant retombe alors sur la table
 * partagée, non indexable pour les pages à paramètre.
 */
export async function geoSeoPage(pathname: string): Promise<SeoPageMeta | null> {
  const resolution = await resolveGeoSeoPage(pathname);
  return resolution.kind === 'found' ? resolution.page : null;
}
