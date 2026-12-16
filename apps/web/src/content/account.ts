import { PASSWORD_MIN_LENGTH, PSEUDO_MAX_LENGTH, PSEUDO_MIN_LENGTH } from '@hexamap/shared';

import { SESSION } from './session';

/**
 * Les libellés de la salle « Mon compte ». Les clés sont anglaises, les valeurs
 * françaises, et aucune phrase n’est écrite dans le composant.
 */

/** Bornes d’affichage : le serveur reste seul juge des deux règles. */
export const ACCOUNT_BIO_MAX_LENGTH = 280;
export const ACCOUNT_PASSWORD_MIN_LENGTH = PASSWORD_MIN_LENGTH;
export const PIN_MAX = 5;

const CARD_NUMBER_FORMAT = new Intl.NumberFormat('fr-FR');

/** Le nombre de cartes distinctes qui débloque un cadre, écrit en français. */
function frameThresholdLabel(threshold: number): string {
  return `${CARD_NUMBER_FORMAT.format(threshold)} cartes différentes`;
}

/** Le compteur de cartes distinctes possédées, accordé au singulier. */
function distinctCardsLabel(count: number): string {
  const formatted = CARD_NUMBER_FORMAT.format(count);
  return count === 1 ? '1 carte différente' : `${formatted} cartes différentes`;
}

export const ACCOUNT_ROOM = {
  eyebrow: 'Le registre du titulaire',
  title: 'Mon compte',
  subtitle: 'Votre identité au cabinet : pseudo, courriel, mot de passe, vitrine et données.',
  loadingSession: SESSION.loading,
  retry: 'Réessayer',
  identity: {
    title: 'Identité',
    description:
      'Votre pseudo est votre nom public : il sert d’adresse dans la vitrine et dans les relations.',
    currentLabel: 'Pseudo actuel',
    label: 'Nouveau pseudo',
    hint: `De ${PSEUDO_MIN_LENGTH} à ${PSEUDO_MAX_LENGTH} caractères : lettres, chiffres, tirets et traits de soulignement, sans espace.`,
    unchanged: 'C’est déjà votre pseudo.',
    submit: 'Changer de pseudo',
    success: 'Votre pseudo est à jour.',
    viewProfile: 'Voir mon profil public',
  },
  email: {
    title: 'Courriel',
    description: 'Chaque compte s’identifie par une adresse.',
    currentLabel: 'Adresse actuelle',
    label: 'Nouvelle adresse',
    placeholder: 'prenom@exemple.fr',
    invalid: 'Saisissez une adresse électronique valide.',
    submit: 'Changer d’adresse',
    success: 'Votre demande de changement d’adresse est enregistrée.',
  },
  password: {
    title: 'Mot de passe',
    description: '',
    currentLabel: 'Mot de passe actuel',
    newLabel: 'Nouveau mot de passe',
    confirmLabel: 'Confirmation du nouveau mot de passe',
    currentRequired: 'Saisissez votre mot de passe actuel.',
    tooShort: `Le nouveau mot de passe doit contenir au moins ${ACCOUNT_PASSWORD_MIN_LENGTH} caractères.`,
    mismatch: 'Les deux saisies ne correspondent pas.',
    submit: 'Changer de mot de passe',
    success: 'Votre mot de passe est à jour.',
  },
  profile: {
    title: 'Bio et visibilité',
    description:
      'La vitrine montre votre pseudo, votre ancienneté et vos cartes. Jamais votre adresse, jamais votre solde.',
    loading: 'Chargement de votre vitrine…',
    loadError: 'Impossible de lire votre vitrine.',
    bioLabel: 'Biographie',
    bioPlaceholder: 'Quelques mots sur votre collection…',
    bioHint: `${ACCOUNT_BIO_MAX_LENGTH} caractères au plus.`,
    publicLabel: 'Vitrine publique',
    publicHint:
      'Décochée, votre vitrine répond « introuvable » à tous les autres joueurs. Vous continuez de la voir depuis votre profil.',
    submit: 'Enregistrer la vitrine',
    success: 'Votre vitrine est à jour.',
  },
  frame: {
    title: 'Cadre de profil',
    description:
      'Choisissez le cadre affiché autour de votre vitrine. Chaque cadre se débloque par le nombre de cartes différentes que vous possédez ; aucun ne s’achète.',
    loading: 'Chargement de votre cadre…',
    loadingCards: 'Chargement de votre collection…',
    cardsError: 'Impossible de lire votre collection.',
    current: (label: string | null) => (label ? `Cadre actif : ${label}` : 'Aucun cadre actif.'),
    distinctHint: (count: number) => `Vous possédez ${distinctCardsLabel(count)}.`,
    chooseLabel: 'Choisir un cadre',
    none: 'Aucun cadre',
    noneHint: 'Retirer le cadre de votre vitrine.',
    threshold: frameThresholdLabel,
    unlocked: 'Débloqué',
    locked: 'Verrouillé',
    saving: 'Enregistrement du cadre…',
    success: (label: string) => `Cadre choisi : ${label}.`,
    removed: 'Cadre retiré.',
  },
  pins: {
    title: 'Cartes épinglées',
    description:
      'Épinglez jusqu’à cinq cartes de votre collection pour les mettre en avant sur votre vitrine publique. L’ordre de la liste est celui de la vitrine.',
    loading: 'Chargement de vos cartes épinglées…',
    loadingCards: 'Chargement de votre collection…',
    cardsError: 'Impossible de lire votre collection.',
    retry: 'Réessayer',
    limit: (count: number) => `${count} / ${PIN_MAX} cartes épinglées`,
    empty: 'Aucune carte épinglée pour le moment.',
    listLabel: 'Cartes épinglées, dans l’ordre de la vitrine',
    position: (position: number) => `Position ${position}`,
    moveUpAria: (nom: string) => `Monter ${nom}`,
    moveDownAria: (nom: string) => `Descendre ${nom}`,
    remove: 'Retirer',
    removeAria: (nom: string) => `Retirer ${nom} des cartes épinglées`,
    candidatesTitle: 'Cartes disponibles',
    candidatesListLabel: 'Cartes de votre collection disponibles à l’épinglage',
    noCards: 'Votre collection est vide : aucune carte à épingler.',
    allPinned: 'Toutes les cartes de votre collection sont déjà épinglées.',
    filteredEmptyTitle: 'Aucune carte ne correspond à ces filtres.',
    filteredEmptyDescription:
      'Modifiez ou réinitialisez les filtres pour retrouver vos cartes à épingler.',
    resetFilters: 'Réinitialiser les filtres',
    results: (count: number) =>
      count === 1 ? '1 carte disponible' : `${count} cartes disponibles`,
    add: 'Épingler',
    addAria: (nom: string) => `Épingler ${nom}`,
    maxReached: 'Cinq cartes épinglées au maximum. Retirez-en une pour en ajouter une autre.',
    saving: 'Mise à jour des cartes épinglées…',
    saved: 'Cartes épinglées mises à jour.',
    removed: 'Carte retirée des épingles.',
    orderSaved: 'Ordre des cartes épinglées mis à jour.',
  },
  badges: {
    title: 'Badges de concours',
    description: 'Les podiums du Palmarès, groupés par métal.',
    loading: 'Chargement de vos badges…',
    error: 'Impossible de charger vos badges.',
    empty: 'Aucun badge de concours. Le Palmarès récompense chaque semaine et chaque jour.',
  },
  preferences: {
    title: 'Son des révélations',
    description: 'Le son des révélations se règle sur cet appareil.',
    soundLabel: 'Jouer un son lors des révélations',
    soundHint:
      'Un court son accompagne l’ouverture d’un ticket ou d’une Pépite. Désactivé par défaut.',
  },
  export: {
    title: 'Vos données',
    description:
      'Un fichier JSON réunit vos cartes, vos tableaux, vos médailles, votre grand-livre, vos relations et votre profil. Il se télécharge depuis votre session.',
    submit: 'Télécharger mes données',
    hint: 'Il porte la date de l’export dans son profil.',
  },
  danger: {
    title: 'Fermer le compte',
    description:
      'La fermeture supprime votre compte et tout ce qu’il porte : cartes, tickets, tableaux, annonces, médailles, grand-livre, relations. Aucune copie n’est conservée, aucune restauration n’est possible.',
    warning: 'Vos écus et vos cartes ne sont jamais remboursés : cette action est définitive.',
    passwordLabel: 'Mot de passe',
    passwordRequired: 'Saisissez votre mot de passe.',
    confirmationLabel: 'Recopiez votre pseudo',
    confirmationRequired: 'Recopiez votre pseudo pour confirmer.',
    mismatch: 'La saisie ne correspond pas à votre pseudo.',
    submit: 'Supprimer définitivement mon compte',
    success: 'Votre compte est fermé. Vous allez être redirigé.',
    closed: 'La fermeture de compte n’est pas encore disponible.',
  },
} as const;

