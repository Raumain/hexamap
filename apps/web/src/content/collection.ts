export const COLLECTION = {
  eyebrow: 'Collection',
  title: 'Ma collection',
  subtitle: 'Retrouvez toutes vos cartes, triez-les et filtrez-les.',
  loadingSession: 'Chargement de votre session…',
  loading: 'Chargement de votre collection…',
  errorTitle: 'Impossible de charger votre collection.',
  retry: 'Réessayer',
  emptyTitle: 'Votre collection est vide.',
  emptyDescription: 'Grattez un ticket pour découvrir vos premières cartes.',
  goHome: 'Ouvrir un ticket',
  atelierLink: 'Fondre vos doublons',
  atlasLink: 'Voir sur la carte',
  searchLabel: 'Recherche',
  searchPlaceholder: 'Rechercher une carte…',
  rarityLabel: 'Rareté',
  categoryLabel: 'Catégorie',
  allValues: 'Toutes',
  scrollAriaLabel: 'Liste des cartes de votre collection',
  locked: 'Verrouillée',
  columns: {
    nom: 'Carte',
    category: 'Catégorie',
    rarity: 'Rareté',
    score: 'Score',
    codePostal: 'Code postal',
    exemplaires: 'Exemplaires',
    acquiredAt: 'Acquise le',
    state: 'État',
  },
} as const;

export function cardsShownLabel(shown: number, total: number): string {
  const shownText = shown === 1 ? '1 carte affichée' : `${shown} cartes affichées`;
  const totalText = total === 1 ? '1 carte' : `${total} cartes`;
  return `${shownText} sur ${totalText}`;
}

export function collectionTotalLabel(total: number): string {
  return total === 1 ? '1 carte au total' : `${total} cartes au total`;
}

export const COLLECTION_SORT = {
  label: 'Trier par',
  options: [
    { value: '', label: 'Ordre d’origine' },
    { value: 'exemplaireCount:desc', label: 'Exemplaires (décroissant)' },
    { value: 'exemplaireCount:asc', label: 'Exemplaires (croissant)' },
    { value: 'score:desc', label: 'Score (décroissant)' },
    { value: 'nom:asc', label: 'Carte (A à Z)' },
    { value: 'acquiredAt:desc', label: 'Acquisition (plus récente)' },
  ],
} as const;

export const COLLECTION_FILTERS = {
  summary: 'Filtres',
  categorie: 'Catégorie',
  rarete: 'Rareté',
  recherche: 'Recherche',
  recherchePlaceholder: 'Nom ou code de carte',
  reset: 'Réinitialiser les filtres',
} as const;

export const COLLECTION_FILTERED_EMPTY = {
  title: 'Aucune carte ne correspond à ces filtres',
  description: 'Modifiez ou réinitialisez les filtres pour retrouver votre collection.',
} as const;

/** Marque d'un groupe d'exemplaires : jamais affichée pour un groupe d'un seul. */
export function exemplairesMark(count: number): string {
  return `×${count}`;
}

/**
 * Code postal d'une carte : jamais une case vide. Une commune sans code postal,
 * comme une région, un département ou une rue, affiche un tiret cadratin.
 */
export function codePostalLabel(value: string | null): string {
  return value ?? '—';
}

export function exemplairesCountLabel(count: number): string {
  if (count === 0) return 'Aucun exemplaire';
  return count === 1 ? '1 exemplaire' : `${count} exemplaires`;
}

export function collectionGroupsLabel(
  shownCards: number,
  groups: number,
  totalCards: number,
): string {
  const groupsText = groups === 1 ? '1 groupe' : `${groups} groupes`;
  return `${cardsShownLabel(shownCards, totalCards)} · ${groupsText}`;
}
