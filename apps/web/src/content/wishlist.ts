import type { WishlistCategory } from '@hexamap/shared';
import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';
import { CATEGORY_LABELS } from './tickets';

/** Les quatre catégories de références souhaitables, libellées en français. */
const WISHLIST_CATEGORY_LABELS: Record<WishlistCategory, string> = CATEGORY_LABELS;

const WISHLIST_ERROR_MESSAGES: Record<string, string> = {
  WISHLIST_INVALID_CATEGORY: 'Cette catégorie de carte ne peut pas être souhaitée.',
  WISHLIST_REFERENCE_NOT_FOUND: 'Cette référence de carte est introuvable.',
  WISHLIST_LIMIT_REACHED:
    'Votre liste de souhaits est pleine. Retirez un souhait pour en ajouter un autre.',
  WISHLIST_CURSOR_INVALID: 'La liste des amis n’a pas pu être chargée.',
};

export function wishlistErrorMessageForCode(code: string | null): string {
  if (code !== null && Object.hasOwn(WISHLIST_ERROR_MESSAGES, code)) {
    return WISHLIST_ERROR_MESSAGES[code] ?? FALLBACK_MESSAGE;
  }
  return FALLBACK_MESSAGE;
}

export const WISHLIST_ROOM = {
  eyebrow: 'Le registre des envies',
  title: 'Mes Souhaits',
  subtitle:
    'Listez les cartes que vous cherchez : le Comptoir vous prévient quand l’une d’elles est mise en vente, et vos amis savent qui contacter pour un double.',
  nav: {
    label: 'Mes Souhaits',
    short: 'Souhaits',
  },
  loadingSession: SESSION.loading,
  loading: 'Chargement de vos souhaits…',
  loadingMatches: 'Chargement des amis…',
  retry: 'Réessayer',
  errorTitle: 'Impossible de charger vos souhaits.',
  emptyTitle: 'Aucun souhait pour l’instant',
  emptyBody:
    'Ajoutez une carte à vos souhaits depuis sa fiche ou par la recherche ci-dessus. Vous serez prévenu quand elle passera au Comptoir.',
  counter: (count: number, limit: number) => `${count}/${limit}`,
  counterAria: (count: number, limit: number) => `Souhaits enregistrés : ${count} sur ${limit}`,
  limitReached: (limit: number) =>
    `Votre liste est complète (${limit}/${limit}). Retirez un souhait pour en ajouter un autre.`,
  categories: WISHLIST_CATEGORY_LABELS,
  search: {
    label: 'Rechercher une carte à souhaiter',
    ariaLabel: 'Rechercher une carte à souhaiter',
    placeholder: 'Nom de région, département, commune ou rue…',
    hint: 'Saisissez au moins deux caractères.',
    loading: 'Recherche des cartes…',
    error: 'La recherche n’a pas abouti. Réessayez.',
    empty: (term: string) => `Aucune carte ne correspond à « ${term} ».`,
    results: (count: number) => (count === 1 ? '1 carte trouvée' : `${count} cartes trouvées`),
  },
  list: {
    title: 'Cartes souhaitées',
    removeAria: (nom: string) => `Retirer ${nom} de mes souhaits`,
    matchesPrefix: 'Amis qui ont un double :',
    matchEntry: (pseudo: string, copies: number) => `${pseudo} ×${copies}`,
    matchesError: 'La liste des amis n’a pas pu être chargée.',
  },
  actions: {
    add: 'Ajouter à mes souhaits',
    addShort: 'Ajouter',
    adding: 'Ajout…',
    remove: 'Retirer',
    removeLong: 'Retirer de mes souhaits',
    removing: 'Retrait…',
    addAria: (nom: string, categoryLabel: string) =>
      `Ajouter ${nom} (${categoryLabel}) à mes souhaits`,
  },
  marketBadge: 'Souhaitée',
  feedback: {
    added: 'Souhait ajouté.',
    alreadyWished: 'Cette carte figure déjà dans vos souhaits.',
    removed: 'Souhait retiré.',
  },
} as const;
