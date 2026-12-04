import {
  type AtlasShare,
  type AtlasShareKind,
  type AtlasShareRegion,
  type AtlasSummary,
  type AtlasSummaryDepartement,
  type AtlasSummaryRegion,
  coverageRatio,
  formatShareCount,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_MIME,
  SHARE_IMAGE_WIDTH,
  shareInvitation,
} from '@hexamap/shared';
import { queryOptions } from '@tanstack/react-query';
import { ATLAS_ROOM, ATLAS_SHARE, coveragePercent } from '../content/atlas';
import { api } from './api';
import { AtlasApiError } from './atlas';
import { FRANCE_CORSICA_PATH, FRANCE_MAINLAND_PATH, FRANCE_VIEWBOX } from './france-outline';
import { isApiErrorValue } from './tickets';

const FALLBACK_MESSAGE = 'Une erreur est survenue. Réessayez.';

function throwShareError(value: unknown): never {
  // Eden renvoie `error` sous la forme `{ status, value }` ; l'extraction suit.
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const body: unknown = value.value;
    if (isApiErrorValue(body)) throw new AtlasApiError(body.message, body.code);
  }
  if (isApiErrorValue(value)) throw new AtlasApiError(value.message, value.code);
  throw new AtlasApiError(FALLBACK_MESSAGE, null);
}

export const atlasShareQueryKey = ['atlas', 'share'] as const;

export async function fetchAtlasShare(): Promise<AtlasShare> {
  const { data, error } = await api.api.v1.atlas.share.get();
  if (error) throwShareError(error);
  if (data && typeof data === 'object' && 'counts' in data && 'regions' in data) {
    return data;
  }
  throwShareError(data);
}

export function atlasShareQueryOptions() {
  return queryOptions({
    queryKey: atlasShareQueryKey,
    queryFn: fetchAtlasShare,
    staleTime: 60_000,
    retry: false,
  });
}

/** Les régions d'une image, du plus possédé au moins possédé, puis par nom. */
export function sortShareRegions(regions: readonly AtlasShareRegion[]): AtlasShareRegion[] {
  return [...regions].sort(
    (left, right) =>
      right.communesOwned - left.communesOwned || left.nom.localeCompare(right.nom, 'fr'),
  );
}

// ---------------------------------------------------------------------------
// Les jetons de `styles.css`, lus au moment de la composition.
// ---------------------------------------------------------------------------

export interface ShareTokens {
  cabinet: string;
  cabinetRaised: string;
  vellum: string;
  vellum2: string;
  brass: string;
  brassPale: string;
  brassDeep: string;
  veil: string;
  veilStrong: string;
  verdigris: string;
  oxide: string;
}

const TOKEN_VARS: Record<keyof ShareTokens, string> = {
  cabinet: '--color-cabinet',
  cabinetRaised: '--color-cabinet-raised',
  vellum: '--color-vellum',
  vellum2: '--color-vellum-2',
  brass: '--color-brass',
  brassPale: '--color-brass-pale',
  brassDeep: '--color-brass-deep',
  veil: '--color-veil',
  veilStrong: '--color-veil-strong',
  verdigris: '--color-verdigris',
  oxide: '--color-oxide',
};

/**
 * Les couleurs lues sur la racine du document : un contexte canvas ne résout
 * pas une propriété personnalisée, et une couleur littérale dériverait du
 * thème dès la première retouche de `styles.css`.
 */
export function readShareTokens(root: HTMLElement = document.documentElement): ShareTokens {
  const style = getComputedStyle(root);
  const read = (name: string): string => style.getPropertyValue(name).trim();
  return {
    cabinet: read(TOKEN_VARS.cabinet),
    cabinetRaised: read(TOKEN_VARS.cabinetRaised),
    vellum: read(TOKEN_VARS.vellum),
    vellum2: read(TOKEN_VARS.vellum2),
    brass: read(TOKEN_VARS.brass),
    brassPale: read(TOKEN_VARS.brassPale),
    brassDeep: read(TOKEN_VARS.brassDeep),
    veil: read(TOKEN_VARS.veil),
    veilStrong: read(TOKEN_VARS.veilStrong),
    verdigris: read(TOKEN_VARS.verdigris),
    oxide: read(TOKEN_VARS.oxide),
  };
}

