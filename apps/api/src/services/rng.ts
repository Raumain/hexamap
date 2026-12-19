import { createHmac, randomBytes, randomInt } from 'node:crypto';

/**
 * Utilitaires de tirage aléatoire purs et injectables (déterministes via seed).
 * En production, la seed d'un ticket est tirée par le CSPRNG `createSeed`
 * (`randomBytes(16)`), puis la grille est générée par un DRBG HMAC-SHA256
 * déterministe (`createRng`). `secureRng` reste le CSPRNG direct de
 * `node:crypto` pour les usages hors ticket/legacy : aucun tirage ne retombe
 * sur un aléa non cryptographique.
 */

export type Rng = () => number;

/**
 * Version de l'algorithme qui produit la grille d'un ticket à partir de sa
 * seed persistée : DRBG déterministe fondé sur HMAC-SHA256 (`createRng`).
 * La seed elle-même (128 bits, 32 caractères hexadécimaux) est tirée par le
 * CSPRNG `createSeed` avant tout tirage.
 */
export const RNG_VERSION = 'hmac-sha256-drbg-v1';

/** Domaine de séparation du DRBG (et de la dérivation de clé). */
const DRBG_DOMAIN = 'hexamap-hmac-sha256-drbg-v1';

/** Encode un entier non signé sur 4 octets big-endian. */
function uint32BE(value: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value >>> 0, 0);
  return out;
}

/**
 * Normalise une seed en octets :
 * - un entier est encodé sur 4 octets big-endian ;
 * - une chaîne hexadécimale de longueur ≤ 8 est encodée sur 4 octets
 *   big-endian (ex. `'deadbeef'` ≡ `0xdeadbeef`) ;
 * - une chaîne hexadécimale plus longue (ex. 32 caractères = 128 bits) est
 *   décodée directement en octets.
 * Rejette l'hexadécimal invalide ou de longueur impaire, ainsi que les nombres
 * non entiers.
 */
function seedToBytes(seed: number | string): Buffer {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed) || !Number.isInteger(seed)) {
      throw new Error(`seed numérique invalide « ${seed} ».`);
    }
    return uint32BE(seed);
  }
  if (!/^[0-9a-fA-F]+$/.test(seed) || seed.length % 2 !== 0) {
    throw new Error(`seed hexadécimale invalide « ${seed} ».`);
  }
  if (seed.length <= 8) {
    return uint32BE(Number.parseInt(seed, 16));
  }
  return Buffer.from(seed, 'hex');
}

/**
 * DRBG déterministe fondé sur HMAC-SHA256 : blocs de 32 octets générés via
 * `HMAC-SHA256(key, domaine + compteur big-endian)`, chaque flottant dans
 * [0, 1) consommant 4 octets (`uint32BE / 2**32`). Les appels successifs
 * consomment le bloc courant avant d'en redemander un nouveau.
 */
function createHmacRng(key: Uint8Array, domain: string): Rng {
  const domainBytes = Buffer.from(domain, 'utf8');
  const message = Buffer.alloc(domainBytes.length + 8);
  domainBytes.copy(message);
  let block: Buffer = Buffer.alloc(0);
  let offset = 0;
  let counter = 0;
  return () => {
    if (offset + 4 > block.length) {
      message.writeBigUInt64BE(BigInt(counter), domainBytes.length);
      block = createHmac('sha256', key).update(message).digest();
      counter += 1;
      offset = 0;
    }
    const value = block.readUInt32BE(offset);
    offset += 4;
    return value / 4294967296;
  };
}

/**
 * DRBG HMAC-SHA256 déterministe pour un seed donné. Retourne un flottant dans
 * [0, 1). Accepte un entier ou une seed hexadécimale persistée (8 ou 32
 * caractères hexadécimaux).
 */
export function createRng(seed: number | string): Rng {
  return createHmacRng(seedToBytes(seed), DRBG_DOMAIN);
}

/**
 * Dérive un DRBG HMAC-SHA256 déterministe à partir d'une seed hexadécimale
 * persistée et d'un sel entier (p. ex. l'index d'une case grattée). La clé
 * dérivée est `HMAC-SHA256(seedBytes, domaine + 'derive:' + sel)` ; deux sels
 * distincts ne réutilisent pas la même séquence.
 */
export function deriveRng(seed: string, salt: number): Rng {
  if (!Number.isFinite(salt) || !Number.isInteger(salt)) {
    throw new Error(`deriveRng: sel invalide « ${salt} ».`);
  }
  const seedBytes = seedToBytes(seed);
  const key = createHmac('sha256', seedBytes)
    .update(`${DRBG_DOMAIN}:derive:${salt}`, 'utf8')
    .digest();
  return createHmacRng(key, `${DRBG_DOMAIN}:derived`);
}

/** Générateur cryptographique de production : flottant uniforme dans [0, 1). */
export const secureRng: Rng = () => randomInt(0, 2 ** 32) / 2 ** 32;

/** Nouvelle seed aléatoire de 128 bits (CSPRNG), encodée en 32 caractères hexadécimaux. */
export function createSeed(): string {
  return randomBytes(16).toString('hex');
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
