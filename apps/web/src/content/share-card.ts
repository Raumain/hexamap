/**
 * Libellés de la page publique d'une carte partagée (`/partage/carte/:id`).
 *
 * Ton du cabinet de cartographie : la carte est une pièce de collection que
 * son propriétaire expose, jamais un profil ni une fiche de joueur. Aucun
 * libellé ne nomme d'adresse électronique ni de donnée privée.
 */
export const SHARE_CARD = {
  eyebrow: 'CARTE PARTAGÉE',
  loading: 'Chargement de la carte partagée…',
  errorTitle: 'Carte partagée introuvable',
  errorDescription: 'Cette carte partagée n’existe pas ou n’est plus disponible.',
  retry: 'Réessayer',
  back: 'Retour',
  ownerLabel: 'Propriétaire',
  ownerFallback: 'Un joueur Hexamap',
  placeLinksLabel: 'Le lieu de la carte',
  regionLink: 'Voir la région',
  departementLink: 'Voir le département',
  discoverLink: 'Découvrir Hexamap',
  regionsLink: 'Toutes les régions',
  copyLink: 'Copier le lien',
  linkCopied: 'Lien copié.',
  linkCopyFailed: 'Le lien n’a pas pu être copié.',
  actionsLabel: 'Partager cette carte',
} as const;
