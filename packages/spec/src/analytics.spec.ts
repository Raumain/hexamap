import { describe, expect, it } from 'bun:test';
import {
  ANALYTICS_EVENTS,
  ANALYTICS_HOSTS,
  type AnalyticsData,
  ATLAS_SHARE_KINDS,
  analyticsPayload,
  isAnalyticsEvent,
  isAnalyticsHost,
  isAtlasShareAnalyticsKind,
} from '@hexamap/shared';

describe('Mesure §A — le vocabulaire est fermé', () => {
  it('trois événements, sans doublon', () => {
    // Le contrat s’étend avec `card_share` : vocabulaire fermé, ordre figé.
    expect(ANALYTICS_EVENTS).toEqual(['signup', 'atlas_share', 'card_share']);
    expect(new Set(ANALYTICS_EVENTS).size).toBe(ANALYTICS_EVENTS.length);
  });

  it('un nom hors liste est refusé', () => {
    expect(isAnalyticsEvent('signup')).toBe(true);
    expect(isAnalyticsEvent('atlas_share')).toBe(true);
    expect(isAnalyticsEvent('purchase')).toBe(false);
    expect(isAnalyticsEvent('')).toBe(false);
  });

  it('les genres de partage viennent de la table partagée', () => {
    for (const kind of ATLAS_SHARE_KINDS) expect(isAtlasShareAnalyticsKind(kind)).toBe(true);
    expect(isAtlasShareAnalyticsKind('video')).toBe(false);
    expect(isAtlasShareAnalyticsKind('')).toBe(false);
  });
});

describe('Mesure §A — la charge utile ne peut pas fuiter', () => {
  it('l’inscription ne retient que le drapeau d’invitation', () => {
    const payload = analyticsPayload('signup', {
      ref: true,
      email: 'joueur@example.com',
      pseudo: 'Raumain',
    });
    expect(payload).toEqual({ ref: true });
  });

  it('l’inscription écarte un drapeau qui n’est pas un booléen', () => {
    expect(analyticsPayload('signup', { ref: 'true' })).toEqual({});
  });

  it('un partage retient son genre et son canal', () => {
    const payload = analyticsPayload('atlas_share', {
      kind: 'MAP',
      native: false,
      pseudo: 'Raumain',
    });
    expect(payload).toEqual({ kind: 'MAP', native: false });
  });

  it('un genre de partage inconnu est écarté, le canal reste', () => {
    expect(analyticsPayload('atlas_share', { kind: 'VIDEO', native: true })).toEqual({
      native: true,
    });
  });

  it('un canal non booléen est écarté', () => {
    expect(analyticsPayload('atlas_share', { kind: 'STATS', native: 'oui' })).toEqual({
      kind: 'STATS',
    });
  });

  it('sans donnée, la charge utile est vide', () => {
    expect(analyticsPayload('signup')).toEqual({});
    expect(analyticsPayload('atlas_share', {})).toEqual({});
  });

  it('un partage de carte ne retient que son canal', () => {
    expect(analyticsPayload('card_share', { native: true })).toEqual({ native: true });
  });

  it('un partage de carte écarte tout champ non déclaré', () => {
    expect(analyticsPayload('card_share', { native: 'oui', extra: 'x' })).toEqual({});
  });

  it('aucune valeur libre ne traverse, quel que soit le champ', () => {
    const hostile: AnalyticsData = {
      id: 42,
      cardId: 'e2e-c-1',
      balance: 1200,
      grid: '{"secret":true}',
    };
    expect(analyticsPayload('signup', hostile)).toEqual({});
    expect(analyticsPayload('atlas_share', hostile)).toEqual({});
  });
});

describe('Mesure §A — le collecteur ne s’installe que sur le domaine public', () => {
  it('les hôtes publics sont reconnus', () => {
    for (const host of ['hexamap.fr', 'www.hexamap.fr', 'HEXAMAP.FR', 'hexamap.fr.']) {
      expect(isAnalyticsHost(host)).toBe(true);
    }
  });

  it('un hôte local ou de banc ne mesure rien', () => {
    for (const host of ['localhost', '127.0.0.1', 'hexamap.test', 'hexamap.local']) {
      expect(isAnalyticsHost(host)).toBe(false);
    }
  });

  it('un suffixe trompeur ne passe pas pour le domaine', () => {
    for (const host of [
      'nothexamap.fr',
      'hexamap.fr.evil.com',
      'www.hexamap.fr.evil.com',
      'hexamap.fr:443',
      '',
    ]) {
      expect(isAnalyticsHost(host)).toBe(false);
    }
  });

  it('la liste ne contient que les deux hôtes publics', () => {
    expect(ANALYTICS_HOSTS).toEqual(['hexamap.fr', 'www.hexamap.fr']);
  });
});
