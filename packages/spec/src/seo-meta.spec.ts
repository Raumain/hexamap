import { describe, expect, it } from 'bun:test';
import {
  CIRCLES_ENABLED,
  isClientRoute,
  palmaresArchiveUnavailableMeta,
  playerShowcaseMeta,
  playerUnavailableMeta,
  SEO_PAGES,
  seoPageForPath,
  sitemapPaths,
} from '@hexamap/shared';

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

  it('une vitrine non résolue rend un descripteur générique et non indexable', () => {
    const page = seoPageForPath('/players/abc123');
    expect(page).not.toBeNull();
    expect(page?.indexable).toBe(false);
    expect(page?.path).toBe('/players/:id');
  });

  it('une vitrine publique nomme le joueur et reste indexable', () => {
    const page = playerShowcaseMeta('Camille');
    expect(page.path).toBe('/players/:id');
    expect(page.indexable).toBe(true);
    expect(page.title).toBe('La collection de Camille — Hexamap');
    expect(page.title).toContain('Camille');
    expect(page.title.length).toBeLessThanOrEqual(60);
    expect(page.description).toContain('Camille');
    expect(page.description.length).toBeGreaterThanOrEqual(50);
    expect(page.description.length).toBeLessThanOrEqual(160);
  });

  it('une vitrine indisponible ne s’indexe jamais', () => {
    const page = playerUnavailableMeta();
    expect(page.path).toBe('/players/:id');
    expect(page.indexable).toBe(false);
    expect(page.title).toBe('La Vitrine — Hexamap');
    expect(page.description.trim().length).toBeGreaterThan(0);
  });

  it('un chemin inconnu ne rend aucun descripteur', () => {
    expect(seoPageForPath('/inexistant')).toBeNull();
  });

  it('C31 — une page partagée de carte est reconnue, non indexable et routée côté client', () => {
    const page = seoPageForPath('/partage/carte/abc');
    expect(page).not.toBeNull();
    expect(page?.indexable).toBe(false);
    expect(isClientRoute('/partage/carte/abc')).toBe(true);
  });

  it('C29 — une archive à libellé valide est indexable, sinon aucun descripteur', () => {
    const archive = seoPageForPath('/archives/palmares/2026-W49');
    expect(archive?.indexable).toBe(true);
    expect(seoPageForPath('/archives/palmares/2026-W54')).toBeNull();
    expect(seoPageForPath('/archives/palmares/libelle-invalide')).toBeNull();

    const unavailable = palmaresArchiveUnavailableMeta();
    expect(unavailable.indexable).toBe(false);
    expect(unavailable.title).toBe('Archive introuvable — Hexamap');
  });

  it('C29 — la liste des routes clientes couvre les salles et paramètres du routeur', () => {
    for (const path of [
      '/',
      '/collection',
      '/rarete',
      '/archives/palmares',
      '/archives/palmares/2026-W49',
      '/regions',
      '/regions/84',
      '/departements/2A',
      '/players/abc',
      '/card/xyz',
      '/tickets/xyz',
      '/dictionnaire/REGION/84',
      '/market/mine',
      '/boutique/succes',
      '/mot-de-passe-oublie',
      '/reinitialisation',
    ]) {
      expect(isClientRoute(path), path).toBe(true);
    }
    const hiddenPaths = [
      '/route-inconnue',
      '/regions/a/b',
      '/archives/palmares/a/b',
      '/inconnu',
      '/defis',
    ];
    if (!CIRCLES_ENABLED) hiddenPaths.push('/cercles');
    for (const path of hiddenPaths) {
      expect(isClientRoute(path), path).toBe(false);
    }
  });

  // ROADMAP A10 — les salles derrière session ajoutées à la table (hors
  // `/defis`, retirée par E42, et `/cercles`, masquée par E43). Sans
  // descripteur, le client et le serveur retombaient sur « Page introuvable ».
  it('A10 — chaque salle privée porte un descripteur noindex avec son titre', () => {
    const rooms: readonly (readonly [string, string])[] = [
      ['/atelier', 'L’Atelier — Hexamap'],
      ['/quetes', 'Les Quêtes — Hexamap'],
      ...(CIRCLES_ENABLED ? ([['/cercles', 'Les Cercles — Hexamap']] as const) : []),
      ['/patrimoine', 'Le Patrimoine — Hexamap'],
      ['/souhaits', 'Mes Souhaits — Hexamap'],
    ];

    for (const [path, title] of rooms) {
      const page = seoPageForPath(path);
      expect(page, `${path} doit avoir un descripteur`).not.toBeNull();
      expect(page?.indexable, `${path} ne s’indexe jamais`).toBe(false);
      expect(page?.title, `${path} : titre`).toBe(title);
      expect(page?.description.trim().length, `${path} : description vide`).toBeGreaterThan(0);
      expect(page?.description.endsWith('.'), `${path} : description ponctuée`).toBe(true);
    }
  });

  it('A10 — les salles privées n’entrent jamais dans le sitemap', () => {
    const paths = sitemapPaths();

    for (const forbidden of [
      '/atelier',
      '/quetes',
      '/defis',
      '/cercles',
      '/patrimoine',
      '/souhaits',
    ]) {
      expect(paths, `${forbidden} ne s’indexe pas`).not.toContain(forbidden);
    }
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
