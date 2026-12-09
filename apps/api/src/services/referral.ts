import {
  canRewardReferral,
  normalizeReferralCode,
  REFERRAL_CODE_LENGTH,
  referralCodeFromBytes,
  referralMonthStart,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { HttpError } from '../lib/http-error';
import { creditBonusCharges } from './charges';
import { readReferralConfig } from './config';
import type { Executor } from './draw';
import { emitNotification } from './notifications';
import { secretTitle } from './secrets';

const CODE_ATTEMPTS = 5;

export interface ReferralSummary {
  code: string;
  invited: number;
  qualified: number;
  rewarded: number;
  rewardedThisMonth: number;
  remainingThisMonth: number;
  rewardEcus: number;
  bonusCharges: number;
  minTickets: number;
  payoutsEnabled: boolean;
}

export interface ReferralClaim {
  claimed: boolean;
  referrerPseudo: string | null;
}

export interface ReferralQualification {
  referrerId: string;
  rewarded: boolean;
}

function codeUnavailable(): HttpError {
  return new HttpError(
    500,
    'REFERRAL_CODE_UNAVAILABLE',
    'Impossible de générer un code de parrainage, réessayez.',
  );
}

/**
 * Le code est **paresseux** : il naît à la première lecture, jamais à
 * l'inscription. Un conflit d'unicité — `user_id` ou `code` — est rejoué, jamais
 * exposé, et la boucle est bornée pour que l'erreur soit explicite.
 */
export async function ensureReferralCode(exec: Executor, userId: string): Promise<string> {
  const existing = await exec
    .selectFrom('user_referral_codes')
    .select('code')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (existing) return existing.code;

  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const code = referralCodeFromBytes(
      crypto.getRandomValues(new Uint8Array(REFERRAL_CODE_LENGTH)),
    );
    const inserted = await exec
      .insertInto('user_referral_codes')
      .values({ user_id: userId, code })
      .onConflict((oc) => oc.doNothing())
      .returning('code')
      .executeTakeFirst();

    if (inserted) return code;

    const row = await exec
      .selectFrom('user_referral_codes')
      .select('code')
      .where('user_id', '=', userId)
      .executeTakeFirst();
    if (row) return row.code;
  }

  throw codeUnavailable();
}

