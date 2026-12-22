import type { Rarity } from '@hexamap/db';
import {
  type Category,
  DAILY_QUESTS,
  type DailyQuestKey,
  dailyQuestAgeAvailable,
  dailyQuestAvailable,
  dailyQuestDefinition,
  dailyQuestTarget,
  parisDayKey,
  STREAK_MILESTONE_DAY,
  streakAfter,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { isGuestAccount } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import { runInSavepoint } from '../lib/savepoint';
import { creditBonusCharges } from './charges';
import { readDailyQuestsConfig } from './config';
import type { Executor } from './draw';
import { grantPatrimoineFragment } from './monuments';
import { emitNotification } from './notifications';
import { awardReferralMilestone } from './referral';

export interface DailyQuestState {
  key: DailyQuestKey;
  target: number;
  progress: number;
  claimed: boolean;
  rewardEcus: number;
}

export interface DailyStreakState {
  current: number;
  best: number;
  nextMilestoneIn: number;
  bonusCharges: number;
}

export interface DailyQuestsDisabledView {
  enabled: false;
  quests: [];
  streak: null;
}

export interface DailyQuestsEnabledView {
  enabled: true;
  day: string;
  quests: DailyQuestState[];
  streak: DailyStreakState | null;
  allBonusEcus: number;
  allBonusClaimed: boolean;
}

export type DailyQuestsView = DailyQuestsDisabledView | DailyQuestsEnabledView;

export interface DailyBonusResult {
  allBonusGranted: boolean;
  allBonusEcus: number;
  streakBonusGranted: boolean;
  streakBonusCharges: number;
}

export interface ClaimDailyQuestResult extends DailyBonusResult {
  key: DailyQuestKey;
  day: string;
  claimed: true;
  rewardEcus: number;
}

function disabledView(): DailyQuestsDisabledView {
  return { enabled: false, quests: [], streak: null };
}

function questUnknown(): HttpError {
  return new HttpError(405, 'QUEST_UNKNOWN', 'Quête quotidienne inconnue.');
}

function questsDisabled(): HttpError {
  return new HttpError(503, 'DAILY_QUESTS_DISABLED', 'Les quêtes quotidiennes sont désactivées.');
}

async function creditEcus(
  exec: Executor,
  userId: string,
  delta: number,
  reason: string,
): Promise<void> {
  if (!Number.isFinite(delta) || delta <= 0) return;
  await exec.insertInto('currency_ledger').values({ user_id: userId, delta, reason }).execute();
  await exec
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) + ${delta}` })
    .where('id', '=', userId)
    .execute();
}

function nextMilestoneIn(current: number): number {
  const mod = current % STREAK_MILESTONE_DAY;
  return mod === 0 ? STREAK_MILESTONE_DAY : STREAK_MILESTONE_DAY - mod;
}

/** Date d'inscription du compte ; un compte introuvable est traité comme neuf. */
async function loadAccountCreatedAt(exec: Executor, userId: string, now: Date): Promise<Date> {
  const row = await exec
    .selectFrom('user')
    .select('createdAt')
    .where('id', '=', userId)
    .executeTakeFirst();
  return row?.createdAt ?? now;
}

/** Catégories de cartes possédées par le joueur (hors monuments). */
async function loadOwnedCategories(exec: Executor, userId: string): Promise<Set<Category>> {
  const rows = await exec
    .selectFrom('user_cards')
    .select('category')
    .where('user_id', '=', userId)
    .distinct()
    .execute();
  const categories = new Set<Category>();
  for (const row of rows) {
    if (row.category !== 'MONUMENT') categories.add(row.category);
  }
  return categories;
}

/** État du jour : projeté depuis les lignes existantes, sans écriture. */
export async function getDailyQuests(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<DailyQuestsView> {
  const config = await readDailyQuestsConfig(exec);
  if (!config.questsEnabled) {
    return disabledView();
  }

  const day = parisDayKey(now);

  const [questRows, allBonus, streakRow, ownedCategories, createdAt] = await Promise.all([
    exec
      .selectFrom('user_daily_quests')
      .select(['quest_key', 'progress', 'claimed_at'])
      .where('user_id', '=', userId)
      .where('day', '=', day)
      .execute(),
    exec
      .selectFrom('user_daily_bonuses')
      .select('bonus_kind')
      .where('user_id', '=', userId)
      .where('day', '=', day)
      .where('bonus_kind', '=', 'ALL_QUESTS')
      .executeTakeFirst(),
    exec
      .selectFrom('user_daily_streaks')
      .select([
        'current_streak',
        'best_streak',
        sql<string | null>`last_active_day::text`.as('last_active_day'),
      ])
      .where('user_id', '=', userId)
      .executeTakeFirst(),
    loadOwnedCategories(exec, userId),
    loadAccountCreatedAt(exec, userId, now),
  ]);

  const byKey = new Map(questRows.map((row) => [row.quest_key, row] as const));
  const availability = { createdAt, now };

  const quests: DailyQuestState[] = DAILY_QUESTS.filter((definition) =>
    dailyQuestAvailable(definition, ownedCategories, availability),
  ).map((definition) => {
    const row = byKey.get(definition.key);
    const target = dailyQuestTarget(definition.key, day);
    return {
      key: definition.key,
      target,
      progress: Math.min(target, Math.max(0, row?.progress ?? 0)),
      claimed: row?.claimed_at !== null && row?.claimed_at !== undefined,
      rewardEcus: config.rewardEcus,
    };
  });

  const current = Math.max(0, streakRow?.current_streak ?? 0);
  const best = Math.max(current, streakRow?.best_streak ?? 0);

  return {
    enabled: true,
    day,
    quests,
    streak: config.streakEnabled
      ? {
          current,
          best,
          nextMilestoneIn: nextMilestoneIn(current),
          bonusCharges: config.streakBonusCharges,
        }
      : null,
    allBonusEcus: config.allBonusEcus,
    allBonusClaimed: allBonus !== undefined,
  };
}

/**
 * Avance la série une seule fois par jour, et crédite la charge du palier au
 * septième jour consécutif. L'insertion de `user_daily_bonuses` sous clé
 * `(user_id, day, STREAK_7)` porte l'idempotence.
 */
async function applyDailyStreak(
  exec: Executor,
  userId: string,
  day: string,
  now: Date,
  config: Awaited<ReturnType<typeof readDailyQuestsConfig>>,
): Promise<{ granted: boolean; charges: number }> {
  if (!config.streakEnabled) return { granted: false, charges: 0 };

  await exec
    .insertInto('user_daily_streaks')
    .values({ user_id: userId, last_active_day: null })
    .onConflict((oc) => oc.column('user_id').doNothing())
    .execute();

  const row = await exec
    .selectFrom('user_daily_streaks')
    .select([
      'current_streak',
      'best_streak',
      sql<string | null>`last_active_day::text`.as('last_active_day'),
    ])
    .where('user_id', '=', userId)
    .forUpdate()
    .executeTakeFirstOrThrow();

  const advance = streakAfter(
    { current: row.current_streak, lastActiveDay: row.last_active_day },
    day,
  );

  if (advance.advanced) {
    await exec
      .updateTable('user_daily_streaks')
      .set({
        current_streak: advance.current,
        best_streak: Math.max(row.best_streak, advance.current),
        last_active_day: day,
        updated_at: now,
      })
      .where('user_id', '=', userId)
      .execute();
  }

  if (!advance.milestoneReached) return { granted: false, charges: 0 };

  const inserted = await exec
    .insertInto('user_daily_bonuses')
    .values({ user_id: userId, day, bonus_kind: 'STREAK_7', claimed_at: now })
    .onConflict((oc) => oc.columns(['user_id', 'day', 'bonus_kind']).doNothing())
    .returning('bonus_kind')
    .executeTakeFirst();

  if (!inserted) return { granted: false, charges: 0 };

  await creditBonusCharges(exec, userId, config.streakBonusCharges, now);
  await emitNotification(exec, {
    userId,
    kind: 'DAILY_REWARD',
    ref: `STREAK_7:${day}`,
    payload: {
      reward: 'STREAK_7',
      day,
      bonusCharges: config.streakBonusCharges,
    },
  });

  // Un palier de parrainage ne doit jamais faire échouer l'action du joueur.
  // Le SAVEPOINT isole une éventuelle erreur SQL sans avorter la transaction
  // principale qui porte la série et ses charges bonus.
  try {
    await runInSavepoint(exec, 'referral_milestone_streak', () =>
      awardReferralMilestone(exec, userId, 'STREAK_7', now),
    );
  } catch (error) {
    console.warn('[hexamap] palier de parrainage STREAK_7 non attribué', { userId }, error);
  }

  return { granted: true, charges: config.streakBonusCharges };
}

/**
 * Applique les bonus de la journée : `ALL_QUESTS` quand toutes les quêtes sont
 * réclamées, puis l'incrément de série unique et le palier `STREAK_7`.
 * Idempotent par les clés primaires de `user_daily_bonuses` et le verrou de
 * `user_daily_streaks`.
 */
export async function applyDailyBonuses(
  exec: Executor,
  userId: string,
  day: string,
  now: Date = new Date(),
  createdAt?: Date,
): Promise<DailyBonusResult> {
  const config = await readDailyQuestsConfig(exec);
  const result: DailyBonusResult = {
    allBonusGranted: false,
    allBonusEcus: 0,
    streakBonusGranted: false,
    streakBonusCharges: 0,
  };
  if (!config.questsEnabled) return result;

  const [claimedRow, ownedCategories, accountCreatedAt] = await Promise.all([
    exec
      .selectFrom('user_daily_quests')
      .select('quest_key')
      .where('user_id', '=', userId)
      .where('day', '=', day)
      .where('claimed_at', 'is not', null)
      .execute(),
    loadOwnedCategories(exec, userId),
    createdAt ?? loadAccountCreatedAt(exec, userId, now),
  ]);
  const claimedKeys = new Set(claimedRow.map((row) => row.quest_key));
  const availableKeys = DAILY_QUESTS.filter((definition) =>
    dailyQuestAvailable(definition, ownedCategories, { createdAt: accountCreatedAt, now }),
  ).map((definition) => definition.key);
  const allClaimed = availableKeys.length > 0 && availableKeys.every((key) => claimedKeys.has(key));

  if (allClaimed) {
    const inserted = await exec
      .insertInto('user_daily_bonuses')
      .values({ user_id: userId, day, bonus_kind: 'ALL_QUESTS', claimed_at: now })
      .onConflict((oc) => oc.columns(['user_id', 'day', 'bonus_kind']).doNothing())
      .returning('bonus_kind')
      .executeTakeFirst();

    if (inserted) {
      await creditEcus(exec, userId, config.allBonusEcus, `DAILY_BONUS:${day}:ALL_QUESTS`);
      await emitNotification(exec, {
        userId,
        kind: 'DAILY_REWARD',
        ref: `ALL_QUESTS:${day}`,
        payload: {
          reward: 'ALL_QUESTS',
          day,
          ecus: config.allBonusEcus,
        },
      });
      result.allBonusGranted = true;
      result.allBonusEcus = config.allBonusEcus;
    }

    // Fragment de patrimoine du jour pour les quêtes complètes. L'insertion de
    // `user_patrimoine_grants` porte l'idempotence : un rejeu ne crédite rien.
    // Un échec de ce crédit annexe ne doit jamais faire échouer la récompense :
    // le SAVEPOINT empêche une erreur SQL d'avorter la transaction principale.
    try {
      await runInSavepoint(exec, 'grant_patrimoine_quests', () =>
        grantPatrimoineFragment(exec, userId, 'QUESTS', now),
      );
    } catch (error) {
      console.warn('[hexamap] fragment de patrimoine des quêtes non crédité', { userId }, error);
    }
  }

  const streak = await applyDailyStreak(exec, userId, day, now, config);
  result.streakBonusGranted = streak.granted;
  result.streakBonusCharges = streak.charges;

  return result;
}

/**
 * Incrémente la progression d'une quête du jour sans dépasser sa cible. Appelé
 * dans la transaction de l'action métier : un échec annule aussi l'incrément.
 * Sans quête activée, l'appel est un no-op sans écriture.
 */
export async function recordQuestEvent(
  exec: Executor,
  userId: string,
  event: DailyQuestKey,
  amount = 1,
  now: Date = new Date(),
): Promise<void> {
  // Un invité ne progresse dans aucune quête : ni série, ni bonus, ni écus.
  if (await isGuestAccount(exec, userId)) return;
  const config = await readDailyQuestsConfig(exec);
  if (!config.questsEnabled) return;

  const definition = dailyQuestDefinition(event);
  if (!definition) return;

  const day = parisDayKey(now);
  const safeAmount = Math.max(0, Math.trunc(amount));
  if (safeAmount === 0) return;

  const createdAt = await loadAccountCreatedAt(exec, userId, now);
  if (!dailyQuestAgeAvailable(definition, createdAt, now)) {
    // La quête reste masquée : aucune progression n'est écrite, mais la série
    // quotidienne tient compte de l'action comme de toute activité du jour.
    await applyDailyBonuses(exec, userId, day, now, createdAt);
    return;
  }

  const target = dailyQuestTarget(definition.key, day);
  const initial = Math.min(target, safeAmount);

  await sql`
    insert into user_daily_quests (user_id, day, quest_key, progress)
    values (${userId}, ${day}, ${definition.key}, ${initial})
    on conflict (user_id, day, quest_key) do update
    set progress = least(${target}, user_daily_quests.progress + ${safeAmount})
  `.execute(exec);

  await applyDailyBonuses(exec, userId, day, now, createdAt);
}

/** Map une rareté obtenue vers la quête quotidienne correspondante. */
export async function recordCardRarityQuest(
  exec: Executor,
  userId: string,
  rarity: Rarity,
  now: Date = new Date(),
): Promise<void> {
  if (await isGuestAccount(exec, userId)) return;
  if (rarity === 'LEGENDAIRE') {
    await recordQuestEvent(exec, userId, 'FIND_LEGENDAIRE', 1, now);
  } else if (rarity === 'EPIQUE') {
    await recordQuestEvent(exec, userId, 'FIND_EPIQUES', 1, now);
  }
}

/**
 * Réclame la récompense d'une quête complétée. Transaction caller : ligne
 * utilisateur verrouillée, `claimed_at` posé une seule fois, grand-livre et
 * solde mis à jour ensemble, puis bonus complet et série.
 */
export async function claimDailyQuest(
  exec: Executor,
  userId: string,
  key: string,
  now: Date = new Date(),
): Promise<ClaimDailyQuestResult> {
  const definition = dailyQuestDefinition(key);
  if (!definition) throw questUnknown();

  const user = await exec
    .selectFrom('user')
    .select(['id', 'createdAt'])
    .where('id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
  if (!user) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  }

  const config = await readDailyQuestsConfig(exec);
  if (!config.questsEnabled) throw questsDisabled();

  const ownedCategories = await loadOwnedCategories(exec, userId);
  if (!dailyQuestAvailable(definition, ownedCategories, { createdAt: user.createdAt, now })) {
    throw questUnknown();
  }

  const day = parisDayKey(now);
  const target = dailyQuestTarget(definition.key, day);
  const row = await exec
    .selectFrom('user_daily_quests')
    .select(['progress', 'claimed_at'])
    .where('user_id', '=', userId)
    .where('day', '=', day)
    .where('quest_key', '=', definition.key)
    .executeTakeFirst();

  if (row?.claimed_at !== null && row?.claimed_at !== undefined) {
    throw new HttpError(409, 'QUEST_ALREADY_CLAIMED', 'Cette quête est déjà réclamée.');
  }
  if ((row?.progress ?? 0) < target) {
    throw new HttpError(409, 'QUEST_NOT_COMPLETE', 'Cette quête n’est pas encore terminée.');
  }

  const updated = await exec
    .updateTable('user_daily_quests')
    .set({ claimed_at: now })
    .where('user_id', '=', userId)
    .where('day', '=', day)
    .where('quest_key', '=', definition.key)
    .where('claimed_at', 'is', null)
    .executeTakeFirst();
  if (Number(updated.numUpdatedRows) === 0) {
    throw new HttpError(409, 'QUEST_ALREADY_CLAIMED', 'Cette quête est déjà réclamée.');
  }

  await creditEcus(exec, userId, config.rewardEcus, `DAILY_QUEST:${day}:${definition.key}`);

  const bonuses = await applyDailyBonuses(exec, userId, day, now, user.createdAt);

  return {
    key: definition.key,
    day,
    claimed: true,
    rewardEcus: config.rewardEcus,
    ...bonuses,
  };
}

/** État des quêtes du joueur courant, lu sur la base racine. */
export async function getDailyQuestsForUser(
  userId: string,
  now: Date = new Date(),
): Promise<DailyQuestsView> {
  return getDailyQuests(db, userId, now);
}

/** Réclamation d'une quête, transaction portée par le service. */
export async function claimDailyQuestForUser(
  userId: string,
  key: string,
  now: Date = new Date(),
): Promise<ClaimDailyQuestResult> {
  return db.transaction().execute((trx) => claimDailyQuest(trx, userId, key, now));
}
