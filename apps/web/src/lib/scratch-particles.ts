/**
 * Moteur pur des gravats du grattoir : tirage déterministe et intégration
 * physique, sans accès au DOM. Tout le rendu canvas vit dans `scratch-canvas`.
 */

export interface Palette {
  hi: string;
  mid: string;
  deep: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface DebrisParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  colour: string;
}

export interface DebrisStroke {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  len: number;
}

export const MAX_DEBRIS = 40;
export const DEBRIS_GRAVITY = 0.35;
export const DUST_GOLD = '#c9a227';

/** Générateur pseudo-aléatoire déterministe à 32 bits, pour des gravats rejouables. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sème les éclats d'un trait de grattoir : ils partent sur les côtés, pas dans
 * l'axe. L'entrée n'est jamais mutée ; la liste rendue est bornée à `maxDebris`.
 */
export function semerLesGravats(
  particles: readonly DebrisParticle[],
  palette: Palette,
  count: number,
  trait: DebrisStroke,
  random: () => number,
  maxDebris = MAX_DEBRIS,
): DebrisParticle[] {
  const next = [...particles];
  const { x, y, dirX, dirY, len } = trait;
  const paletteList = [palette.mid, palette.deep, palette.hi];
  // Normale au trait : les éclats partent sur les côtés, pas dans l'axe.
  const normalX = len > 0 ? -dirY / len : 0;
  const normalY = len > 0 ? dirX / len : -1;
  const forwardX = len > 0 ? dirX / len : 0;
  const forwardY = len > 0 ? dirY / len : 0;

  for (let i = 0; i < count; i += 1) {
    if (next.length >= maxDebris) {
      next.shift();
    }
    const side = random() < 0.5 ? -1 : 1;
    const spread = 0.15 + random() * 0.45;
    const goldFleck = random() < 0.25;
    next.push({
      x,
      y,
      vx: normalX * side * spread - forwardX * 0.1,
      vy: normalY * side * spread - forwardY * 0.1 - 0.25 - random() * 0.35,
      life: 300 + random() * 200,
      size: 0.8 + random() * 1.4,
      colour: goldFleck
        ? DUST_GOLD
        : (paletteList[Math.floor(random() * paletteList.length)] ?? palette.mid),
    });
  }
  return next;
}

/**
 * Avance un pas de physique : gravité, vitesse et durée de vie. Les éclats
 * éteints ou sortis du cadre disparaissent. Ne mute pas la liste d'entrée.
 */
export function avancerLesGravats(
  particles: readonly DebrisParticle[],
  delta: number,
  size: { w: number; h: number },
): DebrisParticle[] {
  const { w, h } = size;
  if (w === 0 || h === 0) return [];
  const scale = delta / 16;
  const alive: DebrisParticle[] = [];
  for (const particle of particles) {
    const life = particle.life - delta;
    if (life <= 0) continue;
    const vy = particle.vy + DEBRIS_GRAVITY * scale;
    const x = particle.x + particle.vx * scale;
    const y = particle.y + vy * scale;
    if (x < 0 || x > w || y < 0 || y > h) continue;
    alive.push({ ...particle, x, y, vy, life });
  }
  return alive;
}
