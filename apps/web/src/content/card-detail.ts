import { chroniqueCredit, type Rarity, wikidataCredit } from '@hexamap/shared';
import { SELL_PRICE_INVALID_MESSAGE } from '../lib/sell-listing';
import { editionLabel } from './rarete';
import { SESSION } from './session';

export const CARD_DETAIL = {
  eyebrow: 'SALLE VI · LE CARTEL',
  back: 'Retour',
  loading: 'Chargement de la planche…',
  loadingSession: SESSION.loading,
  retry: 'Réessayer',
  cartelTitle: 'Cartel',
  categoryLabel: 'Catégorie',
  rarityLabel: 'Rareté',
  editionLabel: 'Édition',
  editionLink: 'Comprendre les six éditions',
  descriptionLabel: 'Description',
  creditLabel: 'Crédit',
  scoreLabel: 'Score',
  /** L'unité du score, seule source du mot : le Cartel et l'image partagée la lisent ici. */
  scoreUnit: 'pts',
  refLabel: 'Référence',
  acquiredLabel: 'Acquise le',
  badgeLabel: 'Distinction',
  distinctionsTitle: 'Distinctions',
  sourceLabel: 'Provenance',
  kindLabel: 'Origine du score',
  stateLabel: 'État',
  exemplairesLabel: 'Exemplaires',
  exemplairesTitle: 'Exemplaires',
  exemplairesPartial: 'Liste partielle : seuls les exemplaires chargés sont affichés.',
  exemplaireScoreHeader: 'Score',
  exemplaireSourceHeader: 'Origine',
  exemplaireDateHeader: 'Acquise le',
  exemplaireListed: 'En vente ou aux enchères',
  exemplaireChooseLabel: 'Exemplaire à vendre',
  sellingExemplaire: 'Mise à l’offre',
  sellingUnavailable: 'Aucun exemplaire sélectionné : la vente est indisponible.',
  placeTitle: 'Le lieu',
  placeEmpty: "Aucune donnée de référence n'accompagne cette planche.",
  populationLabel: 'Population',
  departementLabel: 'Département',
  regionLabel: 'Région',
  occurrencesLabel: 'Communes homonymes',
  rueCommunesTitle: 'Communes de la rue',
  rueCommuneAtlasLink: 'Atlas',
  rueCommuneCadastreLink: 'Cadastre',
  coordinatesLabel: 'Coordonnées',
  reservesTitle: 'Réserves',
  reserveMarket: 'Cote du marché',
  reserveHolders: 'Détenteurs',
  reservePending: 'À paraître',
  chroniqueTitle: 'Chronique du lieu',
  chroniqueCredit: chroniqueCredit(),
  chroniqueFactsCredit: wikidataCredit(),
  chroniqueSourceFallback: 'Article Wikipédia',
  chroniqueExternalHint: '(nouvelle fenêtre)',
  marketTitle: "Mise à l'offre",
  marketPriceLabel: 'Prix',
  marketPricePlaceholder: 'Prix en écus…',
  marketPriceInvalid: SELL_PRICE_INVALID_MESSAGE,
  marketSubmit: "Mettre à l'offre",
  marketPending: 'Mise à l’offre…',
  marketSuccess: 'Votre planche est à l’offre.',
  marketTableauWarningTitle: 'Carte utilisée dans un tableau',
  marketTableauWarningDescription:
    'Cette carte est utilisée dans un tableau. Elle y reste tant que la vente n’est pas conclue ; si elle aboutit, elle sera retirée du tableau et son score recalculé.',
  marketTableauWarningInline:
    'Cette carte est utilisée dans un tableau : elle y reste tant que la vente n’est pas conclue ; une fois vendue, elle en sera retirée et son score recalculé.',
  marketTableauWarningCardsLabel: 'Carte concernée',
  marketTableauWarningConfirm: "Mettre à l'offre",
  marketTableauWarningPending: 'Mise à l’offre…',
  marketTableauWarningCancel: 'Annuler',
  listedTitle: 'En vente',
  listedManage: 'Gérer mes ventes et enchères',
  auctionTitle: 'Mettre aux enchères',
  auctionExemplaireLabel: 'Exemplaire à mettre aux enchères',
  auctionExemplaireStatus: 'Mise aux enchères',
  auctionLastCopy:
    'Vous ne pouvez pas mettre aux enchères votre dernier exemplaire de cette carte : il faut en posséder au moins deux.',
  auctionTableauUnavailable:
    'Cette carte est utilisée dans un tableau : retirez-la du tableau avant de la mettre aux enchères.',
  auctionUnavailable:
    'Aucun exemplaire ne peut être mis aux enchères : une carte verrouillée ou déjà engagée dans une vente, un troc ou une enchère est exclue.',
  auctionCollectionLoading: 'Chargement de vos exemplaires…',
  auctionCollectionError:
    'Impossible de vérifier vos exemplaires : la mise aux enchères est momentanément indisponible.',
  auctionIneligible:
    'Aucun exemplaire de cette carte ne peut être mis aux enchères : une rareté et un score sont nécessaires.',
  auctionSuccess: 'Votre carte est aux enchères.',
  lockedTitle: 'Planche verrouillée',
  lockedHint: 'Cette planche est engagée dans une vente ou une enchère en cours.',
  ownerLabel: 'Propriétaire',
  sellerLabel: 'Vendeur',
  anonymous: 'Anonyme',
  buy: 'Acquérir',
  buying: 'Achat en cours…',
  goCollection: 'Retour au cadastre',
  shareAction: 'Partager cette carte',
  shareTitle: 'Une carte Hexamap',
  sharePending: 'Composition de l’image…',
  shareDownloaded: 'Image téléchargée.',
  shareDownloadedCopied: 'Image téléchargée et texte copié.',
  shareError: 'L’image n’a pas pu être composée. Réessayez.',
  shareInvitationLine: 'Grattez votre ticket, collectez les lieux de France.',
} as const;

