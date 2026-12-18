import {
  communeSeoBody,
  departementSeoBody,
  regionSeoBody,
  regionsIndexSeoBody,
  renderSeoBody,
  type SeoBodyModel,
  staticSeoBody,
} from '@hexamap/shared';
import { db } from '../db';
import { loadChronique } from '../services/chronique';
import { listRegions, loadCommuneSeo, loadDepartment, loadRegion } from '../services/geo';
import { geoSeoPage } from '../services/geo-seo';

/**
 * Le corps prérendu d'une page publique : `staticSeoBody` décide pour les pages
 * fixes, le référentiel pour les pages géographiques.
 *
 * Deux invariants gouvernent ce fichier :
 *
 * 1. **Aucun `500`.** Toute erreur — base tombée, code inconnu, donnée absente —
 *    rend `null`, et le `<head>` continue d'être servi (D7 du plan).
 * 2. **Aucun appel ne varie selon l'agent.** Aucun en-tête n'est lu : le corps
 *    est le même pour le robot et pour l'humain (D3).
 *
 * Les codes d'URL sont validés **avant** toute lecture : une URL mal formée ne
 * touche pas la base.
 */

const CACHE_TTL_MS = 10 * 60 * 1000;
// 119 pages géographiques + les 500 communes éligibles + une marge ; au-delà,
// on évince l'entrée la plus ancienne. Un cache non borné sur une URL
// paramétrable est une fuite.
const CACHE_MAX_ENTRIES = 140;

const REGION_PATH = /^\/regions\/([^/]+)$/;
const DEPARTEMENT_PATH = /^\/departements\/([^/]+)$/;
const COMMUNE_PATH = /^\/communes\/([^/]+)$/;
const REGION_CODE = /^[0-9]{2}$/;
const DEPARTEMENT_CODE = /^([0-9]{2}|2A|2B)$/;
const COMMUNE_CODE = /^(?:\d{5}|2[AB]\d{3})$/;

interface CachedBody {
  at: number;
  html: string;
}

const cache = new Map<string, CachedBody>();

/** Vide le cache : au déploiement, et dans les specs qui sèment le référentiel. */
export function resetSeoBodyCache(): void {
  cache.clear();
}

function readCache(pathname: string): string | undefined {
  const entry = cache.get(pathname);
  if (entry === undefined) return undefined;
  if (Date.now() - entry.at >= CACHE_TTL_MS) {
    cache.delete(pathname);
    return undefined;
  }
  return entry.html;
}

function writeCache(pathname: string, html: string): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  cache.set(pathname, { at: Date.now(), html });
}

/** Total des communes, tous paliers confondus — la source des comptes affichés. */
function totalCommunes(byRarity: Array<{ count: number }>): number {
  return byRarity.reduce((sum, row) => sum + row.count, 0);
}

/**
 * Les lectures du référentiel, groupées pour qu'une panne puisse être simulée
 * sans toucher au reste : la spec de dégradation remplace une seule d'entre
 * elles, et `resolveSeoBody` doit rendre `null` sans lever.
 */
const source = {
  listRegions,
  loadRegion,
  loadDepartment,
  loadCommuneSeo: (code: string) => loadCommuneSeo(db, code),
  loadChronique,
};

type GeoSeoSource = typeof source;

/** Remplace temporairement une lecture ; renvoie la restauration. Réservé aux specs. */
export function setGeoSeoSource(overrides: Partial<GeoSeoSource>): () => void {
  const saved: GeoSeoSource = { ...source };
  Object.assign(source, overrides);
  return () => {
    Object.assign(source, saved);
  };
}

