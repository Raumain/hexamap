import { describe, expect, it } from 'bun:test';
import type { BadgeKey, PalmaresPeriodKind, Rarity } from '@hexamap/db';
import type { DisplayCategory } from '@hexamap/shared';
import {
  badgesByTableau,
  listedCards,
  refCodesOf,
  type WeekBadgeRow,
  writtenCards,
} from '../../../apps/api/src/lib/tableau-projection';
import type { CardRow, SelectedCards } from '../../../apps/api/src/lib/tableau-validation';
import {
  assertDistinctCards,
  filledSlots,
  indexCards,
  intersectCodes,
  isComplete,
  patchedCardIds,
  requestedSlots,
  scoresOf,
  selectionOf,
  singleCode,
} from '../../../apps/api/src/lib/tableau-validation';

function card(overrides: Partial<CardRow> = {}): CardRow {
  return {
    id: 'c1',
    category: 'COMMUNE' as DisplayCategory,
    ref_code: '75056',
    score: 42,
    rarity: 'RARE' as Rarity,
    locked: false,
    ...overrides,
  };
}

const empty: SelectedCards = { region: null, departement: null, commune: null, rue: null };

describe('D36 — helpers purs des tableaux', () => {
  it('singleCode et intersectCodes bornent les codes autorisés', () => {
    expect([...singleCode(null)]).toEqual([]);
    expect([...singleCode('75')]).toEqual(['75']);
    expect(intersectCodes([])).toBeNull();
    expect([...(intersectCodes([new Set(['75', '92']), new Set(['92', '93'])]) ?? [])]).toEqual([
      '92',
    ]);
    expect([...(intersectCodes([new Set(['75']), new Set(['92'])]) ?? [])]).toEqual([]);
  });

  it('requestedSlots ignore les identifiants vides et garde l’ordre des emplacements', () => {
    expect(requestedSlots({ REGION: 'r', DEPARTEMENT: '', COMMUNE: 'c', RUE: undefined })).toEqual([
      ['REGION', 'r'],
      ['COMMUNE', 'c'],
    ]);
  });

  it('selectionOf, filledSlots, scoresOf et isComplete décrivent une sélection', () => {
    const region = card({ id: 'r1', category: 'REGION' as DisplayCategory, ref_code: '11' });
    const commune = card({ id: 'c1', score: 7 });
    const byId = indexCards([region, commune]);
    const cards = selectionOf(byId, {
      REGION: 'r1',
      DEPARTEMENT: 'absent',
      COMMUNE: 'c1',
      RUE: undefined,
    });

    expect(cards.region?.id).toBe('r1');
    expect(cards.departement).toBeNull();
    expect([...filledSlots(cards)]).toEqual(['REGION', 'COMMUNE']);
    expect(scoresOf(cards)).toEqual({ region: 42, departement: 0, commune: 7, rue: 0 });
    expect(isComplete(cards)).toBe(false);
    expect(isComplete({ region, departement: card(), commune, rue: card() })).toBe(true);
    expect(filledSlots(empty).size).toBe(0);
  });

  it('assertDistinctCards refuse les doublons et accepte quatre cartes distinctes', () => {
    expect(() => assertDistinctCards(['a', 'b', 'c', 'd'])).not.toThrow();
    expect(() => assertDistinctCards(['a', 'b', 'c', 'a'])).toThrow('distinctes');
  });

  it('patchedCardIds complète les emplacements absents et refuse un emplacement nul', () => {
    const existing = {
      region_card_id: 'r',
      departement_card_id: 'd',
      commune_card_id: 'c',
      rue_card_id: 'u',
    };
    expect(patchedCardIds({ communeCardId: 'c2' }, existing)).toEqual(['r', 'd', 'c2', 'u']);
    expect(() => patchedCardIds({}, { ...existing, rue_card_id: null })).toThrow('fournies');
  });

  it('badgesByTableau garde le premier badge par tableau', () => {
    const rows: WeekBadgeRow[] = [
      {
        source_tableau_id: 't1',
        badge_key: 'OR' as BadgeKey,
        period_kind: 'WEEK' as PalmaresPeriodKind,
        period_label: '2026-S01',
      },
      {
        source_tableau_id: 't1',
        badge_key: 'BRONZE' as BadgeKey,
        period_kind: 'WEEK' as PalmaresPeriodKind,
        period_label: '2026-S02',
      },
      {
        source_tableau_id: null,
        badge_key: 'ARGENT' as BadgeKey,
        period_kind: 'DAY' as PalmaresPeriodKind,
        period_label: '2026-01-02',
      },
    ];
    const badges = badgesByTableau(rows);
    expect(badges.size).toBe(1);
    expect(badges.get('t1')?.key).toBe('OR');
  });

  it('refCodesOf, listedCards et writtenCards projettent les cartes d’un tableau', () => {
    const region = card({ id: 'r1', category: 'REGION' as DisplayCategory, ref_code: '11' });
    const departement = card({
      id: 'd1',
      category: 'DEPARTEMENT' as DisplayCategory,
      ref_code: '75',
    });
    const commune = card({ id: 'c1', ref_code: '75056' });
    const rue = card({ id: 'u1', category: 'RUE' as DisplayCategory, ref_code: 'od1' });
    const cards: SelectedCards = { region, departement, commune, rue };

    expect(refCodesOf([region, departement, commune, rue], 'COMMUNE' as DisplayCategory)).toEqual([
      '75056',
    ]);

    const noms = new Map([
      ['REGION:11', 'Île-de-France'],
      ['DEPARTEMENT:75', 'Paris'],
      ['COMMUNE:75056', 'Paris'],
      ['RUE:od1', 'Rue de Rivoli'],
    ]);
    const listed = listedCards(cards, noms, new Map());
    expect(listed.commune?.nom).toBe('Paris');
    expect(listed.rue?.badge).toBeNull();
    expect(writtenCards(noms, cards).region.nom).toBe('Île-de-France');
  });
});
