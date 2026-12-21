import { TABLEAU_SLOTS, tableauSignature, utcDay } from '@hexamap/shared';
import { Kysely, sql } from 'kysely';
import { creditBonusCharges } from './charges';
import { readPalmaresConfig } from './config';
import type { Executor } from './draw';
import { grantPatrimoineFragment } from './monuments';
import { collectDayEntries, collectWeekEntries, type DayEntry, type WeekEntry } from './palmares';
import { readPalmaresTheme } from './palmares-theme';
import { evaluateEternelSecond } from './secrets';

/** Clé du grand-livre d'une prime hebdomadaire. */
function weekReason(label: string): string {
  return `PALMARES_WEEK:${label}`;
}

/** Clé du grand-livre d'une prime quotidienne. */
function dayReason(label: string): string {
  return `PALMARES_DAY:${label}`;
}

/** Clé du grand-livre d'une prime thématique. */
function themeReason(label: string): string {
  return `PALMARES_THEME:${label}`;
}

export type SettlementKind = 'WEEK' | 'DAY' | 'THEME';

export interface SettlementOutcome {
  /** `false` quand la période était déjà close : aucun paiement n'a été rejoué. */
  settled: boolean;
  kind: SettlementKind;
  label: string;
  /** Nombre de gagnants effectivement récompensés (badge attribué). */
  winners: number;
}

interface WeekWinner {
  rank: number;
  userId: string;
  tableauId: string;
  score: number;
  signature: string;
}

function weekWinnersOf(entries: WeekEntry[], count: number): WeekWinner[] {
  return entries.slice(0, count).map((entry, index) => ({
    rank: index + 1,
    userId: entry.userId,
    tableauId: entry.tableauId,
    score: entry.score,
    signature: signatureOfEntry(entry),
  }));
}

/** La signature d'une entrée de semaine, par la fonction partagée. */
function signatureOfEntry(entry: WeekEntry): string {
  return tableauSignature(TABLEAU_SLOTS.map((slot) => entry.cardsBySlot[slot]));
}

/**
 * Écrit la prime d'un joueur. `on conflict do nothing` sans cible couvre
 * l'index partiel `currency_ledger_palmares_uniq` comme les autres contraintes :
 * un rejeu n'écrit rien, et la seconde garde du règlement tient.
 */
