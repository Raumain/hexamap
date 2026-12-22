import type { CardCategory, CardSource, Database, Rarity } from '@hexamap/db';
import { sql } from '@hexamap/db';
import {
  CRAFT_THRESHOLD,
  craftedScore,
  craftGroupKey,
  currentWeekLabel,
  EDITION_SCORE,
  evaluateTableau,
  isCraftableCategory,
  nextCraftRarity,
  RARITY,
  weekLabelAt,
} from '@hexamap/shared';
import type { Transaction } from 'kysely';
import { db } from '../db';
import { requireGameCardFields, requireScore } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body-loader';
import type { CardRow, SelectedCards } from '../lib/tableau-validation';
import { cardNomKey, resolveCardAssets, resolveCardNoms } from './draw';
import { settleWeek } from './palmares-settlement';
import { recordCardRarityQuest, recordQuestEvent } from './quests';
import { evaluateCadastre } from './secrets';
import { registerComposition, signatureOfSelected } from './tableau-composition';
import { resolveGeography } from './tableau-geography';

/**
 * L'Atelier — les grappes de doublons et la fusion.
 *
 * Écart assumé : `listCraftGroups` émet **une** instruction écrite en `sql` brut
 * et non par le constructeur typé. L'agrégat a besoin de
 * `count(*) filter (where …)`, d'une tranche de tableau (`array_agg(…)[1:3]`) et
 * de trois `exists` corrélés par carte ; Kysely ne les exprime pas sans détour,
 * et le détour coûterait plus de lisibilité qu'il n'en rendrait. Précédent
 * assumé : le résumé d'Atlas (`services/atlas.ts`), dont le SQL brut est composé
 * dans un `selectNoFrom`. Le paramètre passe par `sql` de Kysely, jamais par une
 * concaténation de chaînes.
 */

/** Plafond de grappes rendues par `GET /atelier`. */
export const CRAFT_GROUP_LIMIT = 100;

/** Groupe visé : même catégorie, même référence, même rareté. */
export interface CraftInput {
  category: CardCategory;
  refCode: string;
  rarity: Rarity;
}

export type CraftGroupStatus = 'READY' | 'NEAR' | 'BLOCKED';

export interface CraftGroupView {
  key: string;
  category: CardCategory;
  refCode: string;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  rarity: Rarity;
  targetRarity: Rarity;
  score: number;
  targetScore: number;
  bonus: number;
  total: number;
  /** Copies libres — la seule valeur qui fait foi pour la fusion. */
  free: number;
  /**
   * `blocked` recouvre `listed` et `traded` : une carte verrouillée *et* dans un
   * troc compte dans les deux. Seul `free` fait foi — il exclut `listed` et
   * `traded`, jamais une somme. `tabled` compte les copies **libres** posées dans
   * un tableau : ce sont exactement les emplacements que la fusion va élever.
   */
  blocked: { listed: number; traded: number; tabled: number };
  status: CraftGroupStatus;
  missing: number;
}

export interface CraftGroupsView {
  threshold: number;
  groups: CraftGroupView[];
  summary: { ready: number; near: number; blocked: number };
  truncated: boolean;
}

export interface CraftedCardView {
  id: string;
  category: CardCategory;
  refCode: string;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  rarity: Rarity;
  score: number;
  acquiredAt: string;
  source: CardSource;
  locked: boolean;
}

/** Un tableau du joueur dont un emplacement a été élevé par la fusion. */
export interface CraftedTableauUpdate {
  id: string;
  previousScore: number;
  score: number;
}

export interface CraftResult {
  craftedCard: CraftedCardView;
  consumed: number;
  /** Copies libres restantes dans le même groupe après la fusion. */
  remaining: number;
  /** `score − EDITION_SCORE[palier cible]`. */
  bonus: number;
  /** Tableaux élevés, ordre stable par `id` ; vide quand aucune copie n'y était posée. */
  tableaux: CraftedTableauUpdate[];
}

