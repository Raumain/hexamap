/**
 * Domaine des enchères encadrées (`.docs/02-database.md` §4.25).
 *
 * Fonctions pures uniquement : bornes de durée, minimum de mise, fenêtre
 * anti-snipe et libellés. Les montants de configuration viennent de la base ;
 * ces constantes ne sont que les valeurs par défaut semées par `0040`.
 */
export const AUCTION_DEFAULT_MAX_ACTIVE = 3;
export const AUCTION_DEFAULT_MIN_DURATION_HOURS = 1;
export const AUCTION_DEFAULT_MAX_DURATION_HOURS = 48;
export const AUCTION_DEFAULT_ANTISNIPE_SECONDS = 120;

export const AUCTION_STATUSES = ['OPEN', 'SOLD', 'CANCELLED', 'EXPIRED'] as const;

export type AuctionStatus = (typeof AUCTION_STATUSES)[number];

export interface AuctionDurationConfig {
  minDurationHours: number;
  maxDurationHours: number;
}

/** La durée est un nombre d'heures **entier** compris entre les deux bornes. */
export function validateAuctionDuration(hours: number, config: AuctionDurationConfig): boolean {
  return (
    Number.isInteger(hours) && hours >= config.minDurationHours && hours <= config.maxDurationHours
  );
}

/**
 * Première mise = prix de départ ; ensuite le prix courant majoré du pas minimal.
 */
export function nextMinimumBid(
  startPrice: number,
  currentPrice: number | null | undefined,
  minIncrement: number,
): number {
  return currentPrice === null || currentPrice === undefined
    ? startPrice
    : currentPrice + minIncrement;
}

/**
 * Vrai quand une mise arrive alors qu'il reste au plus `antiSnipeSeconds` avant
 * la clôture (et que l'enchère n'est pas déjà close). La prolongation porte sur
 * `ends_at`, jamais sur `now`.
 */
export function shouldExtendAuction(endsAt: Date, now: Date, antiSnipeSeconds: number): boolean {
  if (antiSnipeSeconds <= 0) return false;
  const remainingMs = endsAt.getTime() - now.getTime();
  return remainingMs > 0 && remainingMs <= antiSnipeSeconds * 1000;
}

const AUCTION_STATUS_LABELS: Record<AuctionStatus, string> = {
  OPEN: 'En cours',
  SOLD: 'Vendue',
  CANCELLED: 'Annulée',
  EXPIRED: 'Expirée',
};

/** Libellé français d'un statut d'enchère. */
export function auctionStatusLabel(status: AuctionStatus): string {
  return AUCTION_STATUS_LABELS[status];
}
