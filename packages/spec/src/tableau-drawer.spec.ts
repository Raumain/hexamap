import { describe, expect, it } from 'bun:test';
import type { Rarity } from '@hexamap/shared';
import { craftGroupKey } from '@hexamap/shared';
import { tableauDrawerRows } from '../../../apps/web/src/lib/tableau-drawer';

interface DrawerCard {
  id: string;
  category: string;
  refCode: string;
  rarity: Rarity;
  acquiredAt: string;
}

function card(
  id: string,
  rarity: Rarity,
  acquiredAt: string,
  refCode = 'E2E-C-LEGENDAIRE-0',
  category = 'COMMUNE',
): DrawerCard {
  return { id, category, refCode, rarity, acquiredAt };
}

const REF_CODE = 'E2E-C-LEGENDAIRE-0';

describe('Planche tiroir §2.5 — une ligne par carte possédée', () => {
  it('Planche tiroir §2.5 — trois copies identiques font une seule ligne de trois', () => {
    const eligible = [
      card('c1', 'LEGENDAIRE', '2026-11-01T10:00:00.000Z'),
      card('c2', 'LEGENDAIRE', '2026-11-02T10:00:00.000Z'),
      card('c3', 'LEGENDAIRE', '2026-11-03T10:00:00.000Z'),
    ];

    const rows = tableauDrawerRows(eligible, []);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(3);
    expect(rows[0]?.id).toBe(
      craftGroupKey({ category: 'COMMUNE', refCode: REF_CODE, rarity: 'LEGENDAIRE' }),
    );
    // Le représentant est la copie la plus récemment acquise, donc la plus fraîche.
    expect(rows[0]?.card.id).toBe('c3');
  });

  it('Planche tiroir §2.5 — deux éditions du même lieu font deux lignes', () => {
    const rows = tableauDrawerRows(
      [
        card('c1', 'LEGENDAIRE', '2026-11-01T10:00:00.000Z'),
        card('c2', 'MYTHIQUE', '2026-11-02T10:00:00.000Z'),
      ],
      [],
    );

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.count)).toEqual([1, 1]);
    // Rareté décroissante : le Mythique passe devant le Légendaire, même sans compatibilité.
    expect(rows.map((row) => row.card.rarity)).toEqual(['MYTHIQUE', 'LEGENDAIRE']);
  });

  it('Planche tiroir §2.5 — une copie verrouillée ne compte pas : elle n’arrive jamais', () => {
    // `eligible` est déjà filtré par l'appelant (`!card.locked`) : trois copies
    // possédées dont une en vente n'en présentent donc que deux.
    const owned = [
      card('c1', 'RARE', '2026-11-01T10:00:00.000Z'),
      card('c2', 'RARE', '2026-11-02T10:00:00.000Z'),
      card('c3', 'RARE', '2026-11-03T10:00:00.000Z'),
    ];
    const eligible = owned.filter((entry) => entry.id !== 'c2');

    const rows = tableauDrawerRows(eligible, []);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(2);
    expect(rows[0]?.card.id).toBe('c3');
  });

  it('Planche tiroir §2.5 — les groupes compatibles passent devant', () => {
    const rows = tableauDrawerRows(
      [
        card('a1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-0'),
        card('b1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-1'),
        card('c1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-2'),
      ],
      ['b1'],
    );

    expect(rows.map((row) => row.card.id)).toEqual(['b1', 'a1', 'c1']);
    expect(rows.map((row) => row.compatible)).toEqual([true, false, false]);
  });

  it('Planche tiroir §2.5 — sans compatibilité, l’ordre reçu est conservé', () => {
    const rows = tableauDrawerRows(
      [
        card('a1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-0'),
        card('b1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-1'),
        card('c1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-2'),
      ],
      [],
    );

    expect(rows.map((row) => row.card.id)).toEqual(['a1', 'b1', 'c1']);
    expect(rows.every((row) => row.compatible === false)).toBe(true);
  });

  it('Planche tiroir §2.5 — l’entrée n’est jamais mutée', () => {
    const eligible = [
      card('a1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-0'),
      card('a2', 'RARE', '2026-11-02T10:00:00.000Z', 'E2E-C-RARE-0'),
      card('b1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-1'),
    ];
    const ids = eligible.map((entry) => entry.id);

    tableauDrawerRows(eligible, ['b1']);

    expect(eligible).toHaveLength(3);
    expect(eligible.map((entry) => entry.id)).toEqual(ids);
  });

  it('Planche tiroir §2.5 — la compatibilité est celle du groupe, pas du représentant', () => {
    // La copie compatible est l'ancienne ; le représentant est la plus récente.
    const rows = tableauDrawerRows(
      [
        card('old', 'EPIQUE', '2026-11-01T10:00:00.000Z'),
        card('new', 'EPIQUE', '2026-11-05T10:00:00.000Z'),
      ],
      ['old'],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.card.id).toBe('new');
    expect(rows[0]?.compatible).toBe(true);
  });

  it('Planche tiroir §2.5 — une carte unique reste une ligne sans marque', () => {
    const rows = tableauDrawerRows([card('a1', 'INHABITUELLE', '2026-11-01T10:00:00.000Z')], []);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(1);
  });

  it('Planche tiroir §2.5 — un tiroir vide ne rend aucune ligne', () => {
    expect(tableauDrawerRows([], ['a1'])).toEqual([]);
  });

  it('Planche tiroir §2.5 — compatibles d’abord puis rareté décroissante dans chaque camp', () => {
    const rows = tableauDrawerRows(
      [
        card('a1', 'COMMUNE', '2026-11-01T10:00:00.000Z', 'E2E-C-COMMUNE-0'),
        card('b1', 'MYTHIQUE', '2026-11-01T10:00:00.000Z', 'E2E-C-MYTHIQUE-0'),
        card('c1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-0'),
        card('d1', 'LEGENDAIRE', '2026-11-01T10:00:00.000Z', 'E2E-C-LEGENDAIRE-0'),
      ],
      ['c1', 'a1'],
    );

    // Camp compatible : RARE puis COMMUNE. Camp incompatible : MYTHIQUE puis
    // LÉGENDAIRE — le Mythique passe après, car la compatibilité prime.
    expect(rows.map((row) => row.card.id)).toEqual(['c1', 'a1', 'b1', 'd1']);
    expect(rows.map((row) => row.compatible)).toEqual([true, true, false, false]);
    expect(rows.map((row) => row.card.rarity)).toEqual([
      'RARE',
      'COMMUNE',
      'MYTHIQUE',
      'LEGENDAIRE',
    ]);
  });

  it('Planche tiroir §2.5 — sans sélection, toute la liste est triée par rareté', () => {
    const rows = tableauDrawerRows(
      [
        card('a1', 'COMMUNE', '2026-11-01T10:00:00.000Z', 'E2E-C-COMMUNE-0'),
        card('b1', 'MYTHIQUE', '2026-11-01T10:00:00.000Z', 'E2E-C-MYTHIQUE-0'),
        card('c1', 'EPIQUE', '2026-11-01T10:00:00.000Z', 'E2E-C-EPIQUE-0'),
      ],
      [],
    );

    expect(rows.map((row) => row.card.id)).toEqual(['b1', 'c1', 'a1']);
    expect(rows.every((row) => row.compatible === false)).toBe(true);
  });

  it('Planche tiroir §2.5 — à rareté égale, l’ordre d’entrée est conservé dans chaque camp', () => {
    const rows = tableauDrawerRows(
      [
        card('a1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-0'),
        card('b1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-1'),
        card('c1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-2'),
        card('d1', 'RARE', '2026-11-01T10:00:00.000Z', 'E2E-C-RARE-3'),
      ],
      ['b1', 'd1'],
    );

    // Même rareté partout : le tri par rareté ne déplace rien, et la
    // compatibilité conserve l'ordre reçu dans chaque camp (b1, d1 | a1, c1).
    expect(rows.map((row) => row.card.id)).toEqual(['b1', 'd1', 'a1', 'c1']);
  });
});
