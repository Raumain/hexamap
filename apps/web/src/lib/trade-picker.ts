import { type Category, type DisplayCategory, RARITY, type Rarity } from '@hexamap/shared';
import { type CollectionCardLike, filterCollectionCards } from './collection-search';

/**
 * Le sélecteur de carte du troc : recherche, filtres et tri, **côté navigateur**.
 *
 * Le serveur ne reçoit aucun de ces paramètres. Un `q` côté API demanderait de
 * joindre les quatre tables de référentiel pour chaque nom, alors que les noms
 * sont déjà résolus dans la charge utile. Le module reste pur — aucune requête,
 * aucun état React — pour que `packages/spec` le verrouille sans base.
 */

export type TradeSort = 'score-desc' | 'score-asc' | 'rarity-desc' | 'rarity-asc' | 'nom-asc';

export interface TradeSortOption {
  value: TradeSort;
  label: string;
}

/** L'ordre du menu, jamais l'ordre alphabétique des valeurs. */
export const TRADE_SORTS: readonly TradeSortOption[] = [
  { value: 'score-desc', label: 'Score décroissant' },
  { value: 'score-asc', label: 'Score croissant' },
  { value: 'rarity-desc', label: 'Rareté décroissante' },
  { value: 'rarity-asc', label: 'Rareté croissante' },
  { value: 'nom-asc', label: 'Nom A → Z' },
];

const DEFAULT_TRADE_SORT: TradeSort = 'score-desc';

export interface TradePickerState {
  q: string;
  categorie: Category[];
  rarete: Rarity[];
  sort: TradeSort;
}

export const EMPTY_TRADE_PICKER: TradePickerState = {
  q: '',
  categorie: [],
  rarete: [],
  sort: DEFAULT_TRADE_SORT,
};

/**
 * Une carte de jeu proposable au troc : le flux exclut les monuments, donc la
 * rareté et le score sont toujours renseignés après le filtre de l'appelant.
 */
export interface TradePickerCard {
  id: string;
  category: DisplayCategory;
  rarity: Rarity;
  refCode: string;
  nom: string;
  score: number;
}

/**
 * Le filtre réutilise `collectionCardMatches` du Cadastre : même normalisation
 * des accents, même règle de code (une rue ne se cherche que par son nom).
 */
export function filterTradeCards<T extends CollectionCardLike>(
  cards: readonly T[],
  state: TradePickerState,
): T[] {
  return filterCollectionCards(cards, {
    categorie: state.categorie,
    rarete: state.rarete,
    q: state.q,
  });
}

const collator = new Intl.Collator('fr-FR', { sensitivity: 'base' });

function rarityRank(card: TradePickerCard): number {
  return RARITY.indexOf(card.rarity as Rarity);
}

/**
 * Un nouveau tableau, jamais l'entrée modifiée. À clé égale l'ordre reçu est
 * conservé : `Array.prototype.sort` est stable, et le serveur rend déjà
 * `score desc, acquired_at desc` — le tri par défaut ne réordonne donc rien.
 */
export function sortTradeCards<T extends TradePickerCard>(
  cards: readonly T[],
  sort: TradeSort,
): T[] {
  const next = [...cards];
  switch (sort) {
    case 'score-desc':
      next.sort((a, b) => b.score - a.score);
      break;
    case 'score-asc':
      next.sort((a, b) => a.score - b.score);
      break;
    case 'rarity-desc':
      next.sort((a, b) => rarityRank(b) - rarityRank(a));
      break;
    case 'rarity-asc':
      next.sort((a, b) => rarityRank(a) - rarityRank(b));
      break;
    case 'nom-asc':
      next.sort((a, b) => collator.compare(a.nom, b.nom));
      break;
  }
  return next;
}

/** Le tri n'est pas un filtre : il ne compte pas dans la pastille « Filtres (N) ». */
export function countActiveTradeFilters(state: TradePickerState): number {
  return state.categorie.length + state.rarete.length + (state.q.trim().length > 0 ? 1 : 0);
}
