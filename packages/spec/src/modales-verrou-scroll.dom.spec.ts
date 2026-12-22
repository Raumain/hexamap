import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';

// Issue #223 — les modales des nouveautés et du carnet de bienvenue verrouillent
// le défilement du corps au montage et le rendent au démontage, via le verrou
// compté partagé (deux modales empilées ne se rendent pas le défilement).

GlobalRegistrator.register({ url: 'http://localhost/' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

const webNodeModules = new URL('../../../apps/web/node_modules/', import.meta.url).href;

interface QueryClientLike {
  clear(): void;
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  Fragment: typeof import('react').Fragment;
  createRoot: typeof import('react-dom/client').createRoot;
  QueryClient: new (options: Record<string, unknown>) => QueryClientLike;
  QueryClientProvider: (props: { client: QueryClientLike; children?: ReactNode }) => ReactNode;
  ReleaseNotesDialog: typeof import('../../../apps/web/src/components/release-notes/release-notes-dialog').ReleaseNotesDialog;
  WelcomeGiftDialog: typeof import('../../../apps/web/src/components/welcome-gift-dialog').WelcomeGiftDialog;
  currentRelease: typeof import('../../../apps/web/src/content/releases').currentRelease;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];
const clients: QueryClientLike[] = [];
let originalMatchMedia: typeof window.matchMedia | null = null;

function fakeMatchMedia(query: string): MediaQueryList {
  return {
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const query = (await import(`${webNodeModules}@tanstack/react-query`)) as {
    QueryClient: Harness['QueryClient'];
    QueryClientProvider: Harness['QueryClientProvider'];
  };
  // Les composants importent `@tanstack/react-query` par son nom depuis
  // `apps/web` : on leur sert la même instance que le fournisseur de contexte.
  mock.module('@tanstack/react-query', () => query);
  const releaseNotes = await import(
    '../../../apps/web/src/components/release-notes/release-notes-dialog'
  );
  const welcomeGift = await import('../../../apps/web/src/components/welcome-gift-dialog');
  const releases = await import('../../../apps/web/src/content/releases');

  originalMatchMedia = window.matchMedia.bind(window);
  window.matchMedia = ((queryString: string) =>
    fakeMatchMedia(queryString)) as typeof window.matchMedia;

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    Fragment: react.Fragment,
    createRoot: reactDomClient.createRoot,
    QueryClient: query.QueryClient,
    QueryClientProvider: query.QueryClientProvider,
    ReleaseNotesDialog: releaseNotes.ReleaseNotesDialog,
    WelcomeGiftDialog: welcomeGift.WelcomeGiftDialog,
    currentRelease: releases.currentRelease,
  };
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
  for (const client of clients.splice(0)) client.clear();
  document.body.style.overflow = '';
});

afterAll(() => {
  if (originalMatchMedia) window.matchMedia = originalMatchMedia;
  GlobalRegistrator.unregister();
});

async function render(element: ReactNode): Promise<Root> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(element);
  });
  return root;
}

function createClient(): QueryClientLike {
  const client = new harness.QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  clients.push(client);
  return client;
}

function releaseNotesElement(onClose: () => void = () => undefined): ReactNode {
  return harness.createElement(harness.ReleaseNotesDialog, {
    release: harness.currentRelease(),
    onClose,
  });
}

function welcomeGiftElement(): ReactNode {
  return harness.createElement(harness.WelcomeGiftDialog, {
    ecus: 100,
    bonusCharges: 2,
    onClaimed: () => undefined,
    onClose: () => undefined,
    onDismiss: () => undefined,
  });
}

describe('Issue #223 — verrou de défilement des modales', () => {
  it('verrouille le corps pour la modale des nouveautés et le rend au démontage', async () => {
    const root = await render(releaseNotesElement());
    expect(document.body.style.overflow).toBe('hidden');

    await harness.act(() => root.unmount());
    expect(document.body.style.overflow).toBe('');
  });

  it('verrouille le corps pour le carnet de bienvenue et le rend au démontage', async () => {
    const client = createClient();
    const root = await render(
      harness.createElement(harness.QueryClientProvider, { client }, welcomeGiftElement()),
    );
    expect(document.body.style.overflow).toBe('hidden');

    await harness.act(() => root.unmount());
    expect(document.body.style.overflow).toBe('');
  });

  it('compte le verrou lorsque deux modales sont montées ensemble', async () => {
    const client = createClient();
    const releaseRoot = await render(releaseNotesElement());
    const welcomeRoot = await render(
      harness.createElement(harness.QueryClientProvider, { client }, welcomeGiftElement()),
    );
    expect(document.body.style.overflow).toBe('hidden');

    await harness.act(() => releaseRoot.unmount());
    expect(document.body.style.overflow).toBe('hidden');

    await harness.act(() => welcomeRoot.unmount());
    expect(document.body.style.overflow).toBe('');
  });
});
