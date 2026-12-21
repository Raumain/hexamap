import { afterAll, beforeAll, describe, expect, it, mock } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { CIRCLES_ENABLED } from '@hexamap/shared';

// E43 — la route client `/cercles` est gardée par `beforeLoad`, et l'écran
// reste fonctionnel côté client derrière le commutateur. La réponse HTTP
// 404/noindex est couverte séparément par `static.spec.ts`.

GlobalRegistrator.register({ url: 'http://localhost/cercles' });

beforeAll(() => {
  mock.module('@tanstack/react-router', () => ({
    createFileRoute: () => (options: unknown) => ({ options }),
    notFound: () => ({ isNotFound: true }),
    isNotFound: (value: unknown) =>
      typeof value === 'object' &&
      value !== null &&
      (value as { isNotFound?: unknown }).isNotFound === true,
    Link: () => null,
    Navigate: () => null,
    useRouter: () => ({ navigate: async () => undefined }),
  }));
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

interface CerclesRouteModule {
  readonly Route: {
    readonly options: {
      readonly beforeLoad?: (args?: unknown) => unknown;
    };
  };
}

interface CerclesLibraryModule {
  readonly circleMeQueryOptions: { readonly queryKey: readonly unknown[] };
  readonly circleLeaderboardQueryOptions: (
    limit: number,
    offset: number,
  ) => { readonly queryKey: readonly unknown[] };
  readonly circleErrorMessage: (error: unknown) => string;
}

interface CerclesContentModule {
  readonly CERCLES: { readonly title: string };
}

describe('E43 — route et écran des Cercles', () => {
  it('lève notFound() dans beforeLoad quand le commutateur est désactivé', async () => {
    const routePath = '../../../apps/web/src/routes/cercles';
    const route: CerclesRouteModule = await import(routePath);
    const beforeLoad = route.Route.options.beforeLoad;
    expect(typeof beforeLoad).toBe('function');
    if (!beforeLoad) return;

    let caught: unknown;
    try {
      await beforeLoad();
    } catch (error) {
      caught = error;
    }

    if (CIRCLES_ENABLED) {
      expect(caught).toBeUndefined();
    } else {
      const marker = caught as { isNotFound?: unknown } | null;
      expect(marker?.isNotFound, 'beforeLoad lève notFound() de TanStack Router').toBe(true);
    }
  });

  it('conserve les requêtes, messages et copies de l’écran des Cercles', async () => {
    const libraryPath = '../../../apps/web/src/lib/cercles';
    const library: CerclesLibraryModule = await import(libraryPath);
    expect(library.circleMeQueryOptions.queryKey).toEqual(['circles', 'me']);
    expect(library.circleLeaderboardQueryOptions(10, 0).queryKey).toEqual([
      'circles',
      'leaderboard',
      10,
      0,
    ]);
    expect(typeof library.circleErrorMessage).toBe('function');

    const contentPath = '../../../apps/web/src/content/cercles';
    const content: CerclesContentModule = await import(contentPath);
    expect(content.CERCLES.title.length).toBeGreaterThan(0);
  });
});
