import type { DisplayCategory } from '@hexamap/shared';

export interface CategoryMeta {
  /** Libellé français affiché. */
  label: string;
  /** Libellé court de navigation. */
  short: string;
  /** Glyphe 24 × 24 (tracé unique). */
  glyph: string;
}

/**
 * Identité de catégorie (DESIGN_SYSTEM.md §7.2).
 * Quatre gravures géographiques et la planche Monument du Patrimoine.
 * Aucun nom de gravure n'est exposé : un libellé décoratif ne dit rien au joueur.
 */
export const CATEGORY_META: Record<DisplayCategory, CategoryMeta> = {
  REGION: {
    label: 'Région',
    short: 'Régions',
    glyph: 'M3 7l5-3 4 2 5-3 4 2v13l-5 3-4-2-5 3-4-2zM8 4v13M12 6v13M17 3v13',
  },
  DEPARTEMENT: {
    label: 'Département',
    short: 'Départements',
    glyph: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z',
  },
  COMMUNE: {
    label: 'Commune',
    short: 'Communes',
    glyph: 'M4 19v-6l3-2 3 2v6M10 19V9l3-2 3 2v10M16 19v-4l2-1 2 1v4M3 19h18M12 5V3',
  },
  RUE: {
    label: 'Rue',
    short: 'Rues',
    glyph: 'M6 3v18M18 3v18M6 8h12M6 13h12M6 18h12',
  },
  MONUMENT: {
    label: 'Monument',
    short: 'Monuments',
    glyph: 'M4 21h16M6 21V10l6-5 6 5v11M9 21v-6h6v6M4 10h16',
  },
};

const _categoryLabel = (category: DisplayCategory): string => CATEGORY_META[category].label;
