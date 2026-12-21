import {
  COMMUNE_INSEE_CODE,
  communeSeoBody,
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
  SHARE_CARD_PATH_PREFIX,
  seoPageForPath,
  shareCardMeta,
  shareCardSeoBody,
  shareCardUnavailableMeta,
  staticSeoBody,
} from '@hexamap/shared';
import { db } from '../db';
import { loadChronique } from '../services/chronique';
import { listRegions, loadCommunePage, loadDepartment, loadRegion } from '../services/geo';
import { resetGeoSeoCache } from '../services/geo-seo';
import { invalidateOgEntityCaches } from '../services/og-image';
import { loadArchiveWeeks, loadPalmaresArchive } from '../services/palmares-archive';
import { loadPlayerProfile } from '../services/profile';
import { loadSharedCard, validateShareCardId } from '../services/share-card';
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
// 119 pages géographiques + l'index + l'échantillon des fiches communes
// (légendaires/mythiques) + une marge ; au-delà, on évince l'entrée la plus
// ancienne. Un cache non borné sur une URL paramétrable est une fuite.
const CACHE_MAX_ENTRIES = 256;

const REGION_PATH = /^\/regions\/([^/]+)$/;
const DEPARTEMENT_PATH = /^\/departements\/([^/]+)$/;
const COMMUNE_PATH = /^\/communes\/([^/]+)$/;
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

// Les pages partageables de cartes portent un identifiant opaque : même cache
// borné et daté que les vitrines, vidé par `resetSeoBodyCache`.
const SHARE_CARD_PATH = /^\/partage\/carte\/([^/]+)$/;
const SHARE_CARD_CACHE_TTL_MS = 10 * 60 * 1000;
const SHARE_CARD_CACHE_MAX_ENTRIES = 500;
const SHARE_SCORE_FORMAT = new Intl.NumberFormat('fr-FR');

interface SharedCardSeoFound {
  kind: 'found';
  page: SeoPageMeta;
  bodyHtml: string;
}

type SharedCardCacheResult = SharedCardSeoFound | { kind: 'not-found' };

interface CachedShareCardPage {
  at: number;
  result: SharedCardCacheResult;
}

const shareCardCache = new Map<string, CachedShareCardPage>();

// Jeton de génération : chaque invalidation le fait avancer. Une résolution en
// vol capture la génération avant son `await` et n'écrit son résultat que si
// aucune invalidation n'est survenue entre-temps ; sinon une lecture périmée
// (pseudo devenu privé, vitrine supprimée, référentiel modifié) serait
// réinscrite pour toute la durée du TTL après le `clear()`.
let cacheGeneration = 0;

/** Vide le cache : au déploiement, et dans les specs qui sèment le référentiel. */
export function resetSeoBodyCache(): void {
  cacheGeneration += 1;
  cache.clear();
  playerCache.clear();
  shareCardCache.clear();
  resetGeoSeoCache();
}

/**
 * Vide le cache des vitrines : une visibilité, une bio, un titre ou un pseudo
 * a changé. Les pages partagées exposent le pseudo conditionné à cette même
 * visibilité : elles sont vidées avec les vitrines pour ne jamais servir un
 * pseudo devenu privé pendant la durée du cache.
 */