async function payLedger(
  exec: Executor,
  userId: string,
  delta: number,
  reason: string,
): Promise<void> {
  if (delta === 0) {
    return;
  }
  const inserted = await exec
    .insertInto('currency_ledger')
    .values({ user_id: userId, delta, reason })
    .onConflict((oc) => oc.doNothing())
    .returning('id')
    .executeTakeFirst();

  if (!inserted) {
    return;
  }

  // Le grand-livre et la colonne vont ensemble : le solde affiché et le marché ne
  // lisent que `"user".currency`. Un rejeu (conflit) ne recrédite pas.
  await exec
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) + ${delta}` })
    .where('id', '=', userId)
    .execute();
}

async function alreadySettled(
  exec: Executor,
  kind: SettlementKind,
  label: string,
): Promise<boolean> {
  const row = await exec
    .selectFrom('palmares_settlements')
    .select('period_label')
    .where('period_kind', '=', kind)
    .where('period_label', '=', label)
    .executeTakeFirst();
  return row !== undefined;
}

/**
 * Ferme une semaine. **Transaction unique** : l'insertion de
 * `palmares_settlements` est la première garde d'idempotence ; si elle n'insère
 * rien, la période est déjà réglée et l'on sort. Le paiement, les charges, les
 * badges et la couronne s'écrivent dans la même transaction.
 *
 * Sous `PALMARES_MIN_ENTRIES` **joueurs distincts**, la semaine est close sans
 * paiement ni badge. Les rangs non attribués ne sont pas redistribués.
 */
async function settleWeekInside(
  exec: Executor,
  label: string,
  now: Date,
): Promise<SettlementOutcome> {
  if (await alreadySettled(exec, 'WEEK', label)) {
    return { settled: false, kind: 'WEEK', label, winners: 0 };
  }

  const config = await readConfigFrom(exec);
  const collection = await collectWeekEntries(exec, label, Number.POSITIVE_INFINITY, config);
  const winners = collection.total >= config.minEntries ? weekWinnersOf(collection.entries, 3) : [];

  const payload = winners.map((winner) => ({
    rank: winner.rank,
    userId: winner.userId,
    tableauId: winner.tableauId,
    score: winner.score,
  }));

  const inserted = await exec
    .insertInto('palmares_settlements')
    .values({ period_kind: 'WEEK', period_label: label, winners: payload })
    .onConflict((oc) => oc.doNothing())
    .returning('period_label')
    .executeTakeFirst();

  if (!inserted) {
    return { settled: false, kind: 'WEEK', label, winners: 0 };
  }

  const badgeKeys = ['OR', 'ARGENT', 'BRONZE'] as const;
  for (const winner of winners) {
    const ecus = config.weeklyEcus[winner.rank - 1] ?? 0;
    const charges = config.weeklyCharges[winner.rank - 1] ?? 0;

    if (config.payoutsEnabled) {
      await payLedger(exec, winner.userId, ecus, weekReason(label));
      await creditBonusCharges(exec, winner.userId, charges, now);
    }

    await exec
      .insertInto('user_badges')
      .values({
        user_id: winner.userId,
        period_kind: 'WEEK',
        period_label: label,
        badge_key: badgeKeys[winner.rank - 1] ?? 'BRONZE',
        source_tableau_id: winner.tableauId,
        source_card_id: null,
      })
      .onConflict((oc) => oc.doNothing())
      .execute();

    // Les badges de la semaine sont écrits : l'Éternel second se juge sur les
    // trois derniers libellés, dans la même transaction. Aucun joueur hors
    // ARGENT ne peut le satisfaire, la clé n'est donc insérée qu'une fois.
    await evaluateEternelSecond(exec, winner.userId, label);

    // Le règlement est le **seul** écrivain de la couronne.
    await exec
      .updateTable('tableau_compositions')
      .set({ last_crowned_period: label })
      .where('user_id', '=', winner.userId)
      .where('signature', '=', winner.signature)
      .execute();
  }

  return { settled: true, kind: 'WEEK', label, winners: winners.length };
}

/**
 * Crédite les fragments de patrimoine du règlement thématique : tous les ex
 * æquo du score maximal du classement Thème, au-delà même du podium de trois
 * entrées. La clé `day` est le lundi de la semaine réglée : elle identifie le
 * règlement, pas le jour d'exécution, et reste unique par libellé de thème.
 */
async function grantThemeFragments(
  exec: Executor,
  entries: readonly WeekEntry[],
  rangeStart: Date,
  now: Date,
): Promise<void> {
  const topScore = entries[0]?.score;
  if (topScore === undefined) return;
  const day = utcDay(rangeStart);

  // Un échec de crédit doit annuler tout le règlement, insertion dans
  // `palmares_settlements` comprise : l'ordonnanceur retentera la période au
  // battement suivant, et l'idempotence par `(user_id, day, source)` évite tout
  // double crédit. Pas de SAVEPOINT ni d'échec avalé ici, sinon le leader
  // perdrait définitivement son fragment.
  for (const leader of entries) {
    if (leader.score !== topScore) continue;
    await grantPatrimoineFragment(exec, leader.userId, 'THEME', now, day);
  }
}

/**
 * Ferme une semaine thématique. **Aucun thème stocké, aucun règlement** : la génération est
 * réservée à la semaine courante et il n'y a aucun rattrapage rétroactif. Le podium reçoit la
 * base hebdomadaire de sa place majorée des bonus thématiques, les badges `THEME` et la couronne
 * de la composition gagnante, comme `WEEK` — sans `evaluateEternelSecond`, réservé à la semaine
 * classique. Chaque joueur ex æquo de la 1re place du classement Thème reçoit aussi un fragment
 * de patrimoine, une seule fois par règlement thématique.
 */
async function settleThemeInside(
  exec: Executor,
  label: string,
  now: Date,
): Promise<SettlementOutcome> {
  if (await alreadySettled(exec, 'THEME', label)) {
    return { settled: false, kind: 'THEME', label, winners: 0 };
  }

  const theme = await readPalmaresTheme(exec, label);
  if (theme === null) {
    return { settled: false, kind: 'THEME', label, winners: 0 };
  }

  const config = await readConfigFrom(exec);
  const collection = await collectWeekEntries(exec, label, Number.POSITIVE_INFINITY, config, theme);
  const qualifies = collection.total >= config.minEntries;
  const winners = qualifies ? weekWinnersOf(collection.entries, 3) : [];

  const payload = winners.map((winner) => ({
    rank: winner.rank,
    userId: winner.userId,
    tableauId: winner.tableauId,
    score: winner.score,
  }));

  const inserted = await exec
    .insertInto('palmares_settlements')
    .values({ period_kind: 'THEME', period_label: label, winners: payload })
    .onConflict((oc) => oc.doNothing())
    .returning('period_label')
    .executeTakeFirst();

  if (!inserted) {
    return { settled: false, kind: 'THEME', label, winners: 0 };
  }

  const badgeKeys = ['OR', 'ARGENT', 'BRONZE'] as const;
  for (const winner of winners) {
    const ecus = (config.weeklyEcus[winner.rank - 1] ?? 0) + config.themeEcusBonus;
    const charges = (config.weeklyCharges[winner.rank - 1] ?? 0) + config.themeChargesBonus;

    if (config.payoutsEnabled) {
      await payLedger(exec, winner.userId, ecus, themeReason(label));
      await creditBonusCharges(exec, winner.userId, charges, now);
    }

    await exec
      .insertInto('user_badges')
      .values({
        user_id: winner.userId,
        period_kind: 'THEME',
        period_label: label,
        badge_key: badgeKeys[winner.rank - 1] ?? 'BRONZE',
        source_tableau_id: winner.tableauId,
        source_card_id: null,
      })
      .onConflict((oc) => oc.doNothing())
      .execute();

    // Le règlement est le **seul** écrivain de la couronne (D10).
    await exec
      .updateTable('tableau_compositions')
      .set({ last_crowned_period: label })
      .where('user_id', '=', winner.userId)
      .where('signature', '=', winner.signature)
      .execute();
  }

  if (qualifies) {
    await grantThemeFragments(exec, collection.entries, collection.range.start, now);
  }

  return { settled: true, kind: 'THEME', label, winners: winners.length };
}

/**
 * Ferme un jour UTC : **tous** les ex æquo du sommet touchent
 * `PALMARES_DAILY_ECUS` en entier, sans charge, et reçoivent l'or seulement.
 * `collection.winners` — jamais `entries` : la liste affichée contient tous les
 * joueurs du jour, et le règlement ne récompense que le sommet.
 */
async function settleDayInside(
  exec: Executor,
  label: string,
  _now: Date,
): Promise<SettlementOutcome> {
  if (await alreadySettled(exec, 'DAY', label)) {
    return { settled: false, kind: 'DAY', label, winners: 0 };
  }

  const config = await readConfigFrom(exec);
  const collection = await collectDayEntries(exec, label);
  const winners: DayEntry[] = collection.winners;

  const payload = winners.map((winner) => ({
    rank: 1,
    userId: winner.userId,
    cardId: winner.card.id,
    score: winner.score,
  }));

  const inserted = await exec
    .insertInto('palmares_settlements')
    .values({ period_kind: 'DAY', period_label: label, winners: payload })
    .onConflict((oc) => oc.doNothing())
    .returning('period_label')
    .executeTakeFirst();

  if (!inserted) {
    return { settled: false, kind: 'DAY', label, winners: 0 };
  }

  for (const winner of winners) {
    if (config.payoutsEnabled) {
      await payLedger(exec, winner.userId, config.dailyEcus, dayReason(label));
    }

    await exec
      .insertInto('user_badges')
      .values({
        user_id: winner.userId,
        period_kind: 'DAY',
        period_label: label,
        badge_key: 'OR',
        source_tableau_id: null,
        source_card_id: winner.card.id,
      })
      .onConflict((oc) => oc.doNothing())
      .execute();
  }

  return { settled: true, kind: 'DAY', label, winners: winners.length };
}

/** Lit le barème — une lecture par période réglée, jamais de cache. */
async function readConfigFrom(exec: Executor) {
  return readPalmaresConfig(exec);
}

/**
 * Ferme une semaine, dans sa propre transaction quand l'appelant passe l'instance
 * Kysely racine. Un appelant déjà en transaction lui passe son `trx` : `Transaction`
 * hérite de `Kysely`, donc `instanceof` ne suffit pas à les distinguer, et
 * `trx.transaction()` lèverait (`calling the transaction method for a Transaction
 * is not supported`).
 */
export async function settleWeek(
  exec: Executor,
  label: string,
  now: Date = new Date(),
): Promise<SettlementOutcome> {
  if (exec instanceof Kysely && !exec.isTransaction) {
    return exec.transaction().execute((trx) => settleWeekInside(trx, label, now));
  }
  return settleWeekInside(exec, label, now);
}

/** Ferme une semaine thématique, avec la même règle de transaction que `settleWeek`. */
export async function settleTheme(
  exec: Executor,
  label: string,
  now: Date = new Date(),
): Promise<SettlementOutcome> {
  if (exec instanceof Kysely && !exec.isTransaction) {
    return exec.transaction().execute((trx) => settleThemeInside(trx, label, now));
  }
  return settleThemeInside(exec, label, now);
}

/** Ferme un jour UTC, avec la même règle de transaction que `settleWeek`. */
export async function settleDay(
  exec: Executor,
  label: string,
  now: Date = new Date(),
): Promise<SettlementOutcome> {
  if (exec instanceof Kysely && !exec.isTransaction) {
    return exec.transaction().execute((trx) => settleDayInside(trx, label, now));
  }
  return settleDayInside(exec, label, now);
}

/**
 * Élague les compositions froides : douze mois sans soumission. Idempotent, et
 * sans effet sur l'éligibilité — le verrou ne porte que sur deux semaines.
 */
export async function pruneColdCompositions(exec: Executor, now: Date): Promise<number> {
  const result = await exec
    .deleteFrom('tableau_compositions')
    .where(sql<boolean>`last_submitted_at < ${now}::timestamptz - interval '12 months'`)
    .executeTakeFirst();
  return Number(result.numDeletedRows);
}