async function countRewardedThisMonth(exec: Executor, userId: string, now: Date): Promise<number> {
  const row = await exec
    .selectFrom('referrals')
    .select(exec.fn.count<string>('referred_id').as('total'))
    .where('referrer_id', '=', userId)
    .where('rewarded_at', '>=', referralMonthStart(now))
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

export async function readReferralSummary(
  exec: Executor,
  userId: string,
  now: Date,
): Promise<ReferralSummary> {
  const config = await readReferralConfig(exec);
  const code = await ensureReferralCode(exec, userId);

  const counts = await exec
    .selectFrom('referrals')
    .select([
      exec.fn.count<string>('referred_id').as('invited'),
      exec.fn.count<string>('qualified_at').as('qualified'),
      exec.fn.count<string>('rewarded_at').as('rewarded'),
    ])
    .where('referrer_id', '=', userId)
    .executeTakeFirstOrThrow();

  const rewardedThisMonth = await countRewardedThisMonth(exec, userId, now);

  return {
    code,
    invited: Number(counts.invited),
    qualified: Number(counts.qualified),
    rewarded: Number(counts.rewarded),
    rewardedThisMonth,
    remainingThisMonth: Math.max(0, config.monthlyCap - rewardedThisMonth),
    rewardEcus: config.rewardEcus,
    bonusCharges: config.bonusCharges,
    minTickets: config.minTickets,
    payoutsEnabled: config.payoutsEnabled,
  };
}

/** Réclamation explicite, jamais un crochet d'inscription. Le premier code gagne. */
export async function claimReferral(
  exec: Executor,
  userId: string,
  rawCode: string,
  now: Date,
): Promise<ReferralClaim> {
  const code = normalizeReferralCode(rawCode);
  if (code === null) {
    throw new HttpError(422, 'REFERRAL_CODE_INVALID', 'Code de parrainage invalide.');
  }

  const owner = await exec
    .selectFrom('user_referral_codes')
    .select('user_id')
    .where('code', '=', code)
    .executeTakeFirst();
  if (!owner) {
    throw new HttpError(404, 'REFERRAL_CODE_NOT_FOUND', 'Code de parrainage inconnu.');
  }
  if (owner.user_id === userId) {
    throw new HttpError(409, 'REFERRAL_SELF', 'Vous ne pouvez pas vous parrainer vous-même.');
  }

  const config = await readReferralConfig(exec);
  const account = await exec
    .selectFrom('user')
    .select('createdAt')
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  if (now.getTime() - account.createdAt.getTime() > config.claimWindowMs) {
    throw new HttpError(
      409,
      'REFERRAL_WINDOW_CLOSED',
      "La fenêtre de réclamation d'une invitation est close.",
    );
  }

  const inserted = await exec
    .insertInto('referrals')
    .values({ referred_id: userId, referrer_id: owner.user_id, code })
    .onConflict((oc) => oc.column('referred_id').doNothing())
    .returning('referred_id')
    .executeTakeFirst();

  const referrer = await exec
    .selectFrom('user')
    .select('pseudo')
    .where('id', '=', owner.user_id)
    .executeTakeFirst();

  return {
    claimed: inserted !== undefined,
    referrerPseudo: referrer?.pseudo ?? null,
  };
}

/**
 * La qualification se **constate au grattage**, dans la transaction de la
 * révélation. Le comptage lit les révélations, donc un ticket acheté ou
 * transféré ne compte pas. `qualified_at` n'est écrit qu'une fois, et la prime
 * ne paie qu'une fois, sous deux gardes : `rewarded_at` et l'index partiel du
 * grand-livre.
 */
export async function qualifyReferral(
  exec: Executor,
  userId: string,
  now: Date,
): Promise<ReferralQualification | null> {
  const referral = await exec
    .selectFrom('referrals')
    .select(['referrer_id', 'qualified_at'])
    .where('referred_id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
  if (!referral || referral.qualified_at !== null) return null;

  const config = await readReferralConfig(exec);

  const revealed = await exec
    .selectFrom('ticket_reveals')
    .innerJoin('tickets', 'tickets.id', 'ticket_reveals.ticket_id')
    .select(exec.fn.count('ticket_reveals.ticket_id').distinct().as('total'))
    .where('tickets.user_id', '=', userId)
    .executeTakeFirstOrThrow();
  if (Number(revealed.total) < config.minTickets) return null;

  const rewardedThisMonth = await countRewardedThisMonth(exec, referral.referrer_id, now);
  const eligible = config.payoutsEnabled && canRewardReferral(rewardedThisMonth, config.monthlyCap);

  const updated = await exec
    .updateTable('referrals')
    .set({ qualified_at: now, rewarded_at: eligible ? now : null })
    .where('referred_id', '=', userId)
    .where('qualified_at', 'is', null)
    .executeTakeFirst();
  if (Number(updated.numUpdatedRows) === 0) return null;

  if (!eligible) return { referrerId: referral.referrer_id, rewarded: false };

  const inserted = await exec
    .insertInto('currency_ledger')
    .values({
      user_id: referral.referrer_id,
      delta: config.rewardEcus,
      reason: `REFERRAL:${userId}`,
    })
    .onConflict((oc) => oc.doNothing())
    .returning('id')
    .executeTakeFirst();

  // Le grand-livre et la colonne vont ensemble : le solde affiché et le marché ne
  // lisent que `"user".currency`. Une ligne déjà présente (rejeu) ne recrédite pas.
  if (inserted) {
    await exec
      .updateTable('user')
      .set({ currency: sql<number>`coalesce(currency, 0) + ${config.rewardEcus}` })
      .where('id', '=', referral.referrer_id)
      .execute();
  }

  await creditBonusCharges(exec, userId, config.bonusCharges, now);

  const referred = await exec
    .selectFrom('user')
    .leftJoin('user_profiles', 'user_profiles.user_id', 'user.id')
    .select(['user.pseudo as pseudo', 'user_profiles.title as title'])
    .where('user.id', '=', userId)
    .executeTakeFirst();

  await emitNotification(exec, {
    userId: referral.referrer_id,
    kind: 'REFERRAL_REWARDED',
    ref: userId,
    payload: {
      playerId: userId,
      pseudo: referred?.pseudo ?? null,
      title: secretTitle(referred?.title ?? null),
      ecus: config.rewardEcus,
      bonusCharges: config.bonusCharges,
    },
  });

  return { referrerId: referral.referrer_id, rewarded: true };
}
