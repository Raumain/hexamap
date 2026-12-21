import { describe, expect, it } from 'bun:test';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CIRCLES_ENABLED,
  isClientRoute,
  SEO_PAGES,
  seoPageForPath,
  sitemapPaths,
} from '@hexamap/shared';

// Les routes clientes sont l'unique liste que le serveur consulte pour le repli
// SPA (404 strict). Cette spec compare cette liste manuelle aux fichiers réels
// de `apps/web/src/routes/*.tsx` pour qu'une nouvelle route ne puisse plus être
// oubliée et répondre 404.

const ROUTES_DIR = fileURLToPath(new URL('../../../apps/web/src/routes', import.meta.url));

interface RouteFile {
  file: string;
  /** Chemin TanStack concret (paramètres remplacés par un segment factice). */
  path: string;
  dynamic: boolean;
  isIndex: boolean;
}

/**
 * Traduit un nom de fichier TanStack en chemin de route :
 * - les suffixes `_` (routes hors hiérarchie) sont retirés ;
 * - `index` final désigne le chemin du répertoire parent ;
 * - `$param` devient un segment non vide.
 */
function routeFromFile(file: string): RouteFile {
  const base = file.replace(/\.tsx$/, '');
  const segments = base
    .split('.')
    .map((segment) => (segment.endsWith('_') ? segment.slice(0, -1) : segment));
  const isIndex = segments.at(-1) === 'index';
  if (isIndex) {
    segments.pop();
  }
  const dynamic = segments.some((segment) => segment.startsWith('$'));
  const concreteSegments = segments.map((segment) =>
    segment.startsWith('$') ? `exemple${segment.slice(1)}` : segment,
  );
  const path = `/${concreteSegments.join('/')}`;
  return { file, path, dynamic, isIndex };
}

const routeFiles = readdirSync(ROUTES_DIR)
  .filter((file) => file.endsWith('.tsx') && file !== '__root.tsx')
  .sort()
  .map(routeFromFile);

const staticRoutes = routeFiles.filter((route) => !route.dynamic);
const dynamicRoutes = routeFiles.filter((route) => route.dynamic);

describe('parité — routes TanStack et liste clientes', () => {
  it('lit au moins une route statique et une route dynamique', () => {
    expect(staticRoutes.length).toBeGreaterThan(0);
    expect(dynamicRoutes.length).toBeGreaterThan(0);
  });

  it('chaque route statique de apps/web/src/routes est reconnue par isClientRoute', () => {
    for (const route of staticRoutes) {
      if (route.path === '/cercles' && !CIRCLES_ENABLED) {
        expect(isClientRoute(route.path), 'E43 — /cercles masquée hors liste cliente').toBe(false);
        continue;
      }
      expect(isClientRoute(route.path), `${route.file} → ${route.path}`).toBe(true);
      // TanStack émet aussi la variante à barre finale pour une route d'index.
      if (route.isIndex && route.path !== '/') {
        expect(isClientRoute(`${route.path}/`), `${route.file} → ${route.path}/`).toBe(true);
      }
    }
  });

  it('chaque route dynamique connue est reconnue, sans accepter de segment surnuméraire', () => {
    for (const route of dynamicRoutes) {
      expect(isClientRoute(route.path), `${route.file} → ${route.path}`).toBe(true);
      expect(
        isClientRoute(`${route.path}/surnumeraire`),
        `${route.file} ne doit pas accepter de segment en trop`,
      ).toBe(false);
    }
  });

  it('les routes ajoutées par C34 sont reconnues', () => {
    expect(isClientRoute('/mot-de-passe-oublie')).toBe(true);
    expect(isClientRoute('/reinitialisation')).toBe(true);
  });

  // `/home` redirige vers `/` et `/dictionnaire` est une route de
  // développement (404 en production) : aucune des deux n'a de descripteur.
  const SEO_EXEMPT = new Set(['/home', '/dictionnaire']);

  it('chaque route statique non exemptée porte un descripteur SEO_PAGES cohérent', () => {
    for (const route of staticRoutes) {
      if (SEO_EXEMPT.has(route.path)) {
        continue;
      }
      if (route.path === '/cercles' && !CIRCLES_ENABLED) {
        expect(seoPageForPath(route.path), 'E43 — /cercles sans descripteur SEO').toBeNull();
        continue;
      }
      const page = seoPageForPath(route.path);
      expect(page, `${route.path} doit avoir un descripteur`).not.toBeNull();
      expect(page?.path, `${route.path} : chemin du descripteur`).toBe(route.path);
      expect(page?.title.trim().length, `${route.path} : titre vide`).toBeGreaterThan(0);
      expect(page?.description.trim().length, `${route.path} : description vide`).toBeGreaterThan(
        0,
      );
    }
  });

  it('C34 — les routes de mot de passe ont un descripteur noindex', () => {
    const routes: readonly (readonly [string, string])[] = [
      ['/mot-de-passe-oublie', 'Mot de passe oublié — Hexamap'],
      ['/reinitialisation', 'Réinitialiser le mot de passe — Hexamap'],
    ];

    for (const [path, title] of routes) {
      const page = seoPageForPath(path);
      expect(page, `${path} doit avoir un descripteur`).not.toBeNull();
      expect(page?.path).toBe(path);
      expect(page?.indexable, `${path} ne s’indexe jamais`).toBe(false);
      expect(page?.title).toBe(title);
      expect(page?.description.endsWith('.')).toBe(true);
      expect(sitemapPaths(), `${path} ne s’indexe pas`).not.toContain(path);
    }
  });

  it('chaque entrée fixe de SEO_PAGES est une route cliente reconnue', () => {
    const fixedPages = SEO_PAGES.filter(
      (page) => !page.path.endsWith('/') && !page.path.includes(':'),
    );
    expect(fixedPages.length).toBeGreaterThan(0);
    for (const page of fixedPages) {
      expect(isClientRoute(page.path), `SEO_PAGES ${page.path}`).toBe(true);
    }
  });
});
