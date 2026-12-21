import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Root } from 'react-dom/client';
import type { TicketCell } from '../../../apps/web/src/lib/tickets';

// C32 — L'édition d'une région ou d'un département n'est plus une simple
// infobulle `title` : elle entre dans le nom accessible de la case et dans le
// détail ouvert au tap/clavier/lecteur d'écran.

GlobalRegistrator.register({ url: 'http://localhost/' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface EditionHarness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  RevealedCell: typeof import('../../../apps/web/src/components/revealed-cell').RevealedCell;
  RevealedCellModal: typeof import('../../../apps/web/src/components/revealed-cell-modal').RevealedCellModal;
}

let harness: EditionHarness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];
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

function regionCell(): TicketCell {
  const cell = {
    index: 0,
    revealed: true,
    distance: 2,
    kind: 'CARD',
    nom: 'Bretagne',
    card: {
      category: 'REGION',
      refCode: '53',
      rarity: 'MYTHIQUE',
      score: 900,
      nom: 'Bretagne',
      blasonUrl: null,
      blasonCredit: null,
    },
  };
  return cell as unknown as TicketCell;
}

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  mock.module('../../../apps/web/src/components/card-share-button', () => ({
    CardShareButton: () => null,
  }));
  const revealedCell = await import('../../../apps/web/src/components/revealed-cell');
  const modal = await import('../../../apps/web/src/components/revealed-cell-modal');
  originalMatchMedia = window.matchMedia.bind(window);
  window.matchMedia = ((query: string) => fakeMatchMedia(query)) as typeof window.matchMedia;
  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    RevealedCell: revealedCell.RevealedCell,
    RevealedCellModal: modal.RevealedCellModal,
  };
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
});

afterAll(() => {
  if (originalMatchMedia) window.matchMedia = originalMatchMedia;
  GlobalRegistrator.unregister();
});

function render(element: ReturnType<EditionHarness['createElement']>) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  return { container, root, element };
}

describe('C32 — l’édition est accessible dans la case et son détail', () => {
  it('nomme la case avec l’édition complète pour le lecteur d’écran', async () => {
    const view = render(
      harness.createElement(harness.RevealedCell, {
        cell: regionCell(),
        onOpen: () => undefined,
      }),
    );
    await harness.act(() => {
      view.root.render(view.element);
    });
    const button = view.container.querySelector('button[aria-haspopup="dialog"]');
    expect(button).not.toBeNull();
    expect(button?.textContent ?? '').toContain('Agrandir la case 1');
    expect(button?.textContent ?? '').toContain('Édition mythique');
  });

  it('affiche l’édition dans le détail modal, sans dépendre du survol', async () => {
    const view = render(
      harness.createElement(harness.RevealedCellModal, {
        cell: regionCell(),
        onClose: () => undefined,
      }),
    );
    await harness.act(() => {
      view.root.render(view.element);
    });
    expect(document.body.textContent ?? '').toContain('Édition mythique');
  });
});
