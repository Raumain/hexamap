import type { Category, Rarity } from './rarity';
import { TABLEAU_SLOTS } from './tableau';

/**
 * Le minimum qu'une carte doit porter pour entrer dans une composition.
 * Ni `id`, ni score, ni nom, ni joueur : la signature identifie une composition,
 * pas une ligne de collection.
 */
export interface SignatureCard {
  category: Category;
  ref_code: string;
  rarity: Rarity;
}

/**
 * Forme canonique d'une composition : quatre jetons dans l'ordre fixe
 * `REGION|DEPARTEMENT|COMMUNE|RUE`, chacun `CATEGORIE:ref_code:rareté`, et `-`
 * pour un emplacement vide.
 *
 * L'ordre d'entrée n'a aucun effet, et deux copies de la même carte (même
 * catégorie, même `ref_code`, même rareté) portent la même signature : posséder
 * un second exemplaire ne rejoue pas un combo.
 */
export function tableauSignature(cards: readonly (SignatureCard | null | undefined)[]): string {
  const tokens = new Map<Category, string>();

  for (const card of cards) {
    if (card === null || card === undefined) continue;
    const token = `${card.category}:${card.ref_code}:${card.rarity}`;
    const existing = tokens.get(card.category);
    // Deux cartes de même catégorie sont une entrée anormale : le plus petit
    // jeton l'emporte, ce qui garde le résultat indépendant de l'ordre reçu.
    if (existing === undefined || token < existing) {
      tokens.set(card.category, token);
    }
  }

  return TABLEAU_SLOTS.map((slot) => tokens.get(slot) ?? '-').join('|');
}
