import { SEO_COMMUNE_LIMIT, type SeoPageMeta } from '@hexamap/shared';
import { db } from '../db';
import { type GeoCommuneSeo, listCommuneSeo } from './geo';

/**
 * Le titre servi pour une page géographique.
 *
 * Une page de région doit s'appeler « Finistère — les communes et leur rareté — Hexamap »,
 * pas « Une région — Hexamap » : c'est la moitié de son intérêt. Le nom vit en
 * base, et `buildSeoHead` est synchrone — le descripteur est donc résolu **ici**,
 * avant l'injection, puis réutilisé.
 *
 * L'index (noms, compteurs et top des communes) est gardé **dix minutes** : un
 * import de référentiel ne change pas un nom en cours de journée, et une
 * navigation HTML ne doit pas coûter deux lectures.
 */

const CACHE_TTL_MS = 10 * 60 * 1000;

const COMMUNE_PATH = /^\/communes\/([^/]+)$/;
const COMMUNE_CODE = /^(?:\d{5}|2[AB]\d{3})$/;

interface GeoName {
  nom: string;
  communes: number;
}

interface GeoCommuneName {
  nom: string;
  population: number;
  departement: string;
  region: string;
}

interface GeoIndex {
  at: number;
  regions: Map<string, GeoName>;
  departements: Map<string, GeoName>;
  communes: Map<string, GeoCommuneName>;
}

/**
 * Les lectures du référentiel, groupées pour que la source des communes puisse
 * être remplacée ou bornée en test sans toucher au cache ni au reste.
 */
const source = { listCommuneSeo };

type GeoSeoSource = typeof source;

let communeLimit = SEO_COMMUNE_LIMIT;
let index: GeoIndex | null = null;

/** Remplace temporairement la lecture des communes ; renvoie la restauration. */
export function setGeoSeoSource(overrides: Partial<GeoSeoSource>): () => void {
  const saved: GeoSeoSource = { ...source };
  Object.assign(source, overrides);
  index = null;
  return () => {
    Object.assign(source, saved);
    index = null;
  };
}

/**
 * Réduit la borne de l'échantillon pour les tests : renvoie la restauration.
 * La production garde `SEO_COMMUNE_LIMIT` (500).
 */
export function setGeoSeoLimit(limit: number): () => void {
  const saved = communeLimit;
  communeLimit = limit;
  index = null;
  return () => {
    communeLimit = saved;
    index = null;
  };
}

/** Vide l'index : au déploiement, et dans les specs qui sèment le référentiel. */
export function resetGeoSeoCache(): void {
  index = null;
}

/**
 * Les communes éligibles, pour le sitemap : même source et même borne que
 * l'index, mais relues à chaque appel pour que l'échec reste observable.
 */
export async function listCommuneSeoPages(): Promise<GeoCommuneSeo[]> {
  return source.listCommuneSeo(db, communeLimit);
}

async function loadIndex(): Promise<GeoIndex> {
  if (index !== null && Date.now() - index.at < CACHE_TTL_MS) return index;

  const [regions, departements, counts, communes] = await Promise.all([
    db.selectFrom('ref_regions').select(['code', 'nom']).execute(),
    db.selectFrom('ref_departements').select(['code', 'nom']).execute(),
    db
      .selectFrom('ref_communes')
      .select(['code_region', 'code_departement'])
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .groupBy(['code_region', 'code_departement'])
      .execute(),
    source.listCommuneSeo(db, communeLimit).catch((error: unknown) => {
      console.warn('[seo] index des communes indisponible', error);
      return [] as GeoCommuneSeo[];
    }),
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
    communes: new Map(
      communes.map((row) => [
        row.code,
        {
          nom: row.nom,
          population: row.population,
          departement: row.nomDepartement,
          region: row.nomRegion,
        },
      ]),
    ),
  };

  return index;
}

function regionPage(name: GeoName): SeoPageMeta {
  return {
    path: '/regions/:code',
    title: `${name.nom} — les communes et leur rareté — Hexamap`,
    description: `${name.nom} — les ${name.communes} communes classées par rareté, et ses départements.`,
    indexable: true,
  };
}

function departementPage(name: GeoName): SeoPageMeta {
  return {
    path: '/departements/:code',
    title: `${name.nom} — les communes du département et leur rareté — Hexamap`,
    description: `${name.nom} — les ${name.communes} communes du département classées par rareté, et ses départements voisins.`,
    indexable: true,
  };
}

const POPULATION_FORMAT = new Intl.NumberFormat('fr-FR');

export function communePage(commune: GeoCommuneName): SeoPageMeta {
  const population = POPULATION_FORMAT.format(commune.population).replace(/\u202f|\u00a0/g, ' ');
  return {
    path: '/communes/:code',
    title: `${commune.nom} — ${commune.departement} — Hexamap`,
    description: `La commune de ${commune.nom} : ${population} habitants, département ${commune.departement}, région ${commune.region}.`,
    indexable: true,
  };
}

/**
 * Le descripteur d'un chemin géographique, ou `null` si le chemin n'en est pas
 * un — l'appelant retombe alors sur la table partagée.
 */
export async function geoSeoPage(pathname: string): Promise<SeoPageMeta | null> {
  const region = /^\/regions\/([^/]+)$/.exec(pathname);
  const departement = /^\/departements\/([^/]+)$/.exec(pathname);
  const commune = COMMUNE_PATH.exec(pathname);

  if (region === null && departement === null && commune === null) return null;

  try {
    const current = await loadIndex();
    if (region !== null) {
      const name = current.regions.get(decodeURIComponent(region[1] ?? ''));
      return name === undefined ? null : regionPage(name);
    }
    if (departement !== null) {
      const name = current.departements.get(decodeURIComponent(departement[1] ?? ''));
      return name === undefined ? null : departementPage(name);
    }
    const code = decodeURIComponent(commune?.[1] ?? '');
    if (!COMMUNE_CODE.test(code)) return null;
    const name = current.communes.get(code);
    return name === undefined ? null : communePage(name);
  } catch (error) {
    // Un titre générique vaut mieux qu'un `500` sur une page publique.
    console.warn('[seo] index géographique indisponible', error);
    return null;
  }
}
