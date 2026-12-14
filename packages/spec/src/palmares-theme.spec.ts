import { describe, expect, it } from 'bun:test';
import {
  buildPalmaresTheme,
  countPalmaresThemeInitials,
  PALMARES_THEME_SLOTS,
  PALMARES_THEME_THRESHOLDS,
  type PalmaresTheme,
  type PalmaresThemeConstraint,
  type PalmaresThemeCounts,
  type PalmaresThemeSlot,
  palmaresThemeConstraintMatches,
  palmaresThemeInitialOfName,
  parsePalmaresTheme,
  qualifiesForPalmaresTheme,
} from '@hexamap/shared';

type SlotCounts = Record<string, number>;

function counts(
  region: SlotCounts,
  departement: SlotCounts,
  commune: SlotCounts,
): PalmaresThemeCounts {
  return { REGION: region, DEPARTEMENT: departement, COMMUNE: commune };
}

function countsForSlot(countsValue: PalmaresThemeCounts, slot: PalmaresThemeSlot): SlotCounts {
  const source = countsValue[slot];
  const entries: Iterable<readonly [string, number]> =
    source instanceof Map ? source.entries() : Object.entries(source);
  const result: SlotCounts = {};
  for (const [rawKey, value] of entries) {
    const letter = palmaresThemeInitialOfName(rawKey);
    if (letter === null) continue;
    result[letter] = (result[letter] ?? 0) + value;
  }
  return result;
}

function assertValidTheme(
  theme: PalmaresTheme,
  countsValue: PalmaresThemeCounts,
  label: string,
): void {
  expect(theme.constraints.length, `${label} : deux contraintes.`).toBe(2);
  const slots = theme.constraints.map((constraint) => constraint.slot);
  expect(new Set(slots).size, `${label} : types distincts.`).toBe(2);
  for (const slot of slots) {
    expect(PALMARES_THEME_SLOTS, `${label} : type autorisé.`).toContain(slot);
  }

  for (const constraint of theme.constraints) {
    const threshold = PALMARES_THEME_THRESHOLDS[constraint.slot];
    const slotCounts = countsForSlot(countsValue, constraint.slot);
    const letters = constraint.letters;
    expect([1, 2], `${label} : une ou deux lettres.`).toContain(letters.length);
    expect(new Set(letters).size, `${label} : lettres distinctes.`).toBe(letters.length);
    for (const letter of letters) {
      expect(letter, `${label} : lettre normalisée A–Z.`).toMatch(/^[A-Z]$/);
    }

    const [first] = letters;
    if (first === undefined) continue;
    const firstCount = slotCounts[first] ?? 0;
    if (letters.length === 1) {
      expect(firstCount, `${label} : une lettre seule atteint le seuil.`).toBeGreaterThanOrEqual(
        threshold,
      );
    } else {
      const second = letters[1];
      if (second === undefined) continue;
      expect(firstCount, `${label} : la lettre de tête est sous le seuil.`).toBeLessThan(threshold);
      expect(
        firstCount + (slotCounts[second] ?? 0),
        `${label} : le binôme atteint le seuil.`,
      ).toBeGreaterThanOrEqual(threshold);
    }
  }
}

describe('Thème du Palmarès — constantes du contrat', () => {
  it('trois types de lieux, rues exclues, et les seuils 2 / 3 / 30', () => {
    expect([...PALMARES_THEME_SLOTS]).toEqual(['REGION', 'DEPARTEMENT', 'COMMUNE']);
    expect(PALMARES_THEME_THRESHOLDS).toEqual({ REGION: 2, DEPARTEMENT: 3, COMMUNE: 30 });
  });
});

describe('Thème du Palmarès — normalisation des initiales', () => {
  it('replie casse, accents et ligatures, et nettoie les espaces', () => {
    expect(palmaresThemeInitialOfName('Île-de-France')).toBe('I');
    expect(palmaresThemeInitialOfName("Côtes-d'Armor")).toBe('C');
    expect(palmaresThemeInitialOfName('Évry')).toBe('E');
    expect(palmaresThemeInitialOfName('  évry  ')).toBe('E');
    expect(palmaresThemeInitialOfName('œuvre')).toBe('O');
    expect(palmaresThemeInitialOfName('Ægypte')).toBe('A');
    expect(palmaresThemeInitialOfName('ßeta')).toBe('S');
    expect(palmaresThemeInitialOfName('z')).toBe('Z');
  });

  it('rend null quand le premier caractère n’est pas une lettre', () => {
    for (const name of ['', '   ', '92400', '-Paris', "'Pau", '1er arrondissement', ' 42']) {
      expect(
        palmaresThemeInitialOfName(name),
        `${JSON.stringify(name)} n’a pas d’initiale.`,
      ).toBeNull();
    }
  });

  it('compte les initiales non nulles, casse et accents confondus', () => {
    const result = countPalmaresThemeInitials([
      'Île-de-France',
      'Occitanie',
      'évry',
      '123',
      '',
      'Évreux',
      'Occitanie',
    ]);

    expect(result).toBeInstanceOf(Map);
    expect(result.get('I')).toBe(1);
    expect(result.get('E')).toBe(2);
    expect(result.get('O')).toBe(2);
    expect(result.size).toBe(3);
    expect(result.has('')).toBe(false);
  });
});

