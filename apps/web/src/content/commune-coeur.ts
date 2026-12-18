import { SESSION } from './session';

/**
 * Libellés français de la commune de cœur et de son affichage sur la vitrine
 * publique. Aucun texte n'est écrit en dur dans les routes.
 */
export const COMMUNE_COEUR = {
  sectionTitle: 'Commune de cœur',
  sectionDescription:
    'La commune de cœur apparaît sur votre vitrine publique quand celle-ci est visible.',
  currentLabel: 'Commune de cœur actuelle',
  none: 'Aucune commune de cœur choisie.',
  loading: 'Chargement de votre commune de cœur…',
  searchLabel: 'Rechercher une commune de cœur',
  searchPlaceholder: 'Nom de la commune…',
  searchHint: 'Tapez au moins deux lettres pour chercher une commune.',
  searchEmpty: 'Aucune commune trouvée.',
  searching: 'Recherche…',
  choose: (nom: string) => `Choisir ${nom}`,
  remove: 'Retirer la commune de cœur',
  success: (nom: string) => `Commune de cœur : ${nom}.`,
  removed: 'Commune de cœur retirée.',
  vitrineLabel: 'Commune de cœur',
  vitrineEmpty: '',
} as const;

export const COMMUNE_COEUR_ERRORS = {
  unreachable: 'La commune de cœur n’a pas répondu. Réessayez.',
  fallback: SESSION.fallback,
  codes: {
    PASSPORT_COMMUNE_NOT_FOUND: 'Cette commune n’est pas dans le référentiel.',
    UNAUTHORIZED: SESSION.expired,
  } satisfies Record<string, string>,
} as const;
