import type { CardKind, Rarity, TicketStatus } from '@hexamap/db';
import type { Category } from '@hexamap/shared';
import type { RNG_VERSION, Rng } from './rng';

export interface TicketCardRef {
  /** Un ticket ne tire jamais de `MONUMENT`. */
  category: Category;
  ref_code: string;
  rarity: Rarity;
}

export type TicketCell =
  | { kind: 'CARD'; card: TicketCardRef }
  | { kind: 'TREASURE'; card: TicketCardRef }
  | { kind: 'TWIN'; card: TicketCardRef }
  | { kind: 'STATION' }
  | { kind: 'BELVEDERE' }
  | { kind: 'RENOVATION' };

export type CellKind = TicketCell['kind'];

export interface MaskedCard {
  category: Category;
  refCode: string;
  rarity: Rarity;
  score: number;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
}

export interface MaskedCell {
  index: number;
  revealed: boolean;
  distance: number | null;
  kind: CellKind | null;
  nom: string | null;
  card: MaskedCard | null;
}

export interface MaskedTicket {
  id: string;
  status: TicketStatus;
  scrapesRemaining: number;
  renovationPending: boolean;
  createdAt: string;
  expiresAt: string | null;
  cells: MaskedCell[];
  treasureFound: boolean;
  /** Index de la Pépite dans la grille, exposé uniquement au bilan d'un ticket EXHAUSTED. */
  treasureIndex: number | null;
}

export type ScratchEffect =
  | 'CARD_ADDED'
  | 'SCRAPES_ADDED'
  | 'ADJACENT_REVEALED'
  | 'RENOVATION_APPLIED'
  | 'RENOVATION_PENDING'
  | 'TREASURE_FOUND'
  | 'TICKET_EXHAUSTED';

export interface TicketSummary {
  id: string;
  status: TicketStatus;
  scrapes_remaining: number;
  renovation_pending: boolean;
  created_at: Date;
  expires_at: Date | null;
}

export interface RevealInfo {
  distance: number;
  card: MaskedCard | null;
}

/** Entrée de pré-révélation calculée à la préparation, écrite à la persistance. */
export interface PreparedReveal {
  cellIndex: number;
  card: TicketCardRef;
  score: number;
  kind: CardKind;
  distance: number;
}

/** Ticket tiré et prêt à persister : aucune lecture référentielle sous verrou. */
export interface PreparedTicket {
  shuffled: TicketCell[];
  treasureIndex: number;
  /**
   * Pré-révélations retenues à la préparation : aucune pour le kit de la
   * découverte, une seule pour le régime normal.
   */
  reveals: PreparedReveal[];
  /**
   * Grille normale de secours (10 CARD COMMUNE/RUE, sans kit), utilisée avec sa
   * pré-révélation unique quand `persistTicket` constate sous verrou que
   * l'invité s'avère déjà avoir un ticket (course entre préparation et
   * transaction). Pour un ticket normal, elle pointe sur la grille principale.
   */
  fallbackShuffled: TicketCell[];
  fallbackTreasureIndex: number;
  fallbackReveals: PreparedReveal[];
  /** Seed/rng_version de la grille de secours, persistées seulement si le repli s'applique. */
  fallbackSeed: string | null;
  fallbackRngVersion: typeof RNG_VERSION | null;
  /** Vrai si la préparation a tiré le kit du premier ticket de la découverte ; revérifié sous verrou. */
  isFirstDiscoveryTicket: boolean;
  seed: string | null;
  rngVersion: typeof RNG_VERSION | null;
  expiresAt: Date | null;
  isGuest: boolean;
}

export interface GenerateTicketOptions {
  /**
   * RNG déterministe injecté par les specs uniquement. Sans `seed`, aucune seed
   * ni `rng_version` n'est persistée : la grille n'est alors pas rejouable.
   */
  rng?: Rng;
  /** Seed hexadécimale source de vérité : rejoue le tirage via `createRng(seed)`. */
  seed?: string;
  expiresAt?: Date | null;
}
