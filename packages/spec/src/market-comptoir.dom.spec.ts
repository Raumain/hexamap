import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { AUCTIONS } from '../../../apps/web/src/content/market';

// E41 — le Comptoir rend l'onglet personnel (`tab=mine`), ses quatre panneaux
// et la redirection de l'ancienne route `/market/mine`.

GlobalRegistrator.register({ url: 'http://localhost/market' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

type MarketTab = 'listings' | 'auctions' | 'mine';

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
let currentSearch: { tab?: MarketTab } = {};
let navigateCalls: unknown[] = [];
let capturedNavigate: unknown = null;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');

  mock.module('@tanstack/react-router', () => ({
    createFileRoute:
      () => (options: { validateSearch?: (search: Record<string, unknown>) => unknown }) => ({
        options,
        useSearch: () => currentSearch,
        useNavigate: () => async (next: unknown) => {
          navigateCalls.push(next);
        },
      }),
    Link: () => null,
    Navigate: (props: unknown) => {
      capturedNavigate = props;
      return null;
    },
    notFound: () => ({ isNotFound: true }),
    isNotFound: (value: unknown) =>
      typeof value === 'object' &&
      value !== null &&
      (value as { isNotFound?: unknown }).isNotFound === true,
    useRouter: () => ({ navigate: async () => undefined }),
    useNavigate: () => async () => undefined,
    useSearch: () => ({}),
  }));

  // Les quatre panneaux personnels sont remplacés par des marqueurs : leur
  // contenu propre dépend de requêtes serveur, hors de ce banc de rendu.
  mock.module('../../../apps/web/src/components/market/sell-form', () => ({
    SellForm: () => react.createElement('div', { 'data-testid': 'sell-form' }),
    MyListings: () => react.createElement('div', { 'data-testid': 'my-listings' }),
  }));
  mock.module('../../../apps/web/src/components/market/auction-form', () => ({
    CreateAuctionForm: () => react.createElement('div', { 'data-testid': 'create-auction-form' }),
    AuctionCreationForm: () => null,
  }));
  mock.module('../../../apps/web/src/components/market/my-auctions', () => ({
    MyAuctions: () => react.createElement('div', { 'data-testid': 'my-auctions' }),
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
  currentSearch = {};
  navigateCalls = [];
  capturedNavigate = null;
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

function renderMarketBody(): Promise<HTMLElement> {
  return renderPage(() => harness.createElement(harness.MarketBody, { userId: 'joueur-1' }));
}

describe('E41 — onglet personnel du Comptoir', () => {
  it('sélectionne « Mes ventes et enchères » quand tab=mine et affiche les quatre panneaux', async () => {
    currentSearch = { tab: 'mine' };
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
    for (const testId of ['sell-form', 'my-listings', 'create-auction-form', 'my-auctions']) {
      expect(panel?.querySelector(`[data-testid="${testId}"]`), testId).not.toBeNull();
    }
    expect(container.querySelector('#market-panel-listings')).toBeNull();
    expect(container.querySelector('#market-panel-auctions')).toBeNull();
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
    currentSearch = { tab: 'mine' };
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

    expect(navigateCalls).toEqual([
      { to: '/market', search: {}, replace: true },
      { to: '/market', search: { tab: 'auctions' }, replace: true },
    ]);
  });

  it('redirige /market/mine vers l’onglet personnel du Comptoir avec replace', async () => {
    await renderPage(harness.MarketMineRedirect);

    expect(capturedNavigate).toEqual({ to: '/market', search: { tab: 'mine' }, replace: true });
  });
});
