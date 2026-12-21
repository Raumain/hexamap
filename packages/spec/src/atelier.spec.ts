import { describe, expect, it } from 'bun:test';
import {
  CRAFT_BONUS_RATIO,
  CRAFT_THRESHOLD,
  CRAFT_TRANSITIONS,
  craftedScore,
  craftGroupKey,
  EDITION_SCORE,
  isCraftableRarity,
  nextCraftRarity,
  RARITY,
  type Rarity,
} from '@hexamap/shared';

describe('Atelier §3 — la marche des paliers', () => {
  it('les cinq transitions valent exactement le palier suivant', () => {
    expect(CRAFT_TRANSITIONS.COMMUNE).toBe('INHABITUELLE');
    expect(CRAFT_TRANSITIONS.INHABITUELLE).toBe('RARE');
    expect(CRAFT_TRANSITIONS.RARE).toBe('EPIQUE');
    expect(CRAFT_TRANSITIONS.EPIQUE).toBe('LEGENDAIRE');
    expect(CRAFT_TRANSITIONS.LEGENDAIRE).toBeNull();
    expect(CRAFT_TRANSITIONS.MYTHIQUE).toBeNull();
  });

  it('MYTHIQUE n’est jamais produit', () => {
    for (const rarity of RARITY) {
      expect(nextCraftRarity(rarity)).not.toBe('MYTHIQUE');
    }
  });

  it('aucun palier n’est sauté', () => {
    const visited: Rarity[] = ['COMMUNE'];
    let current: Rarity | null = 'COMMUNE';
    while (current !== null) {
      current = nextCraftRarity(current);
      if (current !== null) visited.push(current);
    }
    expect(visited).toEqual(['COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE']);
  });

  it('la fusion exige trois copies', () => {
    expect(CRAFT_THRESHOLD).toBe(3);
  });

  it('le plafond est atteint à LEGENDAIRE', () => {
    expect(isCraftableRarity('LEGENDAIRE')).toBe(false);
    expect(isCraftableRarity('MYTHIQUE')).toBe(false);
    expect(isCraftableRarity('EPIQUE')).toBe(true);
  });
});

describe('Atelier §3 — la clé de groupe', () => {
  it('distingue catégorie, référence et rareté', () => {
    const base = { category: 'COMMUNE', refCode: '75056', rarity: 'RARE' as const };
    expect(craftGroupKey(base)).toBe('COMMUNE:75056:RARE');
    expect(craftGroupKey({ ...base, category: 'RUE' })).not.toBe(craftGroupKey(base));
    expect(craftGroupKey({ ...base, refCode: '13055' })).not.toBe(craftGroupKey(base));
    expect(craftGroupKey({ ...base, rarity: 'EPIQUE' })).not.toBe(craftGroupKey(base));
  });
});

describe('Atelier §3 — le bonus des copies consommées', () => {
  it('le ratio vaut 0,6', () => {
    expect(CRAFT_BONUS_RATIO).toBe(0.6);
  });

  it('une moyenne hétérogène est amortie', () => {
    expect(craftedScore('INHABITUELLE', [100, 200, 300])).toBe(520);
  });

  it('trois copies identiques rendent le barème plus le bonus', () => {
    expect(craftedScore('EPIQUE', [1600, 1600, 1600])).toBe(2210);
  });

  it('sans bonus, le score est exactement le barème', () => {
    for (const rarity of RARITY) {
      expect(craftedScore(rarity, [0, 0, 0])).toBe(EDITION_SCORE[rarity]);
    }
  });

  it('le barème utilisé est celui du palier cible, pas de la source', () => {
    expect(craftedScore('LEGENDAIRE', [750, 750, 750])).toBe(2450);
  });
});

describe('Atelier §3 — une fusion rapporte toujours plus, et jamais plus de 3 500', () => {
  const BANDS: Record<'COMMUNE' | 'INHABITUELLE' | 'RARE' | 'EPIQUE', [number, number]> = {
    COMMUNE: [100, 900],
    INHABITUELLE: [800, 1400],
    RARE: [1000, 1750],
    EPIQUE: [1300, 2500],
  };

  for (const source of Object.keys(BANDS) as Array<keyof typeof BANDS>) {
    it(`la fusion depuis ${source} rend plus que la base, sous le plafond Mythique`, () => {
      const target = nextCraftRarity(source);
      if (target === null) throw new Error(`le palier ${source} doit être fondable`);
      const [min, max] = BANDS[source];
      for (let base = min; base <= max; base += 10) {
        const produced = craftedScore(target, [base, base, base]);
        expect(produced).toBeGreaterThan(base);
        expect(produced).toBeLessThanOrEqual(3500);
      }
    });
  }
});
