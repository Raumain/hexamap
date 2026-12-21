import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { FEEDBACK_SCREENSHOT_MAX_BYTES, type FeedbackType } from '@hexamap/shared';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';
import { configureDomAppMocks, installDomAppMocks } from './helpers/dom-app-mocks';

// Phase 3 — le dialogue de signalement : déclencheur réservé aux joueurs
// connectés (bandeau latéral et header mobile), copie et avertissement,
// validation locale, envoi multipart, succès vers le Guichet et erreurs API
// sans perte de saisie.

GlobalRegistrator.register({ url: 'http://localhost/atlas?onglet=collection' });
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
});

type ModuleRecord = Record<string, unknown>;

interface MutationCallbacks {
  readonly onSuccess?: (data: unknown) => unknown;
  readonly onError?: (error: unknown) => unknown;
}

interface MutationCall {
  readonly variables: unknown;
  readonly callbacks: MutationCallbacks | undefined;
}

const AUTHENTICATED_SESSION = {
  status: 'authenticated' as const,
  user: { id: 'joueur-1', pseudo: 'Cartographe', name: 'Cartographe', currency: 42 },
  isGuest: false,
};

const VALID_MESSAGE = 'Le bouton de partage ne répond pas sur la fiche Atlas.';
const VALID_ISSUE = { url: 'https://github.com/Raumain/hexamap/issues/42', number: 42 };

let reactRuntime: typeof import('react');
let createRoot: typeof import('react-dom/client').createRoot;
let FeedbackDialog: typeof import('../../../apps/web/src/components/feedback/feedback-dialog').FeedbackDialog;
let Sidebar: typeof import('../../../apps/web/src/components/layout/sidebar').Sidebar;
let AppShell: (props: { children: ReactNode }) => ReactNode;
let buildFeedbackBody: typeof import('../../../apps/web/src/lib/feedback').buildFeedbackBody;
let submitFeedback: typeof import('../../../apps/web/src/lib/feedback').submitFeedback;
let routePagePattern: typeof import('../../../apps/web/src/lib/feedback').routePagePattern;
let invalidateFeedbackQueries: typeof import('../../../apps/web/src/lib/feedback').invalidateFeedbackQueries;
let FeedbackApiError: typeof import('../../../apps/web/src/lib/feedback').FeedbackApiError;
let notificationsQueryKey: typeof import('../../../apps/web/src/lib/notifications').notificationsQueryKey;
let unreadQueryKey: typeof import('../../../apps/web/src/lib/notifications').unreadQueryKey;
let currentRelease: typeof import('../../../apps/web/src/content/releases').currentRelease;
let FEEDBACK_UI: typeof import('../../../apps/web/src/content/feedback').FEEDBACK_UI;

const roots: Root[] = [];
const containers: HTMLElement[] = [];
let mutationCalls: MutationCall[] = [];
let invalidations: Array<{ queryKey?: readonly unknown[] }> = [];
let mutationPending = false;
let currentPathname = '/atlas';
let currentMatches: Array<{ routeId: string; fullPath: string }> = [
  { routeId: '/atlas', fullPath: '/atlas' },
];

async function act(callback: () => void | Promise<void>): Promise<void> {
  await reactRuntime.act(callback);
}

async function render(element: ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  containers.push(container);
  const root = createRoot(container);
  roots.push(root);
  await act(() => {
    root.render(element);
  });
  return container;
}

function DialogHarness(): ReactNode {
  const [open, setOpen] = reactRuntime.useState(true);
  return reactRuntime.createElement(
    reactRuntime.Fragment,
    null,
    reactRuntime.createElement(
      'button',
      { type: 'button', onClick: () => setOpen(true) },
      'Rouvrir le signalement',
    ),
    reactRuntime.createElement(FeedbackDialog, { open, onOpenChange: setOpen }),
  );
}

function dialogElement(): HTMLElement | null {
  // AppShell monte aussi la modale des nouveautés : on vise le dialogue de
  // signalement par son titre, sans dépendre de l'ordre des dialogues.
  return (
    Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).find((dialog) =>
      dialog.textContent?.includes(FEEDBACK_UI.title),
    ) ?? null
  );
}

