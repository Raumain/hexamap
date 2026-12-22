import type { Rarity } from '@hexamap/db';
import {
  type Category,
  currentWeekLabel,
  DAY_MS,
  evaluateRenovationBackfill,
  evaluateTableau,
  isTableauCategory,
  type RenovationBackfillAmbiguousReason,
  type RenovationBackfillVerdict,
  utcDay,
  weekLabelAt,
} from '@hexamap/shared';
import { Kysely, sql } from 'kysely';
import { requireGameCardFields, requireRarity, requireScore } from '../lib/card-fields';
import type { CardRow, SelectedCards } from '../lib/tableau-validation';
import type { Executor } from './draw';
import { PALMARES_SWEEP_LOCK_KEY } from './palmares-scheduler';
import { settleDay } from './palmares-settlement';
import { resolveGeography } from './tableau-geography';

/**
 * Rattrapage des scores de rénovation — orchestration serveur.
 *
 * La règle vit dans `packages/shared/src/renovation-backfill.ts` ; ce module ne
 * fait que lire, décider, et écrire. Il garantit trois invariants :
 *
 * 1. **Aucun paiement rétroactif.** Les tableaux d'une semaine close ne sont
 *    jamais réécrits (le classement hebdomadaire lit `tableaux.score`), et un
 *    jour passé encore réglable est **figé** (règle aux valeurs d'avant) avant
 *    que `user_cards.score` ne bouge (le classement quotidien le lit).
 * 2. **Aucune baisse.** Le score ne fait que monter : `delta` est strictement
 *    positif sur une rénovation.
 * 3. **Une seule transaction, un seul verrou.** Toute écriture se fait sous
 *    `pg_advisory_xact_lock` sur la clé de l'ordonnanceur du Palmarès, pour ne
 *    jamais courir contre un règlement de période.
 */

/** Fenêtre de rattrapage des jours, alignée sur `DAYS_BACK` de l'ordonnanceur. */
const DAYS_BACK = 7;

/** Taille des lots d'`update` : borne le nombre de paramètres d'une instruction. */
const UPDATE_CHUNK = 500;

export interface RenovationBackfillOptions {
  /** `false` = simulation : aucune écriture, aucun verrou, aucune transaction. */
  apply: boolean;
  /**
   * Voie du barème inversé. `false` (`--no-infer`) la coupe : une correction
   * `origin: 'INVERSION'` est alors comptée comme non appliquée et jamais écrite.
   * Défaut `true`.
   */
  infer?: boolean;
  /** Restreint le balayage à ces cartes (le CLI et les specs s'en servent). */
  cardIds?: string[];
  /** Instant de référence, injecté pour être reproductible. */
  now?: Date;
}

/** Répartition d'un compte par voie : référentielle (exacte) ou barème inversé. */
export interface RenovationBackfillOrigins {
  reference: number;
  inversion: number;
}

export interface RenovationBackfillReport {
  scanned: number;
  correctable: number;
  /** Corrections **décidées** par voie (utile au dry-run ; respecte `infer`). */
  correctableByOrigin: RenovationBackfillOrigins;
  corrected: number;
  /** Corrections **réellement écrites** par voie. */
  correctedByOrigin: RenovationBackfillOrigins;
  alreadyCorrected: number;
  ambiguous: Array<{
    cardId: string;
    category: string;
    refCode: string;
    rarity: string;
    score: number;
    reason: RenovationBackfillAmbiguousReason;
  }>;
  tableauxRecomputed: number;
  daysFrozen: string[];
}

interface CandidateRow {
  id: string;
  user_id: string;
  category: Category;
  ref_code: string;
  rarity: Rarity;
  score: number;
  source: string;
  rarete: Rarity;
  score_base: number;
}

interface Correction {
  row: CandidateRow;
  delta: number;
  newScore: number;
  origin: 'REFERENCE' | 'INVERSION';
}

/** Ce qu'une décision de correction consigne : le rapport et la pile à remplir. */
interface CorrectionSink {
  report: RenovationBackfillReport;
  corrections: Correction[];
}