describe('Thème du Palmarès — génération déterministe et seuils', () => {
  it('au-dessus ou au seuil, une seule lettre par contrainte', () => {
    const input = counts({ A: 2 }, { B: 3 }, { C: 30 });

    for (const label of ['2026-W01', '2026-W02', '2027-W12']) {
      const theme = buildPalmaresTheme(label, input);
      expect(theme).not.toBeNull();
      if (theme === null) continue;

      assertValidTheme(theme, input, label);
      for (const constraint of theme.constraints) {
        expect(constraint.letters).toHaveLength(1);
        const expected: Record<PalmaresThemeSlot, string> = {
          REGION: 'A',
          DEPARTEMENT: 'B',
          COMMUNE: 'C',
        };
        expect(constraint.letters[0]).toBe(expected[constraint.slot]);
      }
    }
  });

  it('sous le seuil, une unique lettre de secours qui porte la somme au seuil', () => {
    const input = counts({ A: 1, B: 1 }, { C: 2, D: 1, E: 1 }, { F: 20, G: 10 });

    for (let week = 1; week <= 30; week += 1) {
      const label = `2026-W${String(week).padStart(2, '0')}`;
      const theme = buildPalmaresTheme(label, input);
      expect(theme, `${label} a un thème.`).not.toBeNull();
      if (theme === null) continue;

      assertValidTheme(theme, input, label);
      for (const constraint of theme.constraints) {
        expect(constraint.letters.length, `${label} : deux lettres sous le seuil.`).toBe(2);
      }
    }
  });

  it('ne dépasse jamais deux lettres, sur beaucoup de semaines et de viviers', () => {
    const input = counts(
      { A: 1, B: 2, C: 5, D: 1 },
      { A: 2, B: 2, C: 5, D: 1 },
      { A: 10, B: 20, C: 40, D: 1 },
    );

    for (let year = 2026; year <= 2028; year += 1) {
      for (let week = 1; week <= 52; week += 1) {
        const label = `${year}-W${String(week).padStart(2, '0')}`;
        const theme = buildPalmaresTheme(label, input);
        expect(theme, `${label} a un thème.`).not.toBeNull();
        if (theme === null) continue;
        assertValidTheme(theme, input, label);
      }
    }
  });

  it('est déterministe : mêmes label et comptes rendent le même thème', () => {
    const input = counts({ A: 1, B: 2, C: 5 }, { D: 2, E: 2, F: 5 }, { G: 10, H: 20, I: 40 });

    for (let week = 1; week <= 20; week += 1) {
      const label = `2026-W${String(week).padStart(2, '0')}`;
      const first = buildPalmaresTheme(label, input);
      const second = buildPalmaresTheme(
        label,
        counts({ A: 1, B: 2, C: 5 }, { D: 2, E: 2, F: 5 }, { G: 10, H: 20, I: 40 }),
      );
      expect(first).not.toBeNull();
      expect(second).toEqual(first);
    }
  });

  it('accepte des Map comme des objets simples, en normalisant les clés', () => {
    const mapCounts: PalmaresThemeCounts = {
      REGION: new Map([
        ['î', 2],
        ['x', 0],
      ]),
      DEPARTEMENT: new Map([['C', 3]]),
      COMMUNE: new Map([['É', 30]]),
    };

    for (const label of ['2026-W10', '2026-W11', '2026-W12']) {
      const theme = buildPalmaresTheme(label, mapCounts);
      expect(theme).not.toBeNull();
      if (theme === null) continue;
      assertValidTheme(theme, mapCounts, label);
      const expected: Record<PalmaresThemeSlot, string> = {
        REGION: 'I',
        DEPARTEMENT: 'C',
        COMMUNE: 'E',
      };
      for (const constraint of theme.constraints) {
        expect(constraint.letters).toEqual([expected[constraint.slot]]);
      }
    }
  });

  it('écarte un type infaisable : seules les paires de types faisables sont tirées', () => {
    const input = counts({ A: 2 }, { A: 1 }, { B: 30 });

    for (let week = 1; week <= 20; week += 1) {
      const label = `2026-W${String(week).padStart(2, '0')}`;
      const theme = buildPalmaresTheme(label, input);
      expect(theme, `${label} a un thème.`).not.toBeNull();
      if (theme === null) continue;
      expect(theme.constraints.map((constraint) => constraint.slot)).toEqual(['REGION', 'COMMUNE']);
    }
  });

  it('rend null avec moins de deux types faisables ou des référentiels vides', () => {
    expect(buildPalmaresTheme('2026-W01', counts({ A: 2 }, { B: 1 }, { C: 1 }))).toBeNull();
    expect(buildPalmaresTheme('2026-W01', counts({}, { B: 3 }, {}))).toBeNull();
    expect(buildPalmaresTheme('2026-W01', counts({}, {}, {}))).toBeNull();
    // Deux lettres sous le seuil dont la somme reste sous 3 : le département est infaisable.
    expect(buildPalmaresTheme('2026-W01', counts({ A: 2 }, { B: 1, C: 1 }, { D: 29 }))).toBeNull();
  });
});

