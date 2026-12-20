import { SCRATCH_COVERAGE_STRIDE, scratchStampAlpha, scratchStampSpacing } from '@hexamap/shared';
import { SCRATCH_DISSOLVE_MS } from './scratch-cell-state';
import {
  avancerLesGravats,
  type DebrisParticle,
  DUST_GOLD,
  mulberry32,
  type Palette,
  type Point,
} from './scratch-particles';

/**
 * Le moteur de peinture du grattoir : metal, grain, tampon de pinceau, trait
 * et gravats. Aucun état React ici ; le composant pilote uniquement les gestes
 * et les cycles de vie.
 */

const GRAIN_SIZE = 96;
const GRAIN_ALPHA = 0.07;
const SPECULAR_ANGLE = (25 * Math.PI) / 180;
// Un grattoir enlève la matière sur toute la surface de contact : le tampon est
// un plateau, seul le bord est tendre. Une décroissance pure ne laissait compter
// que ~35 % du rayon par checkCoverage (alpha < 128), donc un tap ne pesait que
// 0,45 % de la case et les neuf taps du banc n'atteignaient jamais les 40 %.
const SPRITE_PLATEAU = 0.68;
const SPRITE_RIM_EXPONENT = 1.1;
const SPRITE_STOPS = 20;
const HATCH_STEP = 8;
const DUST_PALE = '#e6d3a3';
const STAMP_INK = 'rgba(239, 231, 215, 0.24)';

// Fallbacks alignés sur le bloc @theme de styles.css : les variables CSS ne sont
// pas lisibles depuis un contexte 2d, donc paint() les recopie à chaque passe.
const FOIL_FALLBACK = '#3a423d';
const FOIL_DEEP_FALLBACK = '#232926';
const FOIL_HI_FALLBACK = '#7b8a80';

export const FOIL_PALETTE_FALLBACK: Palette = {
  hi: FOIL_HI_FALLBACK,
  mid: FOIL_FALLBACK,
  deep: FOIL_DEEP_FALLBACK,
};

export interface CoverageContext {
  getImageData(x: number, y: number, width: number, height: number): { data: ArrayLike<number> };
}

function readToken(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value.length > 0 ? value : fallback;
}

export function readFoilPalette(): Palette {
  return {
    hi: readToken('--color-foil-hi', FOIL_HI_FALLBACK),
    mid: readToken('--color-foil', FOIL_FALLBACK),
    deep: readToken('--color-foil-deep', FOIL_DEEP_FALLBACK),
  };
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Grain 96 × 96 déterministe : un redimensionnement repeint le même motif. */
function createGrain(seed: number): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_SIZE;
  canvas.height = GRAIN_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  const data = image.data;
  const random = mulberry32(seed * 2654435761 + 1);
  for (let i = 0; i < data.length; i += 4) {
    const shade = Math.floor(random() * 255);
    data[i] = shade;
    data[i + 1] = shade;
    data[i + 2] = shade;
    // 0,5 à 1,0 : sous 0,5, la multiplication `destination-in` percerait le
    // plateau du tampon et la case ne se révélerait plus au doigt.
    data[i + 3] = 128 + Math.floor(random() * 127);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function creerTamponDePinceau(radius: number, index: number): HTMLCanvasElement | null {
  const size = Math.max(4, Math.ceil(radius * 2 + 8));
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext('2d');
  if (!sctx) return null;
  const centre = size / 2;
  const gradient = sctx.createRadialGradient(centre, centre, 0, centre, centre, radius);
  // Vingt arrêts : à huit, le genou du plateau se lirait comme un anneau.
  for (let i = 0; i <= SPRITE_STOPS; i += 1) {
    const t = i / SPRITE_STOPS;
    const a = t <= SPRITE_PLATEAU ? 1 : ((1 - t) / (1 - SPRITE_PLATEAU)) ** SPRITE_RIM_EXPONENT;
    gradient.addColorStop(t, `rgba(0, 0, 0, ${Math.max(0, a).toFixed(4)})`);
  }
  sctx.fillStyle = gradient;
  sctx.beginPath();
  sctx.arc(centre, centre, radius, 0, Math.PI * 2);
  sctx.fill();

  const grain = createGrain(index * 31 + 7);
  const pattern = grain ? sctx.createPattern(grain, 'repeat') : null;
  if (pattern) {
    // Le tampon hérite du grain : il raie au lieu de gommer rond.
    sctx.globalCompositeOperation = 'destination-in';
    sctx.globalAlpha = 1;
    sctx.fillStyle = pattern;
    sctx.fillRect(0, 0, size, size);
    sctx.globalCompositeOperation = 'source-over';
  }

  // Bord déchiqueté : douze encoches le long de la circonférence.
  const random = mulberry32(index * 7919 + 13);
  const notch = Math.max(1, radius * 0.12);
  sctx.globalAlpha = 0.35;
  sctx.fillStyle = '#000000';
  sctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 12; i += 1) {
    const angle = random() * Math.PI * 2;
    const distance = radius * (0.86 + random() * 0.14);
    sctx.beginPath();
    sctx.arc(
      centre + Math.cos(angle) * distance,
      centre + Math.sin(angle) * distance,
      notch,
      0,
      Math.PI * 2,
    );
    sctx.fill();
  }
  sctx.globalAlpha = 1;
  sctx.globalCompositeOperation = 'source-over';
  return sprite;
}

function peindreMetal(ctx: CanvasRenderingContext2D, w: number, h: number, palette: Palette): void {
  // 1. Le métal : haut éclairé, bas dans l'ombre.
  const vertical = ctx.createLinearGradient(0, 0, 0, h);
  vertical.addColorStop(0, palette.hi);
  vertical.addColorStop(0.5, palette.mid);
  vertical.addColorStop(1, palette.deep);
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, w, h);
}

