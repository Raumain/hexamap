/**
 * Miroir côté client de `lockAuctionableCard` (services/auctions.ts) : une carte
 * ne peut être mise aux enchères que si elle n'est ni monument, ni verrouillée,
 * ni utilisée dans un tableau, ni engagée dans une annonce, un troc ou une
 * autre enchère.
 */
export interface AuctionEligibilityCard {
  locked: boolean;
  usedInTableaux?: boolean;
  engaged?: boolean;
  category?: string;
}

export function isAuctionEligibleCard(card: AuctionEligibilityCard): boolean {
  if (card.category === 'MONUMENT') return false;
  if (card.locked) return false;
  if (card.usedInTableaux === true) return false;
  if (card.engaged === true) return false;
  return true;
}

export function filterAuctionEligibleCards<T extends AuctionEligibilityCard>(
  cards: readonly T[],
): T[] {
  return cards.filter(isAuctionEligibleCard);
}
