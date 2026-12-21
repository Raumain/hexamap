import { describe, expect, it } from 'bun:test';
import {
  createRng,
  createSeed,
  pickIndex,
  pickWeighted,
  RNG_VERSION,
  type Rng,
  secureRng,
  shuffle,
} from '@hexamap/api/services/rng';

/** Stub déterministe : consomme les valeurs dans l'ordre et échoue si épuisé. */
function stubRng(values: readonly number[]): { rng: Rng; calls: () => number } {
  let index = 0;
  return {
    rng: () => {
      const value = values[index];
      index += 1;
      if (value === undefined) {
        throw new Error('stubRng: séquence épuisée');
      }
      return value;
    },
    calls: () => index,
  };
}

describe('rng — CSPRNG, seeds et version', () => {
  it('expose une version non vide', () => {
    expect(RNG_VERSION.length).toBeGreaterThan(0);
  });

  it('createSeed produit 32 caractères hexadécimaux (128 bits) et des seeds distinctes', () => {
    const seeds = new Set<string>();
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const seed = createSeed();
      expect(seed).toMatch(/^[0-9a-f]{32}$/);
      seeds.add(seed);
    }
    expect(seeds.size).toBe(100);
  });

  it('secureRng produit des flottants dans [0, 1) non constants', () => {
    const values: number[] = [];
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const value = secureRng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      values.push(value);
    }
    expect(new Set(values).size).toBeGreaterThan(1);
  });
});

describe('rng — createRng déterministe', () => {
  it('deux instances avec le même seed produisent la même séquence de 10 valeurs', () => {
    const first = createRng(12345);
    const second = createRng(12345);
    const sequenceFirst: number[] = [];
    const sequenceSecond: number[] = [];
    for (let i = 0; i < 10; i += 1) {
      sequenceFirst.push(first());
      sequenceSecond.push(second());
    }
    expect(sequenceFirst).toEqual(sequenceSecond);
  });

  it('une seed hexadécimale produit la même séquence que son entier', () => {
    const hex = '00abcdef';
    const fromHex = createRng(hex);
    const fromNumber = createRng(Number.parseInt(hex, 16));
    for (let i = 0; i < 10; i += 1) {
      expect(fromHex()).toBe(fromNumber());
    }
  });

  it('accepte une seed hexadécimale de 32 caractères et rejette les seeds invalides', () => {
    const seed = createSeed();
    expect(() => createRng(seed)).not.toThrow();
    expect(() => createRng('abc')).toThrow();
    expect(() => createRng('zzzz')).toThrow();
    expect(() => createRng('')).toThrow();
  });
});

describe('rng — helpers consomment le rng injecté', () => {
  it('pickIndex suit la valeur du rng', () => {
    const stub = stubRng([0.4]);
    expect(pickIndex(5, stub.rng)).toBe(2);
    expect(stub.calls()).toBe(1);
  });

  it('pickWeighted choisit selon la séquence pondérée attendue', () => {
    const items = [
      { value: 'a', weight: 1 },
      { value: 'b', weight: 2 },
      { value: 'c', weight: 1 },
    ];
    const stub = stubRng([0.1, 0.3, 0.9]);
    expect(pickWeighted(items, stub.rng)).toBe('a');
    expect(pickWeighted(items, stub.rng)).toBe('b');
    expect(pickWeighted(items, stub.rng)).toBe('c');
    expect(stub.calls()).toBe(3);
  });

  it('shuffle suit la séquence attendue sans muter l’entrée', () => {
    const input = [1, 2, 3, 4];
    const stub = stubRng([0, 0.999999, 0]);
    const result = shuffle(input, stub.rng);
    expect(result).toEqual([2, 4, 3, 1]);
    expect(input).toEqual([1, 2, 3, 4]);
    expect(stub.calls()).toBe(3);
  });
});
