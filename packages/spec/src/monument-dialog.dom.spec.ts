import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { PATRIMOINE } from '../../../apps/web/src/content/patrimoine';
import type { MonumentView } from '../../../apps/web/src/lib/patrimoine';
import { installDomAppMocks } from './helpers/dom-app-mocks';

// Issue #203 — le dialogue de fiche monument piège Tab/Shift+Tab, capte Échap
// via la pile de dialogues, mémorise le déclencheur et lui restitue le focus
// au démontage.

GlobalRegistrator.register({ url: 'http://localhost/patrimoine' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface RouteModule {
  readonly MonumentDialog: (props: { monument: MonumentView; onClose: () => void }) => ReactNode;
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  MonumentDialog: RouteModule['MonumentDialog'];
}

let harness: Harness;
let originalGetClientRects: typeof HTMLElement.prototype.getClientRects;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

function fakeRectList(): DOMRectList {
  const rect = new DOMRect(0, 0, 120, 24);
  const list = {
    length: 1,
    0: rect,
    item: (index: number) => (index === 0 ? rect : null),
    [Symbol.iterator]: function* () {
      yield rect;
    },
  };
  return list as unknown as DOMRectList;
}

function fakeMonument(overrides: Partial<MonumentView> = {}): MonumentView {
  return {
    code: 'PA750001',
    nom: 'Tour Eiffel',
    codeDepartement: '75',
    codeRegion: '11',
    departementNom: 'Paris',
    regionNom: 'Île-de-France',
    description: 'Monument de test.',
    edition: null,
    imageUrl: null,
    imageCredit: null,
    availableFrom: null,
    availableTo: null,
    owned: true,
    ...overrides,
  };
}

beforeAll(async () => {
  await installDomAppMocks();
  // happy-dom ne calcule pas de rectangles de mise en page : les éléments
  // focusables doivent en déclarer au moins un pour que le piège les compte.
  originalGetClientRects = HTMLElement.prototype.getClientRects;
  HTMLElement.prototype.getClientRects = function getClientRectsStub() {
    return fakeRectList();
  };

  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const routePath = '../../../apps/web/src/routes/patrimoine';
  const route = (await import(routePath)) as RouteModule;

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    MonumentDialog: route.MonumentDialog,
  };
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await harness.act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
  for (const child of Array.from(document.body.children)) child.remove();
  document.body.style.overflow = '';
});

afterAll(() => {
  HTMLElement.prototype.getClientRects = originalGetClientRects;
  GlobalRegistrator.unregister();
});

async function renderDialog(
  onClose: () => void,
  monument: MonumentView = fakeMonument(),
): Promise<Root> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  const element: ReactNode = harness.createElement(harness.MonumentDialog, { monument, onClose });
  await harness.act(() => {
    root.render(element);
  });
  return root;
}

function createTrigger(label = 'Ouvrir la fiche'): HTMLButtonElement {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.textContent = label;
  document.body.appendChild(trigger);
  trigger.focus();
  return trigger;
}

function dialogElement(): HTMLElement {
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!dialog) throw new Error('Dialogue introuvable');
  return dialog;
}

function closeButton(dialog: HTMLElement): HTMLButtonElement {
  const button = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).find(
    (candidate) => candidate.textContent?.trim() === PATRIMOINE.detailClose,
  );
  if (!button) throw new Error('Bouton de fermeture introuvable');
  return button;
}

function toggleButton(dialog: HTMLElement, mode: 'night' | 'day'): HTMLButtonElement {
  const button = dialog.querySelector<HTMLButtonElement>(`button[data-monument-toggle="${mode}"]`);
  if (!button) throw new Error(`Bascule ${mode} introuvable`);
  return button;
}

function pressKey(key: string, options: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...options,
  });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
}

describe('Issue #203 — piège de focus du dialogue de monument', () => {
  it('donne le focus au bouton de fermeture et mémorise le déclencheur', async () => {
    const trigger = createTrigger();
    const root = await renderDialog(() => undefined);
    const dialog = dialogElement();
    const close = closeButton(dialog);

    expect(document.activeElement).toBe(close);

    await harness.act(() => root.unmount());
    expect(document.activeElement).toBe(trigger);
  });

  it('piège Tab et Shift+Tab dans le dialogue sans en sortir', async () => {
    const trigger = createTrigger();
    await renderDialog(() => undefined);
    const dialog = dialogElement();
    const first = closeButton(dialog);
    const last = toggleButton(dialog, 'day');

    last.focus();
    expect(document.activeElement).toBe(last);
    const tab = pressKey('Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(trigger);

    const shiftTab = pressKey('Tab', { shiftKey: true });
    expect(shiftTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('appelle onClose sur Échap mais pas sur Tab', async () => {
    let closed = 0;
    await renderDialog(() => {
      closed += 1;
    });
    const dialog = dialogElement();
    closeButton(dialog).focus();

    const tab = pressKey('Tab');
    expect(tab.defaultPrevented).toBe(false);
    expect(closed).toBe(0);

    const escapeEvent = pressKey('Escape');
    expect(escapeEvent.defaultPrevented).toBe(true);
    expect(closed).toBe(1);
  });

  it('se replie sur le premier focusable de main si le déclencheur a disparu', async () => {
    const main = document.createElement('main');
    const fallback = document.createElement('button');
    fallback.type = 'button';
    fallback.textContent = 'Retour';
    main.appendChild(fallback);
    document.body.appendChild(main);

    const trigger = createTrigger();
    const root = await renderDialog(() => undefined);
    trigger.remove();

    await harness.act(() => root.unmount());
    expect(document.activeElement).toBe(fallback);
  });
});
