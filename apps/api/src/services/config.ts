import { HttpError } from '../lib/http-error';
import type { Executor } from './draw';

export interface ScratchConfig {
  cap: number;
  regenMs: number;
  startCharges: number;
}

/**
 * Les trois clés du carnet, et elles seules : la disponibilité des charges ne
 * doit pas dépendre d'une clé des phases 27 à 29 (amis, médailles).
 */
const SCRATCH_KEYS = ['SCRATCH_CHARGE_CAP', 'SCRATCH_REGEN_MS', 'SCRATCH_START_CHARGES'];

function configMissing(): HttpError {
  return new HttpError(503, 'GAME_CONFIG_MISSING', 'Configuration de jeu incomplète.');
}

function requireNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw configMissing();
  }
  return value;
}

function requireBoolean(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw configMissing();
  }
  return value;
}

/** Lit la configuration du carnet. Aucune valeur par défaut, aucun cache. */
export async function readScratchConfig(exec: Executor): Promise<ScratchConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', SCRATCH_KEYS)
    .execute();

  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    cap: requireNumber(values.get('SCRATCH_CHARGE_CAP')),
    regenMs: requireNumber(values.get('SCRATCH_REGEN_MS')),
    startCharges: requireNumber(values.get('SCRATCH_START_CHARGES')),
  };
}

export interface ShopConfig {
  dailyPurchaseCap: number;
}

/** Lit le plafond quotidien d'écus. Aucune valeur par défaut, aucun cache. */
export async function readShopConfig(exec: Executor): Promise<ShopConfig> {
  const row = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', '=', 'SHOP_DAILY_PURCHASE_CAP')
    .executeTakeFirst();

  return { dailyPurchaseCap: requireNumber(row?.value) };
}

/**
 * Le barème du Palmarès (`.docs/02-database.md` §4.1). Les onze clés sont
 * exigées : un montant absent est une erreur explicite, jamais un défaut
 * silencieux dans le code. Les montants vivent en base parce qu'un concours se
 * règle sans migration.
 */
export interface PalmaresConfig {
  payoutsEnabled: boolean;
  weeklyEcus: readonly [number, number, number];
  weeklyCharges: readonly [number, number];
  dailyEcus: number;
  minEntries: number;
  compositionLockWeeks: number;
  themeEcusBonus: number;
  themeChargesBonus: number;
}

const PALMARES_KEYS = [
  'PALMARES_PAYOUTS_ENABLED',
  'PALMARES_WEEKLY_ECUS_1',
  'PALMARES_WEEKLY_ECUS_2',
  'PALMARES_WEEKLY_ECUS_3',
  'PALMARES_WEEKLY_CHARGES_1',
  'PALMARES_WEEKLY_CHARGES_2',
  'PALMARES_DAILY_ECUS',
  'PALMARES_MIN_ENTRIES',
  'PALMARES_COMPOSITION_LOCK_WEEKS',
  'PALMARES_THEME_ECUS_BONUS',
  'PALMARES_THEME_CHARGES_BONUS',
];

/** Lit le barème du Palmarès. Aucune valeur par défaut, aucun cache. */
export async function readPalmaresConfig(exec: Executor): Promise<PalmaresConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', PALMARES_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    payoutsEnabled: requireBoolean(values.get('PALMARES_PAYOUTS_ENABLED')),
    weeklyEcus: [
      requireNumber(values.get('PALMARES_WEEKLY_ECUS_1')),
      requireNumber(values.get('PALMARES_WEEKLY_ECUS_2')),
      requireNumber(values.get('PALMARES_WEEKLY_ECUS_3')),
    ],
    weeklyCharges: [
      requireNumber(values.get('PALMARES_WEEKLY_CHARGES_1')),
      requireNumber(values.get('PALMARES_WEEKLY_CHARGES_2')),
    ],
    dailyEcus: requireNumber(values.get('PALMARES_DAILY_ECUS')),
    minEntries: requireNumber(values.get('PALMARES_MIN_ENTRIES')),
    compositionLockWeeks: requireNumber(values.get('PALMARES_COMPOSITION_LOCK_WEEKS')),
    themeEcusBonus: requireNumber(values.get('PALMARES_THEME_ECUS_BONUS')),
    themeChargesBonus: requireNumber(values.get('PALMARES_THEME_CHARGES_BONUS')),
  };
}

