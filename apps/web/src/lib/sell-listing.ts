import { requiresTableauWarning } from '@hexamap/shared';

/** Bornes et message uniques du prix de vente (Comptoir et fiche carte). */
const SELL_PRICE_MIN = 1;
const SELL_PRICE_MAX = 1_000_000;
export const SELL_PRICE_INVALID_MESSAGE = 'Entrez un prix entier entre 1 et 1 000 000.';

export interface SellPriceValidation {
  parsedPrice: number;
  priceValid: boolean;
  priceError: string | null;
}

export function readSellPrice(price: string): SellPriceValidation {
  const parsedPrice = price === '' ? Number.NaN : Number.parseInt(price, 10);
  const priceValid =
    Number.isInteger(parsedPrice) && parsedPrice >= SELL_PRICE_MIN && parsedPrice <= SELL_PRICE_MAX;
  return {
    parsedPrice,
    priceValid,
    priceError: price !== '' && !priceValid ? SELL_PRICE_INVALID_MESSAGE : null,
  };
}

export interface SellListingCard {
  id: string;
  nom: string;
  usedInTableaux?: boolean;
}

export function sellListingNeedsTableauWarning(card: { usedInTableaux?: boolean } | null): boolean {
  return card !== null && requiresTableauWarning([card]);
}

export type SellSubmissionDecision = 'skip' | 'warn' | 'submit';

/**
 * Décision avant envoi d'une mise en vente : rien sans exemplaire ou prix
 * valide, avertissement si la carte figure dans un tableau, sinon mutation.
 */
export function resolveSellSubmission(input: {
  selected: SellListingCard | null;
  priceValid: boolean;
}): SellSubmissionDecision {
  if (input.selected === null || !input.priceValid) return 'skip';
  return sellListingNeedsTableauWarning(input.selected) ? 'warn' : 'submit';
}
