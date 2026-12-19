import {
  departementSeoBody,
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveKind,
  palmaresArchivePath,
  palmaresArchiveSeoBody,
  palmaresArchivesIndexSeoBody,
  palmaresArchiveTitle,
  playerShowcaseMeta,
  playerShowcaseSeoBody,
  playerUnavailableMeta,
  regionSeoBody,
  regionsIndexSeoBody,
  renderSeoBody,
  type SeoBodyModel,
  type SeoPageMeta,
  seoPageForPath,
  staticSeoBody,
} from '@hexamap/shared';
import { db } from '../db';
import { loadChronique } from '../services/chronique';
import { listRegions, loadDepartment, loadRegion } from '../services/geo';
import { loadArchiveWeeks, loadPalmaresArchive } from '../services/palmares-archive';
import { loadPlayerProfile } from '../services/profile';
import { HttpError } from './http-error';
import type { SeoCollectionItem } from './seo-html';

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
// 119 pages géographiques + l'index + une marge ; au-delà, on évince l'entrée la
// plus ancienne. Un cache non borné sur une URL paramétrable est une fuite.
const CACHE_MAX_ENTRIES = 140;

const REGION_PATH = /^\/regions\/([^/]+)$/;
const DEPARTEMENT_PATH = /^\/departements\/([^/]+)$/;
const REGION_CODE = /^[0-9]{2}$/;
const DEPARTEMENT_CODE = /^([0-9]{2}|2A|2B)$/;

interface CachedBody {
  at: number;
  html: string;
}

const cache = new Map<string, CachedBody>();

// Les vitrines publiques sont paramétrables par leur identifiant : le cache est
// borné et daté comme celui des pages géographiques. Il porte la page ET le
// corps pour qu'un même rendu ne lise jamais la base deux fois.
const PLAYER_CACHE_TTL_MS = 10 * 60 * 1000;
const PLAYER_CACHE_MAX_ENTRIES = 500;
const PLAYER_PATH = /^\/players\/([^/]+)$/;
const PLAYER_ID_MAX_LENGTH = 200;

interface CachedPlayerPage {
  at: number;
  page: SeoPageMeta;
  bodyHtml: string | null;
}

const playerCache = new Map<string, CachedPlayerPage>();

/** Vide le cache : au déploiement, et dans les specs qui sèment le référentiel. */
export function resetSeoBodyCache(): void {
  cache.clear();
  playerCache.clear();
}

/** Vide le cache des vitrines : une visibilité, une bio, un titre ou un pseudo a changé. */
export function invalidatePlayerSeoCache(): void {
  playerCache.clear();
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
const source = { listRegions, loadRegion, loadDepartment, loadChronique };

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

  return null;
}

function isPlayerPath(pathname: string): boolean {
  return pathname === '/players' || pathname.startsWith('/players/');
}

/** Décode le segment d'identifiant ; toute forme invalide ne touche pas la base. */
function decodePlayerId(segment: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (decoded.length === 0 || decoded.length > PLAYER_ID_MAX_LENGTH || decoded.includes('/')) {
    return null;
  }
  return decoded;
}

function readPlayerCache(pathname: string): CachedPlayerPage | undefined {
  const entry = playerCache.get(pathname);
  if (entry === undefined) return undefined;
  if (Date.now() - entry.at >= PLAYER_CACHE_TTL_MS) {
    playerCache.delete(pathname);
    return undefined;
  }
  return entry;
}

function writePlayerCache(pathname: string, entry: CachedPlayerPage): void {
  if (playerCache.size >= PLAYER_CACHE_MAX_ENTRIES && !playerCache.has(pathname)) {
    const oldest = playerCache.keys().next();
    if (!oldest.done) playerCache.delete(oldest.value);
  }
  playerCache.set(pathname, entry);
}

function unavailablePlayerPage(): CachedPlayerPage {
  return { at: Date.now(), page: playerUnavailableMeta(), bodyHtml: null };
}

/**
 * Résout une vitrine en lecteur anonyme : `loadPlayerProfile(db, id, null)`
 * applique déjà `profile_public` (les blocages ne concernent qu'un lecteur
 * identifié). Un profil privé ou inconnu est un état défini (mis en cache) ;
 * une erreur SQL n'est jamais mise en cache et rend `null` (le `<head>` reste
 * en `noindex`, le corps reste vide, jamais de 500).
 */
