// Mocks partagés des modules applicatifs pour les specs DOM.
//
// Bun ne défait pas `mock.module` avec `mock.restore()` : un mock posé par un
// fichier reste actif pour les suivants. Les specs qui chargent les routes web
// passent donc toutes par ce module : le premier appel installe des mocks
// complets (exports réels étalés + quelques fonctions dérivées), les suivants
// ne font que mettre à jour la configuration. L'ordre d'exécution des fichiers
// est ainsi indifférent et aucun export réel n'est masqué.

import { mock } from 'bun:test';
import type { ReactNode } from 'react';
import { domAuthModule } from './dom-auth-mock';

type ModuleRecord = Record<string, unknown>;
type CreateElement = typeof import('react')['createElement'];
type DomLinkRenderer = (props: Record<string, unknown>) => unknown;
type DomLinkOption = 'anchor' | 'none' | DomLinkRenderer;
type DomHookStub = Record<string, unknown> | ((...args: unknown[]) => Record<string, unknown>);
type DomSessionStatus = 'anonymous' | 'authenticated' | 'unavailable' | 'loading';

interface DomSessionHandlers {
  useSession?: (...args: unknown[]) => unknown;
  useSessionState?: (...args: unknown[]) => unknown;
  useSessionUser?: (...args: unknown[]) => unknown;
  useInvalidateSession?: (...args: unknown[]) => unknown;
}

interface DomSessionConfig {
  status?: DomSessionStatus;
  user?: Record<string, unknown> | null;
  isGuest?: boolean;
  retry?: () => void;
  handlers?: DomSessionHandlers;
}

type DomSessionOption = DomSessionStatus | DomSessionConfig;

export interface DomAppMockOptions {
  /** Valeur rendue par `useSearch` et `Route.useSearch` pour le fichier courant. */
  search?: Record<string, unknown>;
  /** Valeur rendue par `useParams` et `Route.useParams`. */
  params?: Record<string, unknown>;
  /** Rendu de `Link` : `'anchor'` rend un `<a>`, `'none'` rend `null` (défaut). */
  link?: DomLinkOption;
  /** Complément au comportement par défaut de navigation, qui enregistre chaque appel. */
  navigate?: (options?: unknown) => void | Promise<void>;
  /** Réponse de `useQuery` ; absent, le hook réel reste utilisé. */
  query?: DomHookStub;
  /** Réponse de `useInfiniteQuery` ; absent, le hook réel reste utilisé. */
  infiniteQuery?: DomHookStub;
  /** Réponse de `useMutation` ; absent, le hook réel reste utilisé. */
  mutation?: DomHookStub;
  /** État de session simulé et handlers éventuels. */
  session?: DomSessionOption;
}

interface SessionRuntime {
  status: DomSessionStatus;
  user: Record<string, unknown> | null;
  isGuest: boolean;
  retry: () => void;
  handlers: DomSessionHandlers;
}

interface DomAppState {
  search: Record<string, unknown>;
  params: Record<string, unknown>;
  link: DomLinkRenderer;
  navigateImpl: ((options?: unknown) => void | Promise<void>) | undefined;
  query: DomHookStub | undefined;
  infiniteQuery: DomHookStub | undefined;
  mutation: DomHookStub | undefined;
  session: SessionRuntime;
  navigateCalls: unknown[];
  capturedNavigate: unknown;
}

const webNodeModules = new URL('../../../../apps/web/node_modules/', import.meta.url).href;

const queryClientStub = {
  invalidateQueries: async () => undefined,
  refetchQueries: async () => undefined,
  fetchQuery: async () => undefined,
  setQueryData: () => undefined,
  getQueryData: () => undefined,
  removeQueries: () => undefined,
};

let actualRouter: ModuleRecord | null = null;
let actualQuery: ModuleRecord | null = null;
let actualSession: ModuleRecord | null = null;
let createElementImpl: CreateElement | null = null;

function defaultSession(): SessionRuntime {
  return {
    status: 'anonymous',
    user: null,
    isGuest: false,
    retry: () => undefined,
    handlers: {},
  };
}

