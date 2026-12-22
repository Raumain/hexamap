import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { CATEGORY, RARITY } from '@hexamap/shared';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { AUCTIONS, MARKET } from '../../../apps/web/src/content/market';
import { configureDomAppMocks, domAppMock, installDomAppMocks } from './helpers/dom-app-mocks';

// E41 — le Comptoir rend l'onglet personnel (`tab=mine`) comme une liste de
// ventes et d'enchères personnelles (sans formulaires de création), ainsi que
// la redirection de l'ancienne route `/market/mine`.

GlobalRegistrator.register({ url: 'http://localhost/market' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface MarketRouteModule {
  readonly Route: {
    readonly options: {
      readonly validateSearch?: (search: Record<string, unknown>) => unknown;
    };
  };
  readonly MarketBody: (props: { userId: string }) => ReactNode;
}

interface RedirectRouteModule {
  readonly Route: {
    readonly options: { readonly component: () => ReactNode };
  };
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  MarketBody: (props: { userId: string }) => ReactNode;
  MarketMineRedirect: () => ReactNode;
  validateSearch: ((search: Record<string, unknown>) => unknown) | undefined;
}

let harness: Harness;
let stubPanels = false;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');

  await installDomAppMocks({ search: {}, link: 'none' });

  // Les panneaux personnels sont remplacés par des marqueurs pendant le rendu de
  // ce banc : leur contenu propre dépend de requêtes serveur. Les enveloppes
  // délèguent aux composants réels hors rendu pour ne pas fuiter dans les autres
  // specs DOM (Bun conserve `mock.module` entre fichiers).
  const sellForm = { ...(await import('../../../apps/web/src/components/market/sell-form')) };
  const myAuctions = { ...(await import('../../../apps/web/src/components/market/my-auctions')) };
  const actualMyListings = sellForm.MyListings;
  const actualMyAuctions = myAuctions.MyAuctions;

  mock.module('../../../apps/web/src/components/market/sell-form', () => ({
    ...sellForm,
    MyListings: () =>
      stubPanels
        ? react.createElement('div', { 'data-testid': 'my-listings' })
        : actualMyListings(),
  }));
  mock.module('../../../apps/web/src/components/market/my-auctions', () => ({
    ...myAuctions,
    MyAuctions: () =>
      stubPanels
        ? react.createElement('div', { 'data-testid': 'my-auctions' })
        : actualMyAuctions(),
  }));

  const marketRoutePath = '../../../apps/web/src/routes/market.index';
  const marketRoute: MarketRouteModule = await import(marketRoutePath);
  const mineRoutePath = '../../../apps/web/src/routes/market.mine';
  const mineRoute: RedirectRouteModule = await import(mineRoutePath);

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    MarketBody: marketRoute.MarketBody,
    MarketMineRedirect: mineRoute.Route.options.component,
    validateSearch: marketRoute.Route.options.validateSearch,
  };
});

afterEach(async () => {
  stubPanels = false;
  configureDomAppMocks({ search: {} });
  domAppMock.reset();
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

async function renderPage(component: () => ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(harness.createElement(component, null));
  });
  return container;
}

async function renderMarketBody(): Promise<HTMLElement> {
  stubPanels = true;
  try {
    return await renderPage(() =>
      harness.createElement(harness.MarketBody, { userId: 'joueur-1' }),
    );
  } finally {
    stubPanels = false;
  }
}

interface RecordedMarketFilters {
  category: string | undefined;
  rarity: string | undefined;
  limit: number;
  offset: number;
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function readMarketFilters(value: unknown): RecordedMarketFilters | null {
  if (typeof value !== 'object' || value === null) return null;
  if (!('limit' in value) || !('offset' in value)) return null;
  if (typeof value.limit !== 'number' || typeof value.offset !== 'number') return null;
  const category = 'category' in value ? value.category : undefined;
  const rarity = 'rarity' in value ? value.rarity : undefined;
  if (category !== undefined && typeof category !== 'string') return null;
  if (rarity !== undefined && typeof rarity !== 'string') return null;
  return {
    category: typeof category === 'string' ? category : undefined,
    rarity: typeof rarity === 'string' ? rarity : undefined,
    limit: value.limit,
    offset: value.offset,
  };
}

function configureEmptyListings(total = 0): RecordedMarketFilters[] {
  const marketFilters: RecordedMarketFilters[] = [];
  configureDomAppMocks({
    search: { tab: 'listings' },
    query: (...args: unknown[]) => {
      const options = args[0];
      const queryKey =
        typeof options === 'object' && options !== null && 'queryKey' in options
          ? options.queryKey
          : undefined;
      const isMarket = isUnknownArray(queryKey) && queryKey[0] === 'market';
      if (isMarket) {
        const filters = readMarketFilters(queryKey[2]);
        if (filters) marketFilters.push(filters);
      }
      return {
        isPending: false,
        isError: false,
        data: isMarket ? { items: [], total } : { items: [] },
      };
    },
    mutation: {
      isPending: false,
      variables: undefined,
      error: null,
      reset: () => undefined,
      mutate: () => undefined,
    },
  });
  return marketFilters;
}

function buttonByText(container: HTMLElement, label: string): HTMLButtonElement | null {
  return (
    Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent === label,
    ) ?? null
  );
}

