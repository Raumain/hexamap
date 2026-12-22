import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DAY_MS } from '@hexamap/shared';
import sharp from 'sharp';
import { db } from '../db';
import { getOgFonts, type OgFonts } from '../lib/og-fonts';
import { loadPlayerProfile, type PlayerProfile } from './profile';
import { loadSharedCard } from './share-card';

/**
 * Images Open Graph dédiées (1200 × 630, JPEG progressif).
 *
 * Le rendu est entièrement local : le texte est converti en chemins SVG via
 * `opentype.js` (les polices TTF sont embarquées dans `assets/fonts`), puis
 * rasterisé avec `sharp`. Un cache LRU borné et la déduplication des rendus en
 * vol contiennent le coût CPU d'une URL paramétrable.
 */

const WIDTH = 1200;
const HEIGHT = 630;
const LEFT = 84;
const CONTENT_WIDTH = 720;
const VISUAL_BOX = { left: 824, top: 148, width: 292, height: 304 } as const;
const BLASON_WIDTH = 260;
const BLASON_HEIGHT = 300;
const BLASON_LEFT = VISUAL_BOX.left + (VISUAL_BOX.width - BLASON_WIDTH) / 2;
const BLASON_TOP = VISUAL_BOX.top + (VISUAL_BOX.height - BLASON_HEIGHT) / 2;
const BLASON_EXTENSIONS = new Set(['svg', 'webp', 'png', 'jpg', 'jpeg']);

const PALETTE = {
  ink: '#0c1210',
  panel: '#131b17',
  cream: '#efe7d7',
  gold: '#c6a15b',
  paleGold: '#e6d3a3',
  darkGold: '#6e5120',
  accent: '#8e3b2e',
} as const;

const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR');

const REGION_CODE = /^[0-9]{2}$/;
const DEPARTEMENT_CODE = /^([0-9]{2}|2A|2B)$/;
const PLAYER_ID_MAX_LENGTH = 200;

/* ------------------------------------------------------------------------- */
/* Typographie et géométrie SVG                                              */
/* ------------------------------------------------------------------------- */

