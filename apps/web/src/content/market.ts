import { SELL_PRICE_INVALID_MESSAGE } from '../lib/sell-listing';
import { SESSION } from './session';

const priceFormatter = new Intl.NumberFormat('fr-FR');

export const CURRENCY = {
  label: 'Bourse',
  unit: 'écus',
} as const;

export function priceLabel(price: number): string {
  return `${priceFormatter.format(price)} ${CURRENCY.unit}`;
}

function _balanceLabel(balance: number): string {
  return priceLabel(balance);
}

export function pointsLabel(score: number): string {
  return `${priceFormatter.format(score)} pts`;
}

export function listingsCountLabel(shown: number, total: number): string {
  const shownText = shown === 1 ? '1 annonce affichée' : `${shown} annonces affichées`;
  const totalText = total === 1 ? '1 annonce' : `${total} annonces`;
  return `${shownText} sur ${totalText}`;
}

export const MARKET = {
  eyebrow: 'Marché',
  title: 'Hôtel des ventes',
  subtitle:
    'Achetez et vendez des cartes à prix fixe ou aux enchères pour compléter votre collection.',
  loadingSession: SESSION.loading,
  loading: 'Chargement des annonces…',
  retry: 'Réessayer',
  errorTitle: 'Impossible de charger le marché.',
  emptyTitle: 'Aucune annonce en vente.',
  emptyDescription: 'Revenez plus tard, ou mettez vos propres cartes en vente.',
  categoryLabel: 'Catégorie',
  rarityLabel: 'Rareté',
  allValues: 'Toutes',
  buy: 'Acquérir',
  buying: 'Achat…',
  buyConfirmTitle: "Confirmer l'achat",
  buyConfirmWarning: 'Cette action débitera votre solde et ne peut pas être annulée.',
  buyConfirmConfirm: 'Acheter',
  buyConfirmCancel: 'Annuler',
  priceLabel: 'Prix',
  ownListing: 'Votre annonce',
  previous: 'Précédent',
  next: 'Suivant',
  sellerLabel: 'Vendeur',
  sellerAnonymous: 'Anonyme',
  scoreLabel: 'Score',
  manageMine: 'Gérer mes ventes et enchères',
} as const;

export const MARKET_MINE = {
  loading: 'Chargement de vos annonces…',
  retry: 'Réessayer',
  emptyTitle: 'Aucune annonce.',
  emptyDescription: 'Mettez une carte en vente.',
  sellTitle: 'Mettre une carte en vente',
  sellSubmit: 'Mettre en vente',
  pickerSearchLabel: 'Rechercher une carte',
  pickerSearchPlaceholder: 'Nom ou code…',
  pickerCategoryLabel: 'Catégorie',
  pickerRarityLabel: 'Rareté',
  pickerAllValues: 'Toutes',
  pickerListLabel: 'Cartes disponibles à la vente',
  pickerSelectionNone: 'Aucune carte choisie pour la vente.',
  pickerSelectionChosen: 'Carte choisie',
  pickerEmpty: 'Aucune carte ne correspond à ces filtres.',
  priceLabel: 'Prix',
  pricePlaceholder: 'Prix en crédits…',
  cancel: 'Annuler la vente',
  noUnlockedCards: "Vous n'avez aucune carte disponible à la vente.",
  seeCollection: 'Voir ma collection',
  listingsTitle: 'Mes annonces',
  scoreLabel: 'Score',
  priceInvalid: SELL_PRICE_INVALID_MESSAGE,
  tableauWarningTitle: 'Carte utilisée dans un tableau',
  tableauWarningDescription:
    "Cette carte est utilisée dans un tableau. Elle y reste tant que la vente n'est pas conclue ; si elle aboutit, elle sera retirée du tableau et son score recalculé.",
  tableauWarningInline:
    "Cette carte est utilisée dans un tableau : elle y reste tant que la vente n'est pas conclue ; une fois vendue, elle en sera retirée et son score recalculé.",
  tableauWarningCardsLabel: 'Carte concernée',
  tableauWarningConfirm: 'Mettre en vente',
  tableauWarningPending: 'Mise en vente…',
  tableauWarningCancel: 'Annuler',
} as const;

export function cardsCountLabel(count: number): string {
  return count === 1 ? '1 carte' : `${count} cartes`;
}

export const LISTING_STATUS_LABELS: Record<'OPEN' | 'SOLD' | 'CANCELLED', string> = {
  OPEN: 'En vente',
  SOLD: 'Vendu',
  CANCELLED: 'Annulé',
};

const _LISTING_STATUS_STYLES: Record<'OPEN' | 'SOLD' | 'CANCELLED', string> = {
  OPEN: 'border-verdigris/50 text-verdigris',
  SOLD: 'border-brass/50 text-brass',
  CANCELLED: 'border-veil text-vellum/55',
};

export const AUCTION_STATUS_LABELS: Record<'OPEN' | 'SOLD' | 'CANCELLED' | 'EXPIRED', string> = {
  OPEN: 'En cours',
  SOLD: 'Vendue',
  CANCELLED: 'Annulée',
  EXPIRED: 'Expirée',
};

export function auctionsCountLabel(shown: number, hasMore: boolean): string {
  const shownText = shown === 1 ? '1 enchère affichée' : `${shown} enchères affichées`;
  return hasMore ? `${shownText} ou plus` : shownText;
}

export function auctionBidCountLabel(count: number): string {
  return count === 1 ? '1 mise' : `${count} mises`;
}