/** Un message français par code stable du contrat, plus un repli générique. */
const FALLBACK_ACCOUNT_ERROR = SESSION.fallback;

const ACCOUNT_ERROR_MESSAGES: Record<string, string> = {
  PSEUDO_INVALID: 'Ce pseudo n’est pas conforme. Vérifiez sa longueur et ses caractères.',
  PSEUDO_TAKEN: 'Ce pseudo est déjà pris. Essayez-en un autre.',
  EMAIL_ALREADY_EXISTS: 'Un compte utilise déjà cette adresse.',
  EMAIL_VERIFICATION_DISABLED:
    'Le changement de courriel est momentanément indisponible. Votre adresse n’a pas été modifiée.',
  CURRENT_PASSWORD_REQUIRED: 'Saisissez votre mot de passe actuel pour le remplacer.',
  INVALID_PASSWORD: 'Le mot de passe saisi est incorrect.',
  PASSWORD_TOO_SHORT: 'Le nouveau mot de passe est trop court.',
  CONFIRMATION_MISMATCH: 'La saisie ne correspond pas à votre pseudo.',
  ACCOUNT_DELETION_DISABLED:
    'La fermeture de compte est momentanément indisponible. Rien n’a été supprimé.',
  ACCOUNT_PURGE_INCOMPLETE: 'La suppression a laissé des données derrière elle. Signalez-le.',
  PIN_NOT_OWNED: 'Cette carte ne vous appartient pas.',
  PIN_LIMIT_REACHED: 'Cinq cartes épinglées au maximum.',
  PIN_DUPLICATE: 'Une même carte ne peut être épinglée qu’une fois.',
  FRAME_INVALID: 'Ce cadre n’existe pas.',
  FRAME_NOT_UNLOCKED: 'Ce cadre n’est pas encore débloqué.',
  UNAUTHORIZED: SESSION.expired,
};

export function accountErrorMessage(code: string | null): string {
  if (code === null) {
    return FALLBACK_ACCOUNT_ERROR;
  }
  return ACCOUNT_ERROR_MESSAGES[code] ?? FALLBACK_ACCOUNT_ERROR;
}
