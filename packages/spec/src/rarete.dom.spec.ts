import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { installDomAppMocks } from './helpers/dom-app-mocks';

// La page publique /rarete rend les six paliers, les deux tables de seuils, la
// répartition réelle et les six éditions. Ces vérifications de contenu sont
// déterministes : elles se font sur le composant de route réel, sans navigateur.

GlobalRegistrator.register({ url: 'http://localhost/rarete' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

const rareteRoutePath = '../../../apps/web/src/routes/rarete';

const RARITY_LABELS = ['Commune', 'Peu commune', 'Rare', 'Épique', 'Légendaire', 'Mythique'];

const EDITION_SCORES = ['200 pts', '400 pts', '750 pts', '1 250 pts', '2 000 pts', '3 500 pts'];

interface RareteRouteModule {
  readonly Route: {
    readonly options: { readonly component: () => ReactNode };
  };
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  RaretePage: () => ReactNode;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');

  await installDomAppMocks({ link: 'anchor' });

  const rareteRoute: RareteRouteModule = await import(rareteRoutePath);
  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    RaretePage: rareteRoute.Route.options.component,
  };
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

/** Normalise les espaces insécables et les retours à la ligne du DOM. */
function normalizedText(node: Node | null): string {
  return (node?.textContent ?? '')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function renderPage(): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(harness.createElement(harness.RaretePage, null));
  });
  return container;
}

function tableByLabel(container: HTMLElement, label: string): HTMLTableElement {
  const table = container.querySelector<HTMLTableElement>(`table[aria-label="${label}"]`);
  expect(table, `Table « ${label} »`).not.toBeNull();
  if (!table) throw new Error(`Table « ${label} » introuvable`);
  return table;
}

function articleWithHeading(container: HTMLElement, heading: string): HTMLElement {
  const article = Array.from(container.querySelectorAll<HTMLElement>('article')).find((candidate) =>
    Array.from(candidate.querySelectorAll('h2')).some((title) => normalizedText(title) === heading),
  );
  expect(article, `Article « ${heading} »`).toBeDefined();
  if (!article) throw new Error(`Article « ${heading} » introuvable`);
  return article;
}

/** Compte les libellés exacts portés par les étiquettes de rareté (spans). */
function exactLabelCount(root: ParentNode, label: string): number {
  return Array.from(root.querySelectorAll('span')).filter(
    (element) => normalizedText(element) === label,
  ).length;
}

describe('rarete — page publique', () => {
  it('affiche le titre, les six paliers et la répartition réelle', async () => {
    const container = await renderPage();

    expect(normalizedText(container.querySelector('h1'))).toBe('Les Raretés');

    // Les six paliers, chacun avec son libellé exact et son poids.
    const paliers = tableByLabel(container, 'Les six paliers');
    for (const label of RARITY_LABELS) {
      expect(exactLabelCount(paliers, label), label).toBe(1);
    }
    // La somme des poids de base affichés fait 100,0.
    expect(normalizedText(paliers)).toContain('100,0');

    // La répartition réelle par type de case, renormalisée depuis les poids.
    const repartition = tableByLabel(container, 'La répartition réelle par type de case');
    const repartitionText = normalizedText(repartition);
    expect(repartitionText).toContain('Pépite (Rare ou mieux)');
    expect(repartitionText).toContain('Lieux jumelés');
    expect(repartitionText).toContain('Cartes communes ou rues');
    expect(repartitionText).toContain('65 %');
    expect(repartitionText).toContain('68,75 %');
  });

  it('affiche les tables de seuils et un exemple chiffré', async () => {
    const container = await renderPage();

    const communeSeuils = tableByLabel(container, 'Une commune : sa population');
    for (const label of RARITY_LABELS) {
      expect(exactLabelCount(communeSeuils, label), label).toBe(1);
    }

    const rueSeuils = tableByLabel(container, 'Une rue : le nombre de communes');
    expect(normalizedText(rueSeuils)).toContain('1 commune');

    // Un exemple chiffré, figé dans le domaine : 100 habitants valent 400 points.
    const exemplesCommune = container.querySelector('ul[aria-label="Une commune"]');
    expect(exemplesCommune).not.toBeNull();
    if (!exemplesCommune) return;
    const exemplesText = normalizedText(exemplesCommune);
    expect(exemplesText).toContain('100 habitants');
    expect(exemplesText).toContain('400 pts');
  });

  it('explique la rareté inversée avec l’exemple de la rue unique', async () => {
    const container = await renderPage();

    const inversee = articleWithHeading(container, 'La rareté inversée des rues');
    const text = normalizedText(inversee);
    expect(text).toMatch(/3\s?000\s?pts/);
    expect(text).toMatch(/une seule commune/);
  });

  it('porte les six éditions, leurs scores et la phrase des deux cartes', async () => {
    const container = await renderPage();

    const editions = articleWithHeading(container, 'Régions et départements : six éditions');
    const scores = editions.querySelector<HTMLTableElement>(
      'table[aria-label="Régions et départements : six éditions"]',
    );
    expect(scores).not.toBeNull();
    if (!scores) return;

    for (const label of RARITY_LABELS) {
      expect(exactLabelCount(scores, label), label).toBe(1);
    }

    const scoreCells = Array.from(scores.querySelectorAll('td')).map((cell) =>
      normalizedText(cell),
    );
    for (const score of EDITION_SCORES) {
      expect(
        scoreCells.filter((cell) => cell === score),
        score,
      ).toHaveLength(1);
    }

    const editionsText = normalizedText(editions);
    // La phrase qui tue le malentendu du doublon.
    expect(editionsText).toMatch(/n’est pas un doublon, c’est deux cartes/);
    // Et le contraste avec la commune, dont la rareté ne change jamais.
    expect(editionsText).toMatch(/ne change jamais/);
  });
});