/** `#c6a15b` + un alpha : le jeton reste la source, l'opacité est locale. */
function withAlpha(color: string, alpha: number): string {
  const hex = color.trim().replace(/^#/, '');
  if (hex.length !== 6 && hex.length !== 3) return color;
  const normalized =
    hex.length === 3
      ? hex
          .split('')
          .map((character) => character + character)
          .join('')
      : hex;
  const value = Number.parseInt(normalized, 16);
  if (!Number.isFinite(value)) return color;
  const red = (value >> 16) & 0xff;
  const green = (value >> 8) & 0xff;
  const blue = value & 0xff;
  return `rgba(${red}, ${green}, ${blue}, ${Math.min(1, Math.max(0, alpha))})`;
}

// ---------------------------------------------------------------------------
// La carte en SVG — attributs de présentation seulement, aucun `<text>`.
// ---------------------------------------------------------------------------

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_WIDTH = 1000;
const SVG_OVERSEAS_STRIP = 140;
const OVERSEAS_INSET_WIDTH = 160;
const OVERSEAS_INSET_HEIGHT = 108;
const OVERSEAS_INSET_GAP = 24;
const OVERSEAS_INSET_START = 60;

interface MapGroup {
  viewBox: string;
  departements: AtlasSummaryDepartement[];
  regions: AtlasSummaryRegion[];
  /** Vrai seulement quand le groupe n'a aucun tracé : la silhouette est un repli. */
  fallback: boolean;
}

function splitSummaryByFrame(summary: AtlasSummary): { metropole: MapGroup; overseas: MapGroup[] } {
  const frame = summary.viewBox.trim().length > 0 ? summary.viewBox : FRANCE_VIEWBOX;
  const metropole: MapGroup = { viewBox: frame, departements: [], regions: [], fallback: false };
  const groups = new Map<string, MapGroup>();
  const groupFor = (viewBox: string): MapGroup => {
    const existing = groups.get(viewBox);
    if (existing !== undefined) return existing;
    const created: MapGroup = { viewBox, departements: [], regions: [], fallback: false };
    groups.set(viewBox, created);
    return created;
  };

  for (const departement of summary.departements) {
    if (departement.pathD === null) continue;
    if (departement.viewBox === frame) metropole.departements.push(departement);
    else groupFor(departement.viewBox).departements.push(departement);
  }
  for (const region of summary.regions) {
    if (region.pathD === null) continue;
    if (region.viewBox === frame) metropole.regions.push(region);
    else groupFor(region.viewBox).regions.push(region);
  }

  metropole.fallback = metropole.departements.length === 0 && metropole.regions.length === 0;
  return { metropole, overseas: [...groups.values()] };
}

function formatRatio(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

function departementPath(departement: AtlasSummaryDepartement, tokens: ShareTokens): string {
  const owned = departement.hasDepartementCard;
  const fill = owned ? tokens.brassPale : tokens.verdigris;
  const fillOpacity = owned
    ? 0.82
    : 0.42 + 0.28 * coverageRatio(departement.communesOwned, departement.communesTotal);
  const stroke = owned ? tokens.brassDeep : tokens.veilStrong;
  const strokeOpacity = owned ? 1 : 0.95;
  const strokeWidth = owned ? 1.5 : 1.1;
  return `<path d="${departement.pathD}" fill="${fill}" fill-opacity="${formatRatio(
    fillOpacity,
  )}" stroke="${stroke}" stroke-opacity="${strokeOpacity}" stroke-width="${strokeWidth}" stroke-linejoin="round" vector-effect="non-scaling-stroke" />`;
}

function regionPath(region: AtlasSummaryRegion, tokens: ShareTokens): string {
  const stroke = region.hasRegionCard ? tokens.brass : tokens.veilStrong;
  const strokeWidth = region.hasRegionCard ? 2.6 : 1.4;
  const strokeOpacity = region.hasRegionCard ? 0.95 : 0.8;
  return `<path d="${region.pathD}" fill="none" stroke="${stroke}" stroke-opacity="${strokeOpacity}" stroke-width="${strokeWidth}" stroke-linejoin="round" vector-effect="non-scaling-stroke" />`;
}

/**
 * La silhouette de secours. C'est une **esquisse** (`france-outline.ts`), pas la
 * géométrie importée : la superposer aux `path_d` réels décalerait les zones
 * détenues. Elle ne sert donc que quand le groupe n'a aucun tracé.
 */
function silhouette(tokens: ShareTokens): string {
  const outline = (pathD: string): string =>
    `<path d="${pathD}" fill="${tokens.vellum2}" fill-opacity="0.08" stroke="${tokens.veilStrong}" stroke-opacity="0.75" stroke-width="1.2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />`;
  return `${outline(FRANCE_MAINLAND_PATH)}${outline(FRANCE_CORSICA_PATH)}`;
}

function groupBody(group: MapGroup, tokens: ShareTokens): string {
  if (group.fallback) return silhouette(tokens);
  return [
    ...group.departements.map((departement) => departementPath(departement, tokens)),
    ...group.regions.map((region) => regionPath(region, tokens)),
  ].join('');
}

/**
 * La carte nationale : le groupe métropole au centre, un encart par groupe
 * d'outre-mer aligné sous lui. La géométrie est exclusivement celle que l'API
 * sert (`pathD` / `viewBox`) ; la silhouette schématique ne prend sa place que
 * si le groupe n'a aucun tracé, comme dans la salle.
 */
export function buildAtlasMapSvg(summary: AtlasSummary, tokens: ShareTokens): string {
  const { metropole, overseas } = splitSummaryByFrame(summary);
  const strip = overseas.length > 0 ? SVG_OVERSEAS_STRIP : 0;
  const totalHeight = SVG_WIDTH + strip;
  const parts: string[] = [
    `<svg xmlns="${SVG_NS}" viewBox="0 0 ${SVG_WIDTH} ${totalHeight}" width="${SVG_WIDTH}" height="${totalHeight}" preserveAspectRatio="xMidYMid meet">`,
    groupBody(metropole, tokens),
  ];

  if (overseas.length > 0) {
    const stripTop = SVG_WIDTH;
    parts.push(
      `<line x1="60" y1="${stripTop + 12}" x2="${SVG_WIDTH - 60}" y2="${
        stripTop + 12
      }" stroke="${tokens.veil}" stroke-opacity="0.9" stroke-width="1" vector-effect="non-scaling-stroke" />`,
    );
    overseas.forEach((group, index) => {
      const x = OVERSEAS_INSET_START + index * (OVERSEAS_INSET_WIDTH + OVERSEAS_INSET_GAP);
      const y = stripTop + 18;
      parts.push(
        `<rect x="${x}" y="${y}" width="${OVERSEAS_INSET_WIDTH}" height="${OVERSEAS_INSET_HEIGHT}" rx="3" fill="none" stroke="${tokens.veilStrong}" stroke-opacity="0.8" stroke-width="1" vector-effect="non-scaling-stroke" />`,
      );
      parts.push(
        `<svg x="${x}" y="${y}" width="${OVERSEAS_INSET_WIDTH}" height="${OVERSEAS_INSET_HEIGHT}" viewBox="${group.viewBox}" preserveAspectRatio="xMidYMid meet" overflow="hidden">`,
      );
      parts.push(groupBody(group, tokens));
      parts.push('</svg>');
    });
  }

  parts.push('</svg>');
  return parts.join('');
}

// ---------------------------------------------------------------------------
// Le canvas 1080 × 1350.
// ---------------------------------------------------------------------------

const DISPLAY_FONT = '"Fraunces", serif';
const BODY_FONT = '"Instrument Sans", sans-serif';
const MONO_FONT = '"JetBrains Mono", monospace';

const SHARE_FONTS = [
  '600 72px "Fraunces"',
  '600 30px "Instrument Sans"',
  '500 26px "JetBrains Mono"',
] as const;

const MAP_TOP = 300;
const MAP_HEIGHT = 700;
const MAP_COUNTERS_TOP = 1010;
const MAP_FOOTER_LINE = 1170;
const MAP_FOOTER_TOP = 1205;

const STATS_TILES_TOP = 320;
const STATS_TILES_HEIGHT = 140;
const STATS_LIST_TITLE_Y = 520;
const STATS_LIST_TOP = 570;
const STATS_LIST_ROW = 46;
const STATS_LIST_COLUMNS = 2;
const STATS_LIST_ROWS = 9;
const STATS_FOOTER_LINE = 1100;
const STATS_FOOTER_TOP = 1140;

function displayFont(weight: number, size: number): string {
  return `${weight} ${size}px ${DISPLAY_FONT}`;
}

function bodyFont(weight: number, size: number): string {
  return `${weight} ${size}px ${BODY_FONT}`;
}

function monoFont(weight: number, size: number): string {
  return `${weight} ${size}px ${MONO_FONT}`;
}

async function loadShareFonts(): Promise<void> {
  if (typeof document === 'undefined' || document.fonts === undefined) return;
  try {
    await Promise.all(SHARE_FONTS.map((font) => document.fonts.load(font)));
  } finally {
    await document.fonts.ready;
  }
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'left',
): void {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

/**
 * Découpe un texte sur la largeur disponible. La police doit être posée sur le
 * contexte **avant** l'appel : la mesure en dépend.
 */
export function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = Number.POSITIVE_INFINITY,
): string[] {
  const words = text.split(/\s+/).filter((word) => word.length > 0);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (current.length === 0 || ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    lines.push(current);
    current = word;
    if (lines.length >= maxLines) {
      current = '';
      break;
    }
  }

  if (current.length > 0 && lines.length < maxLines) lines.push(current);
  return lines;
}

function fitCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 0 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return cut.length > 0 ? `${cut}…` : text;
}

function displayPseudo(pseudo: string | null): string | null {
  const trimmed = pseudo?.trim() ?? '';
  if (trimmed.length === 0 || trimmed.includes('@')) return null;
  return trimmed;
}

function paintBackdrop(ctx: CanvasRenderingContext2D, tokens: ShareTokens): void {
  ctx.fillStyle = tokens.cabinet;
  ctx.fillRect(0, 0, SHARE_IMAGE_WIDTH, SHARE_IMAGE_HEIGHT);

  const halo = ctx.createRadialGradient(
    SHARE_IMAGE_WIDTH / 2,
    60,
    0,
    SHARE_IMAGE_WIDTH / 2,
    60,
    900,
  );
  halo.addColorStop(0, withAlpha(tokens.brass, 0.16));
  halo.addColorStop(0.55, withAlpha(tokens.brass, 0.05));
  halo.addColorStop(1, withAlpha(tokens.brass, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, SHARE_IMAGE_WIDTH, 820);
}

function paintFrame(ctx: CanvasRenderingContext2D, tokens: ShareTokens): void {
  ctx.strokeStyle = withAlpha(tokens.brass, 0.55);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, SHARE_IMAGE_WIDTH - 80, SHARE_IMAGE_HEIGHT - 80);

  ctx.strokeStyle = withAlpha(tokens.veil, 0.9);
  ctx.lineWidth = 1;
  ctx.strokeRect(52, 52, SHARE_IMAGE_WIDTH - 104, SHARE_IMAGE_HEIGHT - 104);
}

function paintHeader(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  title: string,
  pseudo: string | null,
): void {
  const center = SHARE_IMAGE_WIDTH / 2;
  drawText(ctx, ATLAS_ROOM.eyebrow, center, 128, monoFont(500, 20), tokens.brass, 'center');
  drawText(ctx, title, center, 212, displayFont(600, 76), tokens.vellum, 'center');

  const author = displayPseudo(pseudo);
  if (author !== null) {
    drawText(ctx, author, center, 258, bodyFont(500, 28), withAlpha(tokens.vellum, 0.7), 'center');
  }

  ctx.strokeStyle = withAlpha(tokens.brass, 0.5);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(center - 70, 286);
  ctx.lineTo(center + 70, 286);
  ctx.stroke();
}

/** « régions » → « Régions » : le nombre décide du singulier, la tuile de la capitale. */
function capitalizeLabel(label: string): string {
  if (label.length === 0) return label;
  return `${label.charAt(0).toLocaleUpperCase('fr-FR')}${label.slice(1)}`;
}

function paintCountTiles(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  share: AtlasShare,
  top: number,
  height: number,
): void {
  const innerLeft = 80;
  const innerWidth = SHARE_IMAGE_WIDTH - 2 * innerLeft;
  const tileWidth = innerWidth / 4;

  ATLAS_SHARE.tiles.forEach((tile, index) => {
    const center = innerLeft + tileWidth * index + tileWidth / 2;
    const count = share.counts[tile.key].owned;
    drawText(
      ctx,
      formatShareCount(count),
      center,
      top + 62,
      monoFont(600, 46),
      tokens.vellum,
      'center',
    );
    drawText(
      ctx,
      capitalizeLabel(count > 1 ? tile.many : tile.one),
      center,
      top + 104,
      bodyFont(500, 24),
      withAlpha(tokens.vellum, 0.62),
      'center',
    );

    if (index > 0) {
      const x = innerLeft + tileWidth * index;
      ctx.strokeStyle = withAlpha(tokens.veil, 0.9);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, top + 18);
      ctx.lineTo(x, top + height - 18);
      ctx.stroke();
    }
  });
}

