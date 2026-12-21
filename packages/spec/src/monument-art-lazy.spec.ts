import { describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createMonumentArtLoader,
  loadMonumentArtRegistry,
  MONUMENT_ART_SET_BY_CODE,
  type MonumentArtRegistry,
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

function StubScene() {
  return null;
}

const WEB_SRC = fileURLToPath(new URL('../../../apps/web/src/', import.meta.url));
const MONUMENT_CARD_FILE = join(WEB_SRC, 'components/ui/cards/monument-card.tsx');
const MONUMENT_ART_DIR = join(WEB_SRC, 'components/ui/cards/monument-art');
const RESOLVE_SUFFIXES = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js'];

function resolveModule(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith('.')) {
    base = resolve(dirname(fromFile), specifier);
  } else if (specifier.startsWith('@/')) {
    base = resolve(WEB_SRC, specifier.slice(2));
  } else {
    return null;
  }
  for (const suffix of RESOLVE_SUFFIXES) {
    const candidate = `${base}${suffix}`;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

interface ModuleGraph {
  readonly staticFiles: Set<string>;
  readonly dynamicImports: Set<string>;
}

function importKind(kind: string): 'static' | 'dynamic' | null {
  if (kind === 'dynamic-import') return 'dynamic';
  if (kind === 'import-statement' || kind === 'require-call') return 'static';
  return null;
}

function applyImport(
  fromFile: string,
  imported: { path: string; kind: string },
  graph: { readonly queue: string[]; readonly dynamicImports: Set<string> },
): void {
  const kind = importKind(imported.kind);
  if (!kind) return;
  const target = resolveModule(fromFile, imported.path);
  if (!target) return;
  if (kind === 'dynamic') {
    graph.dynamicImports.add(target);
    return;
  }
  graph.queue.push(target);
}

async function collectModuleGraph(entryFile: string): Promise<ModuleGraph> {
  const staticFiles = new Set<string>();
  const dynamicImports = new Set<string>();
  const queue = [resolve(entryFile)];
  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || staticFiles.has(file)) continue;
    staticFiles.add(file);
    const loader = file.endsWith('.tsx') ? 'tsx' : 'ts';
    const imports = new Bun.Transpiler({ loader }).scanImports(await Bun.file(file).text());
    for (const imported of imports) {
      applyImport(file, imported, { queue, dynamicImports });
    }
  }
  return { staticFiles, dynamicImports };
}

function isMonumentArtModule(file: string): boolean {
  return file.startsWith(`${MONUMENT_ART_DIR}/`);
}

function isBatchModule(file: string): boolean {
  if (!isMonumentArtModule(file)) return false;
  const relative = file.slice(MONUMENT_ART_DIR.length + 1);
  return /^set-\d+(?:-day)?\.(?:tsx?|jsx?)$/.test(relative);
}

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

  it('retire un échec du cache et laisse la tentative suivante réussir', async () => {
    let attempts = 0;
    const flaky = () => {
      attempts += 1;
      if (attempts === 1) return Promise.reject(new Error('réseau'));
      return Promise.resolve({ 'tour-eiffel': StubScene } satisfies MonumentArtRegistry);
    };
    const unexpected = () => Promise.reject(new Error('lot inattendu'));
    const loader = createMonumentArtLoader({
      night: { 'set-1': flaky, 'set-2': unexpected, 'set-3': unexpected, 'set-4': unexpected },
      day: { 'set-1': unexpected, 'set-2': unexpected, 'set-3': unexpected, 'set-4': unexpected },
    });

    await expect(loader('night', 'set-1')).rejects.toThrow('réseau');
    const retry = loader('night', 'set-1');
    expect(loader('night', 'set-1')).toBe(retry);
    const registry = await retry;
    expect(registry['tour-eiffel']).toBe(StubScene);
    expect(attempts).toBe(2);
  });

  it('garde la planche Monument et les lots hors du graphe statique de Card', async () => {
    const cardGraph = await collectModuleGraph(join(WEB_SRC, 'components/ui/Card.tsx'));
    const eagerlyImported = [...cardGraph.staticFiles].filter(
      (file) => file === MONUMENT_CARD_FILE || isMonumentArtModule(file),
    );
    expect(eagerlyImported).toEqual([]);
    expect(cardGraph.dynamicImports.has(MONUMENT_CARD_FILE)).toBe(true);
  });

  it('ne charge les lots Monument que par import dynamique', async () => {
    const registryGraph = await collectModuleGraph(join(MONUMENT_ART_DIR, 'registry.ts'));
    const eagerlyImported = [...registryGraph.staticFiles].filter(isBatchModule);
    expect(eagerlyImported).toEqual([]);

    const dynamicBatches = [...registryGraph.dynamicImports]
      .filter(isBatchModule)
      .map((file) => basename(file))
      .sort();
    expect(dynamicBatches.length).toBeGreaterThanOrEqual(8);
  });
});
