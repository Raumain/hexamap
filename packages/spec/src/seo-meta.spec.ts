import { describe, expect, it } from 'bun:test';
import { SEO_COMMUNE_LIMIT, SEO_PAGES, seoPageForPath, sitemapPaths } from '@hexamap/shared';

// I-005 — la table des métadonnées partagée (`packages/shared/src/seo-meta.ts`).
// Module pur : aucune base, aucun `process.env`. Elle verrouille la forme des
// pages indexables et la frontière du sitemap, pas le rendu du navigateur — ce
// dernier vit dans `seo.spec.ts` (intégration) et dans le banc E2E.

describe('I-005 — la table SEO partagée', () => {
  const indexable = SEO_PAGES.filter((page) => page.indexable);

  it('chaque page indexable porte un titre non vide de 60 caractères au plus', () => {
    expect(indexable.length).toBeGreaterThan(0);
    for (const page of indexable) {
      expect(page.title.trim().length, `${page.path} : titre vide`).toBeGreaterThan(0);
      expect(page.title.length, `${page.path} : titre trop long`).toBeLessThanOrEqual(60);
    }
  });

  it('chaque page indexable porte une description de 50 à 160 caractères', () => {
    for (const page of indexable) {
      expect(
        page.description.length,
        `${page.path} : description trop courte`,
      ).toBeGreaterThanOrEqual(50);
      expect(page.description.length, `${page.path} : description trop longue`).toBeLessThanOrEqual(
        160,
      );
    }
  });

  it('aucun titre indexable n’est dupliqué', () => {
    const titles = indexable.map((page) => page.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('aucune description indexable n’est dupliquée', () => {
    const descriptions = indexable.map((page) => page.description);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it('une vitrine rend un descripteur générique et indexable', () => {
    const page = seoPageForPath('/players/abc123');
    expect(page).not.toBeNull();
    expect(page?.indexable).toBe(true);
    expect(page?.path).toBe('/players/:id');
  });

  it('un chemin inconnu ne rend aucun descripteur', () => {
    expect(seoPageForPath('/inexistant')).toBeNull();
  });

  it('reconnaît une page commune avec un descripteur de repli propre', () => {
    expect(SEO_COMMUNE_LIMIT).toBe(500);

    for (const path of ['/communes/99001', '/communes/2A004']) {
      const page = seoPageForPath(path);
      expect(page, path).not.toBeNull();
      expect(page?.path).toBe('/communes/:code');
      expect(page?.indexable).toBe(true);
      expect(page?.title.trim().length).toBeGreaterThan(0);
      expect(page?.title.length).toBeLessThanOrEqual(60);
      expect(page?.description.length).toBeGreaterThanOrEqual(50);
      expect(page?.description.length).toBeLessThanOrEqual(160);
    }
    // Une URL de commune n'est jamais un chemin fixe du sitemap.
    expect(sitemapPaths().some((path) => path.startsWith('/communes'))).toBe(false);
  });

  it('le sitemap ne contient que des pages indexables fixes', () => {
    const paths = sitemapPaths();

    for (const forbidden of ['/home', '/login', '/releve']) {
      expect(paths, `${forbidden} ne s’indexe pas`).not.toContain(forbidden);
    }
    expect(paths.some((path) => path.startsWith('/api/'))).toBe(false);
    expect(paths.some((path) => path.startsWith('/blasons/'))).toBe(false);
    expect(paths.some((path) => path.includes(':'))).toBe(false);

    // Le sitemap suit l'ordre de la table : `/` d'abord, puis les pages
    // publiques déclarées.
    expect(paths[0]).toBe('/');
    expect(paths).toContain('/decouverte');
    expect(paths).toContain('/regles');
    expect(paths).toContain('/rarete');
    expect(paths).toContain('/mentions-legales');
    expect(paths).toContain('/confidentialite');
  });
});
