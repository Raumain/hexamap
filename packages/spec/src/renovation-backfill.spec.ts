import { describe, expect, it } from 'bun:test';
import {
  evaluateRenovationBackfill,
  type Rarity,
  type RenovationBackfillCard,
  type RenovationBackfillReference,
  renovationBonus,
} from '@hexamap/shared';

/**
 * Archi §2.4 — le rattrapage des scores de rénovation (domaine pur).
 *
 * Une carte COMMUNE ou RUE dont la rareté a été élevée d'un palier mais qui
 * porte encore `score_base` doit gagner le différentiel du barème d'édition.
 * Deux lectures décident : le référentiel quand la base n'a pas bougé, le
 * barème inversé quand elle a bougé. Aucune base ici : la décision est pure.
 */

function card(overrides: Partial<RenovationBackfillCard> = {}): RenovationBackfillCard {
  return {
    category: 'COMMUNE',
    refCode: 'C1',
    rarity: 'INHABITUELLE',
    score: 900,
    source: 'TICKET',
    ...overrides,
  };
}

function reference(
  overrides: Partial<RenovationBackfillReference> = {},
): RenovationBackfillReference {
  return { rarete: 'COMMUNE', scoreBase: 900, ...overrides };
}

const TIERS: ReadonlyArray<{ from: Rarity; to: Rarity; delta: number }> = [
  { from: 'COMMUNE', to: 'INHABITUELLE', delta: 200 },
  { from: 'INHABITUELLE', to: 'RARE', delta: 350 },
  { from: 'RARE', to: 'EPIQUE', delta: 500 },
  { from: 'EPIQUE', to: 'LEGENDAIRE', delta: 750 },
  { from: 'LEGENDAIRE', to: 'MYTHIQUE', delta: 1500 },
];

describe('Archi §2.4 — evaluateRenovationBackfill', () => {
  for (const tier of TIERS) {
    it(`corrige un passage ${tier.from} → ${tier.to} de ${tier.delta} points`, () => {
      const base = 1_000;
      const verdict = evaluateRenovationBackfill(
        card({ rarity: tier.to, score: base }),
        reference({ rarete: tier.from, scoreBase: base }),
      );

      expect(verdict.kind).toBe('CORRECT');
      if (verdict.kind !== 'CORRECT') return;

      expect(verdict.origin).toBe('REFERENCE');
      expect(verdict.delta).toBe(tier.delta);
      expect(verdict.delta).toBe(renovationBonus(tier.from, tier.to));
      expect(verdict.delta).toBeGreaterThan(0);
      expect(verdict.newScore).toBe(base + tier.delta);
      expect(verdict.newScore).toBeGreaterThan(base);
      expect(verdict.newScore).toBeGreaterThan(card({ score: base }).score);
    });
  }

  it('une commune à jour est laissée telle quelle', () => {
    const verdict = evaluateRenovationBackfill(
      card({ rarity: 'RARE', score: 750 }),
      reference({ rarete: 'RARE', scoreBase: 750 }),
    );

    expect(verdict).toEqual({ kind: 'NONE', reason: 'UP_TO_DATE' });
  });

  it('un écart de deux paliers est ambigu (TIER_GAP)', () => {
    const verdict = evaluateRenovationBackfill(
      card({ rarity: 'LEGENDAIRE', score: 900 }),
      reference({ rarete: 'RARE', scoreBase: 900 }),
    );

    expect(verdict).toEqual({ kind: 'AMBIGUOUS', reason: 'TIER_GAP' });
  });

  it('un écart négatif est ambigu (TIER_GAP)', () => {
    const verdict = evaluateRenovationBackfill(
      card({ rarity: 'COMMUNE', score: 900 }),
      reference({ rarete: 'RARE', scoreBase: 900 }),
    );

    expect(verdict).toEqual({ kind: 'AMBIGUOUS', reason: 'TIER_GAP' });
  });

  it('un score qui n’est la base d’aucun palier reste ambigu (NOT_A_BASE)', () => {
    // Le contrat a changé le 2026-12-09 : ce cas relevait du base périmé, parce
    // que le seul juge était `score_base`. Le barème inversé tranche désormais, et
    // 1 200 n'est la base ni d'un palier ÉPIQUE ni du palier inférieur RARE.
    const verdict = evaluateRenovationBackfill(
      card({ rarity: 'EPIQUE', score: 1_200 }),
      reference({ rarete: 'RARE', scoreBase: 900 }),
    );

    expect(verdict).toEqual({ kind: 'AMBIGUOUS', reason: 'NOT_A_BASE' });
  });

  it('une carte de L’Atelier n’est jamais corrigée', () => {
    const verdict = evaluateRenovationBackfill(
      card({ rarity: 'RARE', score: 900, source: 'CRAFT' }),
      reference({ rarete: 'INHABITUELLE', scoreBase: 900 }),
    );

    expect(verdict).toEqual({ kind: 'NONE', reason: 'CRAFT' });
  });

  it('une région et un département ne sont jamais corrigés', () => {
    for (const category of ['REGION', 'DEPARTEMENT'] as const) {
      const verdict = evaluateRenovationBackfill(
        card({ category, rarity: 'RARE', score: 900 }),
        reference({ rarete: 'INHABITUELLE', scoreBase: 900 }),
      );

      expect(verdict).toEqual({ kind: 'NONE', reason: 'NOT_LOCAL' });
    }
  });

  it('une référence absente donne REFERENCE_MISSING', () => {
    const verdict = evaluateRenovationBackfill(card(), null);

    expect(verdict).toEqual({ kind: 'NONE', reason: 'REFERENCE_MISSING' });
  });

  it('le rejeu d’une carte corrigée est idempotent (ALREADY_CORRECTED)', () => {
    const base = 2_900;
    const first = evaluateRenovationBackfill(
      card({ rarity: 'MYTHIQUE', score: base }),
      reference({ rarete: 'LEGENDAIRE', scoreBase: base }),
    );

    expect(first.kind).toBe('CORRECT');
    if (first.kind !== 'CORRECT') return;

    const replayed = evaluateRenovationBackfill(
      card({ rarity: 'MYTHIQUE', score: first.newScore }),
      reference({ rarete: 'LEGENDAIRE', scoreBase: base }),
    );

    expect(replayed).toEqual({ kind: 'NONE', reason: 'ALREADY_CORRECTED' });
    expect(first.newScore).toBe(4_400);
  });
});

