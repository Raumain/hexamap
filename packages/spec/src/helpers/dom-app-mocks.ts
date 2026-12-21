// Mocks partagés des modules applicatifs pour les specs DOM.
//
// Bun ne défait pas `mock.module` avec `mock.restore()` : un mock posé par un
// fichier reste actif pour les suivants. Les specs qui chargent les routes web
// installent donc les mêmes mocks complets, dérivés des modules réels quand ils
// n'ont pas d'effet de bord, afin que l'ordre d'exécution soit indifférent.

import { mock } from 'bun:test';
import { domAuthModule } from './dom-auth-mock';

type ModuleRecord = Record<string, unknown>;
type ActualSession = typeof import('../../../../apps/web/src/lib/session');

interface DomRouterOptions {
  navigate: (options?: unknown) => Promise<void>;
}

interface DomAppMockOptions {
  /** Valeur rendue par `useSearch` et `Route.useSearch` pour le fichier courant. */
  search?: Record<string, unknown>;
}

const webNodeModules = new URL('../../../../apps/web/node_modules/', import.meta.url).href;

const routerState: { search: Record<string, unknown> } = { search: {} };

const routerStub: DomRouterOptions = {
  navigate: async () => undefined,
};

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
let actualSession: ActualSession | null = null;

export async function installDomAppMocks(options: DomAppMockOptions = {}): Promise<void> {
  routerState.search = options.search ?? {};

  // Les paquets @tanstack ne sont déclarés que dans apps/web : on lit les
  // modules réels par leur chemin dans le workspace pour conserver tous leurs
  // exports quand on n'en remplace que quelques-uns.
  actualRouter ??= (await import(`${webNodeModules}@tanstack/react-router`)) as ModuleRecord;
  actualQuery ??= (await import(`${webNodeModules}@tanstack/react-query`)) as ModuleRecord;

  const router = actualRouter;
  const query = actualQuery;

  mock.module('@tanstack/react-router', () => ({
    ...router,
    createFileRoute: (path: string) => (routeOptions: Record<string, unknown>) => ({
      ...routeOptions,
      id: path,
      fullPath: path,
      options: routeOptions,
      useSearch: () => routerState.search,
      useParams: () => ({}),
      useNavigate: () => routerStub.navigate,
    }),
    Link: () => null,
    Navigate: () => null,
    useRouter: () => routerStub,
    useSearch: () => routerState.search,
  }));
  mock.module('@tanstack/react-query', () => ({
    ...query,
    useQueryClient: () => queryClientStub,
  }));
  mock.module('../../../../apps/web/src/lib/auth', () => domAuthModule);

  // `session` importe `getSession` depuis `lib/auth` : on le charge après avoir
  // posé le mock d'authentification complet pour que la liaison reste valide.
  actualSession ??= await import('../../../../apps/web/src/lib/session');
  const session = actualSession;
  mock.module('../../../../apps/web/src/lib/session', () => ({
    ...session,
    useSession: () => ({ data: null, isSuccess: true }),
    useInvalidateSession: () => () => undefined,
    useSessionState: () => ({ status: 'anonymous' }),
    useSessionUser: () => undefined,
  }));
}
