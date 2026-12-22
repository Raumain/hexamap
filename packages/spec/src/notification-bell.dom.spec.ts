import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { GUICHIET } from '../../../apps/web/src/content/guichet';
import { configureDomAppMocks, installDomAppMocks } from './helpers/dom-app-mocks';

// Issue #227 — la cloche du Guichet expose un état d'erreur discret quand le
// compteur des non-lues échoue, sans afficher de faux zéro, et conserve son
// comportement nominal quand la requête aboutit.

GlobalRegistrator.register({ url: 'http://localhost/' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface BellQuery {
  isPending: boolean;
  isError: boolean;
  data: { unread: number } | undefined;
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  NotificationBell: (props: { className?: string }) => ReactNode;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

function configureBell(query: BellQuery): void {
  configureDomAppMocks({
    link: 'anchor',
    session: { status: 'authenticated', user: { id: 'joueur-1' }, isGuest: false },
    query: { ...query },
    mutation: { isPending: false, mutate: () => undefined, error: null },
  });
}

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');

  await installDomAppMocks();
  configureBell({ isPending: false, isError: false, data: { unread: 0 } });

  const bellPath = '../../../apps/web/src/components/layout/notification-bell';
  const bellModule: { NotificationBell: Harness['NotificationBell'] } = await import(bellPath);

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    NotificationBell: bellModule.NotificationBell,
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

async function renderBell(): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(harness.createElement(harness.NotificationBell, {}));
  });
  return container;
}

describe('Issue #227 — état d’erreur de la cloche de notifications', () => {
  it('expose un état indisponible discret quand le compteur échoue', async () => {
    configureBell({ isPending: false, isError: true, data: undefined });
    const container = await renderBell();

    const link = container.querySelector<HTMLAnchorElement>('a');
    expect(link).not.toBeNull();
    if (!link) return;
    expect(link.getAttribute('href')).toBe('/guichet');
    expect(link.getAttribute('aria-label')).toBe(GUICHIET.bell.labelUnavailable);

    const live = link.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe(GUICHIET.bell.announceUnavailable);

    const dot = link.querySelector('[data-notification-state="unavailable"]');
    expect(dot).not.toBeNull();
    expect(dot?.getAttribute('aria-hidden')).toBe('true');

    expect(container.textContent).not.toContain(GUICHIET.bell.announce(0));
    expect(container.textContent).not.toContain('0');
  });

  it('conserve la pastille et le libellé nominal pour un compteur positif', async () => {
    configureBell({ isPending: false, isError: false, data: { unread: 3 } });
    const container = await renderBell();

    const link = container.querySelector<HTMLAnchorElement>('a');
    expect(link).not.toBeNull();
    if (!link) return;
    expect(link.getAttribute('href')).toBe('/guichet');
    expect(link.getAttribute('aria-label')).toBe(GUICHIET.bell.labelUnread(3));

    const live = link.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe(GUICHIET.bell.announce(3));

    const badge = Array.from(link.querySelectorAll<HTMLElement>('span')).find(
      (span) => span.textContent === '3',
    );
    expect(badge).toBeDefined();
    expect(link.querySelector('[data-notification-state="unavailable"]')).toBeNull();
  });

  it('conserve le libellé et l’annonce nominaux pour un compteur à zéro', async () => {
    configureBell({ isPending: false, isError: false, data: { unread: 0 } });
    const container = await renderBell();

    const link = container.querySelector<HTMLAnchorElement>('a');
    expect(link).not.toBeNull();
    if (!link) return;
    expect(link.getAttribute('aria-label')).toBe(GUICHIET.bell.label);

    const live = link.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe(GUICHIET.bell.announce(0));
    expect(container.textContent).toContain('Aucune notification non lue.');
    expect(link.querySelector('[data-notification-state="unavailable"]')).toBeNull();
  });
});