/** Les espaces insécables d'`Intl` n'ont pas toujours de glyphe dans les TTF. */
function normalizeText(value: string): string {
  return value
    .replace(/[\u202f\u00a0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function advance(font: OgFonts['display'], text: string, size: number): number {
  const safe = normalizeText(text);
  return safe.length === 0 ? 0 : font.getAdvanceWidth(safe, size);
}

function pathData(font: OgFonts['display'], text: string, x: number, y: number, size: number) {
  const safe = normalizeText(text);
  return safe.length === 0 ? '' : font.getPath(safe, x, y, size).toPathData(2);
}

/** Texte mono avec interlettrage : le « tracking » se pose caractère par caractère. */
function spacedPathData(
  font: OgFonts['display'],
  text: string,
  x: number,
  y: number,
  size: number,
  spacing: number,
): string {
  const safe = normalizeText(text);
  let cursor = x;
  const parts: string[] = [];
  for (const character of [...safe]) {
    parts.push(font.getPath(character, cursor, y, size).toPathData(2));
    cursor += font.getAdvanceWidth(character, size) + spacing;
  }
  return parts.filter((part) => part.length > 0).join(' ');
}

function truncateToWidth(
  font: OgFonts['display'],
  text: string,
  size: number,
  maxWidth: number,
): string {
  const safe = normalizeText(text);
  if (advance(font, safe, size) <= maxWidth) return safe;
  let candidate = safe;
  while (candidate.length > 0 && advance(font, `${candidate}…`, size) > maxWidth) {
    candidate = candidate.slice(0, -1);
  }
  return candidate.length === 0 ? '…' : `${candidate.trimEnd()}…`;
}

function wrapWords(
  font: OgFonts['display'],
  text: string,
  size: number,
  maxWidth: number,
): string[] {
  const words = normalizeText(text).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (current.length === 0 || advance(font, candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

interface FittedTitle {
  size: number;
  lines: string[];
}

function fitTitle(
  font: OgFonts['display'],
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  maxLines: number,
): FittedTitle {
  let size = maxSize;
  let lines = wrapWords(font, text, size, maxWidth);
  while (
    size > minSize &&
    (lines.length > maxLines || lines.some((line) => advance(font, line, size) > maxWidth))
  ) {
    size = Math.max(minSize, size - 2);
    lines = wrapWords(font, text, size, maxWidth);
  }
  if (lines.length > maxLines) {
    const head = lines.slice(0, maxLines);
    const tail = lines.slice(maxLines);
    const lastIndex = head.length - 1;
    const merged = [head[lastIndex] ?? '', ...tail].join(' ');
    head[lastIndex] = truncateToWidth(font, merged, size, maxWidth);
    lines = head;
  } else {
    lines = lines.map((line) => truncateToWidth(font, line, size, maxWidth));
  }
  return { size, lines };
}

function fitSingleLine(
  font: OgFonts['display'],
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
): { size: number; text: string } {
  let size = maxSize;
  while (size > minSize && advance(font, text, size) > maxWidth) {
    size -= 2;
  }
  return { size, text: truncateToWidth(font, text, size, maxWidth) };
}

function hexPoints(cx: number, cy: number, radius: number): string {
  const points: string[] = [];
  for (let index = 0; index < 6; index += 1) {
    const angle = ((-90 + 60 * index) * Math.PI) / 180;
    const x = (cx + radius * Math.cos(angle)).toFixed(1);
    const y = (cy + radius * Math.sin(angle)).toFixed(1);
    points.push(`${x},${y}`);
  }
  return points.join(' ');
}

function firstLetter(value: string): string {
  const [first] = [...normalizeText(value)];
  return first === undefined ? 'H' : first.toUpperCase();
}

/* ------------------------------------------------------------------------- */
/* Scène Open Graph                                                          */
/* ------------------------------------------------------------------------- */

interface OgScene {
  surtitle: string;
  title: string;
  subtitleLines: string[];
  scoreValue: string | null;
  blasonUrl: string | null;
  emblemLetter: string;
}

function backgroundSvg(): string {
  const cx = VISUAL_BOX.left + VISUAL_BOX.width / 2;
  const cy = VISUAL_BOX.top + VISUAL_BOX.height / 2;
  return `<defs>
    <linearGradient id="og-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${PALETTE.ink}"/>
      <stop offset="1" stop-color="${PALETTE.panel}"/>
    </linearGradient>
    <radialGradient id="og-glow" cx="0.82" cy="0.42" r="0.55">
      <stop offset="0" stop-color="${PALETTE.gold}" stop-opacity="0.14"/>
      <stop offset="1" stop-color="${PALETTE.gold}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#og-bg)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#og-glow)"/>
  <polygon points="${hexPoints(cx, cy, 190)}" fill="none" stroke="${PALETTE.darkGold}" stroke-width="1.5" opacity="0.4"/>
  <polygon points="${hexPoints(cx, cy, 162)}" fill="none" stroke="${PALETTE.gold}" stroke-width="1" opacity="0.18"/>
  <rect x="24" y="24" width="${WIDTH - 48}" height="${HEIGHT - 48}" fill="none" stroke="${PALETTE.darkGold}" stroke-width="2"/>
  <rect x="36" y="36" width="${WIDTH - 72}" height="${HEIGHT - 72}" fill="none" stroke="${PALETTE.gold}" stroke-width="1" opacity="0.5"/>`;
}

function blasonPanelSvg(): string {
  return `<rect x="${VISUAL_BOX.left}" y="${VISUAL_BOX.top}" width="${VISUAL_BOX.width}" height="${VISUAL_BOX.height}" rx="18" fill="${PALETTE.panel}" fill-opacity="0.72" stroke="${PALETTE.darkGold}" stroke-width="1.5"/>
  <rect x="${VISUAL_BOX.left + 8}" y="${VISUAL_BOX.top + 8}" width="${VISUAL_BOX.width - 16}" height="${VISUAL_BOX.height - 16}" rx="12" fill="none" stroke="${PALETTE.gold}" stroke-width="1" opacity="0.35"/>`;
}

function emblemSvg(fonts: OgFonts, letter: string): string {
  const cx = VISUAL_BOX.left + VISUAL_BOX.width / 2;
  const cy = VISUAL_BOX.top + VISUAL_BOX.height / 2;
  const size = 104;
  const glyph = firstLetter(letter);
  const glyphWidth = fonts.display.getAdvanceWidth(glyph, size);
  const glyphPath = pathData(fonts.display, glyph, cx - glyphWidth / 2, cy + size * 0.34, size);
  return `<g>
    <polygon points="${hexPoints(cx, cy, 132)}" fill="${PALETTE.panel}" stroke="${PALETTE.gold}" stroke-width="2"/>
    <polygon points="${hexPoints(cx, cy, 108)}" fill="none" stroke="${PALETTE.darkGold}" stroke-width="1.5"/>
    <polygon points="${hexPoints(cx, cy, 82)}" fill="none" stroke="${PALETTE.gold}" stroke-width="1" opacity="0.45"/>
    <path d="${glyphPath}" fill="${PALETTE.paleGold}"/>
  </g>`;
}

function scoreSvg(fonts: OgFonts, value: string): string {
  const label = spacedPathData(fonts.mono, 'SCORE', LEFT, 452, 18, 2.4);
  const fitted = fitSingleLine(fonts.display, value, CONTENT_WIDTH, 64, 40);
  const path = pathData(fonts.display, fitted.text, LEFT, 514, fitted.size);
  return `<path d="${label}" fill="${PALETTE.gold}"/>
  <path d="${path}" fill="${PALETTE.paleGold}"/>`;
}

function footerSvg(fonts: OgFonts): string {
  const brand = spacedPathData(fonts.mono, 'HEXAMAP — Cabinet de cartographie', LEFT, 588, 18, 1.6);
  const right = WIDTH - LEFT;
  return `<line x1="${LEFT}" y1="552" x2="${right}" y2="552" stroke="${PALETTE.darkGold}" stroke-width="1.2" opacity="0.8"/>
  <path d="${brand}" fill="${PALETTE.gold}"/>
  <rect x="${right - 42}" y="568" width="42" height="18" fill="none" stroke="${PALETTE.accent}" stroke-width="2"/>`;
}

function buildSvg(scene: OgScene, fonts: OgFonts, hasBlason: boolean): string {
  const title = fitTitle(fonts.display, scene.title, CONTENT_WIDTH, 76, 44, 2);
  const lineHeight = Math.round(title.size * 1.08);
  const titleBaselines = title.lines.map((_, index) => 222 + index * lineHeight);
  const titlePaths = title.lines.map((line, index) => {
    const y = titleBaselines[index] ?? 222;
    return `<path d="${pathData(fonts.display, line, LEFT, y, title.size)}" fill="${PALETTE.cream}"/>`;
  });

  let cursorY = 222 + Math.max(title.lines.length - 1, 0) * lineHeight + 52;
  const subtitlePaths = scene.subtitleLines.slice(0, 3).map((line, index) => {
    const size = index === 0 ? 27 : 23;
    const font = index === 0 ? fonts.sansBold : fonts.sans;
    const fill = index === 0 ? PALETTE.paleGold : PALETTE.gold;
    const text = truncateToWidth(font, line, size, CONTENT_WIDTH);
    const path = pathData(font, text, LEFT, cursorY, size);
    cursorY += index === 0 ? 40 : 34;
    return `<path d="${path}" fill="${fill}"/>`;
  });

  const surtitle = spacedPathData(fonts.mono, scene.surtitle.toUpperCase(), LEFT, 122, 20, 2.4);
  const rule = `<line x1="${LEFT}" y1="140" x2="${LEFT + 64}" y2="140" stroke="${PALETTE.gold}" stroke-width="2"/>`;
  const visual = hasBlason ? blasonPanelSvg() : emblemSvg(fonts, scene.emblemLetter);
  const score = scene.scoreValue === null ? '' : scoreSvg(fonts, scene.scoreValue);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <title>${escapeXml(scene.title)} — Hexamap</title>
  ${backgroundSvg()}
  <path d="${surtitle}" fill="${PALETTE.gold}"/>
  ${rule}
  ${titlePaths.join('\n  ')}
  ${subtitlePaths.join('\n  ')}
  ${visual}
  ${score}
  ${footerSvg(fonts)}
</svg>`;
}

/* ------------------------------------------------------------------------- */
/* Blasons                                                                   */
/* ------------------------------------------------------------------------- */

function resolveBlasonPath(blasonsDir: string, blasonUrl: string): string | null {
  const relative = blasonUrl.startsWith('/blasons/')
    ? blasonUrl.slice('/blasons/'.length)
    : blasonUrl;
  if (
    relative.length === 0 ||
    relative.includes('..') ||
    relative.includes('\\') ||
    relative.startsWith('/')
  ) {
    return null;
  }
  const segments = relative.split('/');
  if (segments.some((segment) => segment.length === 0 || segment === '.')) return null;
  const last = segments[segments.length - 1] ?? '';
  const dot = last.lastIndexOf('.');
  const extension = dot > 0 ? last.slice(dot + 1).toLowerCase() : '';
  if (!BLASON_EXTENSIONS.has(extension)) return null;

  const root = resolve(blasonsDir);
  const absolute = resolve(root, relative);
  if (absolute !== root && !absolute.startsWith(`${root}/`)) return null;
  return existsSync(absolute) ? absolute : null;
}

async function loadBlasonImage(blasonsDir: string, blasonUrl: string): Promise<Buffer | null> {
  const absolute = resolveBlasonPath(blasonsDir, blasonUrl);
  if (absolute === null) return null;
  try {
    const source = readFileSync(absolute);
    return await sharp(source, { density: 300 })
      .resize({
        width: BLASON_WIDTH,
        height: BLASON_HEIGHT,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();
  } catch (error) {
    console.warn('[og] blason ignoré', error);
    return null;
  }
}

async function encodeOgJpeg(svg: string, blason: Buffer | null): Promise<Buffer> {
  const base = Buffer.from(svg);
  if (blason === null) {
    return sharp(base).jpeg({ quality: 85, progressive: true }).toBuffer();
  }
  try {
    const rendered = await sharp(base).png().toBuffer();
    return await sharp(rendered)
      .composite([{ input: blason, left: BLASON_LEFT, top: BLASON_TOP }])
      .jpeg({ quality: 85, progressive: true })
      .toBuffer();
  } catch (error) {
    console.warn('[og] composition du blason impossible', error);
    return sharp(base).jpeg({ quality: 85, progressive: true }).toBuffer();
  }
}

async function renderOgScene(scene: OgScene, blasonsDir: string): Promise<Buffer> {
  const fonts = getOgFonts();
  const blason =
    scene.blasonUrl === null ? null : await loadBlasonImage(blasonsDir, scene.blasonUrl);
  const svg = buildSvg(scene, fonts, blason !== null);
  return encodeOgJpeg(svg, blason);
}

/* ------------------------------------------------------------------------- */
/* Cache borné et déduplication en vol                                       */
/* ------------------------------------------------------------------------- */

const CACHE_MAX_ENTRIES = 256;
const GEO_TTL_MS = DAY_MS;
const DYNAMIC_TTL_MS = 60 * 60 * 1000;
/** TTL court de la résolution d'entité : une vitrine passée en privée expire vite. */
const SCENE_TTL_MS = 45 * 1000;
const SCENE_NEGATIVE_TTL_MS = 30 * 1000;
const SCENE_CACHE_MAX_ENTRIES = 256;

export interface OgImageCacheStats {
  hits: number;
  misses: number;
  entries: number;
  maxEntries: number;
}

interface CacheEntry {
  expiresAt: number;
  data: Buffer;
}

interface ResolvedOgScene {
  imageKey: string;
  scene: OgScene;
}

interface SceneCacheEntry {
  expiresAt: number;
  resolved: ResolvedOgScene | null;
}

type OgImageKind = 'geo' | 'card' | 'player';

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<Buffer>>();
const sceneCache = new Map<string, SceneCacheEntry>();
const sceneInFlight = new Map<string, Promise<ResolvedOgScene | null>>();
let hitCount = 0;
let missCount = 0;
let cacheGeneration = 0;

/** Vide le cache d'images, la résolution d'entité et remet les compteurs à zéro. */
export function resetOgImageCache(): void {
  cacheGeneration += 1;
  cache.clear();
  inFlight.clear();
  sceneCache.clear();
  sceneInFlight.clear();
  hitCount = 0;
  missCount = 0;
}

/**
 * Invalide les caches des entités dynamiques : scènes résolues (positives et
 * négatives) et images rendues des vitrines et cartes partagées. Les images
 * géographiques, indépendantes de la vitrine, restent en cache. L'incrément de
 * génération empêche une résolution en vol de réécrire une entrée périmée.
 */
function isDynamicEntityKey(key: string): boolean {
  return key.startsWith('player:') || key.startsWith('card:');
}

function deleteDynamicEntityKeys<V>(map: Map<string, V>): void {
  for (const key of [...map.keys()]) {
    if (isDynamicEntityKey(key)) map.delete(key);
  }
}

export function invalidateOgEntityCaches(): void {
  cacheGeneration += 1;
  deleteDynamicEntityKeys(sceneCache);
  deleteDynamicEntityKeys(sceneInFlight);
  deleteDynamicEntityKeys(cache);
  deleteDynamicEntityKeys(inFlight);
}

export function ogImageCacheStats(): OgImageCacheStats {
  return {
    hits: hitCount,
    misses: missCount,
    entries: cache.size,
    maxEntries: CACHE_MAX_ENTRIES,
  };
}

function readCachedOgImage(key: string): Buffer | null {
  const entry = cache.get(key);
  if (entry === undefined) return null;
  if (Date.now() >= entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  // Touche LRU : la Map conserve l'ordre d'insertion, une lecture déplace la clé.
  cache.delete(key);
  cache.set(key, entry);
  return entry.data;
}

function storeCachedOgImage(key: string, data: Buffer, ttlMs: number): void {
  cache.delete(key);
  while (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next();
    if (oldest.done) break;
    cache.delete(oldest.value);
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

/**
 * Sert une image depuis le cache, ou la rend une seule fois pour toutes les
 * requêtes concurrentes de la même clé. Un appelant qui rejoint un rendu en vol
 * est compté comme un succès de cache : son coût CPU est celui d'un hit.
 */
export function getOgImage(
  kind: OgImageKind,
  key: string,
  render: () => Promise<Buffer>,
): Promise<Buffer> {
  const cached = readCachedOgImage(key);
  if (cached !== null) {
    hitCount += 1;
    return Promise.resolve(cached);
  }
  const pending = inFlight.get(key);
  if (pending !== undefined) {
    hitCount += 1;
    return pending;
  }
  missCount += 1;
  const ttlMs = kind === 'geo' ? GEO_TTL_MS : DYNAMIC_TTL_MS;
  const generation = cacheGeneration;
  const promise = Promise.resolve()
    .then(render)
    .then((data) => {
      if (generation === cacheGeneration) storeCachedOgImage(key, data, ttlMs);
      return data;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) inFlight.delete(key);
    });
  inFlight.set(key, promise);
  return promise;
}

function readCachedScene(key: string): ResolvedOgScene | null | undefined {
  const entry = sceneCache.get(key);
  if (entry === undefined) return undefined;
  if (Date.now() >= entry.expiresAt) {
    sceneCache.delete(key);
    return undefined;
  }
  sceneCache.delete(key);
  sceneCache.set(key, entry);
  return entry.resolved;
}

function storeCachedScene(key: string, resolved: ResolvedOgScene | null, ttlMs: number): void {
  sceneCache.delete(key);
  while (sceneCache.size >= SCENE_CACHE_MAX_ENTRIES) {
    const oldest = sceneCache.keys().next();
    if (oldest.done) break;
    sceneCache.delete(oldest.value);
  }
  sceneCache.set(key, { expiresAt: Date.now() + ttlMs, resolved });
}

/**
 * Résout la scène d'une entité avant toute lecture DB : un hit (positif ou
 * négatif) évite `loadSharedCard` / `loadPlayerProfile`. Les chargements
 * concurrents d'une même clé sont dédupliqués.
 */
function resolveOgScene(
  key: string,
  load: () => Promise<ResolvedOgScene | null>,
): Promise<ResolvedOgScene | null> {
  const cached = readCachedScene(key);
  if (cached !== undefined) return Promise.resolve(cached);
  const pending = sceneInFlight.get(key);
  if (pending !== undefined) return pending;
  const generation = cacheGeneration;
  const promise = load()
    .then((resolved) => {
      if (generation === cacheGeneration) {
        storeCachedScene(key, resolved, resolved === null ? SCENE_NEGATIVE_TTL_MS : SCENE_TTL_MS);
      }
      return resolved;
    })
    .finally(() => {
      if (sceneInFlight.get(key) === promise) sceneInFlight.delete(key);
    });
  sceneInFlight.set(key, promise);
  return promise;
}

function isCacheableEntityId(id: string): boolean {
  return id.length > 0 && id.length <= PLAYER_ID_MAX_LENGTH && !id.includes('/');
}

/* ------------------------------------------------------------------------- */
/* Chargement des entités et clés de cache                                   */
/* ------------------------------------------------------------------------- */

async function loadRegionRow(code: string) {
  if (!REGION_CODE.test(code)) return null;
  const row = await db
    .selectFrom('ref_regions')
    .select(['code', 'nom', 'blason_url', 'contour_url'])
    .where('code', '=', code)
    .executeTakeFirst();
  return row ?? null;
}

async function loadDepartementRow(code: string) {
  if (!DEPARTEMENT_CODE.test(code)) return null;
  const row = await db
    .selectFrom('ref_departements')
    .select(['code', 'nom', 'blason_url', 'contour_url'])
    .where('code', '=', code)
    .executeTakeFirst();
  return row ?? null;
}

async function resolveRegionScene(code: string): Promise<ResolvedOgScene | null> {
  const row = await loadRegionRow(code);
  if (row === null) return null;
  const blasonUrl = row.blason_url ?? row.contour_url ?? null;
  const scene: OgScene = {
    surtitle: 'Région',
    title: row.nom,
    subtitleLines: [
      'Les communes et les départements de la région',
      'Rareté · scores · collection',
    ],
    scoreValue: null,
    blasonUrl,
    emblemLetter: firstLetter(row.nom),
  };
  const imageKey = `region:${row.code}:${row.nom}:${blasonUrl ?? ''}`;
  return { imageKey, scene };
}

async function resolveDepartementScene(code: string): Promise<ResolvedOgScene | null> {
  const row = await loadDepartementRow(code);
  if (row === null) return null;
  const blasonUrl = row.blason_url ?? row.contour_url ?? null;
  const scene: OgScene = {
    surtitle: 'Département',
    title: row.nom,
    subtitleLines: ['Les communes du département et leur rareté', 'Rareté · scores · collection'],
    scoreValue: null,
    blasonUrl,
    emblemLetter: firstLetter(row.nom),
  };
  const imageKey = `departement:${row.code}:${row.nom}:${blasonUrl ?? ''}`;
  return { imageKey, scene };
}

export async function getRegionOgImage(code: string, blasonsDir: string): Promise<Buffer | null> {
  if (!REGION_CODE.test(code)) return null;
  const resolved = await resolveOgScene(`geo:region:${code}`, () => resolveRegionScene(code));
  if (resolved === null) return null;
  const { imageKey, scene } = resolved;
  return getOgImage('geo', imageKey, () => renderOgScene(scene, blasonsDir));
}

export async function getDepartementOgImage(
  code: string,
  blasonsDir: string,
): Promise<Buffer | null> {
  if (!DEPARTEMENT_CODE.test(code)) return null;
  const resolved = await resolveOgScene(`geo:departement:${code}`, () =>
    resolveDepartementScene(code),
  );
  if (resolved === null) return null;
  const { imageKey, scene } = resolved;
  return getOgImage('geo', imageKey, () => renderOgScene(scene, blasonsDir));
}

async function resolveCardScene(cardId: string): Promise<ResolvedOgScene | null> {
  const card = await loadSharedCard(db, cardId);
  if (card === null) return null;
  const ownerLine =
    card.ownerPseudo === null
      ? 'Collection d’un joueur Hexamap'
      : `Collection de ${card.ownerPseudo}`;
  const scene: OgScene = {
    surtitle: card.categoryLabel,
    title: card.nom,
    subtitleLines: [card.rarityLabel ?? 'Carte de collection', ownerLine],
    scoreValue: card.score === null ? null : `${NUMBER_FORMAT.format(card.score)} pts`,
    blasonUrl: card.blasonUrl,
    emblemLetter: firstLetter(card.nom),
  };
  const imageKey = `card:${card.id}:${card.nom}:${card.category}:${card.rarity ?? ''}:${card.score ?? ''}:${card.ownerPseudo ?? ''}:${card.blasonUrl ?? ''}`;
  return { imageKey, scene };
}

export async function getCardOgImage(cardId: string, blasonsDir: string): Promise<Buffer | null> {
  const resolved = isCacheableEntityId(cardId)
    ? await resolveOgScene(`card:${cardId}`, () => resolveCardScene(cardId))
    : await resolveCardScene(cardId);
  if (resolved === null) return null;
  const { imageKey, scene } = resolved;
  return getOgImage('card', imageKey, () => renderOgScene(scene, blasonsDir));
}

const COMPLETENESS_LABELS: Record<string, string> = {
  REGION: 'Région',
  DEPARTEMENT: 'Département',
  COMMUNE: 'Communes',
  RUE: 'Rues',
};

function completenessLine(profile: PlayerProfile): string {
  return profile.completeness
    .map(
      (entry) =>
        `${COMPLETENESS_LABELS[entry.category] ?? entry.category} ${NUMBER_FORMAT.format(entry.owned)}/${NUMBER_FORMAT.format(entry.total)}`,
    )
    .join(' · ');
}

function bestTableauLine(profile: PlayerProfile): string {
  const best = profile.bestTableau;
  if (best === null) return 'Aucun tableau composé';
  return `Meilleur tableau : ${best.name} — ${NUMBER_FORMAT.format(best.score)} pts`;
}

async function resolvePlayerScene(playerId: string): Promise<ResolvedOgScene | null> {
  const profile = await loadPlayerProfile(db, playerId, null);
  if (profile === null) return null;

  const completenessKey = profile.completeness
    .map((entry) => `${entry.category}:${entry.owned}/${entry.total}`)
    .join(',');
  const bestKey =
    profile.bestTableau === null ? '' : `${profile.bestTableau.name}:${profile.bestTableau.score}`;
  const imageKey = `player:${profile.id}:${profile.displayName}:${profile.cardsOwned}:${completenessKey}:${bestKey}`;
  const scene: OgScene = {
    surtitle: 'Vitrine publique',
    title: `La collection de ${profile.displayName}`,
    subtitleLines: [
      `${NUMBER_FORMAT.format(profile.cardsOwned)} cartes possédées`,
      completenessLine(profile),
      bestTableauLine(profile),
    ],
    scoreValue: null,
    blasonUrl: null,
    emblemLetter: firstLetter(profile.displayName),
  };
  return { imageKey, scene };
}

export async function getPlayerOgImage(
  playerId: string,
  blasonsDir: string,
): Promise<Buffer | null> {
  if (!isCacheableEntityId(playerId)) return null;
  const resolved = await resolveOgScene(`player:${playerId}`, () => resolvePlayerScene(playerId));
  if (resolved === null) return null;
  const { imageKey, scene } = resolved;
  return getOgImage('player', imageKey, () => renderOgScene(scene, blasonsDir));
}