describe('E41 — onglet personnel du Comptoir', () => {
  it('sélectionne « Mes ventes et enchères » quand tab=mine et n’affiche que les listes', async () => {
    configureDomAppMocks({ search: { tab: 'mine' } });
    const container = await renderMarketBody();

    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist?.getAttribute('aria-label')).toBe(AUCTIONS.tabsLabel);

    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      AUCTIONS.tabListings,
      AUCTIONS.tabAuctions,
      AUCTIONS.tabMine,
    ]);
    expect(tabs.map((tab) => [tab.id, tab.getAttribute('aria-selected'), tab.tabIndex])).toEqual([
      ['market-tab-listings', 'false', -1],
      ['market-tab-auctions', 'false', -1],
      ['market-tab-mine', 'true', 0],
    ]);

    const panel = container.querySelector('#market-panel-mine');
    expect(panel?.getAttribute('role')).toBe('tabpanel');
    expect(panel?.getAttribute('aria-labelledby')).toBe('market-tab-mine');
    for (const testId of ['my-listings', 'my-auctions']) {
      expect(panel?.querySelector(`[data-testid="${testId}"]`), testId).not.toBeNull();
    }
    expect(panel?.querySelector('[data-testid="sell-form"]')).toBeNull();
    expect(panel?.querySelector('[data-testid="create-auction-form"]')).toBeNull();
    expect(container.querySelector('#market-panel-listings')).toBeNull();
    expect(container.querySelector('#market-panel-auctions')).toBeNull();
  });

  it('garde les trois onglets sur une seule ligne sans retour à la ligne', async () => {
    configureDomAppMocks({ search: { tab: 'mine' } });
    const container = await renderMarketBody();

    const tablist = container.querySelector('[role="tablist"]');
    expect(tablist).not.toBeNull();
    const tablistClass = tablist?.className ?? '';
    expect(tablistClass).toContain('grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]');
    expect(tablistClass).not.toContain('flex-wrap');

    const tabs = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs).toHaveLength(3);
    for (const tab of tabs) {
      expect(tab.className).toContain('whitespace-nowrap');
      expect(tab.className).not.toContain('flex-wrap');
    }
  });

  it('pilote les onglets au clavier (flèches, Home, End)', async () => {
    configureDomAppMocks({ search: { tab: 'mine' } });
    const container = await renderMarketBody();
    const listingsTab = container.querySelector<HTMLButtonElement>('#market-tab-listings');
    expect(listingsTab).not.toBeNull();
    if (!listingsTab) return;

    const press = async (key: string) => {
      await harness.act(() => {
        listingsTab.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
      });
    };

    await press('ArrowRight');
    await press('ArrowLeft');
    await press('End');
    await press('Home');
    await press('Enter');

    expect(domAppMock.navigateCalls).toEqual([
      { to: '/market', search: {}, replace: true },
      { to: '/market', search: { tab: 'auctions' }, replace: true },
      { to: '/market', search: { tab: 'mine' }, replace: true },
      { to: '/market', search: {}, replace: true },
    ]);
  });

  it('valide la recherche en n’acceptant que les trois onglets connus', () => {
    const { validateSearch } = harness;
    expect(validateSearch).toBeDefined();
    if (!validateSearch) return;

    expect(validateSearch({ tab: 'mine' })).toEqual({ tab: 'mine' });
    expect(validateSearch({ tab: 'auctions' })).toEqual({ tab: 'auctions' });
    expect(validateSearch({ tab: 'listings' })).toEqual({ tab: 'listings' });
    expect(validateSearch({ tab: 'inconnu' })).toEqual({});
    expect(validateSearch({})).toEqual({});
  });

  it('navigue vers les autres onglets avec la recherche et remplace l’entrée', async () => {
    configureDomAppMocks({ search: { tab: 'mine' } });
    const container = await renderMarketBody();
    const listingsTab = container.querySelector<HTMLButtonElement>('#market-tab-listings');
    const auctionsTab = container.querySelector<HTMLButtonElement>('#market-tab-auctions');
    expect(listingsTab).not.toBeNull();
    expect(auctionsTab).not.toBeNull();
    if (!listingsTab || !auctionsTab) return;

    await harness.act(() => {
      listingsTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await harness.act(() => {
      auctionsTab.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(domAppMock.navigateCalls).toEqual([
      { to: '/market', search: {}, replace: true },
      { to: '/market', search: { tab: 'auctions' }, replace: true },
    ]);
  });

  it('redirige /market/mine vers l’onglet personnel du Comptoir avec replace', async () => {
    await renderPage(harness.MarketMineRedirect);

    expect(domAppMock.capturedNavigate).toEqual({
      to: '/market',
      search: { tab: 'mine' },
      replace: true,
    });
  });
});

describe('régression #201 — filtres du Comptoir en état vide', () => {
  it('garde la barre de filtres dans l’état vide sans filtre actif', async () => {
    configureEmptyListings();
    const container = await renderMarketBody();

    expect(container.querySelector('[data-testid="market-filters-bar"]')).not.toBeNull();
    expect(container.querySelector('#category')?.tagName).toBe('SELECT');
    expect(container.querySelector('#rarity')?.tagName).toBe('SELECT');
    expect(container.textContent).toContain(MARKET.emptyTitle);
    expect(buttonByText(container, MARKET.resetFilters)).toBeNull();
  });

  it('affiche le message filtré et le bouton de réinitialisation après choix d’une catégorie', async () => {
    configureEmptyListings();
    const container = await renderMarketBody();
    const firstCategory = CATEGORY[0];
    expect(firstCategory).toBeDefined();
    if (!firstCategory) return;

    const select = container.querySelector<HTMLSelectElement>('#category');
    expect(select).not.toBeNull();
    if (!select) return;

    select.value = firstCategory;
    await harness.act(() => {
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(container.querySelector('[data-testid="market-filters-bar"]')).not.toBeNull();
    expect(container.querySelector<HTMLSelectElement>('#category')?.value).toBe(firstCategory);
    expect(container.textContent).toContain(MARKET.emptyFilteredTitle);
    expect(buttonByText(container, MARKET.resetFilters)).not.toBeNull();
  });

  it('affiche le message filtré et le bouton de réinitialisation pour une rareté seule', async () => {
    configureEmptyListings();
    const container = await renderMarketBody();
    const firstRarity = RARITY[0];
    expect(firstRarity).toBeDefined();
    if (!firstRarity) return;

    const select = container.querySelector<HTMLSelectElement>('#rarity');
    expect(select).not.toBeNull();
    if (!select) return;

    select.value = firstRarity;
    await harness.act(() => {
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(container.querySelector('[data-testid="market-filters-bar"]')).not.toBeNull();
    expect(container.querySelector<HTMLSelectElement>('#rarity')?.value).toBe(firstRarity);
    expect(container.textContent).toContain(MARKET.emptyFilteredTitle);
    expect(buttonByText(container, MARKET.resetFilters)).not.toBeNull();
  });

  it('réinitialise catégorie, rareté et offset au clic sur Réinitialiser les filtres', async () => {
    const marketFilters = configureEmptyListings(40);
    const container = await renderMarketBody();
    const firstCategory = CATEGORY[0];
    const firstRarity = RARITY[0];
    expect(firstCategory).toBeDefined();
    expect(firstRarity).toBeDefined();
    if (!firstCategory || !firstRarity) return;

    const categorySelect = container.querySelector<HTMLSelectElement>('#category');
    expect(categorySelect).not.toBeNull();
    if (!categorySelect) return;

    categorySelect.value = firstCategory;
    await harness.act(() => {
      categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const raritySelect = container.querySelector<HTMLSelectElement>('#rarity');
    expect(raritySelect).not.toBeNull();
    if (!raritySelect) return;

    raritySelect.value = firstRarity;
    await harness.act(() => {
      raritySelect.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const nextButton = buttonByText(container, MARKET.next);
    expect(nextButton).not.toBeNull();
    if (!nextButton) return;
    await harness.act(() => {
      nextButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(marketFilters.at(-1)?.offset).toBe(20);

    const resetButton = buttonByText(container, MARKET.resetFilters);
    expect(resetButton).not.toBeNull();
    if (!resetButton) return;
    await harness.act(() => {
      resetButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.querySelector<HTMLSelectElement>('#category')?.value).toBe('');
    expect(container.querySelector<HTMLSelectElement>('#rarity')?.value).toBe('');
    expect(buttonByText(container, MARKET.resetFilters)).toBeNull();
    expect(container.textContent).toContain(MARKET.emptyTitle);
    expect(marketFilters.at(-1)).toEqual({
      category: undefined,
      rarity: undefined,
      limit: 20,
      offset: 0,
    });
  });
});
