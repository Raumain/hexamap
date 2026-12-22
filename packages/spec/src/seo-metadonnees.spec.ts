import { describe, expect, it } from 'bun:test';
import { noindexHead, publicHead, seoForPath } from '../../../apps/web/src/lib/seo';

// I-005 — la table des métadonnées ne fige aucune origine : chaque descripteur
// reçoit l'origine servie en paramètre, et une salle privée ne désigne aucune
// originale. Ces contrôles sont purs, sans navigateur.

const TEST_ORIGIN = 'https://exemple.test';

describe('I-005 — la table des métadonnées ne fige aucune origine', () => {
  it('décrit /rarete comme indexable avec sa canonique sur l’origine servie', () => {
    const publicPage = seoForPath('/rarete', TEST_ORIGIN);
    expect(publicPage?.robots).toContain('index');
    expect(publicPage?.canonical).toBe(`${TEST_ORIGIN}/rarete`);
  });

  it('rend /regles et /decouverte indexables avec leur canonique', () => {
    for (const path of ['/regles', '/decouverte']) {
      const page = seoForPath(path, TEST_ORIGIN);
      expect(page?.robots, path).toContain('index');
      expect(page?.canonical, path).toBe(`${TEST_ORIGIN}${path}`);
    }
  });

  it('refuse l’indexation de /collection et ne désigne aucune originale', () => {
    const privatePage = seoForPath('/collection', TEST_ORIGIN);
    expect(privatePage?.robots).toContain('noindex');
    expect(privatePage?.canonical).toBeNull();
  });

  it('ne fixe rien pour la vitrine /players/quelquun', () => {
    expect(seoForPath('/players/quelquun', TEST_ORIGIN)).toBeNull();
  });

  it('marque /inexistant en noindex', () => {
    expect(seoForPath('/inexistant', TEST_ORIGIN)?.robots).toContain('noindex');
  });

  it('concatène l’origine dans publicHead et laisse canonical nul dans noindexHead', () => {
    const descriptor = publicHead({
      title: 'Titre',
      description: 'Description',
      path: '/x',
      origin: TEST_ORIGIN,
    });
    expect(descriptor.canonical).toBe(`${TEST_ORIGIN}/x`);
    expect(noindexHead({ title: 'Titre' }).canonical).toBeNull();
  });
});
