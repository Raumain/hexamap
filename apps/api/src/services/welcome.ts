import {
  WELCOME_DISABLED_STATE,
  type WelcomeClaimResult,
  type WelcomeState,
  welcomeLedgerReason,
} from '@hexamap/shared';
import { sql } from 'kysely';
import { db } from '../db';
import { isGuestAccount } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import { creditBonusCharges } from './charges';
import { readWelcomeConfig } from './config';
import type { Executor } from './draw';

/** État du carnet : éligibilité lue sur la table des réclamations, sans écriture. */
export async function getWelcomeState(exec: Executor, userId: string): Promise<WelcomeState> {
  if (await isGuestAccount(exec, userId)) {
    throw new HttpError(
      403,
      'GUEST_REGISTRATION_REQUIRED',
      'Créez un compte pour accéder à cette salle.',
    );
  }
  const config = await readWelcomeConfig(exec);
  if (!config.enabled) return { ...WELCOME_DISABLED_STATE };

  const granted = await exec
    .selectFrom('user_welcome_grants')
    .select('user_id')
    .where('user_id', '=', userId)
    .executeTakeFirst();

  return {
    enabled: true,
    eligible: granted === undefined,
    ecus: config.ecus,
    bonusCharges: config.bonusCharges,
  };
}

/**
 * Réclame le carnet une seule fois. La ligne utilisateur est verrouillée et la
 * clé primaire de `user_welcome_grants` porte l'idempotence, y compris sous
 * deux appels concurrents. Le solde et les charges bonus sont crédités dans la
 * même transaction que la trace.
 */
export async function claimWelcomeGift(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<WelcomeClaimResult> {
  if (await isGuestAccount(exec, userId)) {
    throw new HttpError(
      403,
      'GUEST_REGISTRATION_REQUIRED',
      'Créez un compte pour accéder à cette salle.',
    );
  }
  const config = await readWelcomeConfig(exec);
  if (!config.enabled) {
    throw new HttpError(503, 'WELCOME_GIFT_DISABLED', 'Le carnet de bienvenue est désactivé.');
  }

  const user = await exec
    .selectFrom('user')
    .select('id')
    .where('id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
  if (!user) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  }

  const inserted = await exec
    .insertInto('user_welcome_grants')
    .values({ user_id: userId, granted_at: now })
    .onConflict((oc) => oc.column('user_id').doNothing())
    .returning('user_id')
    .executeTakeFirst();

  if (!inserted) {
    return { granted: false, ecus: config.ecus, bonusCharges: config.bonusCharges };
  }

  if (config.ecus > 0) {
    await exec
      .insertInto('currency_ledger')
      .values({
        user_id: userId,
        delta: config.ecus,
        reason: welcomeLedgerReason(userId),
      })
      .execute();
    await exec
      .updateTable('user')
      .set({ currency: sql<number>`coalesce(currency, 0) + ${config.ecus}` })
      .where('id', '=', userId)
      .execute();
  }

  await creditBonusCharges(exec, userId, config.bonusCharges, now);

  return { granted: true, ecus: config.ecus, bonusCharges: config.bonusCharges };
}

/** État du carnet de bienvenue pour les routes, lu sur la base racine. */
export async function getWelcomeStateForUser(userId: string): Promise<WelcomeState> {
  return getWelcomeState(db, userId);
}

/** Réclamation du carnet, transaction portée par le service. */
export async function claimWelcomeGiftForUser(
  userId: string,
  now: Date = new Date(),
): Promise<WelcomeClaimResult> {
  return db.transaction().execute((trx) => claimWelcomeGift(trx, userId, now));
}
