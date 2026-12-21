/**
 * Décide de l'état du panneau d'enchères de la fiche carte. Une fois la
 * collection chargée avec succès, le dernier exemplaire d'une référence est
 * écarté avant l'éligibilité ; une carte sans rareté ou sans score n'est pas
 * confondue avec une carte écartée par un tableau ou un autre engagement.
 */
export type AuctionFormState =
  | 'loading'
  | 'error'
  | 'last-copy'
  | 'ineligible'
  | 'tableau-unavailable'
  | 'unavailable'
  | 'eligible';

export interface AuctionFormStateInput {
  collectionPending: boolean;
  collectionError: boolean;
  refCopies: number;
  baseCandidateCount: number;
  eligibleCandidateCount: number;
  hasSelected: boolean;
  cardUsedInTableaux: boolean;
}

export function resolveAuctionFormState(input: AuctionFormStateInput): AuctionFormState {
  if (input.collectionPending) return 'loading';
  if (input.collectionError) return 'error';
  if (input.refCopies < 2) return 'last-copy';
  if (input.baseCandidateCount === 0) return 'ineligible';
  if (input.eligibleCandidateCount === 0) {
    return input.cardUsedInTableaux ? 'tableau-unavailable' : 'unavailable';
  }
  if (!input.hasSelected) return 'ineligible';
  return 'eligible';
}
