import { describe, expect, it } from 'bun:test';
import { createRng, createSeed, deriveRng, type Rng, secureRng } from '@hexamap/api/services/rng';

/** Tire une séquence de valeurs depuis un RNG pour comparer des flux sans figer de nombres. */
function sequence(rng: Rng, length = 10): number[] {
  const values: number[] = [];
  for (let i = 0; i < length; i += 1) {
    values.push(rng());
  }
  return values;
}

/**
 * Reproduit la sélection du RNG du grattage de `apps/api/src/routes/tickets.ts`
 * (voisin du Belvédère) : dérivé de la seed persistée pour les tickets seedés,
 * repli sur le CSPRNG pour les tickets antérieurs à la migration 0045 (`seed null`).
 */
function scratchRngFor(seed: string | null, cellIndex: number): Rng {
  return seed ? deriveRng(seed, cellIndex) : secureRng;
}

describe('rng — deriveRng déterministe', () => {
  it('même seed et même sel produisent la même séquence', () => {
    const seed = '0123456789abcdef0123456789abcdef';
    const first = sequence(deriveRng(seed, 3));
    const second = sequence(deriveRng(seed, 3));
    expect(first).toEqual(second);
  });

  it('des sels différents produisent des séquences différentes', () => {
    const seed = '0123456789abcdef0123456789abcdef';
    const base = sequence(deriveRng(seed, 0));
    const otherSalt = sequence(deriveRng(seed, 1));
    const largeSalt = sequence(deriveRng(seed, 42));
    expect(otherSalt).not.toEqual(base);
    expect(largeSalt).not.toEqual(base);
    expect(largeSalt).not.toEqual(otherSalt);
  });

  it('des seeds différentes produisent des séquences différentes', () => {
    const first = sequence(deriveRng('aaaaaaaa', 0));
    const second = sequence(deriveRng('bbbbbbbb', 0));
    expect(first).not.toEqual(second);
  });

  it('accepte une seed de toute longueur hexadécimale, y compris créée par createSeed', () => {
    const seed = createSeed();
    expect(seed).toMatch(/^[0-9a-fA-F]+$/);
    const first = sequence(deriveRng(seed, 0));
    const second = sequence(deriveRng(seed, 0));
    expect(first).toEqual(second);
  });

  it('refuse une seed non hexadécimale ou vide', () => {
    expect(() => deriveRng('zzzz', 0)).toThrow();
    expect(() => deriveRng('', 0)).toThrow();
    expect(() => deriveRng('1234-5678', 0)).toThrow();
  });
});

describe('rng — grattage : seed persistée ou repli CSPRNG', () => {
  it('un ticket seedé rejoue le même voisin du Belvédère pour le même index gratté', () => {
    const seed = 'deadbeefcafebabe0011223344556677';
    const replay = sequence(scratchRngFor(seed, 5));
    const fresh = sequence(scratchRngFor(seed, 5));
    expect(replay).toEqual(fresh);
    expect(replay).toEqual(sequence(deriveRng(seed, 5)));
  });

  it('deux cases grattées d’un même ticket seedé n’utilisent pas la même séquence', () => {
    const seed = 'deadbeefcafebabe0011223344556677';
    const cell0 = sequence(scratchRngFor(seed, 0));
    const cell1 = sequence(scratchRngFor(seed, 1));
    expect(cell1).not.toEqual(cell0);
  });

  it('un ticket legacy (seed null) retombe sur le CSPRNG secureRng', () => {
    expect(scratchRngFor(null, 0)).toBe(secureRng);
  });

  it('ne confond pas deriveRng avec createRng pour une même seed', () => {
    const seed = '01234567';
    expect(sequence(deriveRng(seed, 0))).not.toEqual(sequence(createRng(seed)));
  });
});