function paintCompleteness(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  share: AtlasShare,
): void {
  drawText(
    ctx,
    ATLAS_SHARE.completenessTitle,
    80,
    STATS_LIST_TITLE_Y,
    bodyFont(600, 28),
    tokens.vellum,
  );

  const regions = sortShareRegions(share.regions).slice(0, STATS_LIST_COLUMNS * STATS_LIST_ROWS);
  if (regions.length === 0) {
    drawText(
      ctx,
      ATLAS_SHARE.emptyRegions,
      80,
      STATS_LIST_TOP,
      bodyFont(400, 22),
      withAlpha(tokens.vellum, 0.6),
    );
    return;
  }

  const columnWidth = 480;
  const barWidth = 110;

  regions.forEach((region, index) => {
    const column = Math.floor(index / STATS_LIST_ROWS);
    const row = index % STATS_LIST_ROWS;
    const x = 80 + column * columnWidth;
    const y = STATS_LIST_TOP + row * STATS_LIST_ROW;
    const ratio = coverageRatio(region.communesOwned, region.communesTotal);

    ctx.font = bodyFont(400, 17);
    drawText(
      ctx,
      fitCanvasText(ctx, region.nom, 235),
      x,
      y,
      bodyFont(400, 17),
      withAlpha(tokens.vellum, 0.78),
    );

    ctx.fillStyle = withAlpha(tokens.veil, 0.9);
    ctx.fillRect(x + 245, y - 8, barWidth, 7);
    ctx.fillStyle = tokens.brass;
    ctx.fillRect(x + 245, y - 8, Math.max(ratio > 0 ? 3 : 0, barWidth * ratio), 7);

    drawText(
      ctx,
      coveragePercent(region.communesOwned, region.communesTotal),
      x + 440,
      y,
      monoFont(500, 17),
      tokens.brass,
      'right',
    );
  });
}

