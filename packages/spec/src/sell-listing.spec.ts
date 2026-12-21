import { describe, expect, it } from 'bun:test';
import {
  readSellPrice,
  resolveSellSubmission,
  SELL_PRICE_INVALID_MESSAGE,
  sellListingNeedsTableauWarning,
} from '../../../apps/web/src/lib/sell-listing';

// Finding rot E41 — la validation de prix, la décision d'avertissement de
// tableau et le départ de la mise en vente sont partagés par le Comptoir et la
// fiche carte, sans deux copies à faire diverger.

describe('E41 — validation partagée des formulaires de vente', () => {
  it('accepte les bornes 1 et 1 000 000 et signale les valeurs hors bornes', () => {
    expect(readSellPrice('1')).toEqual({ parsedPrice: 1, priceValid: true, priceError: null });
    expect(readSellPrice('1000000')).toEqual({
      parsedPrice: 1_000_000,
      priceValid: true,
      priceError: null,
    });

    for (const raw of ['0', '-1', '1000001', 'abc']) {
      const result = readSellPrice(raw);
      expect(result.priceValid, raw).toBe(false);
      expect(result.priceError, raw).toBe(SELL_PRICE_INVALID_MESSAGE);
    }

    const empty = readSellPrice('');
    expect(Number.isNaN(empty.parsedPrice)).toBe(true);
    expect(empty.priceValid).toBe(false);
    expect(empty.priceError).toBeNull();
    expect(SELL_PRICE_INVALID_MESSAGE).toBe('Entrez un prix entier entre 1 et 1 000 000.');
  });

  it('décide l’avertissement de tableau uniquement pour une carte concernée', () => {
    expect(sellListingNeedsTableauWarning(null)).toBe(false);
    expect(sellListingNeedsTableauWarning({ usedInTableaux: false })).toBe(false);
    expect(sellListingNeedsTableauWarning({})).toBe(false);
    expect(sellListingNeedsTableauWarning({ usedInTableaux: true })).toBe(true);
  });

  it('n’envoie qu’un prix valide et un exemplaire choisi, avec avertissement si tableau', () => {
    const libre = { id: 'libre', nom: 'Lyon', usedInTableaux: false };
    const tableau = { id: 'tableau', nom: 'Paris', usedInTableaux: true };

    expect(resolveSellSubmission({ selected: null, priceValid: true })).toBe('skip');
    expect(resolveSellSubmission({ selected: libre, priceValid: false })).toBe('skip');
    expect(resolveSellSubmission({ selected: libre, priceValid: true })).toBe('submit');
    expect(resolveSellSubmission({ selected: tableau, priceValid: true })).toBe('warn');
  });
});
