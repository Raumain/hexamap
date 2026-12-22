import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import * as barrel from '@hexamap/shared';

describe('@hexamap/shared — surface publique restreinte', () => {
  it('n’expose aucun réexport sauvage depuis le barrel', () => {
    const index = readFileSync(new URL('../../shared/src/index.ts', import.meta.url), 'utf8');
    expect(index).not.toMatch(/^\s*export\s+\*\s+from\s+'\.\//m);
  });

  it('n’expose plus les symboles internes non consommés', () => {
    const internes = [
      'AUCTION_STATUSES',
      'CIRCLE_TIER_IDS',
      'GEO_CHALLENGE_QUESTION_COUNT',
      'PUSH_IOS_MIN_MAJOR',
      'TradeStatusError',
      'compareMeltCandidates',
      'createGeoRng',
      'isChroniqueFait',
      'normalizeCircleName',
    ];
    for (const nom of internes) {
      expect(nom in barrel, `\`${nom}\` ne doit pas être exposé par le barrel.`).toBe(false);
    }
  });

  it('conserve les symboles consommés par les applications', () => {
    const attendus = [
      'RARITY',
      'RARITY_LABELS',
      'DAY_MS',
      'PALMARES_BADGE_LABELS',
      'validatePseudo',
      'tableauSignature',
      'isClientRoute',
      'utcDay',
    ];
    for (const nom of attendus) {
      expect(nom in barrel, `\`${nom}\` doit rester exposé par le barrel.`).toBe(true);
    }
  });
});