export const AUCTIONS = {
  tabsLabel: 'Annonces, enchères et ventes personnelles',
  tabListings: 'Annonces',
  tabAuctions: 'Enchères',
  tabMine: 'Mes ventes et enchères',
  loading: 'Chargement des enchères…',
  retry: 'Réessayer',
  emptyTitle: 'Aucune enchère ouverte.',
  emptyDescription: 'Revenez plus tard, ou mettez une carte aux enchères depuis vos ventes.',
  disabledTitle: 'Les enchères sont désactivées.',
  disabledDescription: 'Le marché à prix fixe reste disponible.',
  sellerLabel: 'Vendeur',
  sellerAnonymous: 'Anonyme',
  scoreLabel: 'Score',
  startPriceLabel: 'Prix de départ',
  currentPriceLabel: 'Prix courant',
  endsAtLabel: 'Fin',
  endsInLabel: 'Fin dans',
  endingLabel: 'Clôture en cours…',
  endedLabel: 'Terminée',
  yourBidLabel: 'Votre mise',
  winningLabel: 'Vous menez',
  outbidLabel: 'Vous avez été dépassé',
  yourAuctionLabel: 'Votre enchère',
  currentBidderLabel: 'Dernier enchérisseur',
  minimumBidLabel: 'Minimum',
  bidAmountLabel: 'Montant de la mise',
  bidAmountPlaceholder: 'Montant en écus…',
  bidSubmit: 'Miser',
  bidding: 'Mise en cours…',
  bidClose: 'Fermer',
  historyToggle: 'Historique des mises',
  historyTitle: 'Dernières mises',
  historyEmpty: 'Aucune mise pour le moment.',
  historyLoading: 'Chargement de l’historique…',
  historyViewer: 'Vous',
  manageMine: 'Gérer mes ventes et enchères',
} as const;

export function auctionBidInvalidLabel(minimum: number): string {
  return `Entrez un montant entier supérieur ou égal à ${priceLabel(minimum)}.`;
}

export const AUCTIONS_MINE = {
  sectionTitle: 'Mes enchères',
  createTitle: 'Mettre une carte aux enchères',
  loading: 'Chargement de vos enchères…',
  retry: 'Réessayer',
  disabled: 'Les enchères sont désactivées.',
  sellingTitle: 'Enchères créées',
  biddingTitle: 'Mises placées',
  emptySelling: 'Aucune enchère créée.',
  emptyBidding: 'Aucune mise placée.',
  cancel: 'Annuler l’enchère',
  cancelling: 'Annulation…',
  balanceLabel: 'Solde',
  eligibleLegend: 'Cartes éligibles aux enchères',
  eligibleHint:
    'Seules les cartes non verrouillées, hors tableau et libres de tout autre engagement, dont vous possédez au moins deux exemplaires de la même référence, sont proposées.',
  eligibleSelectionNone: 'Aucune carte choisie pour l’enchère.',
  eligibleSelectionChosen: 'Carte choisie pour l’enchère',
  eligibleEmpty:
    'Aucune carte éligible : il faut deux exemplaires de la même référence, non verrouillés, hors tableau et non engagés ailleurs.',
  eligibleCountLabel: (count: number) =>
    count === 1 ? '1 carte éligible' : `${count} cartes éligibles`,
  startPriceLabel: 'Mise de départ',
  startPricePlaceholder: 'Montant en écus…',
  minIncrementLabel: 'Incrément minimum',
  minIncrementPlaceholder: 'Pas en écus…',
  durationLabel: 'Durée (heures)',
  durationPlaceholder: '1 à 48 heures',
  amountInvalid: 'Entrez un montant entier entre 1 et 1 000 000.',
  durationInvalid: 'Entrez une durée entière entre 1 et 48 heures.',
  createSubmit: 'Créer l’enchère',
  creating: 'Création…',
  scoreLabel: 'Score',
  endLabel: 'Fin',
  currentPriceLabel: 'Prix courant',
} as const;

export const AUCTION_ERRORS = {
  codes: {
    AUCTION_NOT_FOUND: 'Enchère introuvable.',
    AUCTION_NOT_OPEN: 'Cette enchère n’est plus ouverte.',
    AUCTION_SELF_BID: 'Vous ne pouvez pas miser sur votre propre enchère.',
    AUCTION_BID_TOO_LOW: 'La mise est inférieure au montant minimum.',
    INSUFFICIENT_FUNDS: 'Votre solde est insuffisant pour cette mise.',
    AUCTION_LAST_COPY_PROTECTED:
      'Vous ne pouvez pas mettre aux enchères votre dernier exemplaire de cette carte.',
    AUCTION_LIMIT_REACHED: 'Vous avez atteint le nombre maximal d’enchères actives.',
    AUCTION_HAS_BIDS: 'Cette enchère a déjà reçu une mise : elle ne peut pas être annulée.',
    AUCTION_INVALID_DURATION: 'La durée de l’enchère est invalide (1 à 48 heures).',
    AUCTIONS_DISABLED: 'Les enchères sont désactivées.',
    CARD_LOCKED: 'Cette carte est verrouillée (vente en cours ou tableau).',
    CARD_ALREADY_ENGAGED: 'Cette carte est déjà engagée dans une autre opération.',
    NOT_AUCTION_OWNER: 'Vous n’êtes pas le vendeur de cette enchère.',
  },
  fallback: 'Une erreur est survenue. Réessayez.',
  unreachable: 'Le cabinet n’a pas répondu. Réessayez.',
} as const;
