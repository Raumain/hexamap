import { afterAll, afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { shareCardMeta } from '@hexamap/shared';
import { applySeoHead } from '../../../apps/web/src/lib/seo';
import { shareImage, shareTextWithUrl } from '../../../apps/web/src/lib/share';

// C31 — la page partagée d'une carte écrit son propre `<head>` (Open Graph et
// Twitter compris) et le partage natif transmet l'URL canonique de la carte.

GlobalRegistrator.register({ url: 'http://localhost/' });

const ORIGIN = 'http://localhost';
const CARD_URL = `${ORIGIN}/partage/carte/card-1`;
const OG_IMAGE = `${ORIGIN}/api/v1/og/cartes/card-1`;

function metaContent(attribute: 'name' | 'property', key: string): string | null {
  return (
    document.head
      .querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
      ?.getAttribute('content') ?? null
  );
}

beforeEach(() => {
  document.head.innerHTML = '';
});

afterEach(() => {
  document.head.innerHTML = '';
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

describe('C31 — les balises Open Graph et Twitter de la page partagée', () => {
  function sharedDescriptor() {
    const meta = shareCardMeta({
      cardId: 'card-1',
      nom: 'Bretagne',
      categoryLabel: 'Région',
      rarityLabel: 'Mythique',
      score: 900,
      pseudo: 'Camille',
    });
    return {
      title: meta.title,
      description: meta.description,
      canonical: CARD_URL,
      robots: 'noindex, nofollow',
      url: CARD_URL,
      ogImage: OG_IMAGE,
      ogImageAlt: meta.ogImageAlt ?? 'Carte Hexamap',
    };
  }

  it('met à jour title, canonical et les balises sociales', () => {
    const descriptor = sharedDescriptor();
    applySeoHead(descriptor);

    expect(document.title).toBe(descriptor.title);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      CARD_URL,
    );
    expect(metaContent('name', 'robots')).toBe('noindex, nofollow');
    expect(metaContent('property', 'og:title')).toBe(descriptor.title);
    expect(metaContent('property', 'og:description')).toBe(descriptor.description);
    expect(metaContent('property', 'og:url')).toBe(CARD_URL);
    expect(metaContent('property', 'og:image')).toBe(OG_IMAGE);
    expect(metaContent('property', 'og:image:alt')).toBe(descriptor.ogImageAlt);
    expect(metaContent('name', 'twitter:title')).toBe(descriptor.title);
    expect(metaContent('name', 'twitter:description')).toBe(descriptor.description);
    expect(metaContent('name', 'twitter:image')).toBe(OG_IMAGE);
    expect(metaContent('name', 'twitter:image:alt')).toBe(descriptor.ogImageAlt);
  });

  it('deux applications successives ne dupliquent aucune balise', () => {
    const descriptor = sharedDescriptor();
    applySeoHead(descriptor);
    applySeoHead(descriptor);

    expect(document.head.querySelectorAll('title').length).toBe(1);
    expect(document.head.querySelectorAll('link[rel="canonical"]').length).toBe(1);
    expect(document.head.querySelectorAll('meta[property="og:image"]').length).toBe(1);
    expect(document.head.querySelectorAll('meta[property="og:title"]').length).toBe(1);
    expect(document.head.querySelectorAll('meta[property="og:url"]').length).toBe(1);
    expect(document.head.querySelectorAll('meta[name="twitter:image"]').length).toBe(1);
    expect(document.head.querySelectorAll('meta[name="description"]').length).toBe(1);
  });

  it('la description met à jour une balise déjà présente au lieu d’en ajouter une', () => {
    const existing = document.createElement('meta');
    existing.setAttribute('name', 'description');
    existing.setAttribute('content', 'ancienne description');
    document.head.append(existing);

    applySeoHead(sharedDescriptor());

    expect(document.head.querySelectorAll('meta[name="description"]').length).toBe(1);
    expect(metaContent('name', 'description')).toContain('Bretagne');
  });
});

describe('C31 — le texte partagé porte l’URL sans la dupliquer', () => {
  it('ajoute l’URL quand elle est absente', () => {
    const result = shareTextWithUrl('Bretagne — carte Hexamap', CARD_URL);
    expect(result).toContain('Bretagne — carte Hexamap');
    expect(result).toContain(CARD_URL);
  });

  it('ne duplique pas une URL déjà contenue dans le texte', () => {
    const text = `Bretagne — carte Hexamap → ${CARD_URL}`;
    expect(shareTextWithUrl(text, CARD_URL)).toBe(text);
  });

  it('une URL vide laisse le texte intact', () => {
    const text = 'Bretagne — carte Hexamap';
    expect(shareTextWithUrl(text, '')).toBe(text);
    expect(shareTextWithUrl(text, '   ')).toBe(text);
  });
});

describe('C31 — shareImage transmet l’URL au partage natif', () => {
  interface ShareCapture {
    data: ShareData | null;
  }

  async function withStubbedShare(run: (capture: ShareCapture) => Promise<void>): Promise<void> {
    const originalCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
    const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');
    const capture: ShareCapture = { data: null };

    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data: ShareData) => Array.isArray(data.files) && data.files.length === 1,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        capture.data = data;
      },
    });

    try {
      await run(capture);
    } finally {
      if (originalCanShare === undefined) {
        Reflect.deleteProperty(navigator, 'canShare');
      } else {
        Object.defineProperty(navigator, 'canShare', originalCanShare);
      }
      if (originalShare === undefined) {
        Reflect.deleteProperty(navigator, 'share');
      } else {
        Object.defineProperty(navigator, 'share', originalShare);
      }
    }
  }

  function cardFile(): File {
    return new File(['image'], 'hexamap-bretagne.png', { type: 'image/png' });
  }

  function urlOccurrences(data: ShareData | null, url: string): number {
    const text = data?.text ?? '';
    const field = data?.url ?? '';
    return text.split(url).length - 1 + field.split(url).length - 1;
  }

  it('retourne shared et transmet url une seule fois quand le texte ne la porte pas', async () => {
    await withStubbedShare(async (capture) => {
      const outcome = await shareImage(
        cardFile(),
        'Bretagne — carte Hexamap',
        'Une carte Hexamap',
        CARD_URL,
      );

      expect(outcome).toBe('shared');
      expect(capture.data?.url).toBe(CARD_URL);
      expect(capture.data?.title).toBe('Une carte Hexamap');
      expect(capture.data?.text).toBe('Bretagne — carte Hexamap');
      expect(urlOccurrences(capture.data, CARD_URL)).toBe(1);
      expect(capture.data?.files?.length).toBe(1);
    });
  });

  it('un texte qui porte déjà l’URL est transmis tel quel, sans champ url', async () => {
    await withStubbedShare(async (capture) => {
      const text = `Bretagne — carte Hexamap → ${CARD_URL}`;
      const outcome = await shareImage(cardFile(), text, 'Une carte Hexamap', CARD_URL);

      expect(outcome).toBe('shared');
      expect(capture.data?.url).toBeUndefined();
      expect(capture.data?.text).toBe(text);
      expect(urlOccurrences(capture.data, CARD_URL)).toBe(1);
    });
  });

  it('une URL vide ne transmet aucun champ url', async () => {
    await withStubbedShare(async (capture) => {
      const outcome = await shareImage(
        cardFile(),
        'Bretagne — carte Hexamap',
        'Une carte Hexamap',
        '   ',
      );

      expect(outcome).toBe('shared');
      expect(capture.data?.url).toBeUndefined();
      expect(capture.data?.text).toBe('Bretagne — carte Hexamap');
    });
  });

  it('une annulation du joueur reste cancelled', async () => {
    const originalCanShare = Object.getOwnPropertyDescriptor(navigator, 'canShare');
    const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data: ShareData) => Array.isArray(data.files) && data.files.length === 1,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => {
        throw new DOMException('Annulé', 'AbortError');
      },
    });
    try {
      const outcome = await shareImage(cardFile(), 'Bretagne', 'Une carte Hexamap', CARD_URL);
      expect(outcome).toBe('cancelled');
    } finally {
      if (originalCanShare === undefined) {
        Reflect.deleteProperty(navigator, 'canShare');
      } else {
        Object.defineProperty(navigator, 'canShare', originalCanShare);
      }
      if (originalShare === undefined) {
        Reflect.deleteProperty(navigator, 'share');
      } else {
        Object.defineProperty(navigator, 'share', originalShare);
      }
    }
  });
});
