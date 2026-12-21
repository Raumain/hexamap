import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { GUICHIET } from '../../../apps/web/src/content/guichet';
import { configureDomAppMocks, installDomAppMocks } from './helpers/dom-app-mocks';

// Phase 2 — le Guichet affiche un lien vers l'issue GitHub uniquement pour le
// kind `FEEDBACK_ISSUE` et une URL `https://github.com/...` ; sinon la ligne
// garde une description de repli sans lien.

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

interface Row {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

const VALID_ISSUE_URL = 'https://github.com/Raumain/hexamap/issues/42';

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

function feedbackRow(id: string, payload: Record<string, unknown>): Row {
  return {
    id,
    kind: 'FEEDBACK_ISSUE',
    payload,
    readAt: null,
    createdAt: new Date().toISOString(),
  };
}

function configureGuichet(items: Row[]): void {
  configureDomAppMocks({
    search: {},
    link: 'anchor',
    session: { status: 'authenticated', user: { id: 'joueur-1' }, isGuest: false },
    query: { isPending: false, isError: false, data: undefined },
    infiniteQuery: {
      data: { pages: [{ items, unread: items.length }] },
      isPending: false,
      isError: false,
      isFetching: false,
      hasNextPage: false,
      fetchNextPage: async () => undefined,
      refetch: async () => undefined,
    },
    mutation: { isPending: false, mutate: () => undefined, error: null },
  });
}

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');

  await installDomAppMocks();
  configureGuichet([
    feedbackRow('feedback-valide', { url: VALID_ISSUE_URL, type: 'bug' }),
    {
      id: 'ami-1',
      kind: 'FRIEND_REQUEST',
      payload: { pseudo: 'Joueur', playerId: 'joueur-1' },
      readAt: null,
      createdAt: new Date().toISOString(),
    },
  ]);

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

function rows(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-unread]'));
}

describe('Phase 2 — lien vers l’issue dans le Guichet', () => {
  it('affiche la liste avec un signalement et les autres kinds', async () => {
    configureGuichet([
      feedbackRow('feedback-valide', { url: VALID_ISSUE_URL, type: 'bug' }),
      {
        id: 'ami-1',
        kind: 'FRIEND_REQUEST',
        payload: { pseudo: 'Joueur', playerId: 'joueur-1' },
        readAt: null,
        createdAt: new Date().toISOString(),
      },
    ]);
    const container = await renderPage(harness.GuichetPage);

    expect(rows(container)).toHaveLength(2);
    expect(container.textContent).toContain(GUICHIET.descriptions.FEEDBACK_ISSUE(true));
  });

  it('rend la description française et un lien sûr pour une URL GitHub', async () => {
    configureGuichet([feedbackRow('feedback-valide', { url: VALID_ISSUE_URL, type: 'bug' })]);
    const container = await renderPage(harness.GuichetPage);

    const [row] = rows(container);
    expect(row).toBeDefined();
    if (!row) return;
    expect(row.getAttribute('data-unread')).toBe('true');
    expect(row.textContent).toContain(GUICHIET.descriptions.FEEDBACK_ISSUE(true));

    const link = Array.from(row.querySelectorAll<HTMLAnchorElement>('a')).find(
      (anchor) => anchor.textContent === GUICHIET.actions.viewIssue,
    );
    expect(link).toBeDefined();
    if (!link) return;
    expect(link.getAttribute('href')).toBe(VALID_ISSUE_URL);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('affiche le repli sans lien quand l’URL manque ou n’est pas GitHub', async () => {
    configureGuichet([
      feedbackRow('sans-url', { type: 'bug' }),
      feedbackRow('hors-github', { url: 'https://example.com/issues/1', type: 'suggestion' }),
      feedbackRow('http-github', { url: 'http://github.com/Raumain/hexamap/issues/1' }),
      feedbackRow('ressemble-github', {
        url: 'https://github.com.exemple.test/Raumain/hexamap/issues/1',
      }),
    ]);
    const container = await renderPage(harness.GuichetPage);

    const list = rows(container);
    expect(list).toHaveLength(4);
    for (const row of list) {
      expect(row.textContent).toContain(GUICHIET.descriptions.FEEDBACK_ISSUE(false));
      expect(row.querySelectorAll('a')).toHaveLength(0);
      expect(row.textContent).not.toContain(GUICHIET.actions.viewIssue);
    }
    expect(container.textContent).not.toContain(GUICHIET.descriptions.FEEDBACK_ISSUE(true));
  });

  it('filtre la famille SYSTEM sous le libellé de GUICHIET', async () => {
    const items = [
      feedbackRow('feedback-valide', { url: VALID_ISSUE_URL, type: 'bug' }),
      {
        id: 'ami-1',
        kind: 'FRIEND_REQUEST',
        payload: { pseudo: 'Joueur', playerId: 'joueur-1' },
        readAt: null,
        createdAt: new Date().toISOString(),
      },
    ];
    configureGuichet(items);
    const container = await renderPage(harness.GuichetPage);

    const chips = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    const systemChip = chips.find((chip) => chip.textContent === GUICHIET.families.SYSTEM);
    expect(systemChip).toBeDefined();
    if (!systemChip) return;
    expect(systemChip.getAttribute('aria-pressed')).toBe('false');

    await harness.act(() => {
      systemChip.click();
    });

    expect(systemChip.getAttribute('aria-pressed')).toBe('true');
    expect(container.textContent).toContain(GUICHIET.descriptions.FEEDBACK_ISSUE(true));
    expect(rows(container)).toHaveLength(2);
  });
});