function buttonByText(root: ParentNode, text: string): HTMLButtonElement | null {
  return (
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === text,
    ) ?? null
  );
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

function setFileInput(input: HTMLInputElement, file: File | null): void {
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: file ? [file] : [],
  });
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function submitForm(): Promise<void> {
  const form = document.querySelector('form');
  if (!form) throw new Error('Formulaire de signalement introuvable');
  await act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

function screenshotInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('Champ de capture introuvable');
  return input;
}

function textarea(): HTMLTextAreaElement {
  const field = document.querySelector<HTMLTextAreaElement>('textarea');
  if (!field) throw new Error('Champ de message introuvable');
  return field;
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Une erreur était attendue');
}

beforeAll(async () => {
  const react = await import('react');
  const reactDomClient = await import('react-dom/client');
  reactRuntime = react;
  createRoot = reactDomClient.createRoot;

  mock.module('virtual:pwa-register', () => ({
    registerSW: () => async () => undefined,
  }));

  await installDomAppMocks();

  const webNodeModules = new URL('../../../apps/web/node_modules/', import.meta.url).href;
  const actualQuery = (await import(`${webNodeModules}@tanstack/react-query`)) as ModuleRecord;
  mock.module('@tanstack/react-query', () => ({
    ...actualQuery,
    useQuery: () => ({ isPending: false, isError: false, data: undefined }),
    useInfiniteQuery: () => ({ data: undefined, isPending: false, isError: false }),
    useMutation: () => ({
      isPending: mutationPending,
      mutate: (variables: unknown, callbacks?: MutationCallbacks) => {
        mutationCalls.push({ variables, callbacks });
      },
      reset: () => undefined,
    }),
    useQueryClient: () => ({
      invalidateQueries: async (filters: { queryKey?: readonly unknown[] }) => {
        invalidations.push(filters);
      },
    }),
  }));

  const actualRouter = (await import(`${webNodeModules}@tanstack/react-router`)) as ModuleRecord;
  mock.module('@tanstack/react-router', () => ({
    ...actualRouter,
    Link: (props: Record<string, unknown>) =>
      react.createElement(
        'a',
        {
          href: typeof props.to === 'string' ? props.to : '',
          onClick: props.onClick as (() => void) | undefined,
        },
        props.children as ReactNode,
      ),
    Navigate: () => null,
    useRouterState: (options?: {
      select?: (state: {
        location: { pathname: string };
        matches: Array<{ routeId: string; fullPath: string }>;
      }) => unknown;
    }) => {
      const state = { location: { pathname: currentPathname }, matches: currentMatches };
      return options?.select ? options.select(state) : state;
    },
    useRouter: () => ({ navigate: async () => undefined }),
    useNavigate: () => async () => undefined,
  }));

  const feedbackDialogModule = await import(
    '../../../apps/web/src/components/feedback/feedback-dialog'
  );
  const sidebarModule = await import('../../../apps/web/src/components/layout/sidebar');
  const appShellPath = '../../../apps/web/src/components/layout/app-shell';
  const appShellModule: { AppShell: (props: { children: ReactNode }) => ReactNode } = await import(
    appShellPath
  );
  const feedbackLib = await import('../../../apps/web/src/lib/feedback');
  const notificationsLib = await import('../../../apps/web/src/lib/notifications');
  const releasesModule = await import('../../../apps/web/src/content/releases');
  const feedbackContent = await import('../../../apps/web/src/content/feedback');

  FeedbackDialog = feedbackDialogModule.FeedbackDialog;
  Sidebar = sidebarModule.Sidebar;
  AppShell = appShellModule.AppShell;
  buildFeedbackBody = feedbackLib.buildFeedbackBody;
  submitFeedback = feedbackLib.submitFeedback;
  routePagePattern = feedbackLib.routePagePattern;
  invalidateFeedbackQueries = feedbackLib.invalidateFeedbackQueries;
  FeedbackApiError = feedbackLib.FeedbackApiError;
  notificationsQueryKey = notificationsLib.notificationsQueryKey;
  unreadQueryKey = notificationsLib.unreadQueryKey;
  currentRelease = releasesModule.currentRelease;
  FEEDBACK_UI = feedbackContent.FEEDBACK_UI;
});

