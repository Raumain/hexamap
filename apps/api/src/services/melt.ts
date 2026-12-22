import type { Database, Rarity } from '@hexamap/db';
import {
  eligibleCounts,
  isMeltRarity,
  MELT_RARITIES,
  type MeltCandidate,
  type MeltRarityState,
  type MeltResult,
  type MeltState,
  meltGroupKey,
  parisDayKey,
  selectMeltCards,
} from '@hexamap/shared';
import { Kysely, sql, type Transaction } from 'kysely';
import { db } from '../db';
import { requireRarity } from '../lib/card-fields';
import { challengeNow } from '../lib/challenge-clock';
import { HttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body-loader';
import { creditBonusCharges } from './charges';
import { readDuplicateMeltConfig } from './config';
import type { Executor } from './draw';

/**
 * Fonte des doublons.
 *
 * Les exemplaires éligibles sont uniquement les exemplaires **libres** : ni
 * verrouillés, ni en annonce ou enchère ouverte, ni en troc en attente, ni
 * posés dans un tableau. Le plus ancien exemplaire libre de chaque groupe
 * `(category, ref_code, rarity)` est protégé — c'est la dernière copie du
 * groupe. Une fonte consomme les `DUPLICATE_MELT_SIZE` plus anciens parmi les
 * exemplaires éligibles, tous groupes confondus.
 *
 * L'horloge est injectable (`challengeNow`) pour éprouver la journée civile
 * `Europe/Paris` et le passage de minuit. Toute mutation verrouille `"user"`
 * puis les copies concernées, sérialisant les fontes concurrentes.
 */

interface FreeGroupRow {
  category: string;
  ref_code: string;
  rarity: Rarity;
  copies: number;
}

interface FreeCardRow extends MeltCandidate {
  id: string;
  category: string;
  ref_code: string;
  rarity: Rarity;
  acquired_at: Date;
}

function meltDisabled(): HttpError {
  return new HttpError(503, 'DUPLICATE_MELT_DISABLED', 'La fonte des doublons est désactivée.');
}

function invalidRarity(): HttpError {
  return new HttpError(422, 'MELT_INVALID_RARITY', 'Cette rareté ne peut pas être fondue.');
}

function dailyCapReached(cap: number): HttpError {
  return new HttpError(
    409,
    'MELT_DAILY_CAP',
    `Vous avez atteint la limite de ${cap} fonte${cap === 1 ? '' : 's'} pour aujourd’hui.`,
  );
}

function notEnough(eligible: number, required: number): HttpError {
  return new HttpError(
    409,
    'MELT_NOT_ENOUGH',
    `Il faut ${required} exemplaires éligibles pour fondre : ${eligible} disponible${
      eligible === 1 ? '' : 's'
    }.`,
    { eligible, required },
  );
}

/** Bornes `timestamptz` de la journée civile `Europe/Paris`, calculées par PostgreSQL. */
function parisDayBounds(now: Date): {
  start: ReturnType<typeof sql<Date>>;
  end: ReturnType<typeof sql<Date>>;
} {
  const day = parisDayKey(now);
  return {
    start: sql<Date>`(${day}::date::timestamp at time zone 'Europe/Paris')`,
    end: sql<Date>`(((${day}::date + 1)::timestamp) at time zone 'Europe/Paris')`,
  };
}

async function countMeltEventsToday(exec: Executor, userId: string, now: Date): Promise<number> {
  const { start, end } = parisDayBounds(now);
  const row = await exec
    .selectFrom('duplicate_melt_events')
    .select(sql<number>`count(*)::int`.as('count'))
    .where('user_id', '=', userId)
    .where(sql<boolean>`created_at >= ${start}`)
    .where(sql<boolean>`created_at < ${end}`)
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

/** Groupes d'exemplaires libres du joueur, comptés par groupe et par rareté. */
async function freeGroupCounts(
  exec: Executor,
  userId: string,
): Promise<Array<{ rarity: Rarity; groupKey: string; copies: number }>> {
  const rows = await sql<FreeGroupRow>`
    select uc.category, uc.ref_code, uc.rarity, count(*)::int as copies
    from user_cards uc
    where uc.user_id = ${userId}
      and uc.category <> 'MONUMENT'
      and not uc.locked
      and not exists (
        select 1 from market_listings ml
        where ml.user_card_id = uc.id and ml.status = 'OPEN'
      )
      and not exists (
        select 1 from trade_offers t
        where t.status = 'PENDING'
          and (t.offered_card_id = uc.id or t.requested_card_id = uc.id)
      )
      and not exists (
        select 1 from market_auctions ma
        where ma.user_card_id = uc.id and ma.status = 'OPEN'
      )
      and not exists (
        select 1 from tableaux tb
        where tb.region_card_id = uc.id or tb.departement_card_id = uc.id
           or tb.commune_card_id = uc.id or tb.rue_card_id = uc.id
      )
    group by uc.category, uc.ref_code, uc.rarity
  `.execute(exec);

  return rows.rows.map((row) => ({
    rarity: row.rarity,
    groupKey: meltGroupKey({
      category: row.category,
      refCode: row.ref_code,
      rarity: row.rarity,
    }),
    copies: row.copies,
  }));
}

/**
 * État de la fonte pour un joueur : interrupteur, compteur du jour à Paris et
 * éligibilité des six raretés dans l'ordre de `RARITY`.
 */
export async function getMeltState(
  exec: Executor,
  userId: string,
  now: Date = challengeNow(),
): Promise<MeltState> {
  const config = await readDuplicateMeltConfig(exec);
  if (!config.enabled) {
    return {
      enabled: false,
      dailyCap: config.dailyCap,
      usedToday: 0,
      remainingToday: 0,
      rarities: [],
    };
  }

  const usedToday = await countMeltEventsToday(exec, userId, now);
  const remainingToday = Math.max(0, config.dailyCap - usedToday);

  const groupsByRarity = new Map<Rarity, Map<string, number>>();
  for (const rarity of MELT_RARITIES) groupsByRarity.set(rarity, new Map());

  for (const group of await freeGroupCounts(exec, userId)) {
    const byGroup = groupsByRarity.get(group.rarity);
    if (!byGroup) continue;
    byGroup.set(group.groupKey, (byGroup.get(group.groupKey) ?? 0) + group.copies);
  }

  const rarities: MeltRarityState[] = MELT_RARITIES.map((rarity) => {
    const eligible = eligibleCounts(groupsByRarity.get(rarity) ?? new Map<string, number>());
    return {
      rarity,
      eligible,
      required: config.size,
      canMelt: eligible >= config.size && remainingToday > 0,
    };
  });

  return {
    enabled: true,
    dailyCap: config.dailyCap,
    usedToday,
    remainingToday,
    rarities,
  };
}

/** Exemplaires libres d'une rareté, verrouillés et ordonnés `(acquired_at, id)`. */
async function lockFreeCardsOfRarity(
  trx: Transaction<Database>,
  userId: string,
  rarity: Rarity,
): Promise<FreeCardRow[]> {
  const rows = await trx
    .selectFrom('user_cards as uc')
    .select(['uc.id', 'uc.category', 'uc.ref_code', 'uc.rarity', 'uc.acquired_at'])
    .where('uc.user_id', '=', userId)
    .where('uc.rarity', '=', rarity)
    .where(sql<boolean>`uc.category <> 'MONUMENT'`)
    .where(sql<boolean>`not uc.locked`)
    .where(
      sql<boolean>`not exists (
        select 1 from market_listings ml
        where ml.user_card_id = uc.id and ml.status = 'OPEN'
      )`,
    )
    .where(
      sql<boolean>`not exists (
        select 1 from trade_offers t
        where t.status = 'PENDING'
          and (t.offered_card_id = uc.id or t.requested_card_id = uc.id)
      )`,
    )
    .where(
      sql<boolean>`not exists (
        select 1 from market_auctions ma
        where ma.user_card_id = uc.id and ma.status = 'OPEN'
      )`,
    )
    .where(
      sql<boolean>`not exists (
        select 1 from tableaux tb
        where tb.region_card_id = uc.id or tb.departement_card_id = uc.id
           or tb.commune_card_id = uc.id or tb.rue_card_id = uc.id
      )`,
    )
    .orderBy('uc.acquired_at')
    .orderBy('uc.id')
    .forUpdate()
    .execute();

  return rows.map((row) => ({
    id: row.id,
    category: row.category,
    refCode: row.ref_code,
    rarity: requireRarity(row.rarity),
    acquiredAt: row.acquired_at,
    ref_code: row.ref_code,
    acquired_at: row.acquired_at,
  }));
}

function countsByGroup(cards: readonly MeltCandidate[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const card of cards) {
    const key = meltGroupKey(card);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

async function meltInside(
  trx: Transaction<Database>,
  userId: string,
  rarityInput: string,
  now: Date,
): Promise<MeltResult> {
  // Sérialise les fontes concurrentes d'un même joueur avant toute lecture.
  await trx.selectFrom('user').select('id').where('id', '=', userId).forUpdate().executeTakeFirst();

  const config = await readDuplicateMeltConfig(trx);
  if (!config.enabled) throw meltDisabled();
  if (!isMeltRarity(rarityInput)) throw invalidRarity();
  const rarity = rarityInput;

  const usedToday = await countMeltEventsToday(trx, userId, now);
  if (usedToday >= config.dailyCap) throw dailyCapReached(config.dailyCap);

  const free = await lockFreeCardsOfRarity(trx, userId, rarity);
  const eligible = eligibleCounts(countsByGroup(free));
  const selected = selectMeltCards(free, config.size);
  if (selected.length < config.size) throw notEnough(eligible, config.size);

  const consumedIds = selected.map((card) => card.id);
  const consumedSet = new Set(consumedIds);

  await trx.deleteFrom('user_cards').where('id', 'in', consumedIds).execute();

  await trx
    .insertInto('duplicate_melt_events')
    .values({
      user_id: userId,
      rarity,
      cards_consumed: config.size,
      charges_granted: 1,
      created_at: now,
    })
    .execute();

  await creditBonusCharges(trx, userId, 1, now);

  const remainingEligible = eligibleCounts(
    countsByGroup(free.filter((card) => !consumedSet.has(card.id))),
  );

  return {
    melted: config.size,
    rarity,
    chargesGranted: 1,
    remainingEligible,
    remainingToday: Math.max(0, config.dailyCap - usedToday - 1),
  };
}

/**
 * Fonte `config.size` exemplaires éligibles d'une rareté en une charge bonus.
 * Ouvre sa propre transaction sur l'instance Kysely et vide le cache SEO après
 * le commit ; peut aussi rejoindre une transaction déjà ouverte, auquel cas
 * c'est à l'appelant de vider le cache SEO après le commit. Aucune écriture si
 * la fonte est refusée.
 */
export async function meltDuplicates(
  exec: Executor,
  userId: string,
  rarity: string,
  now: Date = challengeNow(),
): Promise<MeltResult> {
  if (exec instanceof Kysely) {
    const result = await exec.transaction().execute((trx) => meltInside(trx, userId, rarity, now));
    // Les exemplaires fondus ne doivent plus être servis par la page partagée
    // ni par son image OG : on vide le cache une fois la transaction validée.
    invalidatePlayerSeoCache();
    return result;
  }
  // Transaction appelante : l'invalidation est déléguée à l'appelant, qui doit
  // appeler `invalidatePlayerSeoCache()` après le commit. Vider ici exposerait
  // une page pré-commit qu'une résolution concurrente recacherait 10 min.
  return meltInside(exec, userId, rarity, now);
}

/** État de la fonte pour les routes, lu sur la base racine. */
export async function getMeltStateForUser(userId: string): Promise<MeltState> {
  return getMeltState(db, userId);
}

/** Fonte des doublons pour les routes, transaction portée par le service. */
export async function meltDuplicatesForUser(userId: string, rarity: string): Promise<MeltResult> {
  return meltDuplicates(db, userId, rarity);
}
