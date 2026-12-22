import { describe, expect, it } from 'bun:test';
import { DAY_MS, NOTIFICATION_RETENTION_MS, TRADE_OFFER_TTL_MS } from '@hexamap/shared';

describe('temps partagé — DAY_MS', () => {
  it('vaut une journée en millisecondes', () => {
    expect(DAY_MS).toBe(86_400_000);
  });

  it('porte la durée de vie d’une offre de troc à sept jours', () => {
    expect(TRADE_OFFER_TTL_MS).toBe(7 * DAY_MS);
  });

  it('porte la rétention des notifications à quatre-vingt-dix jours', () => {
    expect(NOTIFICATION_RETENTION_MS).toBe(90 * DAY_MS);
  });
});