async function resolvePlayerEntry(pathname: string): Promise<CachedPlayerPage | null> {
  const match = PLAYER_PATH.exec(pathname);
  const id = match === null ? null : decodePlayerId(match[1] ?? '');
  if (id === null) {
    return unavailablePlayerPage();
  }

  const cached = readPlayerCache(pathname);
  if (cached !== undefined) return cached;

  try {
    const profile = await loadPlayerProfile(db, id, null);
    if (profile === null) {
      const entry = unavailablePlayerPage();
      writePlayerCache(pathname, entry);
      return entry;
    }

    const entry: CachedPlayerPage = {
      at: Date.now(),
      page: playerShowcaseMeta(profile.displayName),
      bodyHtml: renderSeoBody(playerShowcaseSeoBody(profile)),
    };
    writePlayerCache(pathname, entry);
    return entry;
  } catch (error) {
    console.warn('[seo] vitrine indisponible', error);
    return null;
  }
}

/**
 * Le descripteur d'une vitrine pour le `<head>` : `null` hors de `/players*`,
 * vitrine publique indexable nommée par le pseudo, et `noindex` sans canonique
 * pour `/players`, un chemin invalide, une vitrine privée/inconnue ou une panne.
 */
export async function resolvePlayerSeoPage(pathname: string): Promise<SeoPageMeta | null> {
  if (!isPlayerPath(pathname)) return null;
  const entry = await resolvePlayerEntry(pathname);
  return entry === null ? playerUnavailableMeta() : entry.page;
}

export type ArchiveSeoResolution =
  | { kind: 'not-archive' }
  | { kind: 'found'; page: SeoPageMeta; bodyHtml: string }
  | { kind: 'not-found' }
  | { kind: 'unavailable' };

/**
 * Résout une page d'archive du Palmarès en validant **la forme et l'existence**
 * du libellé avant toute lecture lourde. Un libellé mal formé ou une période non
 * réglée rend `not-found` (la route web répond 404 en `noindex`) ; une panne de
 * base rend `unavailable` sans faire disparaître l'URL.
 */
export async function resolveArchiveSeo(pathname: string): Promise<ArchiveSeoResolution> {
  if (!pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)) return { kind: 'not-archive' };
  const label = pathname.slice(PALMARES_ARCHIVES_PATH.length + 1);
  if (palmaresArchiveKind(label) === null) return { kind: 'not-found' };

  try {
    const archive = await loadPalmaresArchive(label);
    const page = seoPageForPath(pathname);
    if (page === null) return { kind: 'not-found' };
    const bodyHtml = renderSeoBody(
      palmaresArchiveSeoBody({
        kind: archive.kind,
        label: archive.label,
        settledAt: archive.settledAt,
        winners: archive.winners,
      }),
    );
    return { kind: 'found', page, bodyHtml };
  } catch (error) {
    if (error instanceof HttpError && (error.status === 400 || error.status === 404)) {
      return { kind: 'not-found' };
    }
    console.warn('[seo] archive du Palmarès indisponible', error);
    return { kind: 'unavailable' };
  }
}

/**
 * Les éléments ordonnés d'une page de collection (`/regions`,
 * `/archives/palmares`), pour l'`ItemList` du JSON-LD. Une lecture en échec
 * remonte à l'appelant, qui dégrade en liste vide sans jamais répondre 500.
 */
export async function resolveSeoCollectionItems(pathname: string): Promise<SeoCollectionItem[]> {
  if (pathname === '/regions') {
    const regions = await source.listRegions();
    return regions.map(({ code, nom }) => ({ name: nom, path: `/regions/${code}` }));
  }

  if (pathname === PALMARES_ARCHIVES_PATH) {
    const weeks = await loadArchiveWeeks();
    return weeks.map((week) => ({
      name: palmaresArchiveTitle(week.label) ?? week.label,
      path: palmaresArchivePath(week.label),
    }));
  }

  return [];
}

/**
 * Le fragment à insérer dans `#root`, ou `null` si la page n'a pas de corps
 * prérendu. La signature est asynchrone depuis la phase 1 : la phase 2 y lit le
 * référentiel sans la changer.
 */
export async function resolveSeoBody(pathname: string): Promise<string | null> {
  const staticModel = staticSeoBody(pathname);
  if (staticModel !== null) return renderSeoBody(staticModel);

  if (pathname === PALMARES_ARCHIVES_PATH) {
    try {
      const weeks = await loadArchiveWeeks();
      return renderSeoBody(
        palmaresArchivesIndexSeoBody(
          weeks.map((week) => ({
            label: week.label,
            settledAt: week.settledAt.toISOString(),
          })),
        ),
      );
    } catch (error) {
      console.warn('[seo] archives du Palmarès indisponibles', error);
      return null;
    }
  }

  if (pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)) {
    const archive = await resolveArchiveSeo(pathname);
    return archive.kind === 'found' ? archive.bodyHtml : null;
  }

  if (isPlayerPath(pathname)) {
    const entry = await resolvePlayerEntry(pathname);
    return entry === null ? null : entry.bodyHtml;
  }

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
