import { FALLBACK_MESSAGE } from './messages';

export const SESSION = {
  loading: 'Chargement de votre session…',
  expired: 'Votre session a expiré. Reconnectez-vous.',
  fallback: FALLBACK_MESSAGE,
  unavailableTitle: 'Votre session n’a pas pu être vérifiée.',
  unavailableHint:
    'Votre connexion a peut-être été interrompue. Réessayez : vous n’avez pas été déconnecté.',
  retry: 'Réessayer',
} as const;
