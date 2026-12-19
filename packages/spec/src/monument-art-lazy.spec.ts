import { describe, expect, it } from 'bun:test';
import {
  loadMonumentArtRegistry,
  MONUMENT_ART_SET_BY_CODE,
  type MonumentArtSetId,
} from '../../../apps/web/src/components/ui/cards/monument-art/registry';

const EXPECTED_SETS: Record<MonumentArtSetId, readonly string[]> = {
  'set-1': [
    'tour-eiffel',
    'basilique-fourviere',
    'citadelle-besancon',
    'remparts-saint-malo',
    'alignements-carnac',
    'chateau-chambord',
  ],
  'set-2': [
    'cathedrale-chartres',
    'citadelle-calvi',
    'cathedrale-strasbourg',
    'place-stanislas',
    'cathedrale-amiens',
    'mont-saint-michel',
  ],
  'set-3': [
    'abbaye-aux-hommes',
    'dune-du-pilat',
    'phare-cordouan',
    'pont-du-gard',
    'cite-carcassonne',
    'chateau-ducs-bretagne',
  ],
  'set-4': [
    'palais-des-papes',
    'fort-delgres',
    'fort-saint-louis',
    'iles-du-salut',
    'piton-fournaise',
    'ilot-mbouzi',
  ],
};

const SET_ENTRIES = Object.entries(EXPECTED_SETS) as [MonumentArtSetId, readonly string[]][];

describe('monument-art paresseux — table des lots', () => {
  it('associe chaque code de monument à son lot et couvre les 24 monuments', () => {
    const expectedCodes = SET_ENTRIES.flatMap(([, codes]) => codes).sort();
    expect(Object.keys(MONUMENT_ART_SET_BY_CODE).sort()).toEqual(expectedCodes);
    for (const [setId, codes] of SET_ENTRIES) {
      for (const code of codes) {
        expect(MONUMENT_ART_SET_BY_CODE[code]).toBe(setId);
      }
    }
  });

  it('charge chaque lot une seule fois et résout les 48 scènes jour/nuit', async () => {
    for (const tone of ['night', 'day'] as const) {
      for (const [setId, codes] of SET_ENTRIES) {
        const first = loadMonumentArtRegistry(tone, setId);
        const second = loadMonumentArtRegistry(tone, setId);
        expect(second).toBe(first);

        const registry = await first;
        expect(loadMonumentArtRegistry(tone, setId)).toBe(first);
        for (const code of codes) {
          expect(typeof registry[code], `${tone}/${setId}/${code}`).toBe('function');
        }
      }
    }
  });

  it('garde la planche Monument et les lots hors du graphe statique de Card', async () => {
    const cardSource = await Bun.file(
      new URL('../../../apps/web/src/components/ui/Card.tsx', import.meta.url),
    ).text();
    expect(cardSource).not.toMatch(/import\s*\{[^}]*MonumentCard[^}]*\}\s*from\s*['"]/);
    expect(cardSource).toContain("import('./cards/monument-card')");

    const artSource = await Bun.file(
      new URL('../../../apps/web/src/components/ui/cards/monument-art/index.tsx', import.meta.url),
    ).text();
    expect(artSource).not.toMatch(/from\s+['"]\.\/set-/);
  });
});
