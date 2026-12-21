import type { DailyQuestKey } from '@hexamap/shared';
import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';

/**
 * Copie française de la salle Les Quêtes. Les clés sont anglaises, les valeurs
 * françaises ; aucun texte visible n'est écrit dans un composant. En français,
 * `0` et `1` prennent le singulier : le pluriel commence à `2`.
 */

const COUNT_FORMATTER = new Intl.NumberFormat('fr-FR');

const DAY_FORMATTER = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

function plural(count: number, one: string, many: string): string {
  const safe = Math.max(0, Math.trunc(count));
  return `${COUNT_FORMATTER.format(safe)} ${safe > 1 ? many : one}`;
}

function ecusLabel(amount: number): string {
  return plural(amount, 'écu', 'écus');
}

function chargesLabel(count: number): string {
  return plural(count, 'charge bonus', 'charges bonus');
}

function daysLabel(count: number): string {
  return plural(count, 'jour', 'jours');
}

function paid(amount: number): string {
  return `${ecusLabel(amount)} ${amount > 1 ? 'versés' : 'versé'}`;
}

/** Date civile `AAAA-MM-JJ` rendue en français, sans décalage de fuseau. */
function formatQuestDay(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const dayOfMonth = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, dayOfMonth, 12));
  if (Number.isNaN(date.getTime())) return day;

  return DAY_FORMATTER.format(date);
}

export interface QuestClaimOutcome {
  rewardEcus: number;
  allBonusGranted: boolean;
  allBonusEcus: number;
  streakBonusGranted: boolean;
  streakBonusCharges: number;
}

