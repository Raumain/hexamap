import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { LEGAL_LINKS } from '../../../apps/web/src/content/legal';
import { installDomAppMocks } from './helpers/dom-app-mocks';

// Les deux pages légales restent publiées : les mentions légales et la politique
// de confidentialité portent leur titre et leurs sections, et le pied de page ne
// lie aucune CGV disparue avec la boutique.

GlobalRegistrator.register({ url: 'http://localhost/mentions-legales' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

const mentionsLegalesRoutePath = '../../../apps/web/src/routes/mentions-legales';
const confidentialiteRoutePath = '../../../apps/web/src/routes/confidentialite';

interface LegalRouteModule {
  readonly Route: {
    readonly options: { readonly component: () => ReactNode };
  };
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  MentionsLegalesPage: () => ReactNode;
  ConfidentialitePage: () => ReactNode;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');

  await installDomAppMocks({ link: 'anchor' });

  const mentionsRoute: LegalRouteModule = await import(mentionsLegalesRoutePath);
  const confidentialiteRoute: LegalRouteModule = await import(confidentialiteRoutePath);
  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    MentionsLegalesPage: mentionsRoute.Route.options.component,
    ConfidentialitePage: confidentialiteRoute.Route.options.component,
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

function normalizedText(node: Node | null): string {
  return (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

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

function sectionHeadings(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('article h2')).map((heading) =>
    normalizedText(heading),
  );
}

describe('pages légales — contenu et liens', () => {
  it('publie les mentions légales avec leur titre et leurs sections', async () => {
    const container = await renderPage(harness.MentionsLegalesPage);

    expect(normalizedText(container.querySelector('h1'))).toBe('Mentions légales');
    const headings = sectionHeadings(container);
    expect(headings.length).toBeGreaterThan(1);
    for (const heading of headings) {
      expect(heading.length).toBeGreaterThan(0);
    }
  });

  it('publie la politique de confidentialité avec son titre et ses sections', async () => {
    const container = await renderPage(harness.ConfidentialitePage);

    expect(normalizedText(container.querySelector('h1'))).toBe('Politique de confidentialité');
    const headings = sectionHeadings(container);
    expect(headings.length).toBeGreaterThan(1);
    for (const heading of headings) {
      expect(heading.length).toBeGreaterThan(0);
    }
  });

  it('lie exactement les deux pages légales restantes, sans aucune CGV', () => {
    expect(LEGAL_LINKS).toEqual([
      { to: '/mentions-legales', label: 'Mentions légales' },
      { to: '/confidentialite', label: 'Confidentialité' },
    ]);

    for (const link of LEGAL_LINKS) {
      expect(link.to).not.toBe('/cgv');
      expect(link.label).not.toBe('CGV');
    }
  });
});
