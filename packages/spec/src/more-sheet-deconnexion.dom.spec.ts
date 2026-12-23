import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { MORE_SHEET } from '../../../apps/web/src/components/layout/nav-items';
import { configureDomAppMocks, domAppMock, installDomAppMocks } from './helpers/dom-app-mocks';

// La feuille « Autres salles » est le seul accès mobile à la déconnexion :
// elle ne l'affiche que pour un utilisateur de cabinet authentifié, et l'action
// ferme la feuille, vide la session puis renvoie vers Le Seuil.

GlobalRegistrator.register({ url: 'http://localhost/compte' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

type MoreSheetComponent = (props: {
  pathname: string;
  onClose: () => void;
  signedIn: boolean;
}) => ReactNode;

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  MoreSheet: MoreSheetComponent;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  await installDomAppMocks();
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const moreSheet = await import('../../../apps/web/src/components/layout/more-sheet');
  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    MoreSheet: moreSheet.MoreSheet,
  };
});

afterEach(async () => {
  configureDomAppMocks();
  domAppMock.reset();
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
  for (const node of Array.from(document.body.children)) {
    if (!containers.includes(node as HTMLElement)) node.remove();
  }
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

async function renderSheet(
  signedIn: boolean,
  onClose: () => void,
): Promise<HTMLButtonElement | undefined> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(
      harness.createElement(harness.MoreSheet, {
        pathname: '/compte',
        onClose,
        signedIn,
      }),
    );
  });
  return Array.from(document.body.querySelectorAll('button')).find(
    (button) => button.textContent === MORE_SHEET.signOut,
  );
}

describe('feuille « Autres salles » — déconnexion mobile', () => {
  it('affiche la déconnexion pour un utilisateur authentifié', async () => {
    const button = await renderSheet(true, () => undefined);
    expect(button).toBeDefined();
    expect(button?.type).toBe('button');
  });

  it('masque la déconnexion sans session authentifiée', async () => {
    const button = await renderSheet(false, () => undefined);
    expect(button).toBeUndefined();
  });

  it('ferme la feuille et renvoie vers /login au clic', async () => {
    let closed = 0;
    const button = await renderSheet(true, () => {
      closed += 1;
    });
    expect(button).toBeDefined();
    await harness.act(async () => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(closed).toBe(1);
    expect(domAppMock.navigateCalls).toContainEqual({ to: '/login' });
  });
});
