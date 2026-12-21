import { afterAll, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { applySeoHead, noindexHead, seoForPath } from '../../../apps/web/src/lib/seo';

// `og:url` d'une page `noindex` désigne la page courante, pas l'origine seule.
// Un chemin inconnu ou une salle derrière session retombait sur l'origine
// (`https://hexamap.example`) au lieu de son URL absolue.

GlobalRegistrator.register({ url: 'http://localhost/' });

afterAll(() => {
  GlobalRegistrator.unregister();
});

const ORIGIN = 'https://hexamap.example';

describe('SEO — og:url des pages noindex', () => {
  it('un chemin inconnu porte l’URL absolue du chemin, pas l’origine seule', () => {
    const descriptor = seoForPath('/route-inconnue', ORIGIN);

    expect(descriptor).not.toBeNull();
    expect(descriptor?.robots).toBe('noindex, nofollow');
    expect(descriptor?.canonical).toBeNull();
    expect(descriptor?.url).toBe(`${ORIGIN}/route-inconnue`);
    expect(descriptor?.url).not.toBe(ORIGIN);
  });

  it('une salle derrière session garde son propre chemin en og:url', () => {
    const descriptor = seoForPath('/login', ORIGIN);

    expect(descriptor?.robots).toBe('noindex, nofollow');
    expect(descriptor?.canonical).toBeNull();
    expect(descriptor?.url).toBe(`${ORIGIN}/login`);
  });

  it('noindexHead avec path et origin concatène les deux', () => {
    const descriptor = noindexHead({ title: 'Connexion', path: '/login', origin: ORIGIN });

    expect(descriptor.url).toBe(`${ORIGIN}/login`);
  });

  it('noindexHead sans path retombe sur le chemin du navigateur', () => {
    const descriptor = noindexHead({ title: 'La Vitrine — Hexamap' });

    expect(descriptor.url).toBe(`${window.location.origin}${window.location.pathname}`);
  });

  it('noindexHead garde url et canonical explicites quand ils sont fournis', () => {
    const shareUrl = `${ORIGIN}/partage/carte/abc`;
    const descriptor = noindexHead({ title: 'Carte partagée', canonical: shareUrl, url: shareUrl });

    expect(descriptor.url).toBe(shareUrl);
    expect(descriptor.canonical).toBe(shareUrl);
  });

  it('applySeoHead écrit og:url avec l’URL absolue de la page', () => {
    const descriptor = seoForPath('/route-inconnue', ORIGIN);
    expect(descriptor).not.toBeNull();
    if (descriptor === null) return;

    applySeoHead(descriptor);

    const ogUrl = document.head.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    expect(ogUrl?.getAttribute('content')).toBe(`${ORIGIN}/route-inconnue`);
  });
});
