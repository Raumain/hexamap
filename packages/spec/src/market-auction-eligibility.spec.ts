import { describe, expect, it } from 'bun:test';
import {
  filterAuctionEligibleCards,
  isAuctionEligibleCard,
} from '../../../apps/web/src/lib/auction-eligibility';

// E41 — les enchères ne proposent que les cartes que l'API accepte : ni
// verrouillées, ni utilisées dans un tableau, ni engagées dans un troc, une
// annonce ou une autre enchère. Le formulaire d'enchère encore affiché par la
// fiche carte et l'avertissement de tableau conservé pour la vente sont couverts
// par `market-auction-forms.dom.spec.ts` ; l'état du panneau d'enchères de la
// fiche carte par `card-auction-form-state.spec.ts`.

const baseCard = {
  category: 'COMMUNE',
  locked: false,
  usedInTableaux: false,
  engaged: false,
};

describe('E41 — éligibilité des cartes aux enchères', () => {
  it('ne retient que les cartes libres, hors tableau et sans autre engagement', () => {
    expect(isAuctionEligibleCard(baseCard)).toBe(true);
    expect(isAuctionEligibleCard({ ...baseCard, locked: true })).toBe(false);
    expect(isAuctionEligibleCard({ ...baseCard, usedInTableaux: true })).toBe(false);
    expect(isAuctionEligibleCard({ ...baseCard, engaged: true })).toBe(false);
    expect(isAuctionEligibleCard({ ...baseCard, category: 'MONUMENT' })).toBe(false);

    const cards = [
      { ...baseCard, id: 'libre' },
      { ...baseCard, id: 'verrouillee', locked: true },
      { ...baseCard, id: 'tableau', usedInTableaux: true },
      { ...baseCard, id: 'troquee', engaged: true },
    ];
    expect(filterAuctionEligibleCards(cards).map((card) => card.id)).toEqual(['libre']);
  });
});
