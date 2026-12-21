import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';

/** Copies françaises de la découverte sans compte (P0.5). */

const COUNT_FORMATTER = new Intl.NumberFormat('fr-FR');

export const DECOUVERTE = {
  eyebrow: 'La découverte',
  title: 'Découverte sans compte',
  intro:
    'Deux tickets d’essai vous attendent, sans charge ni inscription. Aucune session n’est créée avant votre clic sur « Essayer gratuitement » : chaque carte grattée vous est alors réservée, et créer votre compte vous permet de la retrouver dans votre cabinet.',
  startCta: 'Essayer gratuitement',
  starting: 'Ouverture de votre essai…',
  startError: 'La session d’essai n’a pas pu s’ouvrir. Réessayez.',
  loading: 'Chargement de votre découverte…',
  loadingTicket: 'Chargement du ticket d’essai…',
  errorTitle: 'La découverte n’a pas pu être chargée.',
  retry: 'Réessayer',
  disabled:
    'La découverte sans compte est momentanément indisponible. Vous pouvez déjà créer votre compte.',
  sessionExpired:
    'Votre session d’essai a expiré. Relancez un essai ou créez un compte pour continuer.',
  restartGuest: 'Relancer un essai',
  quotaReached:
    'Vous avez utilisé vos deux tickets d’essai. Créez un compte pour continuer la découverte.',
  ticketExpired: 'Votre ticket d’essai a expiré.',
  soundOn: 'Activer les retours sonores',
  soundOff: 'Couper les retours sonores',
  ticketHeading: 'Votre ticket d’essai',
  ticketEmpty: 'Votre ticket d’essai est prêt à être gratté.',
  getTicket: 'Obtenir un ticket',
  newTicket: 'Ouvrir un autre ticket',
  exhaustedTitle: 'Ce ticket d’essai est soldé.',
  exhaustedBody: 'Les cartes révélées vous attendent dans votre collection d’essai.',
  createAccountCta: 'Créer mon compte pour garder mes cartes',
  createAccountShort: 'Créer mon compte',
  loginLink: 'Se connecter',
  backHome: 'Retour à la vitrine',
  headerBrand: 'Hexamap',
  headerTagline: 'Cabinet de cartographie',
  cardsHeading: 'Vos cartes obtenues',
  emptyCards: 'Grattez votre premier ticket pour découvrir vos premières cartes.',
  cardsLoading: 'Chargement de vos cartes…',
  cardsError: 'Vos cartes n’ont pas pu être chargées.',
  cardsToRecover(count: number): string {
    const safe = Math.max(0, Math.trunc(count));
    return `${COUNT_FORMATTER.format(safe)} ${safe > 1 ? 'cartes à récupérer' : 'carte à récupérer'}`;
  },
  cardsRecovered(count: number): string {
    const safe = Math.max(0, Math.trunc(count));
    if (safe === 0) return 'Aucune carte à récupérer.';
    return `${COUNT_FORMATTER.format(safe)} ${safe > 1 ? 'cartes récupérées' : 'carte récupérée'}`;
  },
  ticketsLeft(remaining: number, total: number): string {
    return `${remaining} ticket${remaining > 1 ? 's' : ''} d’essai sur ${total}`;
  },
  cardRevealed(index: number): string {
    return `Case ${index + 1} révélée.`;
  },
  registeredTitle: 'Votre cabinet vous attend',
  registeredBody: 'Vous êtes connecté : retrouvez vos cartes et vos tickets dans votre cabinet.',
  registeredCta: 'Ouvrir mon relevé',
  gridLabel: 'Grille du ticket',
  footer: 'Hexamap · Découverte sans compte',
  footerLegalLabel: 'Informations légales',
  retryClaim: 'Réessayer la récupération',
  continueToCabinet: 'Continuer vers Le Relevé',
  footerSources: 'Sources : Etalab (Licence Ouverte 2.0), Base Adresse Nationale, INSEE, IGN.',
  guestMark: 'Essai en cours',
  claimSuccessTitle: 'Vos cartes sont récupérées',
  entryHighlights: [
    {
      title: 'Deux tickets offerts',
      body: 'Deux tickets d’essai à gratter, sans consommer de charge. Le premier garantit une carte de chaque catégorie, sans case pré-révélée.',
    },
    {
      title: 'Sans inscription au départ',
      body: 'Ouvrez votre essai en un geste et découvrez de vraies cartes.',
    },
    {
      title: 'Cartes récupérables',
      body: 'Créez votre compte pour retrouver chaque carte obtenue dans votre cabinet.',
    },
  ],
} as const;

export function guestClaimErrorMessage(code: string | null, fallback: string | null): string {
  switch (code) {
    case 'GUEST_ALREADY_CLAIMED':
      return 'Ces cartes d’essai ont déjà été rattachées à un compte.';
    case 'GUEST_SESSION_NOT_FOUND':
      return 'La session d’essai est introuvable ou a expiré.';
    case 'GUEST_NOT_REGISTERED':
      return 'Créez un compte pour récupérer vos cartes.';
    case 'UNAUTHORIZED':
      return SESSION.expired;
    default:
      return fallback && fallback.length > 0 ? fallback : FALLBACK_MESSAGE;
  }
}

export function guestStartErrorMessage(code: string | null): string {
  switch (code) {
    case 'ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY':
      return 'Votre essai est déjà en cours.';
    default:
      return DECOUVERTE.startError;
  }
}