/** Ce qu'une écriture consigne : le rapport et les cartes réellement touchées. */
interface WriteSink {
  report: RenovationBackfillReport;
  writtenIds: Set<string>;
}

/** Deux lectures, une par catégorie locale : la jointure sur le référentiel donne
 *  `rarete` et `score_base`. La rue joint par `ref_odonymes.id = ref_code::bigint`,
 *  **gardé par un `case` dans l'expression de jointure** : la conversion n'est jamais
 *  évaluée sur une référence non numérique, et un `where` séparé ne suffisait pas —
 *  Postgres peut évaluer le cast avant le filtre et lever `22P02` sur une seule
 *  ligne invalide (voir `0024_orphan_scan` et `orphan_user_cards()`). Une carte
 *  orpheline (sans ligne référentielle) n'est jamais vue : elle est hors périmètre,
 *  on ne peut pas juger son score. */
async function loadCandidates(exec: Executor, cardIds?: string[]): Promise<CandidateRow[]> {
  const communeBase = exec
    .selectFrom('user_cards')
    .innerJoin('ref_communes', 'ref_communes.code_insee', 'user_cards.ref_code')
    .select([
      'user_cards.id',
      'user_cards.user_id',
      'user_cards.category',
      'user_cards.ref_code',
      'user_cards.rarity',
      'user_cards.score',
      'user_cards.source',
      'ref_communes.rarete',
      'ref_communes.score_base',
    ])
    .where('user_cards.category', '=', 'COMMUNE')
    .where('user_cards.source', '<>', 'CRAFT');
  const communeQuery =
    cardIds !== undefined && cardIds.length > 0
      ? communeBase.where('user_cards.id', 'in', cardIds)
      : communeBase;

  const rueBase = exec
    .selectFrom('user_cards')
    .innerJoin('ref_odonymes', (join) =>
      join.on(
        sql<boolean>`ref_odonymes.id = case when user_cards.ref_code ~ '^[0-9]{1,18}$' then user_cards.ref_code::bigint end`,
      ),
    )
    .select([
      'user_cards.id',
      'user_cards.user_id',
      'user_cards.category',
      'user_cards.ref_code',
      'user_cards.rarity',
      'user_cards.score',
      'user_cards.source',
      'ref_odonymes.rarete',
      'ref_odonymes.score_base',
    ])
    .where('user_cards.category', '=', 'RUE')
    .where('user_cards.source', '<>', 'CRAFT');
  const rueQuery =
    cardIds !== undefined && cardIds.length > 0
      ? rueBase.where('user_cards.id', 'in', cardIds)
      : rueBase;

  const communes = await communeQuery.execute();
  const rues = await rueQuery.execute();

  return [...communes, ...rues].flatMap((row) =>
    isTableauCategory(row.category)
      ? [
          {
            ...row,
            category: row.category,
            rarity: requireRarity(row.rarity),
            score: requireScore(row.score),
          },
        ]
      : [],
  );
}

/** Le rapport d'un balayage qui n'a encore rien décidé. */
function emptyReport(scanned: number): RenovationBackfillReport {
  return {
    scanned,
    correctable: 0,
    correctableByOrigin: { reference: 0, inversion: 0 },
    corrected: 0,
    correctedByOrigin: { reference: 0, inversion: 0 },
    alreadyCorrected: 0,
    ambiguous: [],
    tableauxRecomputed: 0,
    daysFrozen: [],
  };
}

/** Évalue chaque carte et retient celles qu'une voie de correction touche. */
function collectCorrections(
  rows: CandidateRow[],
  infer: boolean,
  report: RenovationBackfillReport,
): Correction[] {
  const corrections: Correction[] = [];
  const sink: CorrectionSink = { report, corrections };
  for (const row of rows) {
    const verdict = evaluateRenovationBackfill(
      {
        category: row.category,
        refCode: row.ref_code,
        rarity: row.rarity,
        score: row.score,
        source: row.source,
      },
      { rarete: row.rarete, scoreBase: row.score_base },
    );
    recordVerdict(row, verdict, infer, sink);
  }
  return corrections;
}

