import type { DisplayCategory } from './display-category';
import type { Rarity } from './rarity';

/**
 * Vitrine épinglée (`.docs/02-database.md` §4.29).
 *
 * La commune de cœur et les cadres de profil vivent respectivement dans le
 * service `commune-coeur` et dans `cosmetics.ts`.
 */

export type ShowcaseCategory = DisplayCategory;

/** Une carte possédée épinglée sur la vitrine, positionnée de 1 à 5. */
export interface PinnedCard {
  position: number;
  userCardId: string;
  category: ShowcaseCategory;
  refCode: string;
  rarity: Rarity | null;
  nom: string;
  score: number | null;
  blasonUrl: string | null;
  blasonCredit: string | null;
}
