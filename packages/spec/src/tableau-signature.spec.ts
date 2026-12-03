import { describe, expect, it } from 'bun:test';
import { type Category, type Rarity, tableauSignature } from '@hexamap/shared';

interface SignatureCard {
  id: string;
  category: Category;
  ref_code: string;
  rarity: Rarity;
  score: number;
}

function card(
  category: Category,
  ref_code: string,
  rarity: Rarity,
  id = `id-${category}`,
  score = 100,
): SignatureCard {
  return { id, category, ref_code, rarity, score };
}

const REGION = card('REGION', '11', 'RARE');
const DEPARTEMENT = card('DEPARTEMENT', '75', 'EPIQUE');
const COMMUNE = card('COMMUNE', '75056', 'COMMUNE');
const RUE = card('RUE', '42', 'MYTHIQUE');

describe('Palmarès §4.1 — la forme canonique d’une composition', () => {
  it('Palmarès §4.1 — quatre jetons dans l’ordre fixe des emplacements', () => {
    expect(tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE])).toBe(
      'REGION:11:RARE|DEPARTEMENT:75:EPIQUE|COMMUNE:75056:COMMUNE|RUE:42:MYTHIQUE',
    );
  });

  it('Palmarès §4.1 — l’ordre d’entrée ne change jamais la sortie', () => {
    const reference = tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE]);
    const permutations = [
      [RUE, COMMUNE, DEPARTEMENT, REGION],
      [DEPARTEMENT, RUE, REGION, COMMUNE],
      [COMMUNE, REGION, RUE, DEPARTEMENT],
    ];
    for (const permutation of permutations) {
      expect(tableauSignature(permutation)).toBe(reference);
    }
  });

  it('Palmarès §4.1 — deux copies de la même carte portent la même signature', () => {
    const copy = card('REGION', '11', 'RARE', 'autre-id', 99_999);
    expect(tableauSignature([copy, DEPARTEMENT, COMMUNE, RUE])).toBe(
      tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE]),
    );
  });

  it('Palmarès §4.1 — un doublon d’entrée ne fabrique pas un cinquième jeton', () => {
    const doubled = [REGION, REGION, DEPARTEMENT, COMMUNE, RUE];
    expect(tableauSignature(doubled)).toBe(tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE]));
    expect(tableauSignature(doubled).split('|')).toHaveLength(4);
  });

  it('Palmarès §4.1 — une rareté différente change la signature', () => {
    const otherRarity = card('REGION', '11', 'MYTHIQUE');
    expect(tableauSignature([otherRarity, DEPARTEMENT, COMMUNE, RUE])).not.toBe(
      tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE]),
    );
  });

  it('Palmarès §4.1 — une référence différente change la signature', () => {
    const otherRef = card('REGION', '84', 'RARE');
    expect(tableauSignature([otherRef, DEPARTEMENT, COMMUNE, RUE])).not.toBe(
      tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE]),
    );
  });

  it('Palmarès §4.1 — un emplacement vide vaut un tiret, à sa place', () => {
    expect(tableauSignature([REGION, null, COMMUNE, RUE])).toBe(
      'REGION:11:RARE|-|COMMUNE:75056:COMMUNE|RUE:42:MYTHIQUE',
    );
    expect(tableauSignature([null, null, null, null])).toBe('-|-|-|-');
    expect(tableauSignature([])).toBe('-|-|-|-');
  });

  it('Palmarès §4.1 — une entrée partielle reste stable quel que soit son ordre', () => {
    expect(tableauSignature([REGION])).toBe(tableauSignature([null, REGION]));
    expect(tableauSignature([RUE, REGION])).toBe(tableauSignature([REGION, undefined, RUE]));
  });

  it('Palmarès §4.1 — la signature ignore identifiants et scores', () => {
    const signature = tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE]);
    expect(signature).not.toContain(REGION.id);
    expect(signature).not.toContain(DEPARTEMENT.id);
    expect(signature).not.toContain('100');
    expect(signature).not.toContain('99999');
  });

  it('Palmarès §4.1 — la signature ne porte ni joueur, ni nom, ni score', () => {
    const signature = tableauSignature([REGION, DEPARTEMENT, COMMUNE, RUE]);
    expect(signature.split('|')).toHaveLength(4);
    for (const token of signature.split('|')) {
      expect(token.split(':')).toHaveLength(3);
    }
  });
});
