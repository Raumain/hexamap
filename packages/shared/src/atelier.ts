import type { DisplayCategory } from './display-category';
import { type Category, EDITION_SCORE, type Rarity } from './rarity';

/**
 * L'Atelier — la fusion de doublons.
 *
 * Une fusion est **déterministe** : même groupe d'entrée, même carte produite.
 * Aucun tirage, aucun RNG. Le palier visé est toujours le suivant dans
 * `RARITY`, et `MYTHIQUE` n'est jamais produit : `LEGENDAIRE` est le plafond.
 */

/** Nombre de copies d'un même groupe nécessaires pour fusionner. */
export const CRAFT_THRESHOLD = 3;

/**
 * Part du score des copies consommées reversée à la carte fusionnée.
 *
 * La valeur n'est pas arbitraire : la fenêtre utile est (0,556 ; 0,600]. En dessous de 0,556,
 * une fusion `COMMUNE → INHABITUELLE` d'une commune de 999 hab. (900 pts) rendrait moins que
 * chacune des copies détruites ; au-dessus de 0,600, une fusion `ÉPIQUE → LÉGENDAIRE` d'une
 * commune de 99 999 hab. (2 500 pts) dépasserait le barème Mythique (3 500). 0,6 est la seule
 * valeur ronde de l'intervalle. Voir `.docs/11-atelier.md` §3.
 */
export const CRAFT_BONUS_RATIO = 0.6;

/**
 * Les cinq transitions autorisées. `null` signifie « pas de palier supérieur » :
 * la fusion répond alors `CRAFT_CEILING`.
 */
export const CRAFT_TRANSITIONS: Readonly<Record<Rarity, Rarity | null>> = {
  COMMUNE: 'INHABITUELLE',
  INHABITUELLE: 'RARE',
  RARE: 'EPIQUE',
  EPIQUE: 'LEGENDAIRE',
  LEGENDAIRE: null,
  MYTHIQUE: null,
};

/** Palier produit par la fusion, ou `null` au plafond. */
export function nextCraftRarity(rarity: Rarity): Rarity | null {
  return CRAFT_TRANSITIONS[rarity];
}

/** Vrai si ce palier peut être fusionné (donc s'il a un successeur). */
export function isCraftableRarity(rarity: Rarity): boolean {
  return CRAFT_TRANSITIONS[rarity] !== null;
}

/** L'Atelier ne fusionne que les quatre catégories de jeu : un monument en est exclu. */
export function isCraftableCategory(category: DisplayCategory): category is Category {
  return category !== 'MONUMENT';
}

/**
 * Score de la carte produite : le barème de son palier, plus une part du score des copies
 * consommées. La moyenne, et non le score du groupe entier, parce qu'un réimport du référentiel
 * peut laisser des scores différents dans un même groupe.
 */
export function craftedScore(target: Rarity, consumedScores: readonly number[]): number {
  const total = consumedScores.reduce((sum, score) => sum + score, 0);
  const mean = consumedScores.length === 0 ? 0 : total / consumedScores.length;
  return EDITION_SCORE[target] + Math.round(mean * CRAFT_BONUS_RATIO);
}

/** Clé de groupe : même catégorie, même référence, même rareté. */
export function craftGroupKey(card: { category: string; refCode: string; rarity: Rarity }): string {
  return `${card.category}:${card.refCode}:${card.rarity}`;
}
