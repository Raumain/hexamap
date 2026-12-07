import { describe, expect, it } from 'bun:test';
import {
  countActiveTradeFilters,
  EMPTY_TRADE_PICKER,
  filterTradeCards,
  sortTradeCards,
  TRADE_SORTS,
  type TradePickerCard,
  type TradePickerState,
} from '../../../apps/web/src/lib/trade-picker';

/**
 * Le sélecteur du troc est pur : aucun serveur, aucune base. Le contrat verrouillé
 * ici est celui du navigateur — la route rend toute la collection libre, et
 * c'est cette couche qui cherche, filtre et trie sans redemander au serveur.
 */

const CARDS: TradePickerCard[] = [
  {
    id: 'a',
    nom: 'Étienne',
    category: 'COMMUNE',
    rarity: 'MYTHIQUE',
    refCode: '75056',
    score: 2600,
  },
  {
    id: 'b',
    nom: 'Marcel',
    category: 'RUE',
    rarity: 'COMMUNE',
    refCode: '4711',
    score: 600,
  },
  {
    id: 'c',
    nom: 'Bordeaux',
    category: 'DEPARTEMENT',
    rarity: 'RARE',
    refCode: '33',
    score: 1600,
  },
  {
    id: 'd',
    nom: 'Anne',
    category: 'REGION',
    rarity: 'EPIQUE',
    refCode: '11',
    score: 1600,
  },
];

function withState(patch: Partial<TradePickerState>): TradePickerState {
  return { ...EMPTY_TRADE_PICKER, ...patch };
}

describe('Troc — sélecteur : recherche et filtres', () => {
  it('cherche par nom en ignorant accents et casse', () => {
    const shown = filterTradeCards(CARDS, withState({ q: 'ETIENNE' }));
    expect(shown.map((card) => card.id)).toEqual(['a']);
  });

  it('cherche un nom accentué par sa forme sans accent', () => {
    const shown = filterTradeCards(CARDS, withState({ q: 'bordeaux' }));
    expect(shown.map((card) => card.id)).toEqual(['c']);
  });

  it('cherche par code pour une commune, un département ou une région', () => {
    expect(filterTradeCards(CARDS, withState({ q: '75056' })).map((card) => card.id)).toEqual([
      'a',
    ]);
    expect(filterTradeCards(CARDS, withState({ q: '33' })).map((card) => card.id)).toEqual(['c']);
  });

  it('ne cherche jamais une rue par son identifiant interne', () => {
    // Même règle que le Cadastre : le `refCode` d'une rue est un identifiant
    // d'odonyme, jamais un code public — une rue ne se cherche que par son nom.
    expect(filterTradeCards(CARDS, withState({ q: '4711' }))).toEqual([]);
  });

  it('filtre par catégorie', () => {
    const shown = filterTradeCards(CARDS, withState({ categorie: ['REGION', 'RUE'] }));
    expect(shown.map((card) => card.id)).toEqual(['b', 'd']);
  });

  it('filtre par rareté', () => {
    const shown = filterTradeCards(CARDS, withState({ rarete: ['MYTHIQUE', 'RARE'] }));
    expect(shown.map((card) => card.id)).toEqual(['a', 'c']);
  });

  it('combine recherche, catégorie et rareté', () => {
    const shown = filterTradeCards(
      CARDS,
      withState({ q: 'e', categorie: ['COMMUNE'], rarete: ['MYTHIQUE'] }),
    );
    expect(shown.map((card) => card.id)).toEqual(['a']);
  });

  it('ne modifie jamais l’entrée', () => {
    const before = CARDS.map((card) => card.id);
    filterTradeCards(CARDS, withState({ q: 'a' }));
    expect(CARDS.map((card) => card.id)).toEqual(before);
  });
});

describe('Troc — sélecteur : tri', () => {
  it('expose les cinq tris dans l’ordre du menu', () => {
    expect(TRADE_SORTS.map((option) => option.value)).toEqual([
      'score-desc',
      'score-asc',
      'rarity-desc',
      'rarity-asc',
      'nom-asc',
    ]);
  });

  it('trie par score décroissant et croissant', () => {
    expect(sortTradeCards(CARDS, 'score-desc').map((card) => card.score)).toEqual([
      2600, 1600, 1600, 600,
    ]);
    expect(sortTradeCards(CARDS, 'score-asc').map((card) => card.score)).toEqual([
      600, 1600, 1600, 2600,
    ]);
  });

  it('trie par rareté selon l’ordre du domaine', () => {
    expect(sortTradeCards(CARDS, 'rarity-desc').map((card) => card.rarity)).toEqual([
      'MYTHIQUE',
      'EPIQUE',
      'RARE',
      'COMMUNE',
    ]);
    expect(sortTradeCards(CARDS, 'rarity-asc').map((card) => card.rarity)).toEqual([
      'COMMUNE',
      'RARE',
      'EPIQUE',
      'MYTHIQUE',
    ]);
  });

  it('trie par nom A → Z', () => {
    expect(sortTradeCards(CARDS, 'nom-asc').map((card) => card.nom)).toEqual([
      'Anne',
      'Bordeaux',
      'Étienne',
      'Marcel',
    ]);
  });

  it('conserve l’ordre reçu à clé égale', () => {
    const tied: TradePickerCard[] = ['x', 'y', 'z'].map((id) => ({
      id,
      nom: `Carte ${id}`,
      category: 'COMMUNE',
      rarity: 'COMMUNE',
      refCode: id,
      score: 1000,
    }));
    expect(sortTradeCards(tied, 'score-desc').map((card) => card.id)).toEqual(['x', 'y', 'z']);
    expect(sortTradeCards(tied, 'rarity-desc').map((card) => card.id)).toEqual(['x', 'y', 'z']);
  });

  it('rend un nouveau tableau sans muter l’entrée', () => {
    const before = CARDS.map((card) => card.id);
    const sorted = sortTradeCards(CARDS, 'score-asc');
    expect(sorted).not.toBe(CARDS);
    expect(CARDS.map((card) => card.id)).toEqual(before);
    expect(sorted.map((card) => card.id)).toEqual(['b', 'c', 'd', 'a']);
  });
});

describe('Troc — sélecteur : pastille de filtres', () => {
  it('ne compte ni le tri ni une recherche vide', () => {
    expect(countActiveTradeFilters(EMPTY_TRADE_PICKER)).toBe(0);
    expect(countActiveTradeFilters(withState({ q: '   ' }))).toBe(0);
    expect(countActiveTradeFilters(withState({ sort: 'nom-asc' }))).toBe(0);
  });

  it('compte chaque catégorie, chaque rareté et une recherche non vide', () => {
    expect(
      countActiveTradeFilters(
        withState({ q: 'quimper', categorie: ['COMMUNE', 'RUE'], rarete: ['RARE'] }),
      ),
    ).toBe(4);
  });
});