export function invalidatePlayerSeoCache(): void {
  cacheGeneration += 1;
  playerCache.clear();
  shareCardCache.clear();
  invalidateOgEntityCaches();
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

function writeCache(pathname: string, html: string, generation: number): void {
  if (generation !== cacheGeneration) return;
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
const source = { listRegions, loadRegion, loadDepartment, loadCommunePage, loadChronique };

type GeoSeoSource = typeof source;

/** Remplace temporairement une lecture ; renvoie la restauration. Réservé aux specs. */
export function setGeoSeoSource(overrides: Partial<GeoSeoSource>): () => void {
  const saved: GeoSeoSource = { ...source };
  Object.assign(source, overrides);
  return () => {
    Object.assign(source, saved);
  };
}

async function regionsIndexModel(): Promise<SeoBodyModel> {
  const regions = await source.listRegions();
  return regionsIndexSeoBody(regions.map(({ code, nom }) => ({ code, nom })));
}

async function regionDetailModel(segment: string): Promise<SeoBodyModel | null> {
  const code = decodeURIComponent(segment);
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

async function departementDetailModel(segment: string): Promise<SeoBodyModel | null> {
  const code = decodeURIComponent(segment);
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

async function communeDetailModel(segment: string): Promise<SeoBodyModel | null> {
  let code: string;
  try {
    code = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (!COMMUNE_INSEE_CODE.test(code)) return null;

  let detail: Awaited<ReturnType<typeof source.loadCommunePage>>;
  try {
    detail = await source.loadCommunePage(code);
  } catch (error) {
    // Une commune inconnue ou hors échantillon est un état défini, pas une
    // panne : le corps reste absent sans bruit dans les journaux.
    if (error instanceof HttpError && error.status === 404) return null;
    throw error;
  }
  return communeSeoBody({
    ...detail,
    chronique: await source.loadChronique('COMMUNE', detail.code),
  });
}

/** Le modèle d'une page géographique, ou `null` si l'URL n'en est pas une. */
async function geoModel(pathname: string): Promise<SeoBodyModel | null> {
  if (pathname === '/regions') return regionsIndexModel();

  const region = REGION_PATH.exec(pathname);
  if (region !== null) return regionDetailModel(region[1] ?? '');

  const departement = DEPARTEMENT_PATH.exec(pathname);
  if (departement !== null) return departementDetailModel(departement[1] ?? '');

  if (pathname.startsWith('/communes/')) {
    const commune = COMMUNE_PATH.exec(pathname);
    return commune === null ? null : communeDetailModel(commune[1] ?? '');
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

function writePlayerCache(pathname: string, entry: CachedPlayerPage, generation: number): void {
  if (generation !== cacheGeneration) return;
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
 * Les lectures des vitrines et cartes partagées, groupées pour qu'une spec
 * puisse retarder une résolution et prouver qu'une invalidation concurrente
 * empêche ensuite l'écriture du résultat périmé.
 */
const showcaseSource = {
  loadPlayerProfile: (id: string) => loadPlayerProfile(db, id, null),
  loadSharedCard: (id: string) => loadSharedCard(db, id),
};

type ShowcaseSeoSource = typeof showcaseSource;

/** Remplace temporairement une lecture ; renvoie la restauration. Réservé aux specs. */
export function setShowcaseSeoSource(overrides: Partial<ShowcaseSeoSource>): () => void {
  const saved: ShowcaseSeoSource = { ...showcaseSource };
  Object.assign(showcaseSource, overrides);
  return () => {
    Object.assign(showcaseSource, saved);
  };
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

  const generation = cacheGeneration;
  try {
    const profile = await showcaseSource.loadPlayerProfile(id);
    if (profile === null) {
      const entry = unavailablePlayerPage();
      writePlayerCache(pathname, entry, generation);
      return entry;
    }

    const entry: CachedPlayerPage = {
      at: Date.now(),
      page: playerShowcaseMeta(profile.displayName, profile.id),
      bodyHtml: renderSeoBody(playerShowcaseSeoBody(profile)),
    };
    writePlayerCache(pathname, entry, generation);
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

function readShareCardCache(pathname: string): CachedShareCardPage | undefined {
  const entry = shareCardCache.get(pathname);
  if (entry === undefined) return undefined;
  if (Date.now() - entry.at >= SHARE_CARD_CACHE_TTL_MS) {
    shareCardCache.delete(pathname);
    return undefined;
  }
  return entry;
}

function writeShareCardCache(
  pathname: string,
  entry: CachedShareCardPage,
  generation: number,
): void {
  if (generation !== cacheGeneration) return;
  if (shareCardCache.size >= SHARE_CARD_CACHE_MAX_ENTRIES && !shareCardCache.has(pathname)) {
    const oldest = shareCardCache.keys().next();
    if (!oldest.done) shareCardCache.delete(oldest.value);
  }
  shareCardCache.set(pathname, entry);
}

/** Décode le segment d'identifiant ; toute forme invalide ne touche pas la base. */
function decodeShareCardId(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export type ShareCardSeoResolution =
  | { kind: 'not-share' }
  | SharedCardSeoFound
  | { kind: 'not-found' }
  | { kind: 'unavailable' };

/**
 * Résout la page partageable d'une carte gagnée. Un identifiant qui n'est pas
 * un UUID strict ou une carte absente rend `not-found` sans lire la base au-delà
 * de la validation ; une panne SQL rend `unavailable` sans jamais répondre 500.
 */
export async function resolveShareCardSeo(pathname: string): Promise<ShareCardSeoResolution> {
  if (!pathname.startsWith(SHARE_CARD_PATH_PREFIX)) return { kind: 'not-share' };
  const match = SHARE_CARD_PATH.exec(pathname);
  if (match === null) return { kind: 'not-found' };
  const id = decodeShareCardId(match[1] ?? '');
  if (id === null || !validateShareCardId(id)) return { kind: 'not-found' };

  const cached = readShareCardCache(pathname);
  if (cached !== undefined) return cached.result;

  const generation = cacheGeneration;
  try {
    const card = await showcaseSource.loadSharedCard(id);
    if (card === null) {
      const result: SharedCardCacheResult = { kind: 'not-found' };
      writeShareCardCache(pathname, { at: Date.now(), result }, generation);
      return result;
    }

    const page = shareCardMeta({
      cardId: card.id,
      nom: card.nom,
      categoryLabel: card.categoryLabel,
      rarityLabel: card.rarityLabel,
      score: card.score,
      pseudo: card.ownerPseudo,
    });
    const bodyHtml = renderSeoBody(
      shareCardSeoBody({
        nom: card.nom,
        categoryLabel: card.categoryLabel,
        rarityLabel: card.rarityLabel,
        scoreLabel: card.score === null ? null : `${SHARE_SCORE_FORMAT.format(card.score)} pts`,
        pseudo: card.ownerPseudo,
        region: card.region,
        departement: card.departement,
      }),
    );
    const result: SharedCardCacheResult = { kind: 'found', page, bodyHtml };
    writeShareCardCache(pathname, { at: Date.now(), result }, generation);
    return result;
  } catch (error) {
    console.warn('[seo] carte partagée indisponible', error);
    return { kind: 'unavailable' };
  }
}

/** Le descripteur d'une page partageable pour le `<head>`, ou `null` hors du préfixe. */
export async function resolveShareCardSeoPage(pathname: string): Promise<SeoPageMeta | null> {
  const resolution = await resolveShareCardSeo(pathname);
  if (resolution.kind === 'found') return resolution.page;
  if (resolution.kind === 'not-share') return null;
  return shareCardUnavailableMeta();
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

  if (pathname.startsWith(SHARE_CARD_PATH_PREFIX)) {
    const shared = await resolveShareCardSeo(pathname);
    return shared.kind === 'found' ? shared.bodyHtml : null;
  }

  if (isPlayerPath(pathname)) {
    const entry = await resolvePlayerEntry(pathname);
    return entry === null ? null : entry.bodyHtml;
  }

  return resolveGeoSeoBody(pathname);
}

async function resolveGeoSeoBody(pathname: string): Promise<string | null> {
  const cached = readCache(pathname);
  if (cached !== undefined) return cached;

  const generation = cacheGeneration;
  try {
    const model = await geoModel(pathname);
    if (model === null) return null;
    const html = renderSeoBody(model);
    // Un échec n'est jamais mis en cache : la page se répare au prochain passage.
    writeCache(pathname, html, generation);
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
