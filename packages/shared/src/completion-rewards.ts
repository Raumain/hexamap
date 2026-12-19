/**
 * Récompenses de complétion département/région (`.docs/02-database.md` §4.20).
 *
 * Hors catalogue des médailles : deux robinets séparés, plafonnés par le
 * référentiel et réglés dans `game_config`, réclamables explicitement.
 *
 * Phase B18 : chaque entité récompense des paliers de pourcentage de communes
 * distinctes possédées (10, 25, 50, 75 et 100 %). Les codes historiques sans
 * suffixe de palier restent lisibles et représentent l'ancien 100 %.
 */
export const COMPLETION_REWARD_KINDS = ['DEPARTEMENT', 'REGION'] as const;

export type CompletionRewardKind = (typeof COMPLETION_REWARD_KINDS)[number];

export const COMPLETION_REWARD_TIERS = [10, 25, 50, 75, 100] as const;

export type CompletionRewardTier = (typeof COMPLETION_REWARD_TIERS)[number];

export const COMPLETION_REWARD_NOTIFICATION = 'COMPLETION_REWARD' as const;

export interface CompletionRewardEligible {
  kind: CompletionRewardKind;
  code: string;
  nom: string;
  tier: CompletionRewardTier;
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

/**
 * Seuil atteint en calcul entier : `owned * 100 >= total * tier`, jamais en
 * flottant. Une entité sans commune référencée n'atteint aucun palier.
 */
export function completionTierReached(
  owned: number,
  total: number,
  tier: CompletionRewardTier,
): boolean {
  return total > 0 && owned * 100 >= total * tier;
}

/** Nombre minimal de communes distinctes pour atteindre un palier (arrondi haut). */
export function completionTierTarget(total: number, tier: CompletionRewardTier): number {
  return total > 0 ? Math.ceil((total * tier) / 100) : 0;
}

/** Palier le plus élevé atteint, ou `null` si aucun ne l'est. */
export function completionHighestReachedTier(
  owned: number,
  total: number,
): CompletionRewardTier | null {
  for (let index = COMPLETION_REWARD_TIERS.length - 1; index >= 0; index -= 1) {
    const tier = COMPLETION_REWARD_TIERS[index];
    if (tier !== undefined && completionTierReached(owned, total, tier)) {
      return tier;
    }
  }
  return null;
}

/** Prochain palier à atteindre, ou `null` si l'entité est complète (ou vide). */
export function completionNextTier(owned: number, total: number): CompletionRewardTier | null {
  if (total <= 0) return null;
  for (const tier of COMPLETION_REWARD_TIERS) {
    if (!completionTierReached(owned, total, tier)) {
      return tier;
    }
  }
  return null;
}

/** Code stable et unique d'un palier : `<codeEntite>:<tier>` (ex. `D1:25`). */
export function completionRewardCode(entityCode: string, tier: CompletionRewardTier): string {
  return `${entityCode}:${tier}`;
}

/**
 * Sépare un code de récompense en code d'entité et palier. Un code sans suffixe
 * de palier connu est une ligne historique (ancien 100 %).
 */
export function completionRewardCodeParts(code: string): {
  entityCode: string;
  tier: CompletionRewardTier | null;
} {
  const separator = code.lastIndexOf(':');
  if (separator > 0) {
    const suffix = code.slice(separator + 1);
    const tier = COMPLETION_REWARD_TIERS.find((candidate) => String(candidate) === suffix);
    if (tier !== undefined) {
      return { entityCode: code.slice(0, separator), tier };
    }
  }
  return { entityCode: code, tier: null };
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
