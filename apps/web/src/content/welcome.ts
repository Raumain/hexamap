import { DEMO_CARD_COUNT, type DemoCard, type DemoCell, RARITY_LABELS } from '@hexamap/shared';
import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';
import { CATEGORY_LABELS } from './tickets';

/**
 * Copie française du carnet de bienvenue et du ticket d'essai public.
 * Aucun texte visible n'est écrit dans un composant.
 */

const COUNT_FORMATTER = new Intl.NumberFormat('fr-FR');
const SCORE_FORMATTER = new Intl.NumberFormat('fr-FR');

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

const STATION_LABEL = 'Station-service';

export const DEMO_TICKET = {
  eyebrow: 'Le ticket d’essai',
  title: 'Essayez un ticket sans compte',
  intro:
    'Quatre cases cachent trois cartes et une station. Touchez-les pour voir comment se gratte un bordereau.',
  networkNote:
    'Aperçu local de la démonstration : l’essai réel, avec deux tickets et vos cartes à récupérer, vit dans la Découverte.',
  gridLabel: 'Grille du ticket d’essai',
  cellLabel(index: number): string {
    return `Révéler la case ${index + 1}`;
  },
  cellRevealedLabel(index: number): string {
    return `Case ${index + 1}, révélée`;
  },
  hiddenCellLabel: 'Case non révélable',
  stationLabel: STATION_LABEL,
  stationDetail: 'Deux grattages de plus sur un vrai ticket.',
  revealedCardsTitle: 'Les cartes de la démonstration',
  cardMeta(card: DemoCard): string {
    return `${CATEGORY_LABELS[card.category]} · ${RARITY_LABELS[card.rarity]} · ${SCORE_FORMATTER.format(card.score)} points`;
  },
  progress(cards: number): string {
    return `${cards} ${cards > 1 ? 'cartes révélées' : 'carte révélée'} sur ${DEMO_CARD_COUNT}`;
  },
  revealAnnouncement(cell: DemoCell): string {
    if (!cell.revealable) return '';
    if (cell.kind === 'STATION') {
      return `Case ${cell.index + 1} révélée : ${STATION_LABEL}.`;
    }
    const card = cell.card;
    return `Case ${cell.index + 1} révélée : ${card.name}, ${CATEGORY_LABELS[card.category]}, ${RARITY_LABELS[card.rarity]}.`;
  },
  completeAnnouncement: `Les ${DEMO_CARD_COUNT} cartes et la station sont révélées. Créez un compte pour conserver vos vraies planches.`,
  emptyHint: 'Révélez une case pour découvrir une carte.',
  cta: 'Essayer gratuitement',
} as const;
