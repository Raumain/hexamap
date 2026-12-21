import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { PSEUDO_MAX_LENGTH, pseudoErrorMessage } from '@hexamap/shared';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';

// Le formulaire d'inscription valide le pseudo avec les règles partagées et
// affiche le refus réel du serveur, sans attendre un aller-retour pour les cas
// déjà connus du client.

GlobalRegistrator.register({ url: 'http://localhost/register' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

interface AuthMockResult {
  error?: {
    status?: number;
    statusText?: string;
    code?: string;
    message?: string;
  } | null;
}

interface SignUpInput {
  email: string;
  password: string;
  name: string;
  pseudo: string;
}

type SignUpImpl = (input: SignUpInput) => Promise<AuthMockResult>;

let signUpImpl: SignUpImpl = async () => ({ error: null });
let signUpCalls: SignUpInput[] = [];

interface PageModule {
  readonly Route: {
    readonly options: { readonly component: () => ReactNode };
  };
}

interface Harness {
  act: (callback: () => void | Promise<void>) => Promise<void>;
  createElement: typeof import('react').createElement;
  createRoot: typeof import('react-dom/client').createRoot;
  RegisterPage: () => ReactNode;
}

let harness: Harness;
const roots: Root[] = [];
const containers: HTMLElement[] = [];

beforeAll(async () => {
  mock.module('@tanstack/react-router', () => ({
    createFileRoute: () => (options: { component: () => unknown }) => ({
      options,
    }),
    Link: () => null,
    Navigate: () => null,
    useRouter: () => ({ navigate: async () => undefined }),
  }));
  mock.module('@tanstack/react-query', () => ({
    useQueryClient: () => ({}),
  }));
  mock.module('../../../apps/web/src/lib/auth', () => ({
    signUp: {
      email: (input: SignUpInput) => {
        signUpCalls.push(input);
        return signUpImpl(input);
      },
    },
  }));
  mock.module('../../../apps/web/src/lib/session', () => ({
    useSession: () => ({ data: null }),
    useInvalidateSession: () => () => undefined,
    isGuestUser: () => false,
  }));
  mock.module('../../../apps/web/src/lib/analytics', () => ({
    track: () => undefined,
  }));
  mock.module('../../../apps/web/src/lib/guest', () => ({
    claimPendingGuestDiscovery: async () => ({ kind: 'none' }),
  }));
  mock.module('../../../apps/web/src/lib/referral', () => ({
    rememberReferralCode: () => null,
    pendingReferralCode: () => null,
    claimPendingReferral: async () => undefined,
  }));
  mock.module('../../../apps/web/src/lib/release-notes', () => ({
    markNewAccountSession: () => undefined,
  }));

  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  const registerRoutePath = '../../../apps/web/src/routes/register';
  const registerRoute: PageModule = await import(registerRoutePath);

  harness = {
    act: async (callback) => {
      await react.act(callback);
    },
    createElement: react.createElement,
    createRoot: reactDomClient.createRoot,
    RegisterPage: registerRoute.Route.options.component,
  };
});

afterEach(async () => {
  signUpImpl = async () => ({ error: null });
  signUpCalls = [];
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

function inputByAutoComplete(container: HTMLElement, autoComplete: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(`input[autocomplete="${autoComplete}"]`);
  expect(input).not.toBeNull();
  if (!input) throw new Error(`Champ ${autoComplete} introuvable`);
  return input;
}

async function fillValidForm(container: HTMLElement): Promise<void> {
  const pseudo = inputByAutoComplete(container, 'username');
  const email = inputByAutoComplete(container, 'email');
  const passwords = Array.from(
    container.querySelectorAll<HTMLInputElement>('input[type="password"]'),
  );
  expect(passwords).toHaveLength(2);
  await harness.act(() => {
    setInputValue(pseudo, 'Élodie-2');
    setInputValue(email, 'elodie@exemple.fr');
    for (const field of passwords) setInputValue(field, 'motdepasse-123');
  });
}

async function submitForm(container: HTMLElement): Promise<void> {
  const form = container.querySelector('form');
  expect(form).not.toBeNull();
  if (!form) return;
  await harness.act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flush();
  });
}

describe('Inscription — validation du pseudo', () => {
  it('signale un pseudo avec espace dès la saisie, sans appel réseau', async () => {
    const container = await renderPage(harness.RegisterPage);
    const pseudo = inputByAutoComplete(container, 'username');
    expect(pseudo.getAttribute('maxlength')).toBe(String(PSEUDO_MAX_LENGTH));

    await harness.act(() => {
      setInputValue(pseudo, 'Jean Dupont');
      return flush();
    });

    expect(container.textContent).toContain(pseudoErrorMessage('INVALID_CHARACTERS'));
    expect(container.textContent).toContain('sans espace');
    expect(signUpCalls).toHaveLength(0);
    expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(
      true,
    );

    await harness.act(() => {
      setInputValue(pseudo, 'Élodie-2');
      return flush();
    });

    expect(container.textContent).not.toContain(pseudoErrorMessage('INVALID_CHARACTERS'));
  });

  it('refuse un pseudo trop long avec la borne partagée', async () => {
    const container = await renderPage(harness.RegisterPage);
    const pseudo = inputByAutoComplete(container, 'username');

    await harness.act(() => {
      setInputValue(pseudo, 'a'.repeat(PSEUDO_MAX_LENGTH + 1));
      return flush();
    });

    expect(container.textContent).toContain(pseudoErrorMessage('TOO_LONG'));
    expect(signUpCalls).toHaveLength(0);
  });

  it('affiche le message serveur réel pour un refus BAD_REQUEST', async () => {
    signUpImpl = async () => ({
      error: {
        status: 400,
        statusText: 'BAD_REQUEST',
        message: 'Ce pseudo est déjà pris.',
      },
    });
    const container = await renderPage(harness.RegisterPage);
    await fillValidForm(container);
    await submitForm(container);

    expect(signUpCalls).toHaveLength(1);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Ce pseudo est déjà pris.',
    );
    expect(container.textContent).not.toContain("L'inscription a échoué. Veuillez réessayer.");
  });

  it('affiche le message serveur réel pour un code PSEUDO_INVALID', async () => {
    const serverMessage = pseudoErrorMessage('INVALID_CHARACTERS');
    signUpImpl = async () => ({
      error: {
        status: 422,
        code: 'PSEUDO_INVALID',
        message: serverMessage,
      },
    });
    const container = await renderPage(harness.RegisterPage);
    await fillValidForm(container);
    await submitForm(container);

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(serverMessage);
    expect(container.textContent).not.toContain('Un compte existe déjà avec cette adresse e-mail.');
  });

  it('garde le message dédié quand l’adresse est déjà utilisée', async () => {
    signUpImpl = async () => ({
      error: {
        status: 422,
        code: 'USER_ALREADY_EXISTS',
        message: 'User already exists',
      },
    });
    const container = await renderPage(harness.RegisterPage);
    await fillValidForm(container);
    await submitForm(container);

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Un compte existe déjà avec cette adresse e-mail.',
    );
  });
});
