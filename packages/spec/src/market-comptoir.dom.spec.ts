import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { AUCTIONS } from '../../../apps/web/src/content/market';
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