const state: DomAppState = {
  search: {},
  params: {},
  link: () => null,
  navigateImpl: undefined,
  query: undefined,
  infiniteQuery: undefined,
  mutation: undefined,
  session: defaultSession(),
  navigateCalls: [],
  capturedNavigate: null,
};

async function runNavigate(options?: unknown): Promise<void> {
  state.navigateCalls.push(options);
  await state.navigateImpl?.(options);
}

function resolveLinkHref(props: Record<string, unknown>): string {
  const to = props.to;
  let href = typeof to === 'string' ? to : '';
  const params = props.params;
  if (typeof params === 'object' && params !== null) {
    for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
      if (typeof value === 'string') href = href.replace(`$${key}`, value);
    }
  }
  return href;
}

function renderAnchorLink(createElement: CreateElement, props: Record<string, unknown>): unknown {
  const ariaLabel = typeof props['aria-label'] === 'string' ? props['aria-label'] : undefined;
  const children = props.children as ReactNode | undefined;
  return createElement('a', { href: resolveLinkHref(props), 'aria-label': ariaLabel }, children);
}

function resolveLinkOption(option: DomLinkOption | undefined): DomLinkRenderer {
  if (option === 'anchor') {
    return (props) => {
      if (!createElementImpl) return null;
      return renderAnchorLink(createElementImpl, props);
    };
  }
  if (typeof option === 'function') return option;
  return () => null;
}

function normalizeSession(option: DomSessionOption | undefined): SessionRuntime {
  if (option === undefined) return defaultSession();
  if (typeof option === 'string') {
    return {
      status: option,
      user: option === 'authenticated' ? {} : null,
      isGuest: false,
      retry: () => undefined,
      handlers: {},
    };
  }
  const status = option.status ?? 'anonymous';
  return {
    status,
    user: option.user ?? (status === 'authenticated' ? {} : null),
    isGuest: option.isGuest ?? false,
    retry: option.retry ?? (() => undefined),
    handlers: option.handlers ?? {},
  };
}

export function configureDomAppMocks(options: DomAppMockOptions = {}): void {
  state.search = options.search ?? {};
  state.params = options.params ?? {};
  state.link = resolveLinkOption(options.link);
  state.navigateImpl = options.navigate;
  state.query = options.query;
  state.infiniteQuery = options.infiniteQuery;
  state.mutation = options.mutation;
  state.session = normalizeSession(options.session);
  state.navigateCalls = [];
  state.capturedNavigate = null;
}

/** Accès en lecture aux captures de navigation et remise à zéro entre deux tests. */
export const domAppMock = {
  get navigateCalls(): unknown[] {
    return state.navigateCalls;
  },
  get capturedNavigate(): unknown {
    return state.capturedNavigate;
  },
  reset(): void {
    state.navigateCalls = [];
    state.capturedNavigate = null;
  },
};

function resolveHookStub(
  stub: DomHookStub | undefined,
  actual: ModuleRecord,
  name: string,
  args: unknown[],
): unknown {
  if (stub === undefined) {
    const realHook = actual[name];
    if (typeof realHook === 'function') {
      return (realHook as (...hookArgs: unknown[]) => unknown)(...args);
    }
    return undefined;
  }
  if (typeof stub === 'function') return stub(...args);
  return { ...stub };
}

function defaultUseSession(): unknown {
  const session = state.session;
  if (session.status === 'authenticated') {
    return {
      data: { user: session.user },
      isSuccess: true,
      isError: false,
      isFetching: false,
      refetch: async () => undefined,
    };
  }
  if (session.status === 'unavailable') {
    return {
      data: undefined,
      isSuccess: false,
      isError: true,
      isFetching: false,
      refetch: async () => {
        session.retry();
      },
    };
  }
  if (session.status === 'loading') {
    return {
      data: undefined,
      isSuccess: false,
      isError: false,
      isFetching: true,
      refetch: async () => undefined,
    };
  }
  return {
    data: null,
    isSuccess: true,
    isError: false,
    isFetching: false,
    refetch: async () => undefined,
  };
}

