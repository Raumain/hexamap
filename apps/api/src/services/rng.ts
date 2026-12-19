import { randomBytes, randomInt } from 'node:crypto';

/**
 * Utilitaires de tirage aléatoire purs et injectables (déterministes via seed).
 * Le générateur de production est `secureRng` (CSPRNG `node:crypto`) ; aucun
 * tirage ne retombe sur un aléa non cryptographique.
 */

export type Rng = () => number;

/**
 * Version du PRNG qui produit la grille d'un ticket à partir de sa seed
 * persistée (`createRng`, mulberry32). La seed elle-même est tirée par le
 * CSPRNG `createSeed` avant tout tirage.
 */
export const RNG_VERSION = 'mulberry32-v1';

/**
 * PRNG mulberry32, déterministe pour un seed donné. Retourne un flottant dans [0, 1).
 * Accepte un entier (`seed >>> 0`) ou une seed hexadécimale persistée.
 */
export function createRng(seed: number | string): Rng {
  let a: number;
  if (typeof seed === 'string') {
    if (!/^[0-9a-fA-F]+$/.test(seed)) {
      throw new Error(`createRng: seed hexadécimale invalide « ${seed} ».`);
    }
    a = Number.parseInt(seed, 16) >>> 0;
  } else {
    a = seed >>> 0;
  }
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Dérive un RNG mulberry32 déterministe à partir d'une seed hexadécimale
 * persistée et d'un sel entier (p. ex. l'index d'une case grattée). Deux sels
 * distincts ne réutilisent pas la même séquence.
 */
export function deriveRng(seed: string, salt: number): Rng {
  if (!/^[0-9a-fA-F]+$/.test(seed)) {
    throw new Error(`deriveRng: seed hexadécimale invalide « ${seed} ».`);
  }
  const base = Number.parseInt(seed, 16) >>> 0;
  const mixed = (base ^ Math.imul((salt + 1) >>> 0, 0x9e3779b1)) >>> 0;
  return createRng(mixed);
}

/** Générateur cryptographique de production : flottant uniforme dans [0, 1). */
export const secureRng: Rng = () => randomInt(0, 2 ** 32) / 2 ** 32;

/** Nouvelle seed uint32 aléatoire, encodée en 8 caractères hexadécimaux. */
export function createSeed(): string {
  return randomBytes(4).toString('hex');
}

/** Index uniforme dans [0, length[. */
export function pickIndex(length: number, rng: Rng): number {
  return Math.floor(rng() * length);
}

/** Tirage pondéré parmi une liste `{ value, weight }`. Les poids doivent être > 0. */
export function pickWeighted<T>(items: ReadonlyArray<{ value: T; weight: number }>, rng: Rng): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  if (total <= 0) {
    throw new Error('pickWeighted: total weight must be positive');
  }
  let roll = rng() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll < 0) {
      return item.value;
    }
  }
  // Garde-fou pour l'imprécision flottante (roll ≈ total).
  const last = items[items.length - 1];
  if (!last) {
    throw new Error('pickWeighted: empty items');
  }
  return last.value;
}

/** Mélange de Fisher–Yates, sans muter l'entrée. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const current = result[i];
    const other = result[j];
    if (current === undefined || other === undefined) {
      continue;
    }
    result[i] = other;
    result[j] = current;
  }
  return result;
}
