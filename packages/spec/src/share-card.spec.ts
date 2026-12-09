import { describe, expect, it } from 'bun:test';
import {
  CARD_SHARE_HEIGHT,
  CARD_SHARE_MIME,
  CARD_SHARE_WIDTH,
  type CardShareFacts,
  cardShareDescription,
  cardShareFileName,
  cardShareInvitation,
  RARITY,
  RARITY_LABELS,
} from '@hexamap/shared';

const URL = 'https://hexamap.test/card/e2e-c-1';

function facts(overrides: Partial<CardShareFacts> = {}): CardShareFacts {
  return {
    nom: 'Château-Thierry',
    categoryLabel: 'Commune',
    rarity: 'RARE',
    score: 1_600,
    ...overrides,
  };
}

describe('Partage d’une carte §4.11 — la géométrie de l’image', () => {
  it('une image de 1080 × 1350 en PNG', () => {
    expect(CARD_SHARE_WIDTH).toBe(1080);
    expect(CARD_SHARE_HEIGHT).toBe(1350);
    expect(CARD_SHARE_MIME).toBe('image/png');
  });
});

describe('Partage d’une carte §4.11 — le nom de fichier', () => {
  it('décompose les diacritiques et retire les apostrophes', () => {
    const cases: Array<[string, string]> = [
      ['Château-Thierry', 'hexamap-chateau-thierry.png'],
      ['L’Haÿ-les-Roses', 'hexamap-l-hay-les-roses.png'],
      ['Saint-Étienne', 'hexamap-saint-etienne.png'],
    ];
    for (const [nom, expected] of cases) {
      expect(cardShareFileName(nom)).toBe(expected);
    }
  });

  it('compacte les séparateurs en un seul tiret', () => {
    expect(cardShareFileName('  Rue   de--la   Paix ')).toBe('hexamap-rue-de-la-paix.png');
  });

  it('tronque un nom long à 60 caractères sans finir par un tiret', () => {
    const long = `${'a'.repeat(59)}-${'b'.repeat(10)}`;
    const name = cardShareFileName(long);
    expect(name).toBe(`hexamap-${'a'.repeat(59)}.png`);
    const slug = name.slice('hexamap-'.length, -'.png'.length);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('un nom vide ou hostile rend toujours le nom de repli', () => {
    for (const nom of ['', '..', '///', '   ']) {
      expect(cardShareFileName(nom)).toBe('hexamap-carte.png');
    }
  });

  it('aucun nom de fichier ne porte de barre oblique ni d’espace', () => {
    const noms = ['Château-Thierry', 'L’Haÿ-les-Roses', '..', '///', 'Rue de la Paix', ''];
    for (const nom of noms) {
      const name = cardShareFileName(nom);
      expect(name).not.toContain('/');
      expect(name).not.toContain(' ');
      expect(name).toMatch(/^hexamap-[a-z0-9-]*\.png$/);
    }
  });
});

describe('Partage d’une carte §4.11 — l’invitation', () => {
  it('nomme le lieu, sa catégorie, sa rareté et son score', () => {
    const text = cardShareInvitation(facts(), URL);
    expect(text).toContain('Château-Thierry');
    expect(text).toContain('Commune');
    expect(text).toContain(RARITY_LABELS.RARE);
    // Le format français groupe les milliers par une espace fine insécable.
    expect(text).toMatch(/1[\s\u00a0\u202f]600 pts/);
    expect(text).toContain('Hexamap');
    expect(text.endsWith(`→ ${URL}`)).toBe(true);
  });

  it('un nom sans arobase n’en fait pas apparaître', () => {
    expect(cardShareInvitation(facts(), URL)).not.toContain('@');
  });
});

describe('Partage d’une carte §4.11 — la description', () => {
  it('nomme la carte sans URL ni arobase', () => {
    const text = cardShareDescription(facts());
    expect(text.startsWith('Commune — ')).toBe(true);
    expect(text).toContain('« Château-Thierry »');
    expect(text).toContain(RARITY_LABELS.RARE);
    expect(text).toMatch(/1[\s\u00a0\u202f]600 pts/);
    expect(text.endsWith('.')).toBe(true);
    expect(text).not.toContain('@');
    expect(text).not.toContain(URL);
  });

  it('un nom qui porte une arobase ne fuite pas', () => {
    const text = cardShareDescription(facts({ nom: 'Rue joueur@example.com' }));
    expect(text).not.toContain('@');
    expect(text).not.toContain('example.com');
    expect(text).toContain('une carte Hexamap');
  });
});

describe('Partage d’une carte §4.11 — les six raretés', () => {
  it('chaque rareté porte son libellé exact', () => {
    for (const rarity of RARITY) {
      const invitation = cardShareInvitation(facts({ rarity }), URL);
      const description = cardShareDescription(facts({ rarity }));
      expect(invitation).toContain(RARITY_LABELS[rarity]);
      expect(description).toContain(RARITY_LABELS[rarity]);
    }
  });
});