export const CARD_SOURCE_LABELS = {
  TICKET: 'Découverte au grattage',
  MARKET: 'Acquise au comptoir',
  REWARD: 'Récompense',
  CRAFT: 'Fusionnée à l’Atelier',
  BASE: 'Ouvert au carnet',
} as const;

/** Forme courte de l'origine, pour les listes d'exemplaires et les libellés d'options. */
export const CARD_SOURCE_SHORT = {
  TICKET: 'Ticket',
  MARKET: 'Marché',
  REWARD: 'Récompense',
  CRAFT: 'Fusion',
  BASE: 'Carnet',
} as const;

/**
 * L'origine du score, orthogonale à `source` : une carte fusionnée puis revendue
 * reste `CRAFT` tout en ayant `source = 'MARKET'`.
 */
export const CARD_KIND_LABELS = {
  BASE: 'Base',
  RENOVATED: 'Rénovée',
  CRAFT: 'Fusionnée',
  UNKNOWN: 'Origine inconnue',
} as const;

export function stateLabel(locked: boolean, listed: boolean): string {
  if (listed) return 'En vente';
  if (locked) return 'Verrouillée';
  return 'Au cadastre';
}

/** Mention d'échantillon d'une rue : affichée seulement quand toutes les communes ne tiennent pas. */
export function rueCommunesSample(shown: number, total: number): string {
  return `Échantillon de ${shown} sur ${total} communes.`;
}

/**
 * La phrase du GDD §2.1 pour une région ou un département : le lieu ne fixe pas
 * la rareté, l'édition est la carte. Les deux catégories n'ont pas le même
 * genre, d'où la forme accordée.
 */
export function editionNote(category: 'REGION' | 'DEPARTEMENT', rarity: Rarity): string {
  const subject =
    category === 'REGION' ? 'une région peut être tirée' : 'un département peut être tiré';
  return `${editionLabel(rarity)} — ${subject} dans les six éditions ; sa valeur est celle de l’édition, pas du lieu.`;
}