function defaultUseSessionState(): unknown {
  const session = state.session;
  switch (session.status) {
    case 'authenticated':
      return { status: 'authenticated', user: session.user ?? {}, isGuest: session.isGuest };
    case 'unavailable':
      return { status: 'unavailable', retry: session.retry };
    case 'loading':
      return { status: 'loading' };
    default:
      return { status: 'anonymous' };
  }
}

function runSessionHook(
  name: keyof DomSessionHandlers,
  fallback: () => unknown,
  args: unknown[],
): unknown {
  const handler = state.session.handlers[name];
  if (handler) return handler(...args);
  return fallback();
}

export async function installDomAppMocks(options: DomAppMockOptions = {}): Promise<void> {
  configureDomAppMocks(options);

  // Les paquets @tanstack ne sont déclarés que dans apps/web : on lit les
  // modules réels par leur chemin dans le workspace pour conserver tous leurs
  // exports quand on n'en remplace que quelques-uns. Les enregistrements sont
  // reposés à chaque appel pour réparer un éventuel mock partiel tiers.
  if (!actualRouter) {
    actualRouter = {
      ...((await import(`${webNodeModules}@tanstack/react-router`)) as ModuleRecord),
    };
  }
  if (!actualQuery) {
    actualQuery = { ...((await import(`${webNodeModules}@tanstack/react-query`)) as ModuleRecord) };
  }
  if (!createElementImpl) {
    const react = (await import('react')) as { createElement: CreateElement };
    createElementImpl = react.createElement;
  }

  const router = actualRouter;
  const query = actualQuery;

  mock.module('@tanstack/react-router', () => ({
    ...router,
    createFileRoute: (path: string) => (routeOptions: Record<string, unknown>) => ({
      ...routeOptions,
      id: path,
      fullPath: path,
      options: routeOptions,
      useSearch: () => state.search,
      useParams: () => state.params,
      useNavigate: () => runNavigate,
      useRouteContext: () => ({}),
      useLoaderData: () => undefined,
      useLoaderDeps: () => ({}),
    }),
    Link: (props: Record<string, unknown>) => state.link(props),
    Navigate: (props: Record<string, unknown>) => {
      state.capturedNavigate = props;
      return null;
    },
    useRouter: () => ({ navigate: runNavigate }),
    useNavigate: () => runNavigate,
    useSearch: () => state.search,
    useParams: () => state.params,
    useRouteContext: () => ({}),
    useLoaderData: () => undefined,
  }));
  mock.module('@tanstack/react-query', () => ({
    ...query,
    useQueryClient: () => queryClientStub,
    useQuery: (...args: unknown[]) => resolveHookStub(state.query, query, 'useQuery', args),
    useInfiniteQuery: (...args: unknown[]) =>
      resolveHookStub(state.infiniteQuery, query, 'useInfiniteQuery', args),
    useMutation: (...args: unknown[]) =>
      resolveHookStub(state.mutation, query, 'useMutation', args),
  }));
  mock.module('../../../../apps/web/src/lib/auth', () => domAuthModule);

  // `session` importe `getSession` depuis `lib/auth` : on le charge après avoir
  // posé le mock d'authentification complet pour que la liaison reste valide.
  if (!actualSession) {
    actualSession = { ...(await import('../../../../apps/web/src/lib/session')) };
  }
  const session = actualSession;
  mock.module('../../../../apps/web/src/lib/session', () => ({
    ...session,
    useSession: (...args: unknown[]) => runSessionHook('useSession', defaultUseSession, args),
    useInvalidateSession: (...args: unknown[]) =>
      runSessionHook('useInvalidateSession', () => () => undefined, args),
    useSessionState: (...args: unknown[]) =>
      runSessionHook('useSessionState', defaultUseSessionState, args),
    useSessionUser: (...args: unknown[]) =>
      runSessionHook(
        'useSessionUser',
        () =>
          state.session.status === 'authenticated' ? (state.session.user ?? undefined) : undefined,
        args,
      ),
  }));
}
