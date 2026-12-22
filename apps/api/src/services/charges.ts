import { type ChargeBalance, type ChargeRules, regenerateCharges } from '@hexamap/shared';
import { Kysely } from 'kysely';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { readScratchConfig, type ScratchConfig } from './config';
import type { Executor } from './draw';

export interface ChargeSnapshot {
  /** Seau normal, plafonné et régénéré. */
  charges: number;
  /** Second seau, hors plafond et hors régénération, consommé en premier. */
  bonusCharges: number;
  cap: number;
  nextChargeAt: Date | null;
  regenMs: number;
}

interface DerivedLedger {
  config: ScratchConfig;
  storedCharges: number;
  storedBonusCharges: number;
  storedLastRegenAt: number;
  balance: ChargeBalance;
}

function noChargeLeft(): HttpError {
  return new HttpError(
    409,
    'NO_CHARGE_LEFT',
    'Aucune charge disponible : votre prochaine charge arrive bientôt.',
  );
}

function rulesOf(config: ScratchConfig): ChargeRules {
  return { cap: config.cap, regenMs: config.regenMs };
}

/** Convertit un solde pur en instant `Date` : seule frontière `number` ↔ `Date` du service. */
function snapshot(
  config: ScratchConfig,
  balance: ChargeBalance,
  bonusCharges: number,
): ChargeSnapshot {
  return {
    charges: balance.charges,
    bonusCharges,
    cap: config.cap,
    nextChargeAt: balance.nextChargeAt === null ? null : new Date(balance.nextChargeAt),
    regenMs: config.regenMs,
  };
}

/**
 * Crée la ligne du carnet si elle manque. Elle est paresseuse : l'inscription ne
 * crée rien, la première lecture ou le premier crédit s'en charge.
 */
async function ensureLedgerRow(
  exec: Executor,
  userId: string,
  config: ScratchConfig,
  now: Date,
): Promise<void> {
  await exec
    .insertInto('user_scratch_charges')
    .values({
      user_id: userId,
      charges: Math.min(config.startCharges, config.cap),
      last_regen_at: now,
    })
    .onConflict((oc) => oc.column('user_id').doNothing())
    .execute();
}

/** Crée la ligne du carnet si elle manque, puis la verrouille. */
async function lockLedger(exec: Executor, userId: string, now: Date): Promise<DerivedLedger> {
  const config = await readScratchConfig(exec);

  await ensureLedgerRow(exec, userId, config, now);

  const row = await exec
    .selectFrom('user_scratch_charges')
    .select(['charges', 'bonus_charges', 'last_regen_at'])
    .where('user_id', '=', userId)
    .forUpdate()
    .executeTakeFirstOrThrow();

  const storedLastRegenAt = row.last_regen_at.getTime();
  const balance = regenerateCharges(
    { charges: row.charges, lastRegenAt: storedLastRegenAt },
    rulesOf(config),
    now.getTime(),
  );

  return {
    config,
    storedCharges: row.charges,
    storedBonusCharges: row.bonus_charges,
    storedLastRegenAt,
    balance,
  };
}

async function persistLedger(
  exec: Executor,
  userId: string,
  charges: number,
  lastRegenAt: number,
): Promise<void> {
  await exec
    .updateTable('user_scratch_charges')
    .set({ charges, last_regen_at: new Date(lastRegenAt) })
    .where('user_id', '=', userId)
    .execute();
}

async function readInside(exec: Executor, userId: string, now: Date): Promise<ChargeSnapshot> {
  const derived = await lockLedger(exec, userId, now);
  const { balance } = derived;

  // Au plafond l'état dérivé diffère à chaque lecture : c'est le figeage.
  if (
    balance.charges !== derived.storedCharges ||
    balance.lastRegenAt !== derived.storedLastRegenAt
  ) {
    await persistLedger(exec, userId, balance.charges, balance.lastRegenAt);
  }

  return snapshot(derived.config, balance, derived.storedBonusCharges);
}