/** Ligne d'agrégat rendue par le SQL de `listCraftGroups`. */
interface GroupRow {
  category: CardCategory;
  ref_code: string;
  rarity: Rarity;
  total: number;
  free: number;
  listed: number;
  traded: number;
  tabled: number;
  base_scores: number[];
  group_mean: number;
}

const RARITY_RANK = new Map(RARITY.map((rarity, index) => [rarity, index]));

const STATUS_RANK: Record<CraftGroupStatus, number> = { READY: 0, NEAR: 1, BLOCKED: 2 };

function mean(scores: readonly number[]): number {
  if (scores.length === 0) return 0;
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

/**
 * Ordre de la salle : `READY` d'abord (palier cible décroissant, puis volume,
 * puis nom), puis `NEAR`, puis `BLOCKED`. Départage total : deux grappes ne
 * peuvent pas être égales, `craftGroupKey` étant unique par utilisateur.
 */
function compareGroups(a: CraftGroupView, b: CraftGroupView): number {
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (byStatus !== 0) return byStatus;

  const byRarity = (RARITY_RANK.get(b.targetRarity) ?? 0) - (RARITY_RANK.get(a.targetRarity) ?? 0);
  if (byRarity !== 0) return byRarity;

  if (b.total !== a.total) return b.total - a.total;

  return a.nom.localeCompare(b.nom, 'fr');
}

/** Ce que la fusion consommerait : les trois copies libres les plus anciennes. */
function consumedScoresOf(row: GroupRow): number[] {
  const freeScores = row.base_scores ?? [];
  // À défaut de copie libre, la moyenne du groupe reste une valeur indicative.
  return freeScores.length > 0 ? freeScores : [row.group_mean];
}

/**
 * Statut d'une grappe : `READY` au seuil de copies libres, `NEAR` pour un groupe
 * de deux copies, `BLOCKED` sinon. `missing` ne compte que les copies libres.
 */
function statusOfCraftGroup(row: GroupRow): { status: CraftGroupStatus; missing: number } {
  if (row.free >= CRAFT_THRESHOLD) return { status: 'READY', missing: 0 };
  if (row.total === 2) return { status: 'NEAR', missing: 1 };
  return { status: 'BLOCKED', missing: CRAFT_THRESHOLD - row.free };
}

/** Une grappe fondable, ou `null` quand le palier n'a pas de successeur. */
function craftGroupOf(row: GroupRow): CraftGroupView | null {
  const targetRarity = nextCraftRarity(row.rarity);
  // `LEGENDAIRE` et `MYTHIQUE` n'ont pas de successeur : la grappe n'existe
  // pas pour L'Atelier, elle n'est donc ni listée ni comptée.
  if (targetRarity === null) return null;

  const consumedScores = consumedScoresOf(row);
  const targetScore = craftedScore(targetRarity, consumedScores);
  const { status, missing } = statusOfCraftGroup(row);

  return {
    key: craftGroupKey({
      category: row.category,
      refCode: row.ref_code,
      rarity: row.rarity,
    }),
    category: row.category,
    refCode: row.ref_code,
    nom: '',
    blasonUrl: null,
    blasonCredit: null,
    rarity: row.rarity,
    targetRarity,
    score: Math.round(mean(consumedScores)),
    targetScore,
    bonus: targetScore - EDITION_SCORE[targetRarity],
    total: row.total,
    free: row.free,
    blocked: { listed: row.listed, traded: row.traded, tabled: row.tabled },
    status,
    missing,
  };
}

/**
 * Noms et blasons en lot : au plus sept requêtes pour la page entière, jamais
 * une par grappe (`resolveCardNoms` et `resolveCardAssets` groupent).
 */
async function attachNomsAndBlasons(groups: CraftGroupView[]): Promise<void> {
  const refs = groups.map((group) => ({ category: group.category, ref_code: group.refCode }));
  if (refs.length === 0) return;

  const [noms, assets] = await Promise.all([
    resolveCardNoms(db, refs),
    resolveCardAssets(db, refs),
  ]);
  for (const group of groups) {
    const key = cardNomKey(group.category, group.refCode);
    group.nom = noms.get(key) ?? '';
    const asset = assets.get(key);
    group.blasonUrl = asset?.blasonUrl ?? null;
    group.blasonCredit = asset?.blasonCredit ?? null;
  }
}

/** Comptes de la salle, par statut. */
function summarizeGroups(groups: readonly CraftGroupView[]): CraftGroupsView['summary'] {
  const summary = { ready: 0, near: 0, blocked: 0 };
  for (const group of groups) {
    if (group.status === 'READY') summary.ready += 1;
    else if (group.status === 'NEAR') summary.near += 1;
    else summary.blocked += 1;
  }
  return summary;
}

/**
 * Les grappes fondables d'un joueur : au moins deux copies du même
 * `(catégorie, ref_code, rareté)`, palier non plafonné. Une seule instruction.
 */
export async function listCraftGroups(userId: string): Promise<CraftGroupsView> {
  const result = await sql<GroupRow>`
    with cards as (
      select uc.id, uc.category, uc.ref_code, uc.rarity, uc.score, uc.acquired_at,
        (uc.locked or exists (select 1 from market_listings ml
           where ml.user_card_id = uc.id and ml.status = 'OPEN')) as listed,
        exists (select 1 from trade_offers t
           where t.status = 'PENDING'
             and (t.offered_card_id = uc.id or t.requested_card_id = uc.id)) as traded,
        exists (select 1 from tableaux tb
           where tb.region_card_id = uc.id or tb.departement_card_id = uc.id
              or tb.commune_card_id = uc.id or tb.rue_card_id = uc.id) as tabled
      from user_cards uc
      where uc.user_id = ${userId}
        and uc.category <> 'MONUMENT'
    )
    select category, ref_code, rarity,
      (count(*))::int as total,
      (count(*) filter (where not listed and not traded))::int as free,
      (count(*) filter (where listed))::int as listed,
      (count(*) filter (where traded))::int as traded,
      (count(*) filter (where tabled and not listed and not traded))::int as tabled,
      coalesce(
        (array_agg(score order by acquired_at, id)
          filter (where not listed and not traded))[1:3],
        '{}'
      ) as base_scores,
      avg(score)::float8 as group_mean
    from cards
    group by category, ref_code, rarity
    having count(*) >= 2
  `.execute(db);

  const groups = result.rows
    .map(craftGroupOf)
    .filter((group): group is CraftGroupView => group !== null);

  await attachNomsAndBlasons(groups);

  groups.sort(compareGroups);

  return {
    threshold: CRAFT_THRESHOLD,
    groups: groups.slice(0, CRAFT_GROUP_LIMIT),
    summary: summarizeGroups(groups),
    truncated: groups.length > CRAFT_GROUP_LIMIT,
  };
}

type Exec = Transaction<Database>;

interface Engagements {
  listed: Set<string>;
  traded: Set<string>;
  tabled: Set<string>;
}

/**
 * Les engagements d'un lot de copies déjà verrouillées. `listed` inclut le
 * verrou de vente (`locked`) et l'annonce ouverte ; `tabled` est relevé pour
 * l'information de la salle, mais une copie posée dans un tableau reste libre.
 */
async function loadEngagements(
  trx: Exec,
  ids: string[],
  lockedIds: string[],
): Promise<Engagements> {
  const [listings, offers, tableaux] = await Promise.all([
    trx
      .selectFrom('market_listings')
      .select('user_card_id')
      .where('user_card_id', 'in', ids)
      .where('status', '=', 'OPEN')
      .execute(),
    trx
      .selectFrom('trade_offers')
      .select(['offered_card_id', 'requested_card_id'])
      .where('status', '=', 'PENDING')
      .where((eb) => eb.or([eb('offered_card_id', 'in', ids), eb('requested_card_id', 'in', ids)]))
      .execute(),
    trx
      .selectFrom('tableaux')
      .select(['region_card_id', 'departement_card_id', 'commune_card_id', 'rue_card_id'])
      .where((eb) =>
        eb.or([
          eb('region_card_id', 'in', ids),
          eb('departement_card_id', 'in', ids),
          eb('commune_card_id', 'in', ids),
          eb('rue_card_id', 'in', ids),
        ]),
      )
      .execute(),
  ]);

  const listed = new Set<string>(lockedIds);
  for (const row of listings) listed.add(row.user_card_id);

  const traded = new Set<string>();
  for (const row of offers) {
    if (row.offered_card_id !== null) traded.add(row.offered_card_id);
    if (row.requested_card_id !== null) traded.add(row.requested_card_id);
  }

  const tabled = new Set<string>();
  for (const row of tableaux) {
    for (const id of [
      row.region_card_id,
      row.departement_card_id,
      row.commune_card_id,
      row.rue_card_id,
    ]) {
      if (id !== null) tabled.add(id);
    }
  }

  return { listed, traded, tabled };
}

/** Une copie du groupe, telle que verrouillée pour la fusion. */
interface CraftCopy {
  id: string;
  score: number;
  locked: boolean;
}

/** Les quatre emplacements d'un tableau, pour la substitution de carte. */
interface TouchedSlots {
  region_card_id: string | null;
  departement_card_id: string | null;
  commune_card_id: string | null;
  rue_card_id: string | null;
}

/** Un tableau verrouillé par la fusion, tel que lu avant substitution. */
interface TouchedTableau extends TouchedSlots {
  id: string;
  score: number;
  created_at: Date;
}

/** Verrouille le groupe entier et exige le seuil : la fusion en consomme trois. */
async function lockCraftCopies(trx: Exec, userId: string, input: CraftInput): Promise<CraftCopy[]> {
  // Un seul verrou, sur le groupe entier : la mise en vente verrouille elle
  // aussi la carte, donc les deux chemins se sérialisent sur les mêmes lignes.
  const copies = await trx
    .selectFrom('user_cards')
    .select(['id', 'score', 'locked'])
    .where('user_id', '=', userId)
    .where('category', '=', input.category)
    .where('ref_code', '=', input.refCode)
    .where('rarity', '=', input.rarity)
    .orderBy('acquired_at')
    .orderBy('id')
    .forUpdate()
    .execute();

  if (copies.length < CRAFT_THRESHOLD) {
    const ids = copies.map((copy) => copy.id);
    const lockedIds = copies.filter((copy) => copy.locked).map((copy) => copy.id);
    let freeCount = 0;
    if (ids.length > 0) {
      const engagements = await loadEngagements(trx, ids, lockedIds);
      freeCount = copies.filter(
        (copy) => !engagements.listed.has(copy.id) && !engagements.traded.has(copy.id),
      ).length;
    }
    throw new HttpError(
      409,
      'CRAFT_NOT_ENOUGH',
      `Fusion impossible : il faut ${CRAFT_THRESHOLD} exemplaires libres identiques ` +
        `(même catégorie, même référence et même rareté) ; ${freeCount} disponible${
          freeCount === 1 ? '' : 's'
        } pour ce groupe (${input.category}, ${input.refCode}, ${input.rarity}).`,
    );
  }
  return copies.map((copy) => ({ ...copy, score: requireScore(copy.score) }));
}

/**
 * Les copies réellement libres du groupe — ni en vente, ni en troc. Une copie
 * posée dans un tableau reste libre : son emplacement sera élevé, pas vidé.
 */
async function requireFreeCopies(trx: Exec, copies: CraftCopy[]): Promise<CraftCopy[]> {
  const ids = copies.map((copy) => copy.id);
  const lockedIds = copies.filter((copy) => copy.locked).map((copy) => copy.id);
  const engagements = await loadEngagements(trx, ids, lockedIds);

  const free = copies.filter(
    (copy) => !engagements.listed.has(copy.id) && !engagements.traded.has(copy.id),
  );

  if (free.length < CRAFT_THRESHOLD) {
    const count = (set: Set<string>) => ids.filter((id) => set.has(id)).length;
    const missing = CRAFT_THRESHOLD - free.length;
    throw new HttpError(
      409,
      'CARD_ENGAGED',
      `Il faut ${CRAFT_THRESHOLD} exemplaires libres : il en manque ${missing} ` +
        `(${count(engagements.listed)} en vente, ${count(engagements.traded)} en troc).`,
    );
  }
  return free;
}

/** Verrouille les tableaux touchés, puis règle les semaines déjà closes. */
async function lockTouchedTableaux(
  trx: Exec,
  userId: string,
  consumedIds: string[],
): Promise<TouchedTableau[]> {
  const touched = await trx
    .selectFrom('tableaux')
    .select([
      'id',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
      'score',
      'created_at',
    ])
    .where('user_id', '=', userId)
    .where((eb) =>
      eb.or([
        eb('region_card_id', 'in', consumedIds),
        eb('departement_card_id', 'in', consumedIds),
        eb('commune_card_id', 'in', consumedIds),
        eb('rue_card_id', 'in', consumedIds),
      ]),
    )
    .orderBy('id')
    .forUpdate()
    .execute();

  // Une semaine close est réglée avant toute réécriture : le versement est figé.
  const currentLabel = currentWeekLabel();
  const closedLabels = [...new Set(touched.map((tableau) => weekLabelAt(tableau.created_at)))]
    .filter((label) => label < currentLabel)
    .sort();
  for (const label of closedLabels) {
    await settleWeek(trx, label);
  }
  return touched;
}

/** Les cartes des quatre emplacements, lues **avant** substitution. */
async function loadTouchedCards(
  trx: Exec,
  userId: string,
  touched: readonly TouchedSlots[],
): Promise<Map<string, CardRow>> {
  const touchedCardIds = [
    ...new Set(
      touched
        .flatMap((tableau) => [
          tableau.region_card_id,
          tableau.departement_card_id,
          tableau.commune_card_id,
          tableau.rue_card_id,
        ])
        .filter((id): id is string => id !== null),
    ),
  ];
  const cardRows: CardRow[] =
    touchedCardIds.length === 0
      ? []
      : (
          await trx
            .selectFrom('user_cards')
            .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
            .where('id', 'in', touchedCardIds)
            .where('user_id', '=', userId)
            .execute()
        ).map(requireGameCardFields);
  return new Map(cardRows.map((row) => [row.id, row]));
}

/**
 * La carte produite reprend l'emplacement de chaque copie consommée, avant que
 * celle-ci ne soit supprimée : le tableau reste complet.
 */
async function repointSlots(
  trx: Exec,
  userId: string,
  producedId: string,
  consumedIds: string[],
): Promise<void> {
  await trx
    .updateTable('tableaux')
    .set({ region_card_id: producedId })
    .where('user_id', '=', userId)
    .where('region_card_id', 'in', consumedIds)
    .execute();
  await trx
    .updateTable('tableaux')
    .set({ departement_card_id: producedId })
    .where('user_id', '=', userId)
    .where('departement_card_id', 'in', consumedIds)
    .execute();
  await trx
    .updateTable('tableaux')
    .set({ commune_card_id: producedId })
    .where('user_id', '=', userId)
    .where('commune_card_id', 'in', consumedIds)
    .execute();
  await trx
    .updateTable('tableaux')
    .set({ rue_card_id: producedId })
    .where('user_id', '=', userId)
    .where('rue_card_id', 'in', consumedIds)
    .execute();
}

/** Le tableau avant ou après substitution : `replacement` remplace les copies consommées. */
function selectedOf(
  tableau: TouchedSlots,
  replacement: CardRow | null,
  cardsById: Map<string, CardRow>,
  consumedSet: Set<string>,
): SelectedCards {
  const pick = (id: string | null): CardRow | null => {
    if (id === null) return null;
    if (replacement !== null && consumedSet.has(id)) return replacement;
    return cardsById.get(id) ?? null;
  };
  return {
    region: pick(tableau.region_card_id),
    departement: pick(tableau.departement_card_id),
    commune: pick(tableau.commune_card_id),
    rue: pick(tableau.rue_card_id),
  };
}

/**
 * Réévalue chaque tableau touché après substitution : score figé réécrit,
 * composition réenregistrée, couronne de l'ancienne composition transmise.
 */
async function recomputeTouchedTableaux(
  trx: Exec,
  userId: string,
  touched: TouchedTableau[],
  context: {
    produced: CardRow;
    cardsById: Map<string, CardRow>;
    consumedSet: Set<string>;
  },
): Promise<{ tableaux: CraftedTableauUpdate[]; crowns: Map<string, string> }> {
  const tableaux: CraftedTableauUpdate[] = [];
  const crowns = new Map<string, string>();

  for (const tableau of touched) {
    const before = selectedOf(tableau, null, context.cardsById, context.consumedSet);
    const after = selectedOf(tableau, context.produced, context.cardsById, context.consumedSet);

    // La géographie ne change pas (même catégorie, même `ref_code`) ; le score, si.
    const geography = await resolveGeography(trx, after);
    const evaluation = evaluateTableau(
      {
        region: after.region?.score ?? 0,
        departement: after.departement?.score ?? 0,
        commune: after.commune?.score ?? 0,
        rue: after.rue?.score ?? 0,
      },
      geography,
    );

    await trx
      .updateTable('tableaux')
      .set({ score: evaluation.total })
      .where('id', '=', tableau.id)
      .where('user_id', '=', userId)
      .execute();

    tableaux.push({ id: tableau.id, previousScore: tableau.score, score: evaluation.total });

    await registerComposition(trx, userId, after);

    const oldSignature = signatureOfSelected(before);
    const newSignature = signatureOfSelected(after);
    if (oldSignature !== newSignature) crowns.set(oldSignature, newSignature);
  }

  return { tableaux, crowns };
}

/** La couronne de la composition ancienne est transmise à la composition élevée. */
async function transferCrowns(
  trx: Exec,
  userId: string,
  crowns: Map<string, string>,
): Promise<void> {
  for (const [oldSignature, newSignature] of crowns) {
    const row = await trx
      .selectFrom('tableau_compositions')
      .select('last_crowned_period')
      .where('user_id', '=', userId)
      .where('signature', '=', oldSignature)
      .executeTakeFirst();
    const crown = row?.last_crowned_period ?? null;
    if (crown === null) continue;

    await trx
      .updateTable('tableau_compositions')
      .set({ last_crowned_period: crown })
      .where('user_id', '=', userId)
      .where('signature', '=', newSignature)
      .where((eb) =>
        eb.or([eb('last_crowned_period', 'is', null), eb('last_crowned_period', '<', crown)]),
      )
      .execute();
  }
}

/**
 * Fusionne **trois** copies libres du groupe `(catégorie, ref_code, rareté)` en une
 * carte du palier suivant. Déterministe : aucune entrée aléatoire, aucun RNG.
 *
 * L'idempotence est portée par l'état : après une fusion, le groupe n'a plus le
 * seuil de copies libres, donc un rejeu répond `CRAFT_NOT_ENOUGH` sans rien
 * produire.
 */
export async function craftCards(userId: string, input: CraftInput): Promise<CraftResult> {
  if (!isCraftableCategory(input.category)) {
    throw new HttpError(
      409,
      'MONUMENT_NOT_CRAFTABLE',
      'Un monument ne peut pas être fusionné à L’Atelier : seules les cartes Région, ' +
        'Département, Commune ou Rue sont éligibles.',
    );
  }

  const target = nextCraftRarity(input.rarity);
  if (target === null) {
    const message =
      input.rarity === 'MYTHIQUE'
        ? 'Fusion impossible : Mythique n’est jamais produit par une fusion ; Légendaire est le dernier palier qui peut être produit.'
        : 'Fusion impossible : Légendaire est le dernier palier produit et Mythique n’est jamais produit par une fusion.';
    throw new HttpError(409, 'CRAFT_CEILING', message);
  }

  const crafted = await db.transaction().execute(async (trx) => {
    const copies = await lockCraftCopies(trx, userId, input);
    const free = await requireFreeCopies(trx, copies);

    // Les trois plus anciennes copies libres : exactement celles dont
    // `listCraftGroups` annonce le score. Une copie posée dans un tableau est
    // libre : son emplacement sera élevé, pas vidé.
    const consumed = free.slice(0, CRAFT_THRESHOLD);
    const consumedIds = consumed.map((copy) => copy.id);
    const consumedSet = new Set(consumedIds);

    const touched = await lockTouchedTableaux(trx, userId, consumedIds);
    const cardsById = await loadTouchedCards(trx, userId, touched);

    const created = requireGameCardFields(
      await trx
        .insertInto('user_cards')
        .values({
          user_id: userId,
          category: input.category,
          ref_code: input.refCode,
          rarity: target,
          score: craftedScore(
            target,
            consumed.map((copy) => copy.score),
          ),
          source: 'CRAFT',
          kind: 'CRAFT',
        })
        .returningAll()
        .executeTakeFirstOrThrow(),
    );

    await recordQuestEvent(trx, userId, 'CRAFT_CARDS');
    await recordCardRarityQuest(trx, userId, created.rarity);

    // La carte fusionnée est une acquisition : le Cadastre se réévalue ici.
    await evaluateCadastre(trx, userId);

    const produced: CardRow = {
      id: created.id,
      category: created.category,
      ref_code: created.ref_code,
      score: created.score,
      rarity: created.rarity,
      locked: created.locked,
    };

    await repointSlots(trx, userId, produced.id, consumedIds);

    const { tableaux, crowns } = await recomputeTouchedTableaux(trx, userId, touched, {
      produced,
      cardsById,
      consumedSet,
    });
    await transferCrowns(trx, userId, crowns);

    // Les copies consommées ne disparaissent qu'après les écritures.
    await trx.deleteFrom('user_cards').where('id', 'in', consumedIds).execute();

    return { created, remaining: free.length - CRAFT_THRESHOLD, tableaux };
  });

  // Les copies consommées ont disparu : leurs pages partagées en cache ne
  // doivent plus répondre, et la carte produite n'était peut-être pas encore là.
  invalidatePlayerSeoCache();

  const row = crafted.created;
  const key = cardNomKey(row.category, row.ref_code);
  const [noms, assets] = await Promise.all([
    resolveCardNoms(db, [row]),
    resolveCardAssets(db, [row]),
  ]);
  const asset = assets.get(key);

  return {
    craftedCard: {
      id: row.id,
      category: row.category,
      refCode: row.ref_code,
      nom: noms.get(key) ?? '',
      blasonUrl: asset?.blasonUrl ?? null,
      blasonCredit: asset?.blasonCredit ?? null,
      rarity: row.rarity,
      score: row.score,
      acquiredAt: row.acquired_at.toISOString(),
      source: row.source,
      locked: row.locked,
    },
    consumed: CRAFT_THRESHOLD,
    remaining: crafted.remaining,
    bonus: row.score - EDITION_SCORE[row.rarity],
    tableaux: crafted.tableaux,
  };
}