describe('Thème du Palmarès — qualification d’un tableau', () => {
  it('une contrainte matche en OR, sans tenir compte de la casse ni des accents', () => {
    const constraint: PalmaresThemeConstraint = { slot: 'REGION', letters: ['I', 'C'] };

    expect(palmaresThemeConstraintMatches(constraint, 'I')).toBe(true);
    expect(palmaresThemeConstraintMatches(constraint, 'î')).toBe(true);
    expect(palmaresThemeConstraintMatches(constraint, 'Île-de-France')).toBe(true);
    expect(palmaresThemeConstraintMatches(constraint, 'c')).toBe(true);
    expect(palmaresThemeConstraintMatches(constraint, 'Côtes-d’Armor')).toBe(true);
    expect(palmaresThemeConstraintMatches(constraint, 'X')).toBe(false);
    expect(palmaresThemeConstraintMatches(constraint, '12')).toBe(false);
    expect(palmaresThemeConstraintMatches(constraint, '')).toBe(false);
    expect(palmaresThemeConstraintMatches(constraint, null)).toBe(false);
    expect(palmaresThemeConstraintMatches(constraint, undefined)).toBe(false);
  });

  it('qualifie en AND entre les contraintes, un type manquant échoue', () => {
    const theme: PalmaresTheme = {
      constraints: [
        { slot: 'REGION', letters: ['I', 'C'] },
        { slot: 'DEPARTEMENT', letters: ['E'] },
      ],
    };

    expect(qualifiesForPalmaresTheme(theme, { REGION: 'Î', DEPARTEMENT: 'é' })).toBe(true);
    expect(qualifiesForPalmaresTheme(theme, { REGION: 'c', DEPARTEMENT: 'E' })).toBe(true);
    expect(qualifiesForPalmaresTheme(theme, { REGION: 'I', DEPARTEMENT: 'X' })).toBe(false);
    expect(qualifiesForPalmaresTheme(theme, { REGION: 'X', DEPARTEMENT: 'E' })).toBe(false);
    expect(qualifiesForPalmaresTheme(theme, { REGION: 'I' })).toBe(false);
    expect(qualifiesForPalmaresTheme(theme, { DEPARTEMENT: 'E' })).toBe(false);
    expect(qualifiesForPalmaresTheme(theme, { REGION: null, DEPARTEMENT: 'E' })).toBe(false);
    expect(qualifiesForPalmaresTheme(theme, {})).toBe(false);
  });
});

describe('Thème du Palmarès — lecture défensive du JSONB stocké', () => {
  it('relit un tableau de deux contraintes valides', () => {
    const raw: unknown = [
      { slot: 'REGION', letters: ['I', 'C'] },
      { slot: 'COMMUNE', letters: ['E'] },
    ];
    expect(parsePalmaresTheme(raw)).toEqual({
      constraints: [
        { slot: 'REGION', letters: ['I', 'C'] },
        { slot: 'COMMUNE', letters: ['E'] },
      ],
    });
  });

  it('rejette toute forme malformée', () => {
    const validConstraint = { slot: 'REGION', letters: ['A'] };
    const invalidValues: unknown[] = [
      null,
      undefined,
      'REGION',
      42,
      {},
      { constraints: [validConstraint, { slot: 'COMMUNE', letters: ['B'] }] },
      [],
      [validConstraint],
      [
        validConstraint,
        { slot: 'COMMUNE', letters: ['B'] },
        { slot: 'DEPARTEMENT', letters: ['C'] },
      ],
      [validConstraint, { slot: 'REGION', letters: ['B'] }],
      [validConstraint, { slot: 'RUE', letters: ['B'] }],
      [validConstraint, { slot: 'region', letters: ['B'] }],
      [validConstraint, { slot: 'COMMUNE', letters: [] }],
      [validConstraint, { slot: 'COMMUNE', letters: ['A', 'B', 'C'] }],
      [validConstraint, { slot: 'COMMUNE', letters: ['A', 'A'] }],
      [validConstraint, { slot: 'COMMUNE', letters: ['a'] }],
      [validConstraint, { slot: 'COMMUNE', letters: ['1'] }],
      [validConstraint, { slot: 'COMMUNE', letters: 'B' }],
      [null, { slot: 'COMMUNE', letters: ['B'] }],
    ];

    for (const value of invalidValues) {
      expect(parsePalmaresTheme(value), `${JSON.stringify(value)} est refusé.`).toBeNull();
    }
  });
});