/**
 * Le barème du parrainage (`.docs/02-database.md` §4.1). Les six clés sont
 * exigées : un montant absent est une erreur explicite, jamais un défaut
 * silencieux dans le code. Les montants vivent en base parce qu'un plafond
 * mensuel se règle sans migration.
 */
export interface ReferralConfig {
  payoutsEnabled: boolean;
  rewardEcus: number;
  bonusCharges: number;
  minTickets: number;
  monthlyCap: number;
  claimWindowMs: number;
}

const REFERRAL_KEYS = [
  'REFERRAL_PAYOUTS_ENABLED',
  'REFERRAL_REWARD_ECUS',
  'REFERRAL_BONUS_CHARGES',
  'REFERRAL_MIN_TICKETS',
  'REFERRAL_MONTHLY_CAP',
  'REFERRAL_CLAIM_WINDOW_MS',
];

/** Lit le barème du parrainage. Aucune valeur par défaut, aucun cache. */
export async function readReferralConfig(exec: Executor): Promise<ReferralConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', REFERRAL_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    payoutsEnabled: requireBoolean(values.get('REFERRAL_PAYOUTS_ENABLED')),
    rewardEcus: requireNumber(values.get('REFERRAL_REWARD_ECUS')),
    bonusCharges: requireNumber(values.get('REFERRAL_BONUS_CHARGES')),
    minTickets: requireNumber(values.get('REFERRAL_MIN_TICKETS')),
    monthlyCap: requireNumber(values.get('REFERRAL_MONTHLY_CAP')),
    claimWindowMs: requireNumber(values.get('REFERRAL_CLAIM_WINDOW_MS')),
  };
}

/** Le barème des quêtes quotidiennes (`.docs/02-database.md` §4.17). */
export interface DailyQuestsConfig {
  questsEnabled: boolean;
  rewardEcus: number;
  allBonusEcus: number;
  streakEnabled: boolean;
  streakBonusCharges: number;
}

const DAILY_QUEST_KEYS = [
  'DAILY_QUESTS_ENABLED',
  'DAILY_QUEST_REWARD_ECUS',
  'DAILY_QUEST_ALL_BONUS_ECUS',
  'DAILY_STREAK_ENABLED',
  'DAILY_STREAK_BONUS_CHARGES',
];

/** Lit le barème des quêtes. Aucune valeur par défaut, aucun cache. */
export async function readDailyQuestsConfig(exec: Executor): Promise<DailyQuestsConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', DAILY_QUEST_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    questsEnabled: requireBoolean(values.get('DAILY_QUESTS_ENABLED')),
    rewardEcus: requireNumber(values.get('DAILY_QUEST_REWARD_ECUS')),
    allBonusEcus: requireNumber(values.get('DAILY_QUEST_ALL_BONUS_ECUS')),
    streakEnabled: requireBoolean(values.get('DAILY_STREAK_ENABLED')),
    streakBonusCharges: requireNumber(values.get('DAILY_STREAK_BONUS_CHARGES')),
  };
}

/** Le carnet de bienvenue (`.docs/02-database.md` §4.18). */
export interface WelcomeConfig {
  enabled: boolean;
  ecus: number;
  bonusCharges: number;
}

const WELCOME_KEYS = ['WELCOME_GIFT_ENABLED', 'WELCOME_GIFT_ECUS', 'WELCOME_GIFT_BONUS_CHARGES'];

/** Lit le carnet de bienvenue. Aucune valeur par défaut, aucun cache. */
export async function readWelcomeConfig(exec: Executor): Promise<WelcomeConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', WELCOME_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    enabled: requireBoolean(values.get('WELCOME_GIFT_ENABLED')),
    ecus: requireNumber(values.get('WELCOME_GIFT_ECUS')),
    bonusCharges: requireNumber(values.get('WELCOME_GIFT_BONUS_CHARGES')),
  };
}