export const QUETES_ROOM = {
  eyebrow: 'Le registre du jour',
  title: 'Les Quêtes',
  subtitle:
    'Vos missions quotidiennes à accomplir : chaque quête terminée verse sa récompense, et la série récompense la constance.',
  loadingSession: SESSION.loading,
  loading: 'Chargement des quêtes du jour…',
  retry: 'Réessayer',
  errorTitle: 'Impossible de charger les quêtes du jour.',
  emptyTitle: 'Aucune quête aujourd’hui',
  emptyBody: 'Le registre du jour est vide. Revenez demain.',
  disabledTitle: 'Les quêtes sont désactivées',
  disabledBody: 'Les quêtes quotidiennes sont momentanément désactivées.',
  dayHeading: (day: string) => `Quêtes du jour — ${formatQuestDay(day)}`,
  quests: {
    SCRATCH_TICKETS: {
      label: (target: number) =>
        target === 1 ? 'Gratter 1 ticket' : `Gratter ${COUNT_FORMATTER.format(target)} tickets`,
      description: (target: number) =>
        target === 1
          ? 'Grattez un ticket aujourd’hui.'
          : `Grattez ${COUNT_FORMATTER.format(target)} tickets différents aujourd’hui.`,
    },
    FIND_LEGENDAIRE: {
      label: (target: number) =>
        target === 1
          ? 'Obtenir une légendaire'
          : `Obtenir ${COUNT_FORMATTER.format(target)} légendaires`,
      description: (target: number) =>
        target === 1
          ? 'Obtenez une carte légendaire aujourd’hui.'
          : `Obtenez ${COUNT_FORMATTER.format(target)} cartes légendaires aujourd’hui.`,
    },
    FIND_EPIQUES: {
      label: (target: number) =>
        target === 1 ? 'Obtenir une épique' : `Obtenir ${COUNT_FORMATTER.format(target)} épiques`,
      description: (target: number) =>
        target === 1
          ? 'Obtenez une carte épique aujourd’hui.'
          : `Obtenez ${COUNT_FORMATTER.format(target)} cartes épiques aujourd’hui.`,
    },
    SAVE_ONE_TABLEAU: {
      label: () => 'Enregistrer un tableau',
      description: (target: number) =>
        target === 1
          ? 'Enregistrez un tableau aujourd’hui.'
          : `Enregistrez ${COUNT_FORMATTER.format(target)} tableaux aujourd’hui.`,
    },
    CRAFT_CARDS: {
      label: (target: number) =>
        target === 1 ? 'Fusionner 1 fois' : `Fusionner ${COUNT_FORMATTER.format(target)} fois`,
      description: (target: number) => {
        const cards = COUNT_FORMATTER.format(target * 3);
        const crafted = COUNT_FORMATTER.format(target);
        return `Fusionnez ${COUNT_FORMATTER.format(target)} fois (${cards} cartes fusionnées pour ${crafted} carte${target > 1 ? 's' : ''}).`;
      },
    },
  } satisfies Record<
    DailyQuestKey,
    { label: (target: number) => string; description: (target: number) => string }
  >,
  unknownQuest: 'Quête inconnue',
  progressLabel: 'Progression',
  progress: (progress: number, target: number) =>
    `${COUNT_FORMATTER.format(progress)}/${COUNT_FORMATTER.format(target)}`,
  progressAria: (label: string, value: string) => `${label} : ${value}`,
  rewardLabel: 'Récompense',
  reward: (amount: number) => `+${ecusLabel(amount)}`,
  claim: 'Réclamer',
  claimed: 'Réclamé',
  streak: {
    label: 'Série',
    regionLabel: 'Votre série',
    current: (current: number, best: number) =>
      `Série ${daysLabel(current)} · record ${daysLabel(best)}`,
    nextMilestone: (days: number, charges: number) =>
      `Prochain palier : ${daysLabel(days)} → ${chargesLabel(charges)}`,
    disabled: 'La série quotidienne est momentanément désactivée.',
  },
  allBonus: {
    title: 'Bonus complet',
    pending: (ecus: number) =>
      `Bonus complet : ${ecusLabel(ecus)} quand toutes les quêtes sont réclamées.`,
    claimed: (ecus: number) => `Bonus complet réclamé : ${paid(ecus)}.`,
    statusPending: 'À réclamer',
    statusClaimed: 'Réclamé',
  },
  feedback: {
    claimSuccess: (outcome: QuestClaimOutcome): string => {
      const parts = [`Quête réclamée : ${paid(outcome.rewardEcus)}.`];
      if (outcome.allBonusGranted) {
        parts.push(`Bonus complet : ${paid(outcome.allBonusEcus)}.`);
      }
      if (outcome.streakBonusGranted) {
        parts.push(`Palier de série : ${chargesLabel(outcome.streakBonusCharges)}.`);
      }
      return parts.join(' ');
    },
    errors: {
      QUEST_ALREADY_CLAIMED: 'Cette quête est déjà réclamée.',
      QUEST_NOT_COMPLETE: 'Cette quête n’est pas encore terminée.',
      QUEST_UNKNOWN: 'Cette quête est inconnue.',
      DAILY_QUESTS_DISABLED: 'Les quêtes quotidiennes sont momentanément désactivées.',
      UNAUTHORIZED: 'Votre session a expiré. Reconnectez-vous.',
      fallback: FALLBACK_MESSAGE,
    },
  },
  releveLink: {
    label: 'Les Quêtes du jour',
    withCount: (count: number) =>
      `Les Quêtes du jour · ${COUNT_FORMATTER.format(Math.max(0, Math.trunc(count)))} à réclamer`,
  },
} as const;

/** Message français associé à un code d'erreur de l'API des quêtes. */
export function questErrorMessageForCode(code: string | null): string {
  switch (code) {
    case 'QUEST_ALREADY_CLAIMED':
      return QUETES_ROOM.feedback.errors.QUEST_ALREADY_CLAIMED;
    case 'QUEST_NOT_COMPLETE':
      return QUETES_ROOM.feedback.errors.QUEST_NOT_COMPLETE;
    case 'QUEST_UNKNOWN':
      return QUETES_ROOM.feedback.errors.QUEST_UNKNOWN;
    case 'DAILY_QUESTS_DISABLED':
      return QUETES_ROOM.feedback.errors.DAILY_QUESTS_DISABLED;
    case 'UNAUTHORIZED':
      return QUETES_ROOM.feedback.errors.UNAUTHORIZED;
    default:
      return QUETES_ROOM.feedback.errors.fallback;
  }
}
