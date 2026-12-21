import {
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  FEEDBACK_SCREENSHOT_MIMES,
} from '@hexamap/shared';

const SCREENSHOT_MIMES_LABEL = 'PNG, JPEG ou WebP';
const SCREENSHOT_MAX_LABEL = '2 Mo';

/** Copie française du signalement joueur. */
export const FEEDBACK_UI = {
  trigger: 'Signaler',
  triggerHint: 'Signaler un bug ou une suggestion',
  title: 'Signaler au cabinet',
  intro: 'Décrivez ce qui vous arrête ou ce qui vous manque : le cabinet transmet votre retour.',
  type: {
    legend: 'Nature du signalement',
    bug: 'Bug',
    suggestion: 'Suggestion',
  },
  message: {
    label: 'Votre message',
    placeholders: {
      bug: 'Décrivez précisément le problème : ce que vous faisiez, ce que vous attendiez et ce que vous avez observé.',
      suggestion:
        'Décrivez précisément la fonctionnalité souhaitée et ce qu’elle vous apporterait.',
    },
  },
  screenshot: {
    label: 'Capture d’écran (optionnelle)',
    hint: `Une image ${SCREENSHOT_MIMES_LABEL}, ${SCREENSHOT_MAX_LABEL} maximum.`,
    accept: FEEDBACK_SCREENSHOT_MIMES.join(','),
    remove: 'Retirer la capture',
  },
  warning:
    'Votre message, votre capture et le contexte technique (page, navigateur, langue, version, date) seront publiés publiquement sur GitHub.',
  actions: {
    submit: 'Envoyer',
    sending: 'Envoi…',
    close: 'Fermer',
  },
  errors: {
    messageMin: `Votre message doit contenir au moins ${FEEDBACK_MESSAGE_MIN} caractères.`,
    messageMax: `Votre message ne peut pas dépasser ${FEEDBACK_MESSAGE_MAX} caractères.`,
    screenshotType: `La capture doit être au format ${SCREENSHOT_MIMES_LABEL}.`,
    screenshotSize: `La capture ne doit pas dépasser ${SCREENSHOT_MAX_LABEL}.`,
    unavailable: 'Le signalement est momentanément indisponible. Réessayez un peu plus tard.',
    rateLimited: 'Vous avez envoyé trop de signalements récemment. Patientez avant de réessayer.',
    githubFailed: 'Le signalement n’a pas pu être transmis au dépôt. Réessayez dans un instant.',
    validation: 'Le signalement contient des informations invalides. Vérifiez votre message.',
    unauthorized: 'Votre session a expiré. Reconnectez-vous pour signaler un problème.',
    fallback: 'Le signalement n’a pas abouti. Réessayez.',
  },
  success: {
    title: 'Signalement transmis',
    body: (number: number) =>
      `Votre signalement a été publié dans l’issue GitHub n° ${number}. Suivez sa suite dans le Guichet.`,
    link: 'Ouvrir le Guichet',
  },
} as const;
