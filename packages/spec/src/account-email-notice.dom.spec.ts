import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { ACCOUNT_ROOM } from '../../../apps/web/src/content/account';
import { configureDomAppMocks, installDomAppMocks } from './helpers/dom-app-mocks';

// Le retour du lien de changement de courriel arrive sur `/compte` avec des
// paramètres d'URL : la section courriel affiche le message correspondant,
// même quand le formulaire est masqué, et l'erreur prime sur le succès.

GlobalRegistrator.register({ url: 'http://localhost/compte' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface EmailSectionProps {
  readonly user: { readonly email: string };
  readonly emailVerificationEnabled: boolean;
  readonly emailChange?: string;
  readonly error?: string;
  readonly email?: string;
}

interface CompteRouteModule {
  readonly Route: {
    readonly options: {
      readonly component: () => ReactNode;
      readonly validateSearch?: (search: Record<string, unknown>) => unknown;
    };
  };
  readonly EmailSection: (props: EmailSectionProps) => ReactNode;
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  EmailSection: (props: EmailSectionProps) => ReactNode;
  validateSearch?: (search: Record<string, unknown>) => unknown;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  await installDomAppMocks({ search: {} });
  configureDomAppMocks({
    search: {},
    mutation: { isPending: false, mutate: () => undefined, error: null },
  });

  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const compteRoutePath = '../../../apps/web/src/routes/compte';
  const compteRoute: CompteRouteModule = await import(compteRoutePath);

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    EmailSection: compteRoute.EmailSection,
    validateSearch: compteRoute.Route.options.validateSearch,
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

async function renderEmailSection(props: Omit<EmailSectionProps, 'user'>): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = harness.createRoot(container);
  roots.push(root);
  await harness.act(() => {
    root.render(
      harness.createElement(harness.EmailSection, {
        user: { email: 'joueur@hexamap.test' },
        ...props,
      }),
    );
  });
  return container;
}

describe('/compte — retour du lien de changement de courriel', () => {
  it('affiche le succès quand emailChange=ok, même formulaire masqué', async () => {
    const container = await renderEmailSection({
      emailVerificationEnabled: false,
      emailChange: 'ok',
    });
    expect(container.textContent).toContain(ACCOUNT_ROOM.email.changeSuccess);
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      ACCOUNT_ROOM.email.changeSuccess,
    );
    expect(container.textContent).toContain(ACCOUNT_ROOM.email.unavailable);
  });

  it('affiche l’erreur quand error est présent', async () => {
    const container = await renderEmailSection({
      emailVerificationEnabled: true,
      error: 'INVALID_TOKEN',
    });
    expect(container.textContent).toContain(ACCOUNT_ROOM.email.changeError);
    expect(container.textContent).not.toContain(ACCOUNT_ROOM.email.changeSuccess);
  });

  it('l’erreur prime quand emailChange=ok et error cohabitent', async () => {
    const container = await renderEmailSection({
      emailVerificationEnabled: false,
      emailChange: 'ok',
      error: 'TOKEN_EXPIRED',
    });
    expect(container.textContent).toContain(ACCOUNT_ROOM.email.changeError);
    expect(container.textContent).not.toContain(ACCOUNT_ROOM.email.changeSuccess);
  });

  it('affiche le succès malgré INVALID_TOKEN quand l’adresse de session est la cible', async () => {
    const container = await renderEmailSection({
      emailVerificationEnabled: false,
      emailChange: 'ok',
      error: 'INVALID_TOKEN',
      email: ' Joueur@Hexamap.test ',
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      ACCOUNT_ROOM.email.changeSuccess,
    );
    expect(container.textContent).not.toContain(ACCOUNT_ROOM.email.changeError);
  });

  it('affiche l’erreur malgré emailChange=ok quand l’adresse de session diffère de la cible', async () => {
    const container = await renderEmailSection({
      emailVerificationEnabled: true,
      emailChange: 'ok',
      error: 'INVALID_TOKEN',
      email: 'autre@hexamap.test',
    });
    expect(container.textContent).toContain(ACCOUNT_ROOM.email.changeError);
    expect(container.textContent).not.toContain(ACCOUNT_ROOM.email.changeSuccess);
  });

  it('validateSearch ne garde que les chaînes non vides, dont email', () => {
    expect(
      harness.validateSearch?.({
        emailChange: 'ok',
        error: 'INVALID_TOKEN',
        email: 'joueur@hexamap.test',
        autre: 1,
      }),
    ).toEqual({
      emailChange: 'ok',
      error: 'INVALID_TOKEN',
      email: 'joueur@hexamap.test',
    });
    expect(harness.validateSearch?.({ emailChange: '', error: 42, email: '' })).toEqual({});
  });
});