/** Range un verdict dans le rapport, ou le confie à la voie de correction. */
function recordVerdict(
  row: CandidateRow,
  verdict: RenovationBackfillVerdict,
  infer: boolean,
  sink: CorrectionSink,
): void {
  if (verdict.kind === 'CORRECT') {
    recordCorrection(row, verdict, infer, sink);
    return;
  }
  if (verdict.kind === 'AMBIGUOUS') {
    sink.report.ambiguous.push({
      cardId: row.id,
      category: row.category,
      refCode: row.ref_code,
      rarity: row.rarity,
      score: row.score,
      reason: verdict.reason,
    });
    return;
  }
  if (verdict.reason === 'ALREADY_CORRECTED') {
    sink.report.alreadyCorrected += 1;
  }
}

/** Compte une correction décidée et l'empile, sauf coupure de la voie inversée. */
function recordCorrection(
  row: CandidateRow,
  verdict: Extract<RenovationBackfillVerdict, { kind: 'CORRECT' }>,
  infer: boolean,
  sink: CorrectionSink,
): void {
  // `--no-infer` coupe la voie du barème : une correction par inversion est
  // comptée comme non appliquée, jamais écrite.
  if (verdict.origin === 'INVERSION' && !infer) {
    return;
  }
  sink.report.correctable += 1;
  const originKey = verdict.origin === 'INVERSION' ? 'inversion' : 'reference';
  sink.report.correctableByOrigin[originKey] += 1;
  sink.corrections.push({
    row,
    delta: verdict.delta,
    newScore: verdict.newScore,
    origin: verdict.origin,
  });
}

/** Le corps du rattrapage, toujours exécuté dans un `Executor` déjà transactionnel. */
async function runInside(
  exec: Executor,
  options: RenovationBackfillOptions,
): Promise<RenovationBackfillReport> {
  const rows = await loadCandidates(exec, options.cardIds);
  const infer = options.infer ?? true;

  const report = emptyReport(rows.length);
  const corrections = collectCorrections(rows, infer, report);

  if (!options.apply) {
    return report;
  }

  const now = options.now ?? new Date();

  // Le verrou de période est pris dans la transaction, libéré au commit : un
  // règlement concurrent de l'ordonnanceur attend, ou nous attendons.
  await sql`select pg_advisory_xact_lock(${PALMARES_SWEEP_LOCK_KEY})`.execute(exec);

  if (corrections.length === 0) {
    return report;
  }

  // 1. Geler les jours passés concernés AVANT d'écrire le nouveau score : le
  //    classement quotidien lit `user_cards.score`, et un jour réglé ne se rejoue pas.
  await freezePastDays(exec, corrections, report, now);

  // 2. Écrire les nouveaux scores, en ne touchant qu'une valeur inchangée. Seuls
  //    les identifiants **effectivement écrits** alimentent le recalcul de 3. :
  //    une carte dont le score a bougé entre-temps doit être ignorée, et le gel
  //    de 1. reste, lui, fondé sur les corrections décidées — il précède l'écriture
  //    par construction, et régler un jour au score d'avant est inoffensif.
  const writtenIds = await writeCorrectedScores(exec, corrections, report);

  // 3. Recalculer les tableaux de la semaine courante seulement. Une semaine
  //    close n'est jamais réécrite : son versement lit déjà `tableaux.score`.
  const currentWeek = currentWeekLabel(now);
  await recomputeCorrectedTableaux(exec, corrections, currentWeek, { report, writtenIds });

  return report;
}

/** Un lot `(oldScore → newScore)` d'identifiants à réécrire d'un même `update`. */
interface ScoreGroup {
  oldScore: number;
  newScore: number;
  ids: string[];
}

