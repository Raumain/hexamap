import { PASSPORT_MAX_ENTRIES, PASSPORT_NOTE_MAX } from '@hexamap/shared';
import { SESSION } from './session';

/**
 * Libellés français du Passeport du cartographe, de la commune de cœur et de
 * leur affichage sur la vitrine publique. Aucun texte n'est écrit en dur dans
 * les routes.
 */
export const PASSPORT = {
  eyebrow: 'SALLE · MON PASSEPORT',
  title: 'Mon Passeport',
  subtitle:
    'Notez les communes que vous avez visitées et suivez vos départements et vos régions explorés.',
  loadingSession: SESSION.loading,
  loading: 'Chargement de votre Passeport…',
  errorTitle: 'Impossible de lire votre Passeport.',
  retry: 'Réessayer',
  statsTitle: 'Votre avancée',
  communes: (count: number) => `${count} commune${count > 1 ? 's' : ''}`,
  departements: (count: number) => `${count} département${count > 1 ? 's' : ''}`,
  regions: (count: number) => `${count} région${count > 1 ? 's' : ''}`,
  maxHint: `Jusqu’à ${PASSPORT_MAX_ENTRIES} communes dans votre Passeport.`,
  formTitleAdd: 'Ajouter une commune visitée',
  formTitleEdit: 'Modifier une étape',
  searchLabel: 'Rechercher une commune',
  searchPlaceholder: 'Nom de la commune…',
  searchHint: 'Tapez au moins deux lettres pour lancer la recherche.',
  searchEmpty: 'Aucune commune trouvée.',
  searching: 'Recherche…',
  selectedLabel: 'Commune choisie',
  changeCommune: 'Changer de commune',
  dateLabel: 'Date de visite',
  noteLabel: 'Note (facultative)',
  notePlaceholder: 'Un souvenir de votre passage…',
  noteCount: (length: number) => `${length} / ${PASSPORT_NOTE_MAX}`,
  add: 'Ajouter l’étape',
  save: 'Enregistrer les modifications',
  cancelEdit: 'Annuler la modification',
  saving: 'Enregistrement…',
  listTitle: 'Les étapes',
  listAriaLabel: 'Liste des communes visitées',
  listEmpty: 'Aucune commune visitée pour le moment.',
  edit: 'Modifier',
  editAria: (nom: string) => `Modifier ${nom}`,
  delete: 'Supprimer',
  deleteAria: (nom: string) => `Supprimer ${nom}`,
  deleting: 'Suppression…',
  added: (nom: string) => `Étape ajoutée : ${nom}.`,
  updated: (nom: string) => `Étape mise à jour : ${nom}.`,
  deleted: (nom: string) => `Étape supprimée : ${nom}.`,
  communeAria: (nom: string, code: string) => `${nom} (${code})`,
  dateAria: (date: string) => `Date de visite : ${date}`,
} as const;

export const PASSPORT_ERRORS = {
  unreachable: 'Le Passeport n’a pas répondu. Réessayez.',
  fallback: SESSION.fallback,
  invalidSelection: 'Choisissez une commune dans la liste.',
  dateRequired: 'Choisissez une date de visite.',
  codes: {
    PASSPORT_COMMUNE_NOT_FOUND: 'Cette commune n’est pas dans le référentiel.',
    PASSPORT_LIMIT_REACHED: `Votre Passeport est complet : ${PASSPORT_MAX_ENTRIES} communes au maximum.`,
    PASSPORT_INVALID_DATE: 'Choisissez une date réelle, aujourd’hui ou avant.',
    PASSPORT_INVALID_NOTE: `La note ne doit pas dépasser ${PASSPORT_NOTE_MAX} caractères.`,
    UNAUTHORIZED: SESSION.expired,
  } satisfies Record<string, string>,
} as const;

export const PASSPORT_COMMUNE_COEUR = {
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