function peindreBandeSpeculaire(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // 2. La bande spéculaire : c'est elle qui fait lire du métal.
  const dx = Math.cos(SPECULAR_ANGLE);
  const dy = Math.sin(SPECULAR_ANGLE);
  const span = Math.abs(w * dx) + Math.abs(h * dy);
  const specular = ctx.createLinearGradient(
    w / 2 - (dx * span) / 2,
    h / 2 - (dy * span) / 2,
    w / 2 + (dx * span) / 2,
    h / 2 + (dy * span) / 2,
  );
  specular.addColorStop(0, 'rgba(255, 255, 255, 0)');
  specular.addColorStop(0.36, 'rgba(255, 255, 255, 0)');
  specular.addColorStop(0.46, 'rgba(255, 255, 255, 0.10)');
  specular.addColorStop(0.62, 'rgba(255, 255, 255, 0)');
  specular.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = specular;
  ctx.fillRect(0, 0, w, h);
}

function peindreGrain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  // 3. Le grain métallique, tuilé.
  const grain = createGrain(seed);
  const pattern = grain ? ctx.createPattern(grain, 'repeat') : null;
  if (pattern) {
    ctx.globalAlpha = GRAIN_ALPHA;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
}

function peindreSerigraphie(ctx: CanvasRenderingContext2D, w: number, h: number, hi: string): void {
  // 4. Le motif imprimé : sérigraphie à peine visible.
  ctx.globalAlpha = 0.02;
  ctx.strokeStyle = hi;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = -h; x < w + h; x += HATCH_STEP) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function peindreBiseau(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hi: string,
  deep: string,
): void {
  // 5. Le biseau intérieur : lumière en haut à gauche, ombre en bas à droite.
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = hi;
  ctx.beginPath();
  ctx.moveTo(0.5, h - 0.5);
  ctx.lineTo(0.5, 0.5);
  ctx.lineTo(w - 0.5, 0.5);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = deep;
  ctx.beginPath();
  ctx.moveTo(w - 0.5, 0.5);
  ctx.lineTo(w - 0.5, h - 0.5);
  ctx.lineTo(0.5, h - 0.5);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function peindrePourtourUse(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // 6. Le pourtour usé.
  const vignette = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.15,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.75,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function peindrePoussiereDeLaiton(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // 7. La poussière de laiton : semis déterministe, aplats only.
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = DUST_GOLD;
  for (let i = 0; i < 14; i += 1) {
    const px = (((i * 73) % 97) / 97) * w;
    const py = (((i * 41) % 89) / 89) * h;
    const dotRadius = 0.6 + (i % 3) * 0.5;
    ctx.beginPath();
    ctx.arc(px, py, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = DUST_PALE;
  for (let i = 0; i < 9; i += 1) {
    const px = (((i * 59) % 83) / 83) * w;
    const py = (((i * 31) % 71) / 71) * h;
    ctx.beginPath();
    ctx.arc(px, py, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function peindreMarqueDuTicket(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // 8. L'identité du ticket.
  ctx.save();
  ctx.fillStyle = STAMP_INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(Math.min(w, h) * 0.42)}px "JetBrains Mono", monospace`;
  ctx.fillText('?', w / 2, h / 2 - h * 0.06);
  ctx.font = `700 ${Math.max(7, Math.round(Math.min(w, h) * 0.1))}px "JetBrains Mono", monospace`;
  ctx.fillText('HEXAMAP', w / 2, h / 2 + h * 0.18);
  ctx.restore();
}

export function peindreSurfaceDuTicket(
  ctx: CanvasRenderingContext2D,
  options: { w: number; h: number; index: number; palette: Palette },
): void {
  const { w, h, index, palette } = options;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  peindreMetal(ctx, w, h, palette);
  peindreBandeSpeculaire(ctx, w, h);
  peindreGrain(ctx, w, h, index + 1);
  peindreSerigraphie(ctx, w, h, palette.hi);
  peindreBiseau(ctx, w, h, palette.hi, palette.deep);
  peindrePourtourUse(ctx, w, h);
  peindrePoussiereDeLaiton(ctx, w, h);
  peindreMarqueDuTicket(ctx, w, h);
}

/** Part de la surface grattée (alpha < 128) sur la grille d'échantillonnage. */
export function mesurerCouvertureGrattee(
  ctx: CoverageContext,
  width: number,
  height: number,
): number {
  if (width === 0 || height === 0) return 0;
  const data = ctx.getImageData(0, 0, width, height).data;
  let erased = 0;
  let total = 0;
  for (let y = 0; y < height; y += SCRATCH_COVERAGE_STRIDE) {
    for (let x = 0; x < width; x += SCRATCH_COVERAGE_STRIDE) {
      const alpha = data[(y * width + x) * 4 + 3] ?? 255;
      total += 1;
      if (alpha < 128) erased += 1;
    }
  }
  if (total === 0) return 0;
  return erased / total;
}

export function rendreLesGravats(
  dctx: CanvasRenderingContext2D,
  debrisCanvas: HTMLCanvasElement,
  particles: readonly DebrisParticle[],
  previousTime: number,
  now: number,
  size: { w: number; h: number },
): { particles: DebrisParticle[]; time: number; animated: boolean } {
  const { w, h } = size;
  if (w === 0 || h === 0) {
    return { particles: [], time: previousTime, animated: false };
  }
  const delta = previousTime === 0 ? 16 : Math.min(64, Math.max(1, now - previousTime));
  const dpr = window.devicePixelRatio || 1;
  // Effacer sous transformation identité : sinon l'arrondi du DPR laisse
  // une bande de gravats figée sur les bords droit et bas.
  dctx.setTransform(1, 0, 0, 1, 0, 0);
  dctx.clearRect(0, 0, debrisCanvas.width, debrisCanvas.height);
  dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  dctx.globalAlpha = 1;

  const alive = avancerLesGravats(particles, delta, size);
  for (const particle of alive) {
    dctx.globalAlpha = Math.min(1, particle.life / 180);
    dctx.fillStyle = particle.colour;
    dctx.fillRect(particle.x, particle.y, particle.size, particle.size);
  }
  dctx.globalAlpha = 1;

  if (alive.length === 0) {
    return { particles: alive, time: 0, animated: false };
  }
  return { particles: alive, time: now, animated: true };
}

export function tamponnerLeTrait(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  from: Point,
  to: Point,
  now: number,
  options: {
    radius: number;
    pressure: number;
    lastTime: number;
    moveCount: number;
    index: number;
    spawn: (
      x: number,
      y: number,
      dirX: number,
      dirY: number,
      len: number,
      speed: number,
      random: () => number,
    ) => void;
  },
): number {
  const { radius, pressure, lastTime, moveCount, index, spawn } = options;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  const dt = Math.min(64, Math.max(1, now - lastTime));
  const speed = len / dt;
  const alpha = scratchStampAlpha(speed, pressure);
  const step = scratchStampSpacing(radius);
  const count = Math.min(160, Math.max(1, Math.ceil(len / step)));
  const jitter = radius * 0.06;
  const random = mulberry32((Math.floor(now) * 131 + moveCount * 17 + index * 7) >>> 0);

  ctx.globalCompositeOperation = 'destination-out';
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 1 : i / (count - 1);
    const px = from.x + dx * t + (random() - 0.5) * 2 * jitter;
    const py = from.y + dy * t + (random() - 0.5) * 2 * jitter;
    const scale = 0.94 + random() * 0.12;
    const rotation = random() * Math.PI * 2;
    const size = sprite.width * scale;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rotation);
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
    ctx.restore();

    spawn(px, py, dx, dy, len, speed, random);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  return speed;
}

export function estomperLaCase(
  targets: Array<HTMLCanvasElement | null>,
  reducedMotion: boolean,
): void {
  for (const target of targets) {
    if (!target) continue;
    if (reducedMotion) {
      target.style.opacity = '0';
    } else {
      target.style.transition = `opacity ${SCRATCH_DISSOLVE_MS}ms ease-out`;
      target.style.opacity = '0';
    }
  }
}