/** Indexe les corrections par carte et les regroupe par transition de score. */
function groupCorrectionsByScore(corrections: Correction[]): {
  originById: Map<string, 'REFERENCE' | 'INVERSION'>;
  groups: Map<string, ScoreGroup>;
} {
  const originById = new Map<string, 'REFERENCE' | 'INVERSION'>();
  const groups = new Map<string, ScoreGroup>();
  for (const correction of corrections) {
    originById.set(correction.row.id, correction.origin);
    const key = `${correction.row.score}:${correction.newScore}`;
    const group = groups.get(key) ?? {
      oldScore: correction.row.score,
      newScore: correction.newScore,
      ids: [],
    };
    group.ids.push(correction.row.id);
    groups.set(key, group);
  }
  return { originById, groups };
}

/** Écrit tous les groupes et rend les identifiants effectivement touchés. */
async function writeCorrectedScores(
  exec: Executor,
  corrections: Correction[],
  report: RenovationBackfillReport,
): Promise<Set<string>> {
  const { originById, groups } = groupCorrectionsByScore(corrections);
  const writtenIds = new Set<string>();
  const sink: WriteSink = { report, writtenIds };
  for (const group of groups.values()) {
    await writeScoreGroup(exec, group, originById, sink);
  }
  return writtenIds;
}

/** Écrit un groupe par chunks, sous condition que le score soit encore l'ancien. */
async function writeScoreGroup(
  exec: Executor,
  group: ScoreGroup,
  originById: Map<string, 'REFERENCE' | 'INVERSION'>,
  sink: WriteSink,
): Promise<void> {
  for (let start = 0; start < group.ids.length; start += UPDATE_CHUNK) {
    const chunk = group.ids.slice(start, start + UPDATE_CHUNK);
    const rows = await exec
      .updateTable('user_cards')
      .set({ score: group.newScore })
      .where('id', 'in', chunk)
      .where('score', '=', group.oldScore)
      .returning('id')
      .execute();
    countWrittenRows(rows, originById, sink.report, sink.writtenIds);
    sink.report.corrected += rows.length;
  }
}

/** Consigne les lignes réellement écrites et répartit le compte par voie. */
function countWrittenRows(
  rows: Array<{ id: string }>,
  originById: Map<string, 'REFERENCE' | 'INVERSION'>,
  report: RenovationBackfillReport,
  writtenIds: Set<string>,
): void {
  for (const row of rows) {
    writtenIds.add(row.id);
    const origin = originById.get(row.id);
    if (origin === 'INVERSION') {
      report.correctedByOrigin.inversion += 1;
    } else if (origin === 'REFERENCE') {
      report.correctedByOrigin.reference += 1;
    }
  }
}

/** Regroupe les cartes corrigées d'un joueur pour recalculer ses tableaux. */
function groupCardIdsByUser(
  corrections: Correction[],
  writtenIds: Set<string>,
): Map<string, string[]> {
  const correctedByUser = new Map<string, string[]>();
  for (const correction of corrections) {
    if (!writtenIds.has(correction.row.id)) {
      continue;
    }
    const list = correctedByUser.get(correction.row.user_id) ?? [];
    list.push(correction.row.id);
    correctedByUser.set(correction.row.user_id, list);
  }
  return correctedByUser;
}

/** Recalcule les tableaux de la semaine courante pour chaque joueur touché. */
async function recomputeCorrectedTableaux(
  exec: Executor,
  corrections: Correction[],
  currentWeek: string,
  sink: WriteSink,
): Promise<void> {
  for (const [userId, cardIds] of groupCardIdsByUser(corrections, sink.writtenIds)) {
    sink.report.tableauxRecomputed += await recomputeCurrentWeekTableaux(
      exec,
      userId,
      cardIds,
      currentWeek,
    );
  }
}

