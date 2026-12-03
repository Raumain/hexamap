import type { PalmaresBadgeKey, PalmaresPeriodKind } from '@hexamap/shared';
import { PALMARES_BADGE_LABELS } from '@hexamap/shared';

export const PLAYER_PROFILE = {
  eyebrow: 'SALLE VII · LA VITRINE',
  back: 'Retour',
  loading: 'Chargement de la vitrine…',
  loadingSession: 'Chargement de votre session…',
  retry: 'Réessayer',
  memberSinceLabel: 'Membre depuis',
  cardsLabel: 'Planches',
  completenessTitle: 'Complétude',
  bestTableauTitle: 'Meilleur tableau',
  bestTableauEmpty: 'Aucun tableau composé pour le moment.',
  medalsTitle: 'Médailles',
  medalsEmpty: 'Aucune médaille obtenue pour le moment.',
  badgesTitle: 'Badges de concours',
  badgesEmpty: 'Aucun badge de concours pour le moment.',
  listingsLabel: 'Annonces ouvertes',
  friendsLabel: 'Amis',
  bioEmpty: 'Aucune biographie.',
  friendAdd: 'Ajouter en ami',
  friendPending: 'Demande envoyée',
  friendAccept: 'Accepter la demande',
  friendFriends: 'Amis',
  friendUnavailable: 'Indisponible',
  pts: 'pts',
  bestTableauCardsLabel: 'Les quatre planches',
  bestTableauSlotEmpty: 'Emplacement vide',
} as const;

export function bestTableauLinksLabel(links: number): string {
  if (links <= 0) return 'Aucun lien d’alignement';
  return links === 1 ? '1 lien d’alignement' : `${links} liens d’alignement`;
}

/** L’ordre du podium est le domaine : Or, Argent, Bronze, jamais l’ordre reçu. */
export const BADGE_METAL_ORDER: readonly PalmaresBadgeKey[] = ['OR', 'ARGENT', 'BRONZE'];

/** Le nom du métal, écrit : un badge ne se lit jamais à la couleur seule. */
export function badgeMetalLabel(key: PalmaresBadgeKey): string {
  return PALMARES_BADGE_LABELS[key];
}

export function badgeKindLabel(kind: PalmaresPeriodKind): string {
  return kind === 'WEEK' ? 'Semaine' : 'Jour';
}
