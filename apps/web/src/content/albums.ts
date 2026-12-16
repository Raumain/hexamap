import {
  ALBUM_MAX_COUNT,
  ALBUM_MAX_ENTRIES,
  ALBUM_NAME_MAX,
  type AlbumCategory,
} from '@hexamap/shared';
import { SESSION } from './session';
import { CATEGORY_LABELS } from './tickets';

/**
 * Libellés français des albums personnalisés. Aucune phrase n’est écrite dans
 * la route : les seuils viennent de `@hexamap/shared`.
 */
export const ALBUM_CATEGORY_LABELS: Record<AlbumCategory, string> = {
  ...CATEGORY_LABELS,
  MONUMENT: 'Monument',
};

export const ALBUMS_ROOM = {
  eyebrow: 'SALLE · MES ALBUMS',
  title: 'Mes Albums',
  subtitle:
    'Composez des albums privés de cartes, qu’elles figurent ou non dans votre collection. Vous seul pouvez les consulter.',
  loadingSession: SESSION.loading,
  loading: 'Chargement de vos albums…',
  errorTitle: 'Impossible de lire vos albums.',
  loadingDetail: 'Chargement de l’album…',
  detailErrorTitle: 'Impossible de lire cet album.',
  retry: 'Réessayer',
  counter: (count: number, max: number) => `${count}/${max}`,
  counterAria: (count: number, max: number) => `Albums créés : ${count} sur ${max}`,
  create: {
    title: 'Nouvel album',
    label: 'Nom de l’album',
    placeholder: 'Mon voyage…',
    hint: `De 1 à ${ALBUM_NAME_MAX} caractères.`,
    count: (length: number) => `${length} / ${ALBUM_NAME_MAX}`,
    submit: 'Créer l’album',
    creating: 'Création…',
    limitReached: `Vous avez atteint la limite de ${ALBUM_MAX_COUNT} albums.`,
    success: (name: string) => `Album créé : ${name}.`,
    emptyName: 'Donnez un nom à votre album.',
    tooLong: `Le nom ne doit pas dépasser ${ALBUM_NAME_MAX} caractères.`,
  },
  list: {
    title: 'Vos albums',
    ariaLabel: 'Liste de vos albums',
    empty: 'Aucun album pour le moment. Créez-en un pour commencer.',
    entries: (count: number) => (count === 1 ? '1 carte' : `${count} cartes`),
    open: 'Ouvrir',
    openAria: (name: string) => `Ouvrir l’album ${name}`,
    current: 'Album ouvert',
  },
  detail: {
    empty: 'Choisissez un album dans la liste ou créez-en un pour voir ses cartes.',
    entriesTitle: 'Cartes de l’album',
    entriesCounter: (count: number, max: number) => `${count} / ${max}`,
    entriesAriaLabel: 'Cartes enregistrées dans cet album',
    entriesEmpty: 'Cet album est vide. Ajoutez une carte par la recherche ci-dessous.',
    owned: 'Possédée',
    notOwned: 'Non possédée',
    remove: 'Retirer',
    removeAria: (nom: string) => `Retirer ${nom} de l’album`,
    removing: 'Retrait…',
    removed: (nom: string) => `${nom} retiré de l’album.`,
    rename: 'Renommer l’album',
    renameLabel: 'Nouveau nom de l’album',
    renameSubmit: 'Enregistrer le nom',
    renaming: 'Enregistrement…',
    renameCancel: 'Annuler',
    renamed: (name: string) => `Album renommé : ${name}.`,
    delete: 'Supprimer l’album',
    deleteConfirmTitle: 'Supprimer cet album ?',
    deleteConfirmBody: (name: string) =>
      `L’album « ${name} » et toutes ses entrées seront définitivement supprimés.`,
    deleteConfirm: 'Confirmer la suppression',
    deleting: 'Suppression…',
    deleteCancel: 'Conserver l’album',
    deleted: 'Album supprimé.',
  },
  add: {
    title: 'Ajouter une carte',
    categoryLabel: 'Catégorie',
    searchLabel: 'Rechercher une référence',
    searchPlaceholder: (category: AlbumCategory) => {
      switch (category) {
        case 'REGION':
          return 'Nom de la région…';
        case 'DEPARTEMENT':
          return 'Nom ou code du département…';
        case 'COMMUNE':
          return 'Nom de la commune…';
        case 'RUE':
          return 'Nom de la rue…';
        default:
          return 'Nom du monument…';
      }
    },
    listHint: 'Filtrez la liste ou tapez un nom.',
    searchHint: 'Tapez au moins deux caractères pour lancer la recherche.',
    searching: 'Recherche…',
    searchEmpty: 'Aucune référence trouvée.',
    searchError: 'La recherche n’a pas abouti. Réessayez.',
    results: (count: number) =>
      count === 1 ? '1 référence trouvée' : `${count} références trouvées`,
    add: 'Ajouter',
    adding: 'Ajout…',
    addAria: (nom: string, category: string) => `Ajouter ${nom} (${category}) à l’album`,
    already: 'Déjà dans l’album',
    limitReached: `Cet album est complet (${ALBUM_MAX_ENTRIES} entrées au maximum).`,
    added: (nom: string) => `${nom} ajouté à l’album.`,
  },
} as const;

export const ALBUMS_ERRORS = {
  unreachable: 'Les albums n’ont pas répondu. Réessayez.',
  fallback: SESSION.fallback,
  codes: {
    ALBUM_NOT_FOUND: 'Cet album n’existe plus.',
    ALBUM_LIMIT_REACHED: `Vous ne pouvez pas avoir plus de ${ALBUM_MAX_COUNT} albums.`,
    ALBUM_ENTRY_LIMIT_REACHED: `Cet album ne peut pas dépasser ${ALBUM_MAX_ENTRIES} entrées.`,
    ALBUM_INVALID_NAME: `Le nom doit contenir entre 1 et ${ALBUM_NAME_MAX} caractères.`,
    ALBUM_NAME_TAKEN: 'Un album porte déjà ce nom.',
    ALBUM_REFERENCE_NOT_FOUND: 'Cette référence n’existe pas dans le référentiel.',
    UNAUTHORIZED: SESSION.expired,
  } satisfies Record<string, string>,
} as const;