/** Distincts, passés, dans la fenêtre de l'ordonnanceur : chacun est réglé (idempotent). */
async function freezePastDays(
  exec: Executor,
  corrections: Correction[],
  report: RenovationBackfillReport,
  now: Date,
): Promise<void> {
  const correctedIds = corrections.map((correction) => correction.row.id);

  const reveals = await exec
    .selectFrom('ticket_reveals')
    .select('revealed_at')
    .where('card_user_id', 'in', correctedIds)
    .execute();

  const today = utcDay(now);
  const windowStart = utcDay(
    new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - DAYS_BACK * DAY_MS,
    ),
  );

  const labels = new Set<string>();
  for (const reveal of reveals) {
    const label = utcDay(reveal.revealed_at);
    // Strictement antérieur à aujourd'hui, dans la fenêtre de rattrapage : au-delà,
    // l'ordonnanceur ne paiera jamais, on ne règle pas.
    if (label < today && label >= windowStart) {
      labels.add(label);
    }
  }

  for (const label of [...labels].sort()) {
    await settleDay(exec, label, now);
    report.daysFrozen.push(label);
  }
}

/**
 * Recalcule les tableaux d'un joueur qui citent une carte corrigée et dont la
 * semaine est **courante ou future** (par `created_at`). Rend le nombre de
 * tableaux effectivement réécrits.
 */
async function recomputeCurrentWeekTableaux(
  exec: Executor,
  userId: string,
  correctedIds: string[],
  currentWeek: string,
): Promise<number> {
  const tableaux = await exec
    .selectFrom('tableaux')
    .select([
      'id',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
      'created_at',
    ])
    .where('user_id', '=', userId)
    .where((eb) =>
      eb.or([
        eb('region_card_id', 'in', correctedIds),
        eb('departement_card_id', 'in', correctedIds),
        eb('commune_card_id', 'in', correctedIds),
        eb('rue_card_id', 'in', correctedIds),
      ]),
    )
    .forUpdate()
    .execute();

  // Une semaine close garde son score : on ne réécrit jamais son versement.
  const currentRows = tableaux.filter((row) => weekLabelAt(row.created_at) >= currentWeek);
  if (currentRows.length === 0) {
    return 0;
  }

  const referencedIds = new Set<string>();
  for (const row of currentRows) {
    for (const id of [
      row.region_card_id,
      row.departement_card_id,
      row.commune_card_id,
      row.rue_card_id,
    ]) {
      if (id !== null) {
        referencedIds.add(id);
      }
    }
  }

  const cardRows = (
    await exec
      .selectFrom('user_cards')
      .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
      .where('id', 'in', [...referencedIds])
      .execute()
  ).map(requireGameCardFields);
  const cardsById = new Map<string, CardRow>(cardRows.map((card) => [card.id, card]));

  let recomputed = 0;
  for (const row of currentRows) {
    const pick = (id: string | null): CardRow | null =>
      id === null ? null : (cardsById.get(id) ?? null);
    const selected: SelectedCards = {
      region: pick(row.region_card_id),
      departement: pick(row.departement_card_id),
      commune: pick(row.commune_card_id),
      rue: pick(row.rue_card_id),
    };

    const geography = await resolveGeography(exec, selected);
    const evaluation = evaluateTableau(
      {
        region: selected.region?.score ?? 0,
        departement: selected.departement?.score ?? 0,
        commune: selected.commune?.score ?? 0,
        rue: selected.rue?.score ?? 0,
      },
      geography,
    );

    await exec
      .updateTable('tableaux')
      .set({ score: evaluation.total })
      .where('id', '=', row.id)
      .where('user_id', '=', userId)
      .execute();
    recomputed += 1;
  }

  return recomputed;
}

/**
 * Point d'entrée. Sur l'instance Kysely racine, ouvre une transaction unique
 * (le verrou de période y vit) ; sur une transaction existante, y travaille
 * directement. Le dry-run ne prend ni transaction ni verrou.
 */
export async function runRenovationBackfill(
  exec: Executor,
  options: RenovationBackfillOptions,
): Promise<RenovationBackfillReport> {
  if (options.apply && exec instanceof Kysely && !exec.isTransaction) {
    return exec.transaction().execute((trx) => runInside(trx, options));
  }
  return runInside(exec, options);
}
