/**
 * Parrainage progressif (`.docs/02-database.md` §4.21).
 *
 * Deux paliers ajoutés après la qualification existante, uniques par filleul :
 * `FIRST_TABLEAU` (écus au parrain) et `STREAK_7` (charge bonus au parrain).
 * Les montants vivent dans `game_config`.
 */
export const REFERRAL_MILESTONES = ['FIRST_TABLEAU', 'STREAK_7'] as const;

export type ReferralMilestone = (typeof REFERRAL_MILESTONES)[number];

const REFERRAL_MILESTONE_SET: ReadonlySet<string> = new Set(REFERRAL_MILESTONES);

export function isReferralMilestone(value: unknown): value is ReferralMilestone {
  return typeof value === 'string' && REFERRAL_MILESTONE_SET.has(value);
}

export const REFERRAL_MILESTONE_NOTIFICATION = 'REFERRAL_MILESTONE' as const;

export interface ReferralMilestoneDefinition {
  key: ReferralMilestone;
  label: string;
  description: string;
  rewardKind: 'ECUS' | 'CHARGES';
}

export const REFERRAL_MILESTONE_DEFINITIONS: Record<
  ReferralMilestone,
  ReferralMilestoneDefinition
> = {
  FIRST_TABLEAU: {
    key: 'FIRST_TABLEAU',
    label: 'Premier tableau',
    description: 'Votre filleul enregistre son premier tableau.',
    rewardKind: 'ECUS',
  },
  STREAK_7: {
    key: 'STREAK_7',
    label: 'Série de 7 jours',
    description: 'Votre filleul atteint sept jours de série quotidienne.',
    rewardKind: 'CHARGES',
  },
};

export interface ReferralMilestoneState {
  key: ReferralMilestone;
  reached: boolean;
  awardedAt: string | null;
}

export interface ReferralMilestoneFollower {
  referredId: string;
  pseudo: string;
  milestones: ReferralMilestoneState[];
}

export interface ReferralMilestonePublicDefinition extends ReferralMilestoneDefinition {
  rewardAmount: number;
}

export interface ReferralMilestonesView {
  enabled: boolean;
  milestones: ReferralMilestonePublicDefinition[];
  followers: ReferralMilestoneFollower[];
}

export function referralMilestoneLedgerReason(
  referredId: string,
  milestone: ReferralMilestone,
): string {
  return `REFERRAL_MILESTONE:${referredId}:${milestone}`;
}

export function referralMilestoneNotificationRef(
  referredId: string,
  milestone: ReferralMilestone,
): string {
  return `${referredId}:${milestone}`;
}