describe('Archi §2.4 — evaluateRenovationBackfill, barème inversé', () => {
  it('corrige une carte dont la base du référentiel a bougé (INVERSION)', () => {
    // RUE 40128 : score 1 105 (base RARE), rareté ÉPIQUE. Le référentiel dit
    // désormais COMMUNE / 700 — il ne sert plus à rien, le barème tranche.
    const verdict = evaluateRenovationBackfill(
      card({ category: 'RUE', rarity: 'EPIQUE', score: 1_105 }),
      reference({ rarete: 'COMMUNE', scoreBase: 700 }),
    );

    expect(verdict).toEqual({
      kind: 'CORRECT',
      delta: 500,
      newScore: 1_605,
      origin: 'INVERSION',
    });
  });

  it('corrige un palier bas par inversion (812 → 1 162)', () => {
    const verdict = evaluateRenovationBackfill(
      card({ category: 'RUE', rarity: 'RARE', score: 812 }),
      reference({ rarete: 'COMMUNE', scoreBase: 700 }),
    );

    expect(verdict).toEqual({
      kind: 'CORRECT',
      delta: 350,
      newScore: 1_162,
      origin: 'INVERSION',
    });
  });

  it('une carte à la frontière de deux paliers est ambiguë et jamais corrigée (BOUNDARY)', () => {
    // 900 est à la fois une base COMMUNE et INHABITUELLE : on ne devine pas.
    const atBase = evaluateRenovationBackfill(
      card({ rarity: 'COMMUNE', score: 900 }),
      reference({ rarete: 'RARE', scoreBase: 3_000 }),
    );
    expect(atBase).toEqual({ kind: 'AMBIGUOUS', reason: 'BOUNDARY' });

    // 1 368 est à la frontière INHABITUELLE / RARE, et 1 368 − 500 = 868 n'est
    // pas une base RARE : aucune correction ne peut être déduite.
    const atTier = evaluateRenovationBackfill(
      card({ rarity: 'EPIQUE', score: 1_368 }),
      reference({ rarete: 'COMMUNE', scoreBase: 700 }),
    );
    expect(atTier).toEqual({ kind: 'AMBIGUOUS', reason: 'BOUNDARY' });
  });

  it('un score déjà à sa propre rareté est à jour (UP_TO_DATE par inversion)', () => {
    const verdict = evaluateRenovationBackfill(
      card({ category: 'RUE', rarity: 'RARE', score: 1_001 }),
      reference({ rarete: 'COMMUNE', scoreBase: 700 }),
    );

    expect(verdict).toEqual({ kind: 'NONE', reason: 'UP_TO_DATE' });
  });

  it('un score déjà corrigé par inversion est idempotent (ALREADY_CORRECTED)', () => {
    // 1 162 est un trou du barème, mais 1 162 − 350 = 812 est une base INHABITUELLE.
    const verdict = evaluateRenovationBackfill(
      card({ category: 'RUE', rarity: 'RARE', score: 1_162 }),
      reference({ rarete: 'COMMUNE', scoreBase: 700 }),
    );

    expect(verdict).toEqual({ kind: 'NONE', reason: 'ALREADY_CORRECTED' });
  });

  it('une correction par inversion ne baisse jamais le score', () => {
    const verdict = evaluateRenovationBackfill(
      card({ category: 'RUE', rarity: 'EPIQUE', score: 1_105 }),
      reference({ rarete: 'COMMUNE', scoreBase: 700 }),
    );

    expect(verdict.kind).toBe('CORRECT');
    if (verdict.kind !== 'CORRECT') return;
    expect(verdict.delta).toBeGreaterThan(0);
    expect(verdict.newScore).toBeGreaterThan(1_105);
  });
});
