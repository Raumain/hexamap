import type { Category } from './rarity';

/**
 * Catégorie d'affichage d'une carte possédée.
 *
 * `MONUMENT` (`.docs/02-database.md` §4.27) est une catégorie de collection et
 * de planche, jamais une catégorie de jeu : `CATEGORY` reste les quatre
 * catégories historiques, et ni le tirage, ni le Tableau, ni le Palmarès, ni
 * l'Atelier ne produisent ou n'acceptent un monument.
 */
export const MONUMENT_CATEGORY = 'MONUMENT' as const;

export type DisplayCategory = Category | typeof MONUMENT_CATEGORY;

/** Vrai si la catégorie est celle d'un monument du Patrimoine. */
export function isMonument(
  category: string | null | undefined,
): category is typeof MONUMENT_CATEGORY {
  return category === MONUMENT_CATEGORY;
}