/** Les souhaits et leurs alertes (`.docs/02-database.md` §4.19). */
export interface WishlistConfig {
  max: number;
  alertsEnabled: boolean;
}

const WISHLIST_KEYS = ['WISHLIST_MAX', 'WISHLIST_ALERTS_ENABLED'];

/** Lit le plafond et l'interrupteur des souhaits. Aucune valeur par défaut. */
export async function readWishlistConfig(exec: Executor): Promise<WishlistConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', WISHLIST_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    max: requireNumber(values.get('WISHLIST_MAX')),
    alertsEnabled: requireBoolean(values.get('WISHLIST_ALERTS_ENABLED')),
  };
}

/** Récompenses de complétion département/région (`.docs/02-database.md` §4.20). */
export interface CompletionRewardsConfig {
  enabled: boolean;
  departmentEcus: number;
  regionEcus: number;
}

const COMPLETION_KEYS = [
  'COMPLETION_REWARDS_ENABLED',
  'COMPLETION_DEPARTMENT_ECUS',
  'COMPLETION_REGION_ECUS',
];

/** Lit l'interrupteur et les montants de complétion. Aucune valeur par défaut. */
export async function readCompletionRewardsConfig(
  exec: Executor,
): Promise<CompletionRewardsConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', COMPLETION_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    enabled: requireBoolean(values.get('COMPLETION_REWARDS_ENABLED')),
    departmentEcus: requireNumber(values.get('COMPLETION_DEPARTMENT_ECUS')),
    regionEcus: requireNumber(values.get('COMPLETION_REGION_ECUS')),
  };
}

/** Découverte sans compte (`.docs/02-database.md` §4.22). */
export interface GuestDiscoveryConfig {
  enabled: boolean;
  tickets: number;
  ticketTtlHours: number;
}

const GUEST_DISCOVERY_KEYS = [
  'GUEST_DISCOVERY_ENABLED',
  'GUEST_DISCOVERY_TICKETS',
  'GUEST_DISCOVERY_TICKET_TTL_HOURS',
];

/** Lit l'interrupteur, le quota et le TTL des tickets invités. Aucun défaut. */
export async function readGuestDiscoveryConfig(exec: Executor): Promise<GuestDiscoveryConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', GUEST_DISCOVERY_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    enabled: requireBoolean(values.get('GUEST_DISCOVERY_ENABLED')),
    tickets: requireNumber(values.get('GUEST_DISCOVERY_TICKETS')),
    ticketTtlHours: requireNumber(values.get('GUEST_DISCOVERY_TICKET_TTL_HOURS')),
  };
}

/** Parrainage progressif (`.docs/02-database.md` §4.21). */
export interface ReferralMilestonesConfig {
  enabled: boolean;
  tableauEcus: number;
  streakCharges: number;
}

const REFERRAL_MILESTONE_KEYS = [
  'REFERRAL_MILESTONES_ENABLED',
  'REFERRAL_MILESTONE_TABLEAU_ECUS',
  'REFERRAL_MILESTONE_STREAK_CHARGES',
];

/** Lit le barème des paliers de parrainage. Aucune valeur par défaut. */
export async function readReferralMilestonesConfig(
  exec: Executor,
): Promise<ReferralMilestonesConfig> {
  const rows = await exec
    .selectFrom('game_config')
    .select(['key', 'value'])
    .where('key', 'in', REFERRAL_MILESTONE_KEYS)
    .execute();
  const values = new Map(rows.map((row) => [row.key, row.value]));

  return {
    enabled: requireBoolean(values.get('REFERRAL_MILESTONES_ENABLED')),
    tableauEcus: requireNumber(values.get('REFERRAL_MILESTONE_TABLEAU_ECUS')),
    streakCharges: requireNumber(values.get('REFERRAL_MILESTONE_STREAK_CHARGES')),
  };
}
