/**
 * Récompenses de complétion département/région (`.docs/02-database.md` §4.20).
 *
 * Hors catalogue des médailles : deux robinets séparés, plafonnés par le
 * référentiel et réglés dans `game_config`, réclamables explicitement.
 */
export const COMPLETION_REWARD_KINDS = ['DEPARTEMENT', 'REGION'] as const;

export type CompletionRewardKind = (typeof COMPLETION_REWARD_KINDS)[number];

export const COMPLETION_REWARD_NOTIFICATION = 'COMPLETION_REWARD' as const;

export interface CompletionRewardEligible {
  kind: CompletionRewardKind;
  code: string;
  nom: string;
  rewardEcus: number;
}

export interface CompletionRewardClaimed extends CompletionRewardEligible {
  claimedAt: string;
}

export interface CompletionRewardsView {
  enabled: boolean;
  eligible: CompletionRewardEligible[];
  claimed: CompletionRewardClaimed[];
}

export interface CompletionRewardsClaimResult {
  claimed: CompletionRewardEligible[];
  totalEcus: number;
}

export function completionLedgerReason(kind: CompletionRewardKind, code: string): string {
  return `COMPLETION_REWARD:${kind}:${code}`;
}

export function completionRewardNotificationRef(kind: CompletionRewardKind, code: string): string {
  return `${kind}:${code}`;
}

export function completionRewardKindLabel(kind: CompletionRewardKind): string {
  return kind === 'DEPARTEMENT' ? 'Département' : 'Région';
}
