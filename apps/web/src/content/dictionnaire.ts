import type { DictionaryCategory } from '@hexamap/shared';

/**
 * Le dictionnaire local — page de développement, jamais servie en production.
 * Tous les libellés visibles vivent ici, en français, sans dépendance i18n.
 */

export const DICTIONNAIRE = {
  eyebrow: 'Atelier · hors jeu',
  title: 'Dictionnaire des cartes',
  subtitle:
    'Le référentiel complet, entité par entité : rareté de base, rénovations, fusions et liens géographiques.',
  devNotice: "Cette page n'existe qu'en développement local.",
  categories: {
    REGION: 'Régions',
    DEPARTEMENT: 'Départements',
    COMMUNE: 'Communes',
    RUE: 'Rues',
  } satisfies Record<DictionaryCategory, string>,
  categorySingular: {
    REGION: 'Région',
    DEPARTEMENT: 'Département',
    COMMUNE: 'Commune',
    RUE: 'Rue',
  } satisfies Record<DictionaryCategory, string>,
  searchLabel: 'Rechercher',
  searchPlaceholder: {
    REGION: 'Nom de la région…',
    DEPARTEMENT: 'Nom ou code du département…',
    COMMUNE: 'Nom, code INSEE ou code postal…',
    RUE: 'Nom de la rue, avec ou sans accents…',
  } satisfies Record<DictionaryCategory, string>,
  searchAriaLabel: 'Recherche dans le dictionnaire',
  tabsAriaLabel: 'Choisir une catégorie',
  listAriaLabel: 'Résultats du dictionnaire',
  columns: {
    entite: 'Entité',
    rarete: 'Rareté de base',
    score: 'Score de base',
    contexte: 'Contexte',
  },
  rarity: {
    heading: 'Raretés et scores',
    baseHeading: 'Rareté de base',
    head: {
      rarete: 'Rareté',
      score: 'Score',
      origine: 'Origine',
      fusion: 'Fusion (3 exemplaires)',
    },
    origin: {
      TIRAGE: 'Tirage',
      RENOVATION: 'Rénovation',
    } satisfies Record<'TIRAGE' | 'RENOVATION', string>,
    noFusion: '—',
    note: 'La colonne « Fusion (3 exemplaires) » suppose trois exemplaires identiques au score de la ligne ; Légendaire ne fusionne pas.',
    drawnNotice:
      "Cette entité ne porte pas de rareté stockée : le tirage la décide à l'acquisition, au barème d'édition.",
    drawnNoticeDepartement:
      "Cette entité ne porte pas de rareté stockée : le tirage la décide à l'acquisition, au barème d'édition, plus le bonus de population.",
    renovationNotice:
      'La rénovation est réservée aux communes et aux rues ; la fusion ne produit jamais de Mythique.',
  },
  linksHeading: {
    REGION: 'Départements de cette région',
    DEPARTEMENT: 'Villes de ce département',
    COMMUNE: 'Rues de cette ville',
    RUE: 'Villes où cette rue apparaît',
  } satisfies Record<DictionaryCategory, string>,
  linksEmpty: {
    REGION: 'Aucun département rattaché.',
    DEPARTEMENT: 'Aucune ville dans ce département.',
    COMMUNE: 'Aucune rue enregistrée pour cette ville.',
    RUE: 'Cette rue n’apparaît dans aucune ville.',
  } satisfies Record<DictionaryCategory, string>,
  linksSearch: {
    label: 'Rechercher dans les liens',
    ariaLabel: 'Rechercher parmi les entités liées',
    placeholder: {
      REGION: 'Nom ou code du département…',
      DEPARTEMENT: 'Nom, code INSEE ou code postal…',
      COMMUNE: 'Nom de la rue…',
      RUE: 'Nom de la ville…',
    } satisfies Record<DictionaryCategory, string>,
    noMatch: 'Aucune entité liée ne correspond à cette recherche.',
  },
  labels: {
    population: 'Population',
    communes: 'Villes',
    departement: 'Département',
    region: 'Région',
    code: 'Code',
  },
  breadcrumbAriaLabel: "Fil d'Ariane de l'entité",
  backToIndex: 'Retour au dictionnaire',
  loading: 'Chargement…',
  loadingDetail: "Chargement de l'entité…",
  empty: 'Aucune entité ne correspond à cette recherche.',
  emptyHint: 'Effacez la recherche pour parcourir la liste paginée.',
  errorTitle: 'Impossible de charger le dictionnaire.',
  detailErrorTitle: 'Impossible de charger cette entité.',
  retry: 'Réessayer',
  pagination: {
    previous: 'Précédent',
    next: 'Suivant',
    ariaLabel: 'Pagination des résultats',
  },
  notFound: {
    title: 'Entité introuvable',
    description: "Cette entité n'existe pas dans le référentiel.",
  },
} as const;

const numberFormatter = new Intl.NumberFormat('fr-FR');

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function entitiesLabel(total: number): string {
  return total === 1 ? '1 entité' : `${formatNumber(total)} entités`;
}

export function populationLabel(population: number): string {
  return `${formatNumber(population)} habitants`;
}

export function communesLabel(count: number): string {
  return count === 1 ? '1 ville' : `${formatNumber(count)} villes`;
}

export function pageLabel(offset: number, limit: number, total: number): string {
  if (total === 0) return 'Aucun résultat';
  const first = offset + 1;
  const last = Math.min(offset + limit, total);
  return `${formatNumber(first)}–${formatNumber(last)} sur ${formatNumber(total)}`;
}