/** Le modèle d'une page géographique, ou `null` si l'URL n'en est pas une. */
async function geoModel(pathname: string): Promise<SeoBodyModel | null> {
  if (pathname === '/regions') {
    const regions = await source.listRegions();
    return regionsIndexSeoBody(regions.map(({ code, nom }) => ({ code, nom })));
  }

  const region = REGION_PATH.exec(pathname);
  if (region !== null) {
    const code = decodeURIComponent(region[1] ?? '');
    if (!REGION_CODE.test(code)) return null;
    const detail = await source.loadRegion(code);
    return regionSeoBody({
      code: detail.code,
      nom: detail.nom,
      communes: totalCommunes(detail.byRarity),
      departments: detail.departments.map((department) => ({
        code: department.code,
        nom: department.nom,
        communes: department.communes,
      })),
      topCommunes: detail.topCommunes,
      chronique: await source.loadChronique('REGION', detail.code),
      stats: detail.stats,
    });
  }

  const departement = DEPARTEMENT_PATH.exec(pathname);
  if (departement !== null) {
    const code = decodeURIComponent(departement[1] ?? '');
    if (!DEPARTEMENT_CODE.test(code)) return null;
    const detail = await source.loadDepartment(code);
    return departementSeoBody({
      code: detail.code,
      nom: detail.nom,
      communes: totalCommunes(detail.byRarity),
      region: detail.region,
      topCommunes: detail.topCommunes,
      neighbours: detail.neighbours,
      chronique: await source.loadChronique('DEPARTEMENT', detail.code),
      stats: detail.stats,
    });
  }

  const commune = COMMUNE_PATH.exec(pathname);
  if (commune !== null) {
    return communeGeoModel(pathname, decodeURIComponent(commune[1] ?? ''));
  }

  return null;
}

async function communeGeoModel(pathname: string, code: string): Promise<SeoBodyModel | null> {
  if (!COMMUNE_CODE.test(code)) return null;
  // Seules les communes de l'échantillon reconnu existent pour le SEO, comme
  // pour le `<head>` : hors échantillon, le corps reste vide comme une page
  // géographique absente.
  if ((await geoSeoPage(pathname)) === null) return null;
  const detail = await source.loadCommuneSeo(code);
  if (detail === null) return null;
  return communeSeoBody({
    code: detail.code,
    nom: detail.nom,
    population: detail.population,
    rarete: detail.rarity,
    codeDepartement: detail.codeDepartement,
    nomDepartement: detail.nomDepartement,
    codeRegion: detail.codeRegion,
    nomRegion: detail.nomRegion,
    chronique: detail.chronique,
  });
}

/**
 * Le fragment à insérer dans `#root`, ou `null` si la page n'a pas de corps
 * prérendu. La signature est asynchrone depuis la phase 1 : la phase 2 y lit le
 * référentiel sans la changer.
 */
export async function resolveSeoBody(pathname: string): Promise<string | null> {
  const staticModel = staticSeoBody(pathname);
  if (staticModel !== null) return renderSeoBody(staticModel);

  const cached = readCache(pathname);
  if (cached !== undefined) return cached;

  try {
    const model = await geoModel(pathname);
    if (model === null) return null;
    const html = renderSeoBody(model);
    // Un échec n'est jamais mis en cache : la page se répare au prochain passage.
    writeCache(pathname, html);
    return html;
  } catch (error) {
    console.warn('[seo] corps géographique indisponible', error);
    return null;
  }
}

// La coquille du build porte `<div id="root"></div>` ; l'espacement est toléré
// pour qu'un changement de gabarit ne casse pas silencieusement l'injection.
const ROOT_PATTERN = /<div id="root">\s*<\/div>/i;

/**
 * Insère le fragment **à l'intérieur** de `#root`. React monte par
 * `createRoot`, pas `hydrateRoot` : il efface ce contenu au démarrage. C'est un
 * prérendu pour les robots, pas une hydratation.
 *
 * Un fragment absent ou un motif introuvable rend le HTML inchangé : le SEO
 * dégradé ne casse jamais la page.
 */
export function injectSeoBody(html: string, fragment: string | null): string {
  if (fragment === null || fragment.length === 0) return html;
  return html.replace(ROOT_PATTERN, `<div id="root">${fragment}</div>`);
}