function paintFooter(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  share: AtlasShare,
  url: string,
  lineY: number,
  textTop: number,
): void {
  const center = SHARE_IMAGE_WIDTH / 2;
  ctx.strokeStyle = withAlpha(tokens.brass, 0.35);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(center - 90, lineY);
  ctx.lineTo(center + 90, lineY);
  ctx.stroke();

  const invitation = shareInvitation(share.pseudo, share.counts, url);
  ctx.font = bodyFont(400, 22);
  const lines = wrapCanvasText(ctx, invitation, SHARE_IMAGE_WIDTH - 2 * 130, 4);
  lines.forEach((line, index) => {
    drawText(
      ctx,
      line,
      center,
      textTop + index * 30,
      bodyFont(400, 22),
      withAlpha(tokens.vellum, 0.66),
      'center',
    );
  });
}

function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('La carte n’a pas pu être rasterisée.'));
    };
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('L’image n’a pas pu être encodée.'));
        return;
      }
      resolve(blob);
    }, SHARE_IMAGE_MIME);
  });
}

/**
 * Compose l'une des deux images 1080 × 1350 dans un canvas hors écran. Le
 * `devicePixelRatio` est ignoré : la sortie est exactement la constante
 * partagée, jamais une image deux fois plus grande sur un écran dense.
 *
 * `shareUrl` est l'adresse réellement partagée : le lien de parrainage du
 * joueur quand il est connu, l'origine de la page sinon. Aucun module ne lit
 * `window.location` ici, pour que l'image et le texte de partage restent
 * d'accord.
 */
