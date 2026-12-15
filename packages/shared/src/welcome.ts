/**
 * Le carnet de bienvenue (`.docs/02-database.md` §4.18).
 *
 * Réclamation explicite et idempotente : une seule fois par compte, derrière
 * l'interrupteur `WELCOME_GIFT_ENABLED`. Les montants vivent en `game_config`.
 */
export const WELCOME_DEFAULT_ECUS = 100;
export const WELCOME_DEFAULT_BONUS_CHARGES = 2;

export interface WelcomeState {
  enabled: boolean;
  eligible: boolean;
  ecus: number;
  bonusCharges: number;
}

export interface WelcomeClaimResult {
  granted: boolean;
  ecus: number;
  bonusCharges: number;
}

export const WELCOME_DISABLED_STATE: WelcomeState = {
  enabled: false,
  eligible: false,
  ecus: 0,
  bonusCharges: 0,
};

/** Raison du grand-livre : une ligne par compte, préfixée par le type. */
export function welcomeLedgerReason(userId: string): string {
  return `WELCOME_GIFT:${userId}`;
}
