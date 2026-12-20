import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Root } from 'react-dom/client';
import { TICKET } from '../../../apps/web/src/content/tickets';

// E39 — l'aide de la Pépite reste repliée par défaut et s'ouvre au clic, au
// toucher ou au clavier via un bouton natif ; l'indicateur de coups reste
// visible au-dessus de la grille sur mobile.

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
const repoRoot = path.resolve(import.meta.dir, '..', '..', '..');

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
    expect(panel.hidden).toBe(true);

    const aside = container.querySelector('aside');
    expect(aside?.getAttribute('aria-label')).toBe(TICKET.distanceHelpAriaLabel);
  });

  it('conserve toute l’explication et l’exemple 4 × 4 dans le panneau', async () => {
    const container = await renderAide();
    const panel = panneauAide(container);

    expect(panel.textContent).toContain(TICKET.distanceHelpBody);
    expect(panel.textContent).toContain(TICKET.distanceHelpExampleCaption);
    expect(panel.querySelector('figure')?.getAttribute('aria-label')).toBe(
      TICKET.distanceHelpExampleLabel,
    );
    expect(panel.querySelectorAll('.grid-cols-4 > span')).toHaveLength(16);
  });

  it('s’ouvre et se referme au clic ou au toucher, en annonçant l’état', async () => {
    const container = await renderAide();
    const button = boutonAide(container);
    const panel = panneauAide(container);

    await harness.act(() => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);

    await harness.act(() => {
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
  });

  it('reste activable au clavier car le contrôle est un bouton natif focalisable', async () => {
    const container = await renderAide();
    const button = boutonAide(container);

    expect(button.disabled).toBe(false);
    button.focus();
    expect(document.activeElement).toBe(button);

    // L'activation clavier d'un `<button>` natif passe par un clic synthétique
    // (Entrée/Espace) ; on vérifie que ce chemin bascule bien l'état.
    await harness.act(() => {
      button.click();
    });
    expect(button.getAttribute('aria-expanded')).toBe('true');

    await harness.act(() => {
      button.click();
    });
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('E39 — visibilité mobile de la grille et des coups restants', () => {
  const routeSource = readFileSync(
    path.join(repoRoot, 'apps/web/src/routes/tickets.$ticketId.tsx'),
    'utf8',
  );
  const aideSource = readFileSync(
    path.join(repoRoot, 'apps/web/src/components/aide-distances.tsx'),
    'utf8',
  );

  it('replie l’aide avant la grille et rend l’indicateur collant sous l’en-tête mobile', () => {
    const aideIndex = routeSource.indexOf('<AideDistances />');
    const grilleIndex = routeSource.indexOf('<GrilleGratte');
    expect(aideIndex).toBeGreaterThan(-1);
    expect(grilleIndex).toBeGreaterThan(aideIndex);

    expect(routeSource).toContain('sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20');
    expect(routeSource).toContain('md:static');
  });

  it('garde une cible tactile de 44 px et un panneau masqué par défaut', () => {
    expect(aideSource).toContain('useState(false)');
    expect(aideSource).toContain('min-h-11');
    expect(aideSource).toContain('aria-expanded={ouverte}');
    expect(aideSource).toContain('aria-controls={panneauId}');
    expect(aideSource).toContain('hidden={!ouverte}');
  });
});
