import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Root } from 'react-dom/client';
import { TICKET } from '../../../apps/web/src/content/tickets';

// E39 — l'aide de la Pépite reste repliée par défaut, ce qui laisse la grille
// visible sur mobile. Ces tests de rendu couvrent l'état replié, le contenu
// conservé dans le DOM, l'ouverture au clic et le focus du contrôle natif ;
// l'activation clavier réelle (Entrée/Espace) et la visibilité mobile sont
// vérifiées dans `packages/e2e/tests/mobile.spec.ts`.

GlobalRegistrator.register({ url: 'http://localhost/tickets/current' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface AideHarness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  AideDistances: typeof import('../../../apps/web/src/components/aide-distances').AideDistances;
}

let harness: AideHarness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const aide = await import('../../../apps/web/src/components/aide-distances');
  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    AideDistances: aide.AideDistances,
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

async function renderAide(): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(harness.createElement(harness.AideDistances, null));
  });
  return container;
}

function boutonAide(container: HTMLElement): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>('aside button');
  expect(button).not.toBeNull();
  if (!button) throw new Error('Bouton de l’aide introuvable.');
  return button;
}

function panneauAide(container: HTMLElement): HTMLElement {
  const controls = boutonAide(container).getAttribute('aria-controls');
  expect(controls).toBeTruthy();
  const panel = controls ? container.querySelector<HTMLElement>(`#${CSS.escape(controls)}`) : null;
  expect(panel).not.toBeNull();
  if (!panel) throw new Error('Panneau de l’aide introuvable.');
  return panel;
}

describe('E39 — aide de la Pépite repliable', () => {
  it('est fermée par défaut avec un état et une cible ARIA cohérents', async () => {
    const container = await renderAide();
    const button = boutonAide(container);
    const panel = panneauAide(container);

    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.textContent?.trim()).toBe(TICKET.distanceHelpTitle);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.hidden).toBe(true);

    const aside = container.querySelector('aside');
    expect(aside?.getAttribute('aria-label')).toBe(TICKET.distanceHelpAriaLabel);
  });

  it('garde toute l’explication et l’exemple 4 × 4 dans le DOM bien que le panneau soit masqué', async () => {
    const container = await renderAide();
    const button = boutonAide(container);
    const panel = panneauAide(container);

    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
    expect(panel.textContent).toContain(TICKET.distanceHelpBody);
    expect(panel.textContent).toContain(TICKET.distanceHelpExampleCaption);
    expect(panel.querySelector('figure')?.getAttribute('aria-label')).toBe(
      TICKET.distanceHelpExampleLabel,
    );
    const cells = panel.querySelectorAll('.grid-cols-4 > span');
    expect(cells).toHaveLength(16);
    expect(Array.from(cells, (cell) => cell.textContent)).toContain('0');
  });

  it('s’ouvre et se referme au clic en annonçant l’état', async () => {
    const container = await renderAide();
    const button = boutonAide(container);
    const panel = panneauAide(container);

    await harness.act(() => {
      button.click();
    });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);

    await harness.act(() => {
      button.click();
    });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
  });

  it('expose un bouton natif focalisable, de type button', async () => {
    const container = await renderAide();
    const button = boutonAide(container);

    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.disabled).toBe(false);
    expect(button.tabIndex).toBe(0);

    button.focus();
    expect(document.activeElement).toBe(button);
  });
});
