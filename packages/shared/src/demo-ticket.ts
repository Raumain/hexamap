import type { Category, Rarity } from './rarity';

/**
 * Le ticket d'essai public (phase P0.3) : une démonstration DOM locale,
 * déterministe, sans compte, sans appel réseau et sans écriture serveur.
 * Aucune fonction ne lit l'horloge ni le hasard.
 */
export const DEMO_GRID_SIZE = 16;

export interface DemoCard {
  category: Category;
  refCode: string;
  name: string;
  rarity: Rarity;
  score: number;
}

export type DemoCell =
  | { index: number; revealable: false; kind: null; card: null }
  | { index: number; revealable: true; kind: 'CARD'; card: DemoCard }
  | { index: number; revealable: true; kind: 'STATION'; card: null };

const DEMO_CARDS: readonly DemoCard[] = [
  {
    category: 'REGION',
    refCode: '53',
    name: 'Bretagne',
    rarity: 'RARE',
    score: 750,
  },
  {
    category: 'DEPARTEMENT',
    refCode: '29',
    name: 'Finistère',
    rarity: 'EPIQUE',
    score: 1250,
  },
  {
    category: 'COMMUNE',
    refCode: '69123',
    name: 'Lyon',
    rarity: 'MYTHIQUE',
    score: 3600,
  },
];

/** Quatre cases révélables : trois cartes et une station, sur une grille 4×4. */
const REVEALABLE: ReadonlyMap<number, 'CARD' | 'STATION'> = new Map([
  [1, 'CARD'],
  [4, 'STATION'],
  [10, 'CARD'],
  [14, 'CARD'],
]);

function cardAt(slot: number): DemoCard {
  const card = DEMO_CARDS[slot];
  if (!card) throw new Error('Carte de démonstration manquante.');
  return card;
}

export const DEMO_TICKET_GRID: readonly DemoCell[] = Array.from(
  { length: DEMO_GRID_SIZE },
  (_, index): DemoCell => {
    const kind = REVEALABLE.get(index);
    if (kind === undefined) {
      return { index, revealable: false, kind: null, card: null };
    }
    if (kind === 'STATION') {
      return { index, revealable: true, kind: 'STATION', card: null };
    }
    const cardOrder = [1, 10, 14].indexOf(index);
    return { index, revealable: true, kind: 'CARD', card: cardAt(cardOrder) };
  },
);

export const DEMO_REVEALABLE_INDICES: readonly number[] = DEMO_TICKET_GRID.filter(
  (cell) => cell.revealable,
).map((cell) => cell.index);

export const DEMO_CARD_COUNT = 3;

/**
 * Ajoute une case aux cases révélées si elle est révélable, jamais deux fois,
 * et sans jamais dépasser les quatre cases préparées. Rend toujours une
 * nouvelle liste ou la même référence inchangée.
 */
export function revealDemoCells(revealed: readonly number[], index: number): readonly number[] {
  if (!Number.isInteger(index) || index < 0 || index >= DEMO_GRID_SIZE) return revealed;
  if (!DEMO_REVEALABLE_INDICES.includes(index)) return revealed;
  if (revealed.includes(index)) return revealed;
  if (revealed.length >= DEMO_REVEALABLE_INDICES.length) return revealed;
  return [...revealed, index].sort((a, b) => a - b);
}

/** Les cartes des cases révélées, dans l'ordre de la grille. */
export function demoRevealedCards(revealed: readonly number[]): DemoCard[] {
  const cards: DemoCard[] = [];
  for (const cell of DEMO_TICKET_GRID) {
    if (cell.revealable && cell.kind === 'CARD' && revealed.includes(cell.index)) {
      cards.push(cell.card);
    }
  }
  return cards;
}
