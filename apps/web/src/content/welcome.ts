import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';

/**
 * Copie française du carnet de bienvenue. Aucun texte visible n'est écrit
 * dans un composant.
 */

const COUNT_FORMATTER = new Intl.NumberFormat('fr-FR');

function amount(count: number): number {
  return Math.max(0, Math.trunc(count));
}

function ecusLabel(count: number): string {
  const safe = amount(count);
  return `${COUNT_FORMATTER.format(safe)} ${safe > 1 ? 'écus' : 'écu'}`;
}

function bonusChargesLabel(count: number): string {
  const safe = amount(count);
  return `${COUNT_FORMATTER.format(safe)} ${safe > 1 ? 'charges bonus' : 'charge bonus'}`;
}

export function welcomeErrorMessageForCode(code: string | null): string {
  switch (code) {
    case 'WELCOME_GIFT_DISABLED':
      return 'Le carnet de bienvenue n’est pas disponible pour le moment.';
    case 'UNAUTHORIZED':
      return SESSION.expired;
    default:
      return FALLBACK_MESSAGE;
  }
}

export const WELCOME_GIFT = {
  eyebrow: 'Votre arrivée au cabinet',
  title: 'Votre carnet de bienvenue',
  announcement(ecus: number, bonusCharges: number): string {
    return `${ecusLabel(ecus)} et ${bonusChargesLabel(bonusCharges)} vous attendent.`;
  },
  detail: '2 tickets offerts en plus des charges de départ',
  claim: 'Récupérer',
  claiming: 'Réclamation en cours…',
  later: 'Plus tard',
  close: 'Fermer',
  successTitle: 'Carnet réclamé',
  success(ecus: number, bonusCharges: number): string {
    return `${ecusLabel(ecus)} et ${bonusChargesLabel(bonusCharges)} ont été ajoutés à votre compte.`;
  },
  alreadyClaimed: 'Votre carnet de bienvenue a déjà été réclamé.',
  errorFallback: FALLBACK_MESSAGE,
} as const;
