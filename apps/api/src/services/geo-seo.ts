import { departementOgImagePath, regionOgImagePath, type SeoPageMeta } from '@hexamap/shared';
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

let index: GeoIndex | null = null;

/** Vide l'index géographique mémorisé (déploiement, specs qui sèment le référentiel). */
export function resetGeoSeoCache(): void {
  index = null;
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
 * Résout une page géographique en distinguant une URL invalide ou absente
 * (`not-found`, à servir en 404) d'une panne de base (`unavailable`, qui laisse
 * la page en `noindex` sans la faire disparaître).
 */
export async function resolveGeoSeoPage(pathname: string): Promise<GeoSeoResolution> {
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
