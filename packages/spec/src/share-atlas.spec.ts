import { describe, expect, it } from 'bun:test';
import {
  ATLAS_SHARE_KINDS,
  type AtlasShareKind,
  coverageRatio,
  formatShareCount,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_MIME,
  SHARE_IMAGE_WIDTH,
  SHARE_KIND_LABELS,
  type ShareCounts,
  shareDescription,
  shareFileName,
  shareInvitation,
} from '@hexamap/shared';

const URL = 'https://hexamap.test/atlas';

const counts: ShareCounts = {
  region: { owned: 3, total: 18 },
  departement: { owned: 12, total: 101 },
  commune: { owned: 245, total: 34_900 },
  rue: { owned: 1_402, total: 450_000 },
};

/** Des comptes partiels : les catégories omises valent `0`. */
function countsOf(owned: Partial<Record<keyof ShareCounts, number>>): ShareCounts {
  const make = (value: number | undefined) => ({ owned: value ?? 0, total: 100 });
  return {
    region: make(owned.region),
    departement: make(owned.departement),
    commune: make(owned.commune),
    rue: make(owned.rue),
  };
}

describe('Partage de L’Atlas §4.11 — la géométrie de l’image', () => {
  it('deux images de 1080 × 1350 en PNG', () => {
    expect(SHARE_IMAGE_WIDTH).toBe(1080);
    expect(SHARE_IMAGE_HEIGHT).toBe(1350);
    expect(SHARE_IMAGE_MIME).toBe('image/png');
  });

  it('deux types, dans l’ordre du produit, et leurs libellés exacts', () => {
    expect(ATLAS_SHARE_KINDS).toEqual(['MAP', 'STATS']);
    expect(SHARE_KIND_LABELS.MAP).toBe('Ma carte de France');
    expect(SHARE_KIND_LABELS.STATS).toBe('Mes statistiques');
  });

  it('chaque type porte un nom de fichier stable', () => {
    expect(shareFileName('MAP')).toBe('hexamap-carte-de-france.png');
    expect(shareFileName('STATS')).toBe('hexamap-statistiques.png');
    for (const kind of ATLAS_SHARE_KINDS) {
      expect(shareFileName(kind)).toMatch(/^hexamap-[a-z-]+\.png$/);
    }
  });
});

describe('Partage de L’Atlas §4.11 — la complétude', () => {
  it('un rapport borné à [0, 1]', () => {
    expect(coverageRatio(0, 0)).toBe(0);
    expect(coverageRatio(1, 2)).toBe(0.5);
    expect(coverageRatio(3, 2)).toBe(1);
    expect(coverageRatio(-1, 2)).toBe(0);
    expect(coverageRatio(5, 0)).toBe(0);
    expect(coverageRatio(2, 3)).toBeCloseTo(2 / 3);
  });

  it('les nombres sont formatés en français', () => {
    expect(formatShareCount(1_402)).toMatch(/^1[\s\u00a0\u202f]402$/);
    expect(formatShareCount(0)).toBe('0');
    expect(formatShareCount(-4)).toBe('0');
  });
});

describe('Partage de L’Atlas §4.11 — la phrase d’invitation', () => {
  it('sans pseudo, elle est à la première personne', () => {
    const text = shareInvitation(null, counts, URL);
    expect(text).toContain('J’ai découvert');
    expect(text).toContain('3 régions');
    expect(text).toContain('12 départements');
    expect(text).toContain('245 communes');
    expect(text).toMatch(/1[\s\u00a0\u202f]402 rues/);
    expect(text).toContain('Hexamap');
    expect(text.endsWith(URL)).toBe(true);
  });

  it('avec pseudo, elle nomme le joueur', () => {
    const text = shareInvitation('Romain', counts, URL);
    expect(text.startsWith('Romain a découvert')).toBe(true);
    expect(text).toContain('3 régions');
    expect(text.endsWith(URL)).toBe(true);
  });

  it('0 et 1 au singulier, 2 au pluriel', () => {
    const zero = shareInvitation(null, countsOf({ commune: 0, rue: 0 }), URL);
    expect(zero).toContain('0 commune et 0 rue sur');

    const one = shareInvitation(null, countsOf({ commune: 1, rue: 1 }), URL);
    expect(one).toContain('1 commune et 1 rue sur');
    expect(one).not.toContain('1 communes');
    expect(one).not.toContain('1 rues');

    const two = shareInvitation(null, countsOf({ commune: 2, rue: 2 }), URL);
    expect(two).toContain('2 communes et 2 rues sur');
  });

  it('la description d’une image nomme son type et ses comptes', () => {
    const text = shareDescription('MAP', counts);
    expect(text.startsWith('Ma carte de France — ')).toBe(true);
    expect(text.endsWith('.')).toBe(true);
    expect(text).toContain('3 régions');
    expect(text).not.toContain('@');
  });
});

describe('Partage de L’Atlas §4.11 — la confidentialité', () => {
  it('aucun texte partagé ne contient d’adresse électronique', () => {
    const kinds: AtlasShareKind[] = [...ATLAS_SHARE_KINDS];
    const texts = [
      ...kinds.map((kind) => SHARE_KIND_LABELS[kind]),
      ...kinds.map((kind) => shareFileName(kind)),
      ...kinds.map((kind) => shareDescription(kind, counts)),
      shareInvitation(null, counts, URL),
      shareInvitation('Romain', counts, URL),
      shareInvitation('romain@example.com', counts, URL),
    ];
    for (const text of texts) {
      expect(text).not.toContain('@');
    }
    expect(shareInvitation('romain@example.com', counts, URL)).toContain('J’ai découvert');
  });
});