beforeEach(() => {
  configureDomAppMocks({
    link: 'anchor',
    session: AUTHENTICATED_SESSION,
  });
  mutationCalls = [];
  invalidations = [];
  mutationPending = false;
  currentPathname = '/atlas';
  currentMatches = [{ routeId: '/atlas', fullPath: '/atlas' }];
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(() => root.unmount());
  }
  for (const container of containers.splice(0)) container.remove();
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

describe('Phase 3 — déclencheur du signalement', () => {
  it('masque le bouton pour un visiteur non connecté', async () => {
    configureDomAppMocks({ link: 'anchor', session: { status: 'anonymous' } });
    await render(
      reactRuntime.createElement(AppShell, null, reactRuntime.createElement('p', null, 'Salle')),
    );

    const selector = `button[aria-label="${FEEDBACK_UI.trigger}"]`;
    expect(document.querySelector(`aside ${selector}`)).toBeNull();
    expect(document.querySelector(`header ${selector}`)).toBeNull();
  });

  it('affiche le déclencheur et ouvre le dialogue depuis le bandeau latéral', async () => {
    const container = await render(reactRuntime.createElement(Sidebar, null));
    const trigger = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${FEEDBACK_UI.trigger}"]`,
    );
    expect(trigger).not.toBeNull();
    if (!trigger) return;

    await act(() => {
      trigger.click();
    });

    expect(dialogElement()).not.toBeNull();
    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.title);
  });

  it('affiche le déclencheur et ouvre le dialogue depuis le header mobile', async () => {
    await render(
      reactRuntime.createElement(AppShell, null, reactRuntime.createElement('p', null, 'Salle')),
    );
    const trigger = document.querySelector<HTMLButtonElement>(
      `header button[aria-label="${FEEDBACK_UI.trigger}"]`,
    );
    expect(trigger).not.toBeNull();
    if (!trigger) return;

    await act(() => {
      trigger.click();
    });

    expect(dialogElement()).not.toBeNull();
    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.title);
  });
});

