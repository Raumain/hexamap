import { describe, expect, it } from 'bun:test';
import {
  type AuctionFormStateInput,
  resolveAuctionFormState,
} from '../../../apps/web/src/lib/auction-form-state';

// E41 — le panneau d'enchères attend la collection avant de décider du dernier
// exemplaire, distingue une erreur (avec réessai) d'une carte sans rareté/score,
// et conserve les messages d'inéligibilité (tableau, verrouillée, engagée).

const eligible: AuctionFormStateInput = {
  collectionPending: false,
  collectionError: false,
  refCopies: 2,
  baseCandidateCount: 1,
  eligibleCandidateCount: 1,
  hasSelected: true,
  cardUsedInTableaux: false,
};

describe('E41 — état du panneau d’enchères', () => {
  it('attend la collection sans afficher le dernier exemplaire', () => {
    expect(resolveAuctionFormState({ ...eligible, collectionPending: true, refCopies: 0 })).toBe(
      'loading',
    );
  });

  it('signale une erreur de collection au lieu du dernier exemplaire', () => {
    expect(resolveAuctionFormState({ ...eligible, collectionError: true, refCopies: 0 })).toBe(
      'error',
    );
  });

  it('n’écarte le dernier exemplaire qu’une fois la collection chargée', () => {
    expect(resolveAuctionFormState({ ...eligible, refCopies: 1 })).toBe('last-copy');
    expect(resolveAuctionFormState(eligible)).toBe('eligible');
  });

  it('distingue une carte sans rareté ou score des messages d’éligibilité', () => {
    expect(
      resolveAuctionFormState({
        ...eligible,
        baseCandidateCount: 0,
        eligibleCandidateCount: 0,
        hasSelected: false,
      }),
    ).toBe('ineligible');
    expect(
      resolveAuctionFormState({
        ...eligible,
        eligibleCandidateCount: 0,
        hasSelected: false,
        cardUsedInTableaux: true,
      }),
    ).toBe('tableau-unavailable');
    expect(
      resolveAuctionFormState({
        ...eligible,
        eligibleCandidateCount: 0,
        hasSelected: false,
      }),
    ).toBe('unavailable');
    expect(
      resolveAuctionFormState({
        ...eligible,
        hasSelected: false,
      }),
    ).toBe('ineligible');
  });
});
