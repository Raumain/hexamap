import type { CompletionRewardEligible, CompletionRewardKind } from '@hexamap/shared';
import { FALLBACK_MESSAGE } from './messages';
import { SESSION } from './session';

/**
 * Copie française des récompenses de complétion département/région.
 * Aucun texte visible n'est écrit dans un composant.
 */

const COUNT_FORMATTER = new Intl.NumberFormat('fr-FR');

const DATE_FORMATTER = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
});

const COMPLETION_REWARD_KIND_LABELS: Record<CompletionRewardKind, string> = {
  DEPARTEMENT: 'Département',
  REGION: 'Région',
};

const ERROR_MESSAGES: Record<string, string> = {
  COMPLETION_REWARDS_DISABLED: 'Les récompenses de complétion sont désactivées pour le moment.',
  UNAUTHORIZED: SESSION.expired,
  USER_NOT_FOUND: 'Compte introuvable.',
};

export function completionErrorMessageForCode(code: string | null): string {
  if (code !== null && Object.hasOwn(ERROR_MESSAGES, code)) {
    return ERROR_MESSAGES[code] ?? FALLBACK_MESSAGE;
  }
  return FALLBACK_MESSAGE;
}

function ecusLabel(count: number): string {
  const safe = Math.max(0, Math.trunc(count));
  return `${COUNT_FORMATTER.format(safe)} ${safe > 1 ? 'écus' : 'écu'}`;
}

export function completionRewardLabel(
  reward: Pick<CompletionRewardEligible, 'kind' | 'code' | 'nom' | 'rewardEcus'>,
): string {
  return `${COMPLETION_REWARD_KIND_LABELS[reward.kind]} ${reward.code} · ${reward.nom} — ${ecusLabel(reward.rewardEcus)}`;
}

export function completionClaimedAtLabel(claimedAt: string): string {
  const date = new Date(claimedAt);
  if (Number.isNaN(date.getTime())) return claimedAt;
  return DATE_FORMATTER.format(date);
}

export const COMPLETION_REWARDS = {
  title: 'Récompenses de complétion',
  description:
    'Complétez toutes les communes d’un département ou d’une région pour recevoir des écus. Une réclamation crédite d’un coup toutes les récompenses éligibles.',
  kinds: COMPLETION_REWARD_KIND_LABELS,
  loading: 'Chargement des récompenses de complétion…',
  errorTitle: 'Impossible de charger les récompenses de complétion.',
  retry: 'Réessayer',
  disabled: 'Les récompenses de complétion sont désactivées pour le moment.',
  empty: 'Aucune récompense de complétion à réclamer.',
  claim: 'Réclamer',
  claiming: 'Réclamation en cours…',
  success(total: number): string {
    if (total <= 1) {
      return `Récompense réclamée : ${ecusLabel(total)} crédité sur votre bourse.`;
    }
    return `Récompenses réclamées : ${ecusLabel(total)} crédités sur votre bourse.`;
  },
  historySummary: (count: number) => `Récompenses réclamées (${count})`,
  claimedOn: (date: string) => `Obtenue le ${date}`,
} as const;
