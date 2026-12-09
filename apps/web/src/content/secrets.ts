/**
 * Les libellés de la salle privée « Secrets » et de sa révélation.
 *
 * Aucune phrase ne décrit un secret **verrouillé** : ce fichier ne connaît ni
 * le catalogue ni le nombre de succès, et rien ici ne doit en suggérer un. Les
 * secrets eux-mêmes arrivent par l'API, une fois acquis.
 */
export const SECRETS_ROOM = {
  eyebrow: 'Le tiroir du collectionneur',
  title: 'Secrets',
  description:
    'Les succès que la maison ne révèle qu’une fois acquis. Chacun a versé sa prime, et certains ouvrent un titre.',
  loading: 'Chargement de vos secrets…',
  retry: 'Réessayer',
  activeTitleLabel: 'Titre affiché',
  activeTitleNone: 'Aucun',
  activeTitleHint: 'Le titre choisi précède votre pseudo sur la vitrine.',
  activeTitleSuccess: 'Votre titre est à jour.',
  activeTitleError: 'Impossible de changer de titre.',
  payoutLabel: 'Prime',
  titleLabel: 'Titre',
  reveal: {
    eyebrow: 'Un secret se révèle',
    title: 'Secret débloqué',
    titlePlural: 'Secrets débloqués',
    payoutPrefix: 'Prime versée :',
    close: 'Fermer',
  },
} as const;
