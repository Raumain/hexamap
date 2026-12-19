import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';

// Un rejet du client d’authentification (panne réseau qui lève au lieu de
// renvoyer `{ error }`) ne doit ni laisser le bouton bloqué en attente, ni
// laisser l’écran sans message d’erreur.

GlobalRegistrator.register({ url: 'http://localhost/reinitialisation' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface AuthMockResult {
  error?: { status?: number; code?: string } | null;
}

type ResetPasswordImpl = (input: { newPassword: string; token: string }) => Promise<AuthMockResult>;

type RequestPasswordResetImpl = (input: {
  email: string;
  redirectTo: string;
}) => Promise<AuthMockResult>;

let resetPasswordImpl: ResetPasswordImpl = async () => ({ error: null });
let requestPasswordResetImpl: RequestPasswordResetImpl = async () => ({ error: null });

interface PageModule {
  readonly Route: {
    readonly options: { readonly component: () => ReactNode };
  };
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  ResetPasswordPage: () => ReactNode;
  ForgotPasswordPage: () => ReactNode;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  mock.module('@tanstack/react-router', () => ({
    createFileRoute: () => (options: { component: () => unknown }) => ({
      options,
      useSearch: () => ({ token: 'jeton-valide' }),
    }),
    Link: () => null,
  }));
  mock.module('../../../apps/web/src/lib/auth', () => ({
    resetPassword: (input: { newPassword: string; token: string }) => resetPasswordImpl(input),
    requestPasswordReset: (input: { email: string; redirectTo: string }) =>
      requestPasswordResetImpl(input),
  }));

  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  // Les routes web dépendent de l’augmentation de type de `routeTree.gen.ts`,
  // absente du programme `packages/spec` : on les charge par chemin variable.
  const resetRoutePath = '../../../apps/web/src/routes/reinitialisation';
  const forgotRoutePath = '../../../apps/web/src/routes/mot-de-passe-oublie';
  const resetRoute: PageModule = await import(resetRoutePath);
  const forgotRoute: PageModule = await import(forgotRoutePath);

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    ResetPasswordPage: resetRoute.Route.options.component,
    ForgotPasswordPage: forgotRoute.Route.options.component,
  };
});

afterEach(async () => {
  resetPasswordImpl = async () => ({ error: null });
  requestPasswordResetImpl = async () => ({ error: null });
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

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('Réinitialisation du mot de passe — rejet du client', () => {
  it('affiche l’erreur générique et réactive le bouton après un rejet réseau', async () => {
    let rejectRequest: ((reason?: unknown) => void) | null = null;
    resetPasswordImpl = () =>
      new Promise<AuthMockResult>((_, reject) => {
        rejectRequest = reject;
      });

    const container = await renderPage(harness.ResetPasswordPage);
    const [first, second] = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[type="password"]'),
    );
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    if (!first || !second) return;

    await harness.act(() => {
      setInputValue(first, 'nouveau-mot-de-passe-123');
      setInputValue(second, 'nouveau-mot-de-passe-123');
    });

    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    if (!form) return;

    await harness.act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await flush();
    });

    const button = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(button?.disabled).toBe(true);

    await harness.act(async () => {
      rejectRequest?.(new Error('panne réseau'));
      await flush();
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'La réinitialisation n’a pas pu aboutir. Réessayez plus tard.',
    );
    const buttonAfter = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(buttonAfter?.disabled).toBe(false);
  });

  it('affiche l’erreur générique sur la demande de lien après un rejet réseau', async () => {
    requestPasswordResetImpl = async () => {
      throw new Error('panne réseau');
    };

    const container = await renderPage(harness.ForgotPasswordPage);
    const emailInput = container.querySelector<HTMLInputElement>('input[type="email"]');
    expect(emailInput).not.toBeNull();
    if (!emailInput) return;

    await harness.act(() => {
      setInputValue(emailInput, 'joueur@exemple.fr');
    });

    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    if (!form) return;

    await harness.act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await flush();
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'La demande n’a pas pu aboutir. Réessayez plus tard.',
    );
    const button = container.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(button?.disabled).toBe(false);
  });
});
