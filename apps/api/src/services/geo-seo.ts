import type { SeoPageMeta } from '@hexamap/shared';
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

/**
 * Le descripteur d'un chemin géographique, ou `null` si le chemin n'en est pas
 * un — l'appelant retombe alors sur la table partagée.
 */
export async function geoSeoPage(pathname: string): Promise<SeoPageMeta | null> {
  const region = /^\/regions\/([^/]+)$/.exec(pathname);
  const departement = /^\/departements\/([^/]+)$/.exec(pathname);

  if (region === null && departement === null) return null;

  try {
    const current = await loadIndex();
    if (region !== null) {
      const name = current.regions.get(decodeURIComponent(region[1] ?? ''));
      return name === undefined ? null : regionPage(name);
    }
    const name = current.departements.get(decodeURIComponent(departement?.[1] ?? ''));
    return name === undefined ? null : departementPage(name);
  } catch (error) {
    // Un titre générique vaut mieux qu'un `500` sur une page publique.
    console.warn('[seo] index géographique indisponible', error);
    return null;
  }
}
