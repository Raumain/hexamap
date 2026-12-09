import { describe, expect, it } from 'bun:test';
import {
  communeRarity,
  communeScore,
  RARITY,
  type Rarity,
  rueRarity,
  rueScore,
  type ScoreBaseMatch,
  scoreBaseMatch,
} from '@hexamap/shared';

/**
 * Archi §2.4 — le barème inversé (domaine pur).
 *
 * `scoreBaseMatch` rend le (ou les) palier(s) dont un score peut être la base.
 * Les valeurs attendues ici ont été vérifiées par force brute sur les deux
 * formules : `Math.round` n'est pas surjectif, donc le barème a des trous
 * (aucune rue ne vaut 1 002 ni 1 305) et des bornes partagées (900 et 1 368
 * pour une commune, 811 pour une rue).
 */

function containsRarity(match: ScoreBaseMatch, rarity: Rarity): boolean {
  if (match.kind === 'BASE') {
    return match.rarity === rarity;
  }
  if (match.kind === 'AMBIGUOUS') {
    return match.rarities.includes(rarity);
  }
  return false;
}

describe('Archi §2.4 — scoreBaseMatch, bornes de commune', () => {
  it('899 est une base COMMUNE, 900 chevauche, 901 est INHABITUELLE', () => {
    expect(scoreBaseMatch('COMMUNE', 899)).toEqual({ kind: 'BASE', rarity: 'COMMUNE' });
    expect(scoreBaseMatch('COMMUNE', 900)).toEqual({
      kind: 'AMBIGUOUS',
      rarities: ['COMMUNE', 'INHABITUELLE'],
    });
    expect(scoreBaseMatch('COMMUNE', 901)).toEqual({ kind: 'BASE', rarity: 'INHABITUELLE' });
  });

  it('1 367 est INHABITUELLE, 1 368 chevauche, 1 369 est RARE', () => {
    expect(scoreBaseMatch('COMMUNE', 1367)).toEqual({ kind: 'BASE', rarity: 'INHABITUELLE' });
    expect(scoreBaseMatch('COMMUNE', 1368)).toEqual({
      kind: 'AMBIGUOUS',
      rarities: ['INHABITUELLE', 'RARE'],
    });
    expect(scoreBaseMatch('COMMUNE', 1369)).toEqual({ kind: 'BASE', rarity: 'RARE' });
  });

  it('rejette un score hors de la plage plausible d’une commune', () => {
    expect(scoreBaseMatch('COMMUNE', 99)).toEqual({ kind: 'NONE' });
    expect(scoreBaseMatch('COMMUNE', 4001)).toEqual({ kind: 'NONE' });
  });
});

describe('Archi §2.4 — scoreBaseMatch, bornes de rue', () => {
  it('810 est COMMUNE, 811 chevauche, 812 est INHABITUELLE', () => {
    expect(scoreBaseMatch('RUE', 810)).toEqual({ kind: 'BASE', rarity: 'COMMUNE' });
    expect(scoreBaseMatch('RUE', 811)).toEqual({
      kind: 'AMBIGUOUS',
      rarities: ['COMMUNE', 'INHABITUELLE'],
    });
    expect(scoreBaseMatch('RUE', 812)).toEqual({ kind: 'BASE', rarity: 'INHABITUELLE' });
  });

  it('1 000 est INHABITUELLE, 1 001 est RARE, 1 002 est un trou', () => {
    expect(scoreBaseMatch('RUE', 1000)).toEqual({ kind: 'BASE', rarity: 'INHABITUELLE' });
    expect(scoreBaseMatch('RUE', 1001)).toEqual({ kind: 'BASE', rarity: 'RARE' });
    expect(scoreBaseMatch('RUE', 1002)).toEqual({ kind: 'NONE' });
  });

  it('1 305 est un trou entre RARE et ÉPIQUE, 1 317 est ÉPIQUE', () => {
    expect(scoreBaseMatch('RUE', 1305)).toEqual({ kind: 'NONE' });
    expect(scoreBaseMatch('RUE', 1317)).toEqual({ kind: 'BASE', rarity: 'EPIQUE' });
  });

  it('3 000 est MYTHIQUE, 3 050 est hors plage', () => {
    expect(scoreBaseMatch('RUE', 3000)).toEqual({ kind: 'BASE', rarity: 'MYTHIQUE' });
    expect(scoreBaseMatch('RUE', 3050)).toEqual({ kind: 'NONE' });
  });

  it('un intervalle démesuré déduplique ses bornes : rue ≈ 400 est COMMUNE', () => {
    // Les deux bornes tombent dans la même plage COMMUNE : la déduplication rend
    // une base sûre au lieu d'un faux chevauchement [COMMUNE, COMMUNE].
    expect(scoreBaseMatch('RUE', 400)).toEqual({ kind: 'BASE', rarity: 'COMMUNE' });
  });
});

describe('Archi §2.4 — scoreBaseMatch, aller-retour sur le barème', () => {
  const COMMUNE_POPULATIONS = [10, 500, 999, 1001, 4999, 5001, 20001, 100001, 300000];
  const RUE_OCCURRENCES = [1, 3, 6, 21, 101, 501, 1000, 10000];

  it('retrouve le palier d’une commune depuis son score', () => {
    for (const population of COMMUNE_POPULATIONS) {
      const score = communeScore(population);
      const match = scoreBaseMatch('COMMUNE', score);
      expect({ population, score, ok: containsRarity(match, communeRarity(population)) }).toEqual({
        population,
        score,
        ok: true,
      });
    }
  });

  it('retrouve le palier d’une rue depuis son score', () => {
    for (const occurrences of RUE_OCCURRENCES) {
      const score = rueScore(occurrences);
      const match = scoreBaseMatch('RUE', score);
      expect({ occurrences, score, ok: containsRarity(match, rueRarity(occurrences)) }).toEqual({
        occurrences,
        score,
        ok: true,
      });
    }
  });
});

describe('Archi §2.4 — scoreBaseMatch, ordre du domaine', () => {
  it('rend les deux paliers dans l’ordre RARITY, jamais l’ordre de rencontre', () => {
    const match = scoreBaseMatch('RUE', 811);
    expect(match.kind).toBe('AMBIGUOUS');
    if (match.kind !== 'AMBIGUOUS') return;
    const [first, second] = match.rarities;
    expect(RARITY.indexOf(first)).toBeLessThan(RARITY.indexOf(second));
  });
});