describe('Phase 3 — dialogue de signalement', () => {
  it('affiche le placeholder incitatif et l’avertissement de publication publique', async () => {
    await render(
      reactRuntime.createElement(FeedbackDialog, { open: true, onOpenChange: () => {} }),
    );

    expect(textarea().getAttribute('placeholder')).toBe(FEEDBACK_UI.message.placeholders.bug);
    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.warning);
    expect(dialogElement()?.querySelectorAll('fieldset input[type="radio"]')).toHaveLength(2);

    const suggestion = document.querySelector<HTMLInputElement>(
      'input[type="radio"][value="suggestion"]',
    );
    expect(suggestion).not.toBeNull();
    if (!suggestion) return;

    await act(() => {
      suggestion.click();
    });

    expect(textarea().getAttribute('placeholder')).toBe(
      FEEDBACK_UI.message.placeholders.suggestion,
    );
  });

  it('valide localement le message et la capture sans envoyer de requête', async () => {
    await render(
      reactRuntime.createElement(FeedbackDialog, { open: true, onOpenChange: () => {} }),
    );

    await act(() => {
      setTextareaValue(textarea(), 'Court');
    });
    await submitForm();

    expect(mutationCalls).toHaveLength(0);
    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.errors.messageMin);
    expect(textarea().getAttribute('aria-invalid')).toBe('true');
    expect(textarea().getAttribute('aria-describedby')).toBeTruthy();

    await act(() => {
      setTextareaValue(textarea(), VALID_MESSAGE);
      setFileInput(screenshotInput(), new File(['notes'], 'notes.txt', { type: 'text/plain' }));
    });
    await submitForm();

    expect(mutationCalls).toHaveLength(0);
    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.errors.screenshotType);
    expect(screenshotInput().getAttribute('aria-invalid')).toBe('true');

    await act(() => {
      setFileInput(
        screenshotInput(),
        new File([new Uint8Array(FEEDBACK_SCREENSHOT_MAX_BYTES + 1)], 'enorme.png', {
          type: 'image/png',
        }),
      );
    });
    await submitForm();

    expect(mutationCalls).toHaveLength(0);
    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.errors.screenshotSize);
  });

  it('désactive l’envoi pendant la requête', async () => {
    mutationPending = true;
    await render(
      reactRuntime.createElement(FeedbackDialog, { open: true, onOpenChange: () => {} }),
    );

    const submit = buttonByText(document, FEEDBACK_UI.actions.sending);
    expect(submit).not.toBeNull();
    expect(submit?.disabled).toBe(true);
    expect(submit?.getAttribute('aria-busy')).toBe('true');
  });

  it('envoie le signalement, confirme avec le lien du Guichet et réinitialise', async () => {
    const container = await render(reactRuntime.createElement(DialogHarness, null));
    const screenshot = new File(['png'], 'capture.png', { type: 'image/png' });

    await act(() => {
      setTextareaValue(textarea(), VALID_MESSAGE);
      setFileInput(screenshotInput(), screenshot);
    });
    await submitForm();

    expect(mutationCalls).toHaveLength(1);
    const variables = mutationCalls[0]?.variables as {
      type: FeedbackType;
      message: string;
      screenshot: File | null;
    };
    expect(variables.type).toBe('bug');
    expect(variables.message).toBe(VALID_MESSAGE);
    expect(variables.screenshot).toBe(screenshot);

    const onSuccess = mutationCalls[0]?.callbacks?.onSuccess;
    await act(async () => {
      await onSuccess?.(VALID_ISSUE);
    });

    expect(invalidations.map((filters) => filters.queryKey)).toEqual(
      expect.arrayContaining([notificationsQueryKey, unreadQueryKey]),
    );
    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.success.body(VALID_ISSUE.number));
    expect(dialogElement()?.textContent).not.toContain(FEEDBACK_UI.warning);
    const status = dialogElement()?.querySelector<HTMLElement>('[role="status"]');
    expect(status).not.toBeNull();
    if (!status) return;
    expect(status.id).toBeTruthy();
    expect(dialogElement()?.getAttribute('aria-describedby')).toBe(status.id);
    expect(document.activeElement).toBe(status);
    const link = Array.from(dialogElement()?.querySelectorAll<HTMLAnchorElement>('a') ?? []).find(
      (anchor) => anchor.textContent === FEEDBACK_UI.success.link,
    );
    expect(link?.getAttribute('href')).toBe('/guichet');

    const close = dialogElement()
      ? buttonByText(dialogElement() as HTMLElement, FEEDBACK_UI.actions.close)
      : null;
    expect(close).not.toBeNull();
    await act(() => {
      close?.click();
    });
    expect(dialogElement()).toBeNull();

    const reopen = buttonByText(container, 'Rouvrir le signalement');
    await act(() => {
      reopen?.click();
    });
    expect(dialogElement()).not.toBeNull();
    expect(textarea().value).toBe('');
    expect((document.querySelector('input[type="file"]') as HTMLInputElement).value).toBe('');
  });

  it('affiche les erreurs 429 et 502 sans perdre la saisie', async () => {
    await render(
      reactRuntime.createElement(FeedbackDialog, { open: true, onOpenChange: () => {} }),
    );

    await act(() => {
      setTextareaValue(textarea(), VALID_MESSAGE);
    });
    await submitForm();
    expect(mutationCalls).toHaveLength(1);

    await act(() => {
      mutationCalls[0]?.callbacks?.onError?.(
        new FeedbackApiError(FEEDBACK_UI.errors.rateLimited, 'FEEDBACK_RATE_LIMITED'),
      );
    });

    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.errors.rateLimited);
    expect(textarea().value).toBe(VALID_MESSAGE);
    expect(buttonByText(document, FEEDBACK_UI.actions.submit)?.disabled).toBe(false);

    await submitForm();
    expect(mutationCalls).toHaveLength(2);

    await act(() => {
      mutationCalls[1]?.callbacks?.onError?.(
        new FeedbackApiError(FEEDBACK_UI.errors.githubFailed, 'FEEDBACK_GITHUB_FAILED'),
      );
    });

    expect(dialogElement()?.textContent).toContain(FEEDBACK_UI.errors.githubFailed);
    expect(textarea().value).toBe(VALID_MESSAGE);
    expect(buttonByText(document, FEEDBACK_UI.actions.submit)?.disabled).toBe(false);
  });
});

