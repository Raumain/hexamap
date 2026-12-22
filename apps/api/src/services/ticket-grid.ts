import type { Category } from '@hexamap/shared';
import { HttpError } from '../lib/http-error';
import type { TicketCell } from './ticket-types';

/** Catégories offertes par le kit du premier ticket de la découverte invité. */
export const DISCOVERY_KIT_CATEGORIES: readonly Category[] = [
  'REGION',
  'DEPARTEMENT',
  'COMMUNE',
  'RUE',
];

/** Vrai si la grille porte le kit de la découverte : une CARD de chaque catégorie. */
function hasDiscoveryKit(grid: TicketCell[]): boolean {
  const required = new Set<Category>(DISCOVERY_KIT_CATEGORIES);
  for (const cell of grid) {
    if (cell.kind === 'CARD') required.delete(cell.card.category);
  }
  return required.size === 0;
}

/**
 * Nombre de cases pré-révélées à la création, avant tout grattage du joueur :
 * zéro pour le kit de la découverte, une pour un ticket au régime normal.
 */
export function initialRevealCount(grid: TicketCell[]): number {
  return hasDiscoveryKit(grid) ? 0 : 1;
}

/**
 * Vrai si `revealed` ne contient que les cases pré-révélées à la création du
 * ticket. Le kit historique (antérieur à E38) pré-révélait ses quatre cases
 * CARD, une par catégorie du kit ; le kit de la découverte n'en pré-révèle
 * aucune et le régime normal une seule.
 */
export function isInitialRevealSet(grid: TicketCell[], revealed: ReadonlySet<number>): boolean {
  if (revealed.size <= initialRevealCount(grid)) {
    return true;
  }
  // Ancien kit pré-révélé : exactement une CARD de chaque catégorie du kit.
  if (!hasDiscoveryKit(grid) || revealed.size !== DISCOVERY_KIT_CATEGORIES.length) {
    return false;
  }
  const categories = new Set<Category>();
  for (const index of revealed) {
    const cell = grid[index];
    if (cell?.kind !== 'CARD' || !DISCOVERY_KIT_CATEGORIES.includes(cell.card.category)) {
      return false;
    }
    categories.add(cell.card.category);
  }
  return categories.size === DISCOVERY_KIT_CATEGORIES.length;
}

/** Distance de pas entre deux indices d'une grille 4×4. */
export function pasDistance(a: number, b: number): number {
  return Math.abs(Math.floor(a / 4) - Math.floor(b / 4)) + Math.abs((a % 4) - (b % 4));
}

const CELL_KINDS: readonly string[] = [
  'CARD',
  'TREASURE',
  'TWIN',
  'STATION',
  'BELVEDERE',
  'RENOVATION',
];

function hasCardRef(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const card = value as Record<string, unknown>;
  return (
    typeof card.category === 'string' &&
    typeof card.ref_code === 'string' &&
    typeof card.rarity === 'string'
  );
}

/**
 * Valide la grille stockée (anti-corruption) : 16 cases, `kind` connu et, pour
 * les cases porteuses d'une carte, un `card` complet. Les cases STATION,
 * BELVEDERE et RENOVATION n'ont pas de carte — une éventuelle `card` résiduelle
 * sur une grille RENOVATION antérieure est tolérée et ignorée. Retourne `[]`
 * quand la grille est absente ou n'a pas la bonne taille (masquage), mais lève
 * `TICKET_CORRUPTED` si son contenu est malformé.
 */
export function parseGrid(value: unknown): TicketCell[] {
  if (!Array.isArray(value) || value.length !== 16) {
    return [];
  }
  for (const cell of value) {
    if (typeof cell !== 'object' || cell === null) {
      throw new HttpError(503, 'TICKET_CORRUPTED', 'Ticket illisible.');
    }
    const record = cell as Record<string, unknown>;
    const kind = record.kind;
    if (typeof kind !== 'string' || !CELL_KINDS.includes(kind)) {
      throw new HttpError(503, 'TICKET_CORRUPTED', 'Ticket illisible.');
    }
    const sansCarte = kind === 'STATION' || kind === 'BELVEDERE' || kind === 'RENOVATION';
    if (!sansCarte && !hasCardRef(record.card)) {
      throw new HttpError(503, 'TICKET_CORRUPTED', 'Ticket illisible.');
    }
  }
  // Une grille antérieure peut porter une carte résiduelle sur RENOVATION : on la
  // retire pour que la case ne l'expose plus.
  return value.map((cell) =>
    (cell as { kind: string }).kind === 'RENOVATION'
      ? ({ kind: 'RENOVATION' } as TicketCell)
      : (cell as TicketCell),
  );
}

/** Voisins orthogonaux (4-connectivité) d'un indice de grille 4×4. */
export function adjacentIndices(index: number): number[] {
  const row = Math.floor(index / 4);
  const col = index % 4;
  const result: number[] = [];
  if (row > 0) result.push(index - 4);
  if (row < 3) result.push(index + 4);
  if (col > 0) result.push(index - 1);
  if (col < 3) result.push(index + 1);
  return result;
}
