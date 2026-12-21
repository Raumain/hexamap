import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  filterAuctionEligibleCards,
  isAuctionEligibleCard,
} from '../../../apps/web/src/lib/auction-eligibility';

// E41 — les enchères ne proposent que les cartes que l'API accepte : ni
// verrouillées, ni utilisées dans un tableau, ni engagées dans un troc, une
// annonce ou une autre enchère. L'avertissement de tableau n'a plus lieu d'être
// pour les enchères : la carte est écartée en amont.

const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');
const webSrc = path.join(repoRoot, 'apps/web/src');

function readWebFile(relativePath: string): string {
  return readFileSync(path.join(webSrc, relativePath), 'utf8');
}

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

  it('retire le dialogue et la note d’avertissement de tableau des enchères', () => {
    const auctionForm = readWebFile('components/market/auction-form.tsx');
    expect(auctionForm).not.toContain('TableauWarningDialog');
    expect(auctionForm).not.toContain('TableauWarningNote');
    expect(auctionForm).not.toContain('requiresTableauWarning');
    expect(auctionForm).not.toContain('tableauWarning');
    expect(auctionForm).toContain('isAuctionEligibleCard');

    const marketContent = readWebFile('content/market.ts');
    const auctionsMine = marketContent.slice(
      marketContent.indexOf('export const AUCTIONS_MINE'),
      marketContent.indexOf('export const AUCTION_ERRORS'),
    );
    expect(auctionsMine).not.toContain('tableauWarning');
    // Le parcours de vente conserve son avertissement de tableau.
    expect(marketContent).toContain("tableauWarningConfirm: 'Mettre en vente'");

    const cardPage = readWebFile('routes/card.$cardId.tsx');
    const auctionFormStart = cardPage.indexOf('function CardAuctionForm');
    const auctionFormEnd = cardPage.indexOf('function ListedPanel', auctionFormStart);
    expect(auctionFormStart).toBeGreaterThan(-1);
    const cardAuctionForm = cardPage.slice(auctionFormStart, auctionFormEnd);
    expect(cardAuctionForm).not.toContain('TableauWarning');
    expect(cardAuctionForm).not.toContain('tableauWarning');
    expect(cardAuctionForm).toContain('isAuctionEligibleCard');
    expect(cardAuctionForm).toContain('auctionTableauUnavailable');

    const sellFormStart = cardPage.indexOf('function SellForm');
    const sellFormEnd = cardPage.indexOf('function CardAuctionForm', sellFormStart);
    const sellForm = cardPage.slice(sellFormStart, sellFormEnd);
    expect(sellForm).toContain('requiresTableauWarning');
    expect(sellForm).toContain('TableauWarningDialog');
  });
});
