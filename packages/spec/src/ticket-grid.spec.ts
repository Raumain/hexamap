import { describe, expect, it } from 'bun:test';
import { parseGrid } from '@hexamap/api/services/ticket';

/**
 * Contrat de grille des tickets : la case RENOVATION arme le palier suivant
 * sans offrir de carte (elle n'en porte plus dans les grilles neuves). Une
 * grille antérieure qui en contient encore une reste lisible et la carte est
 * ignorée.
 */

const carte = { category: 'COMMUNE', ref_code: '75056', rarity: 'COMMUNE' } as const;

function grilleValide(): unknown[] {
  const cartes = Array.from({ length: 10 }, () => ({ kind: 'CARD', card: carte }));
  return [
    { kind: 'TREASURE', card: carte },
    { kind: 'TWIN', card: carte },
    { kind: 'TWIN', card: carte },
    { kind: 'STATION' },
    { kind: 'BELVEDERE' },
    { kind: 'RENOVATION' },
    ...cartes,
  ];
}

describe('parseGrid — contrat de la case RENOVATION', () => {
  it('accepte une grille neuve sans carte sur RENOVATION', () => {
    const grid = parseGrid(grilleValide());

    expect(grid).toHaveLength(16);
    const renovation = grid.find((cell) => cell.kind === 'RENOVATION');
    expect(renovation).toEqual({ kind: 'RENOVATION' });
    expect(renovation && 'card' in renovation).toBe(false);
  });

  it('tolère une grille antérieure avec une carte résiduelle et la retire', () => {
    const ancienne = grilleValide().map((cell) =>
      (cell as { kind: string }).kind === 'RENOVATION' ? { kind: 'RENOVATION', card: carte } : cell,
    );

    const grid = parseGrid(ancienne);

    expect(grid).toHaveLength(16);
    expect(grid.find((cell) => cell.kind === 'RENOVATION')).toEqual({ kind: 'RENOVATION' });
  });

  it('rejette une case porteuse de carte sans carte complète', () => {
    const sansCarte = grilleValide().map((cell) =>
      (cell as { kind: string }).kind === 'CARD' ? { kind: 'CARD' } : cell,
    );

    expect(() => parseGrid(sansCarte)).toThrow();
  });

  it('rejette un kind inconnu', () => {
    const inconnue = [...grilleValide()];
    inconnue[0] = { kind: 'MIRACLE' };

    expect(() => parseGrid(inconnue)).toThrow();
  });

  it('retourne une grille vide quand la taille ou le type ne convient pas', () => {
    expect(parseGrid(null)).toEqual([]);
    expect(parseGrid([])).toEqual([]);
  });
});
