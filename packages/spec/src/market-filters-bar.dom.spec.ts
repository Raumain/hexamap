import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { CATEGORY, RARITY } from '@hexamap/shared';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import {
  FilterSelect,
  MarketFiltersBar,
} from '../../../apps/web/src/components/market/market-filters-bar';
import { MARKET } from '../../../apps/web/src/content/market';

// Les panneaux Annonces et Enchères du Comptoir partagent la même barre de
// filtres et de pagination : libellés identiques (sans préfixe « Enchères · »),
// identifiants préfixables et boutons Précédent/Suivant pilotés par props.

GlobalRegistrator.register({ url: 'http://localhost/market' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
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

async function render(element: ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(element);
  });
  return container;
}

function renderBar(overrides: Partial<Parameters<typeof MarketFiltersBar>[0]> = {}) {
  const calls = {
    category: [] as Array<string>,
    rarity: [] as Array<string>,
    previous: 0,
    next: 0,
  };
  const element = harness.createElement(MarketFiltersBar, {
    category: '',
    rarity: '',
    onCategoryChange: (value: string) => calls.category.push(value),
    onRarityChange: (value: string) => calls.rarity.push(value),
    countLabel: '3 annonces affichées sur 3 annonces',
    pageLabel: '1–20 / 3',
    canPrevious: false,
    canNext: true,
    onPrevious: () => {
      calls.previous += 1;
    },
    onNext: () => {
      calls.next += 1;
    },
    ...overrides,
  });
  return { element, calls };
}

describe('MarketFiltersBar — barre partagée Annonces / Enchères', () => {
  it('affiche exactement les libellés Catégorie et Rareté, sans préfixe Enchères', async () => {
    const { element } = renderBar({ idPrefix: 'auction-' });
    const container = await render(element);

    const labels = Array.from(container.querySelectorAll('label')).map((label) =>
      label.textContent?.trim(),
    );
    expect(labels).toEqual([MARKET.categoryLabel, MARKET.rarityLabel]);
    expect(labels).toEqual(['Catégorie', 'Rareté']);
    expect(container.textContent).not.toContain('Enchères ·');
    expect(container.textContent).not.toContain('Enchères');
  });

  it('préfixe les identifiants des sélecteurs avec idPrefix', async () => {
    const withPrefix = await render(renderBar({ idPrefix: 'auction-' }).element);
    expect(withPrefix.querySelector('label[for="auction-category"]')).not.toBeNull();
    expect(withPrefix.querySelector('label[for="auction-rarity"]')).not.toBeNull();
    expect(withPrefix.querySelector('#auction-category')?.tagName).toBe('SELECT');
    expect(withPrefix.querySelector('#auction-rarity')?.tagName).toBe('SELECT');

    const withoutPrefix = await render(renderBar().element);
    expect(withoutPrefix.querySelector('label[for="category"]')).not.toBeNull();
    expect(withoutPrefix.querySelector('label[for="rarity"]')).not.toBeNull();
  });

  it('transmet les valeurs choisies aux handlers catégorie et rareté', async () => {
    const { element, calls } = renderBar();
    const container = await render(element);
    const category = container.querySelector<HTMLSelectElement>('#category');
    const rarity = container.querySelector<HTMLSelectElement>('#rarity');
    expect(category).not.toBeNull();
    expect(rarity).not.toBeNull();
    if (!category || !rarity) return;

    const firstCategory = CATEGORY[0];
    const firstRarity = RARITY[0];
    expect(firstCategory).toBeDefined();
    expect(firstRarity).toBeDefined();
    if (!firstCategory || !firstRarity) return;

    category.value = firstCategory;
    await harness.act(() => {
      category.dispatchEvent(new Event('change', { bubbles: true }));
    });
    rarity.value = firstRarity;
    await harness.act(() => {
      rarity.dispatchEvent(new Event('change', { bubbles: true }));
    });
    category.value = '';
    await harness.act(() => {
      category.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(calls.category).toEqual([firstCategory, '']);
    expect(calls.rarity).toEqual([firstRarity]);
  });

  it('affiche le compteur, la plage optionnelle et pilote Précédent/Suivant', async () => {
    const { element, calls } = renderBar({
      countLabel: '2 enchères affichées',
      pageLabel: undefined,
      canPrevious: false,
      canNext: false,
    });
    const container = await render(element);
    expect(container.textContent).toContain('2 enchères affichées');
    expect(container.textContent).not.toContain('1–20');

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.map((button) => button.textContent)).toEqual([MARKET.previous, MARKET.next]);
    expect(buttons.map((button) => button.disabled)).toEqual([true, true]);
    await harness.act(() => {
      buttons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      buttons[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(calls.previous).toBe(0);
    expect(calls.next).toBe(0);

    const enabled = await render(
      renderBar({ canPrevious: true, canNext: true, pageLabel: '21–40 / 60' }).element,
    );
    expect(enabled.textContent).toContain('21–40 / 60');
    const enabledButtons = Array.from(enabled.querySelectorAll<HTMLButtonElement>('button'));
    expect(enabledButtons.map((button) => button.disabled)).toEqual([false, false]);
  });

  it('étend Précédent/Suivant et le contenu de page dans les boutons actifs', async () => {
    const { element, calls } = renderBar({ canPrevious: true, canNext: true });
    const container = await render(element);
    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    expect(container.textContent).toContain('1–20 / 3');
    await harness.act(() => {
      buttons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      buttons[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(calls.previous).toBe(1);
    expect(calls.next).toBe(1);
  });

  it('FilterSelect reste accessible avec label associé et option « Toutes »', async () => {
    const container = await render(
      harness.createElement(FilterSelect, {
        id: 'demo-category',
        label: 'Catégorie',
        value: '',
        onChange: () => undefined,
        options: [{ value: 'REGION', label: 'Région' }],
      }),
    );
    const label = container.querySelector<HTMLLabelElement>('label[for="demo-category"]');
    expect(label?.textContent).toBe('Catégorie');
    const select = container.querySelector<HTMLSelectElement>('#demo-category');
    expect(Array.from(select?.options ?? []).map((option) => option.textContent)).toEqual([
      MARKET.allValues,
      'Région',
    ]);
  });

  it('les panneaux du Comptoir réutilisent le composant partagé sans dupliquer FilterSelect', () => {
    const routeSource = readFileSync(
      path.resolve(import.meta.dir, '../../../apps/web/src/routes/market.index.tsx'),
      'utf8',
    );
    const sharedSource = readFileSync(
      path.resolve(
        import.meta.dir,
        '../../../apps/web/src/components/market/market-filters-bar.tsx',
      ),
      'utf8',
    );

    expect(routeSource.match(/<MarketFiltersBar/g)?.length).toBe(2);
    expect(routeSource).not.toContain('function FilterSelect');
    expect(routeSource).not.toContain('selectClass');
    expect(routeSource).not.toContain('tabAuctions} ·');
    expect(routeSource).not.toContain('Enchères ·');
    expect(sharedSource).toContain('MARKET.categoryLabel');
    expect(sharedSource).toContain('MARKET.rarityLabel');
    expect(sharedSource).not.toContain('Enchères ·');
  });
});
