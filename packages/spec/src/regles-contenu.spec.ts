import { describe, expect, it } from 'bun:test';
import { RULES_HOME } from '../../../apps/web/src/content/rules';
import { CIRCLES_ENABLED } from '../../shared/src/circles';

// Les règles de l'accueil expliquent chaque salle en langage simple. Les
// notions clés doivent être dites sans jargon technique ni édition 2026.

const FORBIDDEN_JARGON = [
  /\bserveur\b/i,
  /\bapi\b/i,
  /\bcss\b/i,
  /\bseed\b/i,
  /\bcache\b/i,
  /\bp1\b/i,
  /\bhmac\b/i,
  /\breférentiel\b/i,
  /\bbase de données\b/i,
  /\bmigration\b/i,
  /\btechnique\b/i,
  /\bsystème\b/i,
  /\bédition 2026\b/i,
] as const;

function rulesHomeText(): string {
  return [
    RULES_HOME.eyebrow,
    RULES_HOME.title,
    RULES_HOME.subtitle,
    ...RULES_HOME.cards.flatMap((card) => [card.title, card.body, ...card.points, card.linkLabel]),
  ].join('\n');
}

describe('règles — contenu de la section « Règles des salles »', () => {
  it('explique les notions clés en langage simple', () => {
    const text = rulesHomeText();
    // « cartes différentes » et « Épiques, Légendaires et Mythiques » ne vivent
    // que dans la carte des Cercles, masquée tant que le commutateur est éteint.
    const phrases = [
      'ex æquo',
      '5 fragments',
      'Souhaitée',
      'charge bonus',
      ...(CIRCLES_ENABLED ? ['cartes différentes', 'Épiques, Légendaires et Mythiques'] : []),
    ];
    for (const phrase of phrases) {
      expect(text, `Les règles de l’accueil doivent expliquer « ${phrase} »`).toContain(phrase);
    }
  });

  it('montre la carte des Cercles si et seulement si le commutateur est actif', () => {
    const cerclesCards = RULES_HOME.cards.filter((card) => card.key === 'cercles');
    expect(cerclesCards).toHaveLength(CIRCLES_ENABLED ? 1 : 0);

    const titleCount = RULES_HOME.cards.filter((card) => card.title === 'Les Cercles').length;
    expect(titleCount).toBe(CIRCLES_ENABLED ? 1 : 0);
  });

  it('ne contient aucun jargon technique interdit', () => {
    const text = rulesHomeText();
    for (const pattern of FORBIDDEN_JARGON) {
      expect(text, `Jargon technique interdit dans les règles : ${pattern}`).not.toMatch(pattern);
    }
  });
});