export async function composeAtlasShareImage(
  kind: AtlasShareKind,
  share: AtlasShare,
  summary: AtlasSummary,
  shareUrl: string,
): Promise<Blob> {
  const tokens = readShareTokens();
  await loadShareFonts();

  const canvas = document.createElement('canvas');
  canvas.width = SHARE_IMAGE_WIDTH;
  canvas.height = SHARE_IMAGE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('Le navigateur ne fournit pas de contexte de dessin.');

  paintBackdrop(ctx, tokens);
  paintFrame(ctx, tokens);

  if (kind === 'MAP') {
    paintHeader(ctx, tokens, ATLAS_ROOM.title, share.pseudo);

    const image = await loadSvgImage(buildAtlasMapSvg(summary, tokens));
    const aspect =
      image.naturalWidth > 0 && image.naturalHeight > 0
        ? image.naturalWidth / image.naturalHeight
        : 1;
    const drawWidth = MAP_HEIGHT * aspect;
    const drawHeight = drawWidth / aspect;
    const x = (SHARE_IMAGE_WIDTH - drawWidth) / 2;
    const y = MAP_TOP + (MAP_HEIGHT - drawHeight) / 2;
    ctx.drawImage(image, x, y, drawWidth, drawHeight);

    paintCountTiles(ctx, tokens, share, MAP_COUNTERS_TOP, 130);
    paintFooter(ctx, tokens, share, shareUrl, MAP_FOOTER_LINE, MAP_FOOTER_TOP);
  } else {
    paintHeader(ctx, tokens, ATLAS_SHARE.statsTitle, share.pseudo);
    paintCountTiles(ctx, tokens, share, STATS_TILES_TOP, STATS_TILES_HEIGHT);
    paintCompleteness(ctx, tokens, share);
    paintFooter(ctx, tokens, share, shareUrl, STATS_FOOTER_LINE, STATS_FOOTER_TOP);
  }

  return canvasToBlob(canvas);
}
