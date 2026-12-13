import { describe, expect, it } from 'bun:test';
import { buildRarityRows, EDITION_SCORE, RARITY, type Rarity } from '@hexamap/shared';

/**
 * Dictionnaire local — vue dérivée de GDD §2.2 à §2.5 (rareté, score, rénovation)
 * et §2.10 (L'Atelier, fusion). Les formules restent dans `@hexamap/shared`.
 */

function scoresOf(rows: ReturnType<typeof buildRarityRows>): number[] {
  return rows.map((row) => row.score);
}

function raritiesOf(rows: ReturnType<typeof buildRarityRows>): Rarity[] {
  return rows.map((row) => row.rarity);
}

describe('Dictionnaire — les lignes de rareté d’une commune', () => {
  const rows = buildRarityRows({ category: 'COMMUNE', baseRarity: 'COMMUNE', baseScore: 100 });

  it('part de la rareté de base et monte jusqu’à MYTHIQUE', () => {
    expect(raritiesOf(rows)).toEqual([
      'COMMUNE',
      'INHABITUELLE',
      'RARE',
      'EPIQUE',
      'LEGENDAIRE',
      'MYTHIQUE',
    ]);
  });

  it('le tirage garde le score de base, la rénovation ajoute le différentiel du barème', () => {
    expect(rows[0]).toMatchObject({ score: 100, origin: 'TIRAGE' });
    expect(scoresOf(rows)).toEqual([100, 300, 650, 1150, 1900, 3400]);
    expect(rows.slice(1).every((row) => row.origin === 'RENOVATION')).toBe(true);
  });

  it('la fusion d’une COMMUNE à 100 points vise INHABITUELLE à 460', () => {
    expect(rows[0]?.fusion).toEqual({ target: 'INHABITUELLE', score: 460 });
  });

  it('LEGENDAIRE et MYTHIQUE ne fusionnent pas', () => {
    const legendaire = rows.find((row) => row.rarity === 'LEGENDAIRE');
    const mythique = rows.find((row) => row.rarity === 'MYTHIQUE');
    expect(legendaire?.fusion).toBeNull();
    expect(mythique?.fusion).toBeNull();
  });
});

describe('Dictionnaire — une base haute ne redescend jamais', () => {
  it('base LEGENDAIRE : deux lignes, aucune fusion', () => {
    const rows = buildRarityRows({
      category: 'RUE',
      baseRarity: 'LEGENDAIRE',
      baseScore: 2000,
    });
    expect(raritiesOf(rows)).toEqual(['LEGENDAIRE', 'MYTHIQUE']);
    expect(scoresOf(rows)).toEqual([2000, 3500]);
    expect(rows.every((row) => row.fusion === null)).toBe(true);
  });

  it('base MYTHIQUE : une seule ligne', () => {
    const rows = buildRarityRows({ category: 'COMMUNE', baseRarity: 'MYTHIQUE', baseScore: 3500 });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ rarity: 'MYTHIQUE', score: 3500, fusion: null });
  });

  it('sans rareté de base, aucune ligne n’est inventée', () => {
    expect(buildRarityRows({ category: 'COMMUNE' })).toEqual([]);
  });
});

describe('Dictionnaire — région et département ne portent pas de rareté de base', () => {
  it('une région rend les six paliers du barème, tirés', () => {
    const rows = buildRarityRows({ category: 'REGION' });
    expect(scoresOf(rows)).toEqual(RARITY.map((rarity) => EDITION_SCORE[rarity]));
    expect(scoresOf(rows)).toEqual([200, 400, 750, 1250, 2000, 3500]);
    expect(rows.every((row) => row.origin === 'TIRAGE')).toBe(true);
  });

  it('un département de 100 000 habitants ajoute 100 à chaque palier', () => {
    const rows = buildRarityRows({ category: 'DEPARTEMENT', population: 100_000 });
    expect(scoresOf(rows)).toEqual([300, 500, 850, 1350, 2100, 3600]);
    expect(rows.every((row) => row.origin === 'TIRAGE')).toBe(true);
  });

  it('population absente → bonus minimal de 20', () => {
    const rows = buildRarityRows({ category: 'DEPARTEMENT', population: null });
    expect(scoresOf(rows)).toEqual([220, 420, 770, 1270, 2020, 3520]);
  });
});

describe('Dictionnaire — MYTHIQUE n’est jamais produit par une fusion', () => {
  it('aucune ligne de quelque catégorie que ce soit ne vise MYTHIQUE', () => {
    for (const category of ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'] as const) {
      const rows = buildRarityRows({
        category,
        baseRarity: category === 'COMMUNE' || category === 'RUE' ? 'COMMUNE' : null,
        baseScore: category === 'COMMUNE' || category === 'RUE' ? 100 : null,
        population: 50_000,
      });
      for (const row of rows) {
        expect(row.fusion?.target).not.toBe('MYTHIQUE');
      }
    }
  });

  it('la fusion consomme trois exemplaires au score de la ligne', () => {
    const rows = buildRarityRows({ category: 'RUE', baseRarity: 'COMMUNE', baseScore: 300 });
    const premiere = rows[0];
    expect(premiere?.fusion).toEqual({
      target: 'INHABITUELLE',
      score: 400 + Math.round(300 * 0.6),
    });
  });
});
