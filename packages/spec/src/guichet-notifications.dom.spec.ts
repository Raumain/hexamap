import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { NOTIFICATION_KINDS } from '@hexamap/shared';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';

// E43 — le Guichet ne rend aucun lien vers `/cercles` pour les avis réellement
// exposés, y compris pour chaque `kind` de notification déclaré.

GlobalRegistrator.register({ url: 'http://localhost/guichet' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface GuichetRouteModule {
  readonly Route: {
    readonly options: { readonly component: () => ReactNode };
  };
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  GuichetPage: () => ReactNode;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

function resolveLinkHref(to: unknown, params: unknown): string {
  let href = typeof to === 'string' ? to : '';
  if (typeof params !== 'object' || params === null) return href;
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string') href = href.replace(`$${key}`, value);
  }
  return href;
}

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');

  const now = new Date().toISOString();
  const items = NOTIFICATION_KINDS.map((kind, index) => ({
    id: `avis-${index}`,
    kind,
    payload: {
      pseudo: 'Joueur',
      playerId: 'joueur-1',
      cardName: 'Carte test',
      price: 10,
    },
    readAt: null,
    createdAt: now,
  }));

  mock.module('@tanstack/react-router', () => ({
    createFileRoute: () => (options: unknown) => ({
      options,
      useSearch: () => ({}),
      useNavigate: () => async () => undefined,
    }),
    Link: (props: Record<string, unknown>) => {
      const ariaLabel = typeof props['aria-label'] === 'string' ? props['aria-label'] : undefined;
      return react.createElement('a', {
        href: resolveLinkHref(props.to, props.params),
        'aria-label': ariaLabel,
      });
    },
    Navigate: () => null,
    notFound: () => ({ isNotFound: true }),
    isNotFound: (value: unknown) =>
      typeof value === 'object' &&
      value !== null &&
      (value as { isNotFound?: unknown }).isNotFound === true,
    useRouter: () => ({ navigate: async () => undefined }),
    useNavigate: () => async () => undefined,
    useSearch: () => ({}),
  }));

  mock.module('@tanstack/react-query', () => ({
    queryOptions: (options: unknown) => options,
    infiniteQueryOptions: (options: unknown) => options,
    keepPreviousData: (previous: unknown) => previous,
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useMutation: () => ({ isPending: false, mutate: () => undefined, error: null }),
    useInfiniteQuery: () => ({
      data: { pages: [{ items, unread: items.length }] },
      isPending: false,
      isError: false,
      isFetching: false,
      hasNextPage: false,
      fetchNextPage: async () => undefined,
      refetch: async () => undefined,
    }),
    useQuery: () => ({ isPending: false, isError: false, data: undefined }),
  }));

  mock.module('../../../apps/web/src/lib/session', () => ({
    useSessionState: () => ({ status: 'authenticated', user: { id: 'joueur-1' }, isGuest: false }),
  }));

  const routePath = '../../../apps/web/src/routes/guichet';
  const route: GuichetRouteModule = await import(routePath);

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    GuichetPage: route.Route.options.component,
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

describe('E43 — liens du Guichet', () => {
  it('ne rend aucun lien vers /cercles pour tous les avis exposés', async () => {
    const container = await renderPage(harness.GuichetPage);

    expect(container.querySelectorAll('[data-unread]')).toHaveLength(NOTIFICATION_KINDS.length);
    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>('a'));
    expect(links.length).toBeGreaterThan(0);
    const hrefs = links.map((link) => link.getAttribute('href') ?? '');
    expect(hrefs.some((href) => href.includes('/cercles'))).toBe(false);
    expect(hrefs).toContain('/market');
    expect(hrefs).toContain('/players/joueur-1');
  });
});
