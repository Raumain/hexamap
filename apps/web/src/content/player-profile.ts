import type { PalmaresBadgeKey, PalmaresPeriodKind } from '@hexamap/shared';
import { PALMARES_BADGE_LABELS, PROFILE_FRAMES } from '@hexamap/shared';
import { SESSION } from './session';

export const PLAYER_PROFILE = {
  eyebrow: 'SALLE VII · LA VITRINE',
  back: 'Retour',
  loading: 'Chargement de la vitrine…',
  loadingSession: SESSION.loading,
  retry: 'Réessayer',
  memberSinceLabel: 'Membre depuis',
  cardsLabel: 'Planches',
  completenessTitle: 'Complétude',
  bestTableauTitle: 'Meilleur tableau',
  bestTableauEmpty: 'Aucun tableau composé.',
  badgesTitle: 'Badges de concours',
  badgesEmpty: 'Aucun badge de concours.',
  listingsLabel: 'Annonces ouvertes',
  friendsLabel: 'Amis',
  bioEmpty: 'Aucune biographie.',
  friendAdd: 'Ajouter en ami',
  friendPending: 'Demande envoyée',
  friendAccept: 'Accepter la demande',
  friendFriends: 'Déjà ami',
  friendUnavailable: 'Indisponible',
  pts: 'pts',
  bestTableauCardsLabel: 'Les quatre planches',
  bestTableauSlotEmpty: 'Emplacement vide',
  frameLabel: 'Cadre',
  pinnedCardsTitle: 'Cartes épinglées',
  pinnedCardsAriaLabel: 'Cartes épinglées sur la vitrine',
} as const;

/** Le nom écrit du cadre : la couleur seule ne le porte jamais. */
export function profileFrameLabel(key: string): string {
  const frame = PROFILE_FRAMES.find((candidate) => candidate.key === key);
  return frame?.label ?? key;
}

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
  if (kind === 'WEEK') return 'Semaine';
  if (kind === 'THEME') return 'Thème';
  return 'Jour';
}