describe('Phase 3 — mutation de signalement', () => {
  it('construit le corps unique avec le contexte technique et la capture optionnelle', () => {
    const screenshot = new File(['png'], 'capture.png', { type: 'image/png' });
    const body = buildFeedbackBody({
      type: 'bug',
      message: VALID_MESSAGE,
      screenshot,
    });

    expect(body.type).toBe('bug');
    expect(body.message).toBe(VALID_MESSAGE);
    expect(body.page).toBe('/atlas');
    expect(body.userAgent).toBe(navigator.userAgent);
    expect(body.language).toBe(navigator.language);
    expect(body.release).toBe(currentRelease().id);
    expect(body.screenshot).toBe(screenshot);

    const withoutScreenshot = buildFeedbackBody({
      type: 'suggestion',
      message: VALID_MESSAGE,
      screenshot: null,
    });
    expect('screenshot' in withoutScreenshot).toBe(false);
  });

  it('transmet le corps unique et renvoie le résultat du serveur', async () => {
    const captured: Array<{ type: string; message: string; page: string }> = [];
    const result = await submitFeedback(
      { type: 'suggestion', message: VALID_MESSAGE, screenshot: null },
      async (body) => {
        captured.push(body);
        return { data: VALID_ISSUE, error: null };
      },
    );

    expect(result).toEqual(VALID_ISSUE);
    expect(captured).toHaveLength(1);
    expect(captured[0]?.type).toBe('suggestion');
    expect(captured[0]?.message).toBe(VALID_MESSAGE);
    expect(captured[0]?.page).toBe('/atlas');
  });

  it('envoie le motif de route plutôt que l’identifiant joueur', async () => {
    const matches = [{ routeId: '/players/$playerId', fullPath: '/players/$playerId' }];
    expect(routePagePattern(matches, '/players/joueur-secret-1234567890')).toBe(
      '/players/$playerId',
    );
    expect(routePagePattern([], '/players/123e4567-e89b-12d3-a456-426614174000?x=1#y')).toBe(
      '/players/:id',
    );

    const captured: Array<{ type: string; message: string; page: string; screenshot?: File }> = [];
    await submitFeedback(
      { type: 'bug', message: VALID_MESSAGE, screenshot: null },
      async (body) => {
        captured.push(body);
        return { data: VALID_ISSUE, error: null };
      },
      { page: routePagePattern(matches, '/players/joueur-secret-1234567890') },
    );

    expect(captured).toHaveLength(1);
    expect(captured[0]?.page).toBe('/players/$playerId');
    expect(JSON.stringify(captured[0])).not.toContain('joueur-secret');
  });

  it('traduit chaque code d’erreur API en message français', async () => {
    const cases = [
      { status: 503, code: 'FEEDBACK_UNAVAILABLE', expected: FEEDBACK_UI.errors.unavailable },
      { status: 429, code: 'FEEDBACK_RATE_LIMITED', expected: FEEDBACK_UI.errors.rateLimited },
      { status: 502, code: 'FEEDBACK_GITHUB_FAILED', expected: FEEDBACK_UI.errors.githubFailed },
      { status: 422, code: 'VALIDATION', expected: FEEDBACK_UI.errors.validation },
    ];

    for (const testCase of cases) {
      const error = await captureError(
        submitFeedback({ type: 'bug', message: VALID_MESSAGE, screenshot: null }, async () => ({
          data: null,
          error: {
            status: testCase.status,
            value: { code: testCase.code, message: 'Erreur serveur' },
          },
        })),
      );
      expect(error).toBeInstanceOf(FeedbackApiError);
      if (!(error instanceof FeedbackApiError)) continue;
      expect(error.code).toBe(testCase.code);
      expect(error.message).toBe(testCase.expected);
    }
  });

  it('invalide les notifications et le compteur non lu au succès', async () => {
    const keys: Array<readonly unknown[] | undefined> = [];
    await invalidateFeedbackQueries({
      invalidateQueries: async (filters) => {
        keys.push(filters.queryKey);
      },
    });

    expect(keys).toEqual(expect.arrayContaining([notificationsQueryKey, unreadQueryKey]));
  });
});