/** Lit le carnet. Ouvre sa propre transaction quand on lui passe l'instance Kysely. */
export async function readCharges(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<ChargeSnapshot> {
  if (exec instanceof Kysely) {
    return exec.transaction().execute((trx) => readInside(trx, userId, now));
  }
  return readInside(exec, userId, now);
}

/**
 * Pré-contrôle non verrouillant : lit le carnet sans le créer ni le verrouiller
 * et lève `NO_CHARGE_LEFT` si aucune charge (bonus comprise) n'est disponible.
 * Optimisation early-exit uniquement : `consumeCharge` reste la source de
 * vérité face aux courses concurrentes.
 */
export async function assertChargeAvailable(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const config = await readScratchConfig(exec);
  const row = await exec
    .selectFrom('user_scratch_charges')
    .select(['charges', 'bonus_charges', 'last_regen_at'])
    .where('user_id', '=', userId)
    .executeTakeFirst();

  // Ligne absente : `ensureLedgerRow` la créera avec le solde initial.
  if (!row) {
    if (Math.min(config.startCharges, config.cap) <= 0) {
      throw noChargeLeft();
    }
    return;
  }

  if (row.bonus_charges > 0) {
    return;
  }

  const balance = regenerateCharges(
    { charges: row.charges, lastRegenAt: row.last_regen_at.getTime() },
    rulesOf(config),
    now.getTime(),
  );
  if (balance.charges <= 0) {
    throw noChargeLeft();
  }
}

/**
 * Dépense une charge sous le verrou de la ligne. À appeler **dans** la
 * transaction de la génération : un refus ultérieur annule la dépense.
 *
 * Le second seau est consommé **avant** le normal, et le consommer ne réarme
 * jamais `last_regen_at` : seule une dépense normale arme un compte à rebours.
 */
export async function consumeCharge(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<ChargeSnapshot> {
  const derived = await lockLedger(exec, userId, now);

  if (derived.storedBonusCharges > 0) {
    // Le seau normal continue de se régénérer normalement ; on persiste son état
    // dérivé sans jamais le diminuer, puis on retire une charge bonus.
    if (
      derived.balance.charges !== derived.storedCharges ||
      derived.balance.lastRegenAt !== derived.storedLastRegenAt
    ) {
      await persistLedger(exec, userId, derived.balance.charges, derived.balance.lastRegenAt);
    }

    const remaining = derived.storedBonusCharges - 1;
    await exec
      .updateTable('user_scratch_charges')
      .set({ bonus_charges: remaining })
      .where('user_id', '=', userId)
      .execute();

    return snapshot(derived.config, derived.balance, remaining);
  }

  if (derived.balance.charges <= 0) {
    throw noChargeLeft();
  }

  // Redériver depuis le solde diminué arme le compte à rebours après une
  // dépense depuis le plafond, où le figeage avait rendu `nextChargeAt` nul.
  const spent = regenerateCharges(
    { charges: derived.balance.charges - 1, lastRegenAt: derived.balance.lastRegenAt },
    rulesOf(derived.config),
    now.getTime(),
  );

  await persistLedger(exec, userId, spent.charges, spent.lastRegenAt);

  return snapshot(derived.config, spent, derived.storedBonusCharges);
}

/**
 * Crédite `n` charges bonus. **Seul écrivain** du second seau : aucun plafond,
 * aucune régénération. Un gagnant déjà à six charges normales reçoit bien ses
 * trois bonus, soit neuf grattages disponibles.
 *
 * Fonctionne dans la transaction du règlement comme sur l'instance Kysely.
 */
export async function creditBonusCharges(
  exec: Executor,
  userId: string,
  n: number,
  now: Date = new Date(),
): Promise<void> {
  if (!Number.isInteger(n) || n <= 0) {
    return;
  }

  const config = await readScratchConfig(exec);
  await ensureLedgerRow(exec, userId, config, now);

  await exec
    .updateTable('user_scratch_charges')
    .set((eb) => ({ bonus_charges: eb('bonus_charges', '+', n) }))
    .where('user_id', '=', userId)
    .execute();
}

/** Lecture du carnet pour les routes, sur la base racine. */
export async function readUserCharges(
  userId: string,
  now: Date = new Date(),
): Promise<ChargeSnapshot> {
  return readCharges(db, userId, now);
}
