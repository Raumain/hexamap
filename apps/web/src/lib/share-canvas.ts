/**
 * La plomberie commune aux images de partage composées au canvas.
 *
 * Rien de métier ici : les jetons de `styles.css`, l'alpha d'une couleur, les
 * trois familles de polices, le découpage et l'ajustement d'un texte, le
 * chargement d'une image SVG et l'encodage d'un blob. L'Atlas et Le Cartel
 * importent ce module ; aucune formule et aucun libellé n'y vivent.
 */

import { SHARE_IMAGE_MIME } from '@hexamap/shared';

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

export const TOKEN_VARS: Record<keyof ShareTokens, string> = {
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
export function withAlpha(color: string, alpha: number): string {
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

/** Métal d'un palier, réexporté depuis le domaine partagé pour les appelants. */
// ---------------------------------------------------------------------------
// Les polices auto-hébergées du cabinet.
// ---------------------------------------------------------------------------

export const DISPLAY_FONT = '"Fraunces", serif';
export const BODY_FONT = '"Instrument Sans", sans-serif';
export const MONO_FONT = '"JetBrains Mono", monospace';

/**
 * Les couples graisse/taille attendus avant de dessiner. Une face variable est
 * chargée pour sa famille et sa graisse, quelle que soit la taille demandée ;
 * les tailles listées couvrent celles que les deux composeurs emploient.
 */
const SHARE_FONTS = [
  '600 72px "Fraunces"',
  '600 30px "Instrument Sans"',
  '500 26px "JetBrains Mono"',
  '600 68px "Fraunces"',
  '500 30px "Instrument Sans"',
  '500 20px "JetBrains Mono"',
] as const;

export function displayFont(weight: number, size: number): string {
  return `${weight} ${size}px ${DISPLAY_FONT}`;
}

export function bodyFont(weight: number, size: number): string {
  return `${weight} ${size}px ${BODY_FONT}`;
}

export function monoFont(weight: number, size: number): string {
  return `${weight} ${size}px ${MONO_FONT}`;
}

export async function loadShareFonts(): Promise<void> {
  if (typeof document === 'undefined' || document.fonts === undefined) return;
  try {
    await Promise.all(SHARE_FONTS.map((font) => document.fonts.load(font)));
  } finally {
    await document.fonts.ready;
  }
}

// ---------------------------------------------------------------------------
// Le texte.
// ---------------------------------------------------------------------------

export function drawText(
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

export function fitCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 0 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return cut.length > 0 ? `${cut}…` : text;
}

// ---------------------------------------------------------------------------
// Les images.
// ---------------------------------------------------------------------------

export function loadSvgImage(svg: string): Promise<HTMLImageElement> {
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

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string = SHARE_IMAGE_MIME,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('L’image n’a pas pu être encodée.'));
        return;
      }
      resolve(blob);
    }, mime);
  });
}
