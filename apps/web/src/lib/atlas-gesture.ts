/**
 * Le domaine des gestes de L'Atlas : une boîte carrée du plan et les trois
 * opérations qu'un doigt lui fait subir. Aucun accès au DOM, aucun état : ce
 * module se teste sans navigateur, dans `packages/spec`.
 */

/** Le facteur de zoom maximal : au-delà, la carte ne dit plus rien. */
export const ATLAS_MAX_ZOOM = 6;

/** Une boîte du plan, en unités de carte — carrée, comme le `viewBox` qu'elle décrit. */
export interface MapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Le cadre d'un plan illisible : jamais un `NaN` ne doit atteindre le DOM. */
const FALLBACK_BOX: MapBox = { x: 0, y: 0, w: 1000, h: 1000 };

function usable(box: MapBox): boolean {
  return (
    Number.isFinite(box.x) &&
    Number.isFinite(box.y) &&
    Number.isFinite(box.w) &&
    Number.isFinite(box.h) &&
    box.w > 0 &&
    box.h > 0
  );
}

/** Ramène une boîte à un carré centré sur elle-même : le plan n'est jamais étiré. */
function toSquare(box: MapBox): MapBox {
  const side = Math.max(box.w, box.h);
  const centerX = box.x + box.w / 2;
  const centerY = box.y + box.h / 2;
  return { x: centerX - side / 2, y: centerY - side / 2, w: side, h: side };
}

function roundFour(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** Lit un `viewBox` SVG : quatre nombres finis et deux côtés strictement positifs. */
export function viewBoxToBox(viewBox: string): MapBox | null {
  const parts = viewBox
    .trim()
    .split(/[\s,]+/)
    .filter((part) => part.length > 0)
    .map(Number);
  if (parts.length !== 4) return null;
  const [x, y, w, h] = parts as [number, number, number, number];
  if (![x, y, w, h].every(Number.isFinite)) return null;
  if (w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}

/** Écrit une boîte en `viewBox`, arrondi au dix-millième. Vide si elle est illisible. */
export function boxToViewBox(box: MapBox): string {
  if (!usable(box)) return '';
  return [box.x, box.y, box.w, box.h].map(roundFour).join(' ');
}

/** La largeur plancher d'un cadre : son côté divisé par le zoom maximal. */
export function minBoxWidth(base: MapBox): number {
  return (usable(base) ? base.w : FALLBACK_BOX.w) / ATLAS_MAX_ZOOM;
}

/**
 * Glisse la carte sous le doigt : un déplacement de `dxPx` à l'écran vaut
 * `dxPx × (côté / largeur)` en unités de carte, et le plan suit le contraire du
 * geste — tirer vers la droite découvre l'ouest.
 */
export function panBox(box: MapBox, dxPx: number, dyPx: number, widthPx: number): MapBox {
  if (!usable(box)) return FALLBACK_BOX;
  const square = toSquare(box);
  if (!Number.isFinite(dxPx) || !Number.isFinite(dyPx)) return square;
  if (!Number.isFinite(widthPx) || widthPx <= 0) return square;
  const scale = square.w / widthPx;
  return {
    x: square.x - dxPx * scale,
    y: square.y - dyPx * scale,
    w: square.w,
    h: square.h,
  };
}

/**
 * Zoome autour d'un point exprimé dans les unités de la boîte. `factor` est un
 * multiplicateur de largeur — `0,5` divise le côté par deux —, borné entre
 * `minWidth` et le côté du cadre de référence. Le point d'ancrage ne bouge pas
 * tant que le cadre ne vient pas le contraindre.
 */
export function zoomBoxAt(
  box: MapBox,
  factor: number,
  anchorU: number,
  anchorV: number,
  base: MapBox,
  minWidth: number,
): MapBox {
  const frame = usable(base) ? toSquare(base) : FALLBACK_BOX;
  if (!usable(box)) return frame;
  const square = toSquare(box);
  const floor =
    Number.isFinite(minWidth) && minWidth > 0 ? Math.min(minWidth, frame.w) : minBoxWidth(frame);
  const ratio = Number.isFinite(factor) && factor > 0 ? factor : 1;
  const width = Math.min(Math.max(square.w * ratio, floor), frame.w);
  const scale = width / square.w;
  const u = Number.isFinite(anchorU) ? anchorU : square.x + square.w / 2;
  const v = Number.isFinite(anchorV) ? anchorV : square.y + square.h / 2;
  return clampBox(
    {
      x: u - (u - square.x) * scale,
      y: v - (v - square.y) * scale,
      w: width,
      h: width,
    },
    frame,
  );
}

/**
 * Garde la boîte dans son cadre : jamais plus grande, jamais dehors, toujours
 * carrée. Une boîte déjà contenue ressort identique — un rendu par déplacement
 * ne doit pas dériver.
 */
export function clampBox(box: MapBox, base: MapBox): MapBox {
  const frame = usable(base) ? toSquare(base) : FALLBACK_BOX;
  if (!usable(box)) return frame;
  const side = Math.min(Math.max(box.w, box.h), frame.w);
  const half = side / 2;
  const centerX = box.x + box.w / 2;
  const centerY = box.y + box.h / 2;
  const lowX = frame.x + half;
  const highX = frame.x + frame.w - half;
  const lowY = frame.y + half;
  const highY = frame.y + frame.h - half;
  const x = highX < lowX ? frame.x + frame.w / 2 : Math.min(Math.max(centerX, lowX), highX);
  const y = highY < lowY ? frame.y + frame.h / 2 : Math.min(Math.max(centerY, lowY), highY);
  return { x: x - half, y: y - half, w: side, h: side };
}
