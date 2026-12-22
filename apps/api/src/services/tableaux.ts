import type { Rarity } from '@hexamap/db';
import {
  type CommuneOdonymeRef,
  compositionEligible,
  currentWeekLabel,
  type DisplayCategory,
  evaluateTableau,
  isTableauCategory,
  rueExistsInCommune,
  type SignatureCard,
  slotMatchesCategory,
  type TableauGeography,
  type TableauSlot,
  tableauSignature,
} from '@hexamap/shared';
import { tableauSecrets } from '@hexamap/shared/secrets';
import { db } from '../db';
import { requireGameCardFields } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { loadCardBadges } from './card-detail';
import { type PalmaresConfig, readPalmaresConfig } from './config';
import { type Executor, resolveCardNoms } from './draw';
import { recordQuestEvent } from './quests';
import { awardReferralMilestone } from './referral';
import { unlockSecrets } from './secrets';

export type CardRow = {
  id: string;
  category: DisplayCategory;
  ref_code: string;
  score: number;
  rarity: Rarity;
  locked: boolean;
};

export type SelectedCards = {
  region: CardRow | null;
  departement: CardRow | null;
  commune: CardRow | null;
  rue: CardRow | null;
};

/** Lignes de référence déjà résolues, nécessaires à la construction d'une
 *  géographie. `null` quand la ligne manque en base. */
export interface GeographyReferenceRows {
  region: { code: string } | null;
  departement: { code: string; code_region: string | null } | null;
  commune: { code_insee: string; code_departement: string | null } | null;
  odonymes: ReadonlyArray<CommuneOdonymeRef>;
}

/** Construit la géographie d'une sélection (partielle ou complète) à partir des
 *  lignes de référence déjà résolues. Pur : aucune requête, ne lève jamais.
 *  Repli sur `ref_code` quand la ligne de référence manque ; lien invalide. */
export function buildTableauGeography(
  cards: SelectedCards,
  refs: GeographyReferenceRows,
): TableauGeography {
  const regionCode = cards.region ? (refs.region?.code ?? cards.region.ref_code) : null;

  const departementCode = cards.departement
    ? (refs.departement?.code ?? cards.departement.ref_code)
    : null;
  const departementRegionCode = cards.departement ? (refs.departement?.code_region ?? null) : null;

  const communeInsee = cards.commune ? (refs.commune?.code_insee ?? cards.commune.ref_code) : null;
  const communeDepartementCode = cards.commune ? (refs.commune?.code_departement ?? null) : null;

  const rueOdonymeId = cards.rue ? cards.rue.ref_code : null;
  const rueInCommune = rueExistsInCommune(refs.odonymes, communeInsee, rueOdonymeId);

  return {
    regionCode,
    departementCode,
    departementRegionCode,
    communeInsee,
    communeDepartementCode,
    rueOdonymeId,
    rueInCommune,
  };
}

/** Résout la géographie d'une sélection (partielle ou complète) sans jamais
 *  lever si une donnée de référence est absente : champ null, lien invalide. */
export async function resolveGeography(
  exec: Executor,
  cards: SelectedCards,
): Promise<TableauGeography> {
  const region = cards.region
    ? await exec
        .selectFrom('ref_regions')
        .select('code')
        .where('code', '=', cards.region.ref_code)
        .executeTakeFirst()
    : null;

  const departement = cards.departement
    ? await exec
        .selectFrom('ref_departements')
        .select(['code', 'code_region'])
        .where('code', '=', cards.departement.ref_code)
        .executeTakeFirst()
    : null;

  const commune = cards.commune
    ? await exec
        .selectFrom('ref_communes')
        .select(['code_insee', 'code_departement'])
        .where('code_insee', '=', cards.commune.ref_code)
        .executeTakeFirst()
    : null;

  const communeInsee = commune?.code_insee ?? cards.commune?.ref_code ?? null;
  const odonymes: CommuneOdonymeRef[] =
    cards.rue && communeInsee !== null
      ? (
          await exec
            .selectFrom('commune_odonymes')
            .select(['code_insee', 'odonyme_id'])
            .where('code_insee', '=', communeInsee)
            .where('odonyme_id', '=', cards.rue.ref_code)
            .execute()
        ).map((row) => ({ codeInsee: row.code_insee, odonymeId: row.odonyme_id }))
      : [];

  return buildTableauGeography(cards, {
    region: region ?? null,
    departement: departement ?? null,
    commune: commune ?? null,
    odonymes,
  });
}

/** Évaluation d'un tableau, réduite à ce que les médailles consomment. */
export interface TableauScore {
  multiplier: number;
  total: number;
}

/** Identifiants des quatre emplacements d'un tableau et son score figé. */
type TableauRow = {
  id: string;
  score: number;
  region_card_id: string | null;
  departement_card_id: string | null;
  commune_card_id: string | null;
  rue_card_id: string | null;
};

/** Référentiels résolus une fois pour un lot de cartes, indexés par code. */
interface GeographyReferences {
  regionByCode: Map<string, { code: string }>;
  departementByCode: Map<string, { code: string; code_region: string | null }>;
  communeByInsee: Map<string, { code_insee: string; code_departement: string | null }>;
  odonymeByCommune: Map<string, CommuneOdonymeRef[]>;
}

/** Carte d'un emplacement, `null` quand l'emplacement est vide ou la carte absente. */
function cardById(cardsById: Map<string, CardRow>, id: string | null): CardRow | null {
  return id === null ? null : (cardsById.get(id) ?? null);
}

/** Les quatre cartes d'un tableau, résolues par identifiant. */
function cardsOfTableau(tableau: TableauRow, cardsById: Map<string, CardRow>): SelectedCards {
  return {
    region: cardById(cardsById, tableau.region_card_id),
    departement: cardById(cardsById, tableau.departement_card_id),
    commune: cardById(cardsById, tableau.commune_card_id),
    rue: cardById(cardsById, tableau.rue_card_id),
  };
}

/** Ligne de référence d'une carte, `null` quand la carte ou la ligne manque. */
function referenceOf<T>(map: Map<string, T>, card: CardRow | null): T | null {
  return card === null ? null : (map.get(card.ref_code) ?? null);
}

/** Codes de référence des cartes d'une catégorie donnée. */
function codesOfCategory(cardRows: CardRow[], category: DisplayCategory): string[] {
  return cardRows.filter((row) => row.category === category).map((row) => row.ref_code);
}

/** Cartes du joueur parmi les identifiants demandés. */
async function loadPlayerCards(
  exec: Executor,
  cardIds: string[],
  userId: string,
): Promise<CardRow[]> {
  if (cardIds.length === 0) {
    return [];
  }
  const rows = await exec
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
    .where('id', 'in', cardIds)
    .where('user_id', '=', userId)
    .execute();
  return rows.map(requireGameCardFields);
}

async function loadRegionRefs(exec: Executor, codes: string[]): Promise<{ code: string }[]> {
  return codes.length === 0
    ? Promise.resolve([] as { code: string }[])
    : exec.selectFrom('ref_regions').select('code').where('code', 'in', codes).execute();
}

async function loadDepartementRefs(
  exec: Executor,
  codes: string[],
): Promise<{ code: string; code_region: string | null }[]> {
  return codes.length === 0
    ? Promise.resolve([] as { code: string; code_region: string | null }[])
    : exec
        .selectFrom('ref_departements')
        .select(['code', 'code_region'])
        .where('code', 'in', codes)
        .execute();
}

async function loadCommuneRefs(
  exec: Executor,
  codes: string[],
): Promise<{ code_insee: string; code_departement: string | null }[]> {
  return codes.length === 0
    ? Promise.resolve([] as { code_insee: string; code_departement: string | null }[])
    : exec
        .selectFrom('ref_communes')
        .select(['code_insee', 'code_departement'])
        .where('code_insee', 'in', codes)
        .execute();
}

async function loadCommuneOdonymes(
  exec: Executor,
  communeCodes: string[],
  rueCodes: string[],
): Promise<{ code_insee: string; odonyme_id: string }[]> {
  return communeCodes.length === 0 || rueCodes.length === 0
    ? Promise.resolve([] as { code_insee: string; odonyme_id: string }[])
    : exec
        .selectFrom('commune_odonymes')
        .select(['code_insee', 'odonyme_id'])
        .where('code_insee', 'in', communeCodes)
        .where('odonyme_id', 'in', rueCodes)
        .execute();
}

/** Indexe les odonymes par commune d'appartenance. */
function indexOdonymesByCommune(
  rows: Array<{ code_insee: string; odonyme_id: string }>,
): Map<string, CommuneOdonymeRef[]> {
  const odonymeByCommune = new Map<string, CommuneOdonymeRef[]>();
  for (const row of rows) {
    const list = odonymeByCommune.get(row.code_insee) ?? [];
    list.push({ codeInsee: row.code_insee, odonymeId: row.odonyme_id });
    odonymeByCommune.set(row.code_insee, list);
  }
  return odonymeByCommune;
}

/** Charge les quatre référentiels en un seul `Promise.all`, puis les indexe. */
async function loadGeographyReferences(
  exec: Executor,
  cardRows: CardRow[],
): Promise<GeographyReferences> {
  const regionCodes = codesOfCategory(cardRows, 'REGION');
  const departementCodes = codesOfCategory(cardRows, 'DEPARTEMENT');
  const communeCodes = codesOfCategory(cardRows, 'COMMUNE');
  const rueCodes = codesOfCategory(cardRows, 'RUE');

  const [regionRefs, departementRefs, communeRefs, odonymeRefs] = await Promise.all([
    loadRegionRefs(exec, regionCodes),
    loadDepartementRefs(exec, departementCodes),
    loadCommuneRefs(exec, communeCodes),
    loadCommuneOdonymes(exec, communeCodes, rueCodes),
  ]);

  return {
    regionByCode: new Map<string, { code: string }>(regionRefs.map((row) => [row.code, row])),
    departementByCode: new Map<string, { code: string; code_region: string | null }>(
      departementRefs.map((row) => [row.code, row]),
    ),
    communeByInsee: new Map<string, { code_insee: string; code_departement: string | null }>(
      communeRefs.map((row) => [row.code_insee, row]),
    ),
    odonymeByCommune: indexOdonymesByCommune(odonymeRefs),
  };
}

/** Score d'un tableau : construit les cartes, la géographie, puis évalue. */
function scoreTableau(
  tableau: TableauRow,
  cardsById: Map<string, CardRow>,
  refs: GeographyReferences,
): TableauScore {
  const cards = cardsOfTableau(tableau, cardsById);

  const geography = buildTableauGeography(cards, {
    region: referenceOf(refs.regionByCode, cards.region),
    departement: referenceOf(refs.departementByCode, cards.departement),
    commune: referenceOf(refs.communeByInsee, cards.commune),
    odonymes: cards.commune ? (refs.odonymeByCommune.get(cards.commune.ref_code) ?? []) : [],
  });

  const evaluation = evaluateTableau({ region: 0, departement: 0, commune: 0, rue: 0 }, geography);

  return { multiplier: evaluation.alignment.multiplier, total: tableau.score };
}

/**
 * Lit les scores des tableaux d'un joueur. Le total vient de `tableaux.score`,
 * figé à l'écriture ; seul le multiplicateur
 * d'alignement est recalculé depuis les références des quatre cartes.
 */
export async function loadTableauScores(exec: Executor, userId: string): Promise<TableauScore[]> {
  const tableaux = await exec
    .selectFrom('tableaux')
    .select([
      'id',
      'score',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
    ])
    .where('user_id', '=', userId)
    .execute();

  if (tableaux.length === 0) {
    return [];
  }

  const cardIds = tableaux
    .flatMap((tableau) => [
      tableau.region_card_id,
      tableau.departement_card_id,
      tableau.commune_card_id,
      tableau.rue_card_id,
    ])
    .filter((id): id is string => id !== null);

  const cardRows = await loadPlayerCards(exec, cardIds, userId);
  const cardsById = new Map(cardRows.map((row) => [row.id, row]));
  const refs = await loadGeographyReferences(exec, cardRows);

  return tableaux.map((tableau) => scoreTableau(tableau, cardsById, refs));
}

/** Identifiants, parmi `cardIds`, référencés par au moins un tableau (tous joueurs). */
export async function loadUsedInTableaux(
  exec: Executor,
  cardIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(cardIds)];
  if (ids.length === 0) {
    return new Set();
  }
  const rows = await exec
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
    .execute();

  const wanted = new Set(ids);
  const used = new Set<string>();
  for (const row of rows) {
    const slots = [
      row.region_card_id,
      row.departement_card_id,
      row.commune_card_id,
      row.rue_card_id,
    ];
    for (const id of slots) {
      if (id !== null && wanted.has(id)) {
        used.add(id);
      }
    }
  }
  return used;
}

type TableauSlots = {
  region_card_id: string | null;
  departement_card_id: string | null;
  commune_card_id: string | null;
  rue_card_id: string | null;
};

/** Colonnes d'emplacement d'un tableau, chacune libérée si sa carte est cédée. */
function detachedSlots(row: TableauSlots, detached: ReadonlySet<string>): TableauSlots {
  const keep = (id: string | null): string | null => (id !== null && detached.has(id) ? null : id);
  return {
    region_card_id: keep(row.region_card_id),
    departement_card_id: keep(row.departement_card_id),
    commune_card_id: keep(row.commune_card_id),
    rue_card_id: keep(row.rue_card_id),
  };
}

/**
 * Détache les cartes cédées de tous les tableaux qui les référencent, puis
 * recalcule le score figé de chaque tableau affecté, dans la transaction de
 * l'appelant. Les lignes `tableaux` sont verrouillées par identifiant croissant
 * pour éviter tout interblocage. Rend les identifiants des tableaux touchés.
 */
export async function detachCardsFromTableaux(
  exec: Executor,
  cardIds: readonly string[],
): Promise<string[]> {
  const detached = new Set(cardIds);
  if (detached.size === 0) {
    return [];
  }
  const ids = [...detached];

  const affected = await exec
    .selectFrom('tableaux')
    .select(['id', 'region_card_id', 'departement_card_id', 'commune_card_id', 'rue_card_id'])
    .where((eb) =>
      eb.or([
        eb('region_card_id', 'in', ids),
        eb('departement_card_id', 'in', ids),
        eb('commune_card_id', 'in', ids),
        eb('rue_card_id', 'in', ids),
      ]),
    )
    .orderBy('id')
    .forUpdate()
    .execute();

  if (affected.length === 0) {
    return [];
  }

  const slotRows = affected.map((row) => ({ id: row.id, slots: detachedSlots(row, detached) }));
  const remainingIds = [
    ...new Set(
      slotRows
        .flatMap(({ slots }) => [
          slots.region_card_id,
          slots.departement_card_id,
          slots.commune_card_id,
          slots.rue_card_id,
        ])
        .filter((id): id is string => id !== null),
    ),
  ];

  const remainingRows =
    remainingIds.length === 0
      ? []
      : await exec
          .selectFrom('user_cards')
          .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
          .where('id', 'in', remainingIds)
          .execute();
  const cardRows: CardRow[] = remainingRows.map(requireGameCardFields);
  const cardsById = new Map(cardRows.map((row) => [row.id, row]));

  for (const { id, slots } of slotRows) {
    const cards: SelectedCards = {
      region: cardById(cardsById, slots.region_card_id),
      departement: cardById(cardsById, slots.departement_card_id),
      commune: cardById(cardsById, slots.commune_card_id),
      rue: cardById(cardsById, slots.rue_card_id),
    };
    const geography = await resolveGeography(exec, cards);
    const evaluation = evaluateTableau(
      {
        region: cards.region?.score ?? 0,
        departement: cards.departement?.score ?? 0,
        commune: cards.commune?.score ?? 0,
        rue: cards.rue?.score ?? 0,
      },
      geography,
    );
    await exec
      .updateTable('tableaux')
      .set({ ...slots, score: evaluation.total })
      .where('id', '=', id)
      .execute();
  }

  return affected.map((row) => row.id);
}

/** Éligibilité d'une composition pour la semaine courante. */
export interface TableauEligibility {
  eligible: boolean;
  retryFromPeriod: string | null;
}

/** Les quatre cartes dans l'ordre canonique des emplacements. */
function slotsOf(cards: SelectedCards): Array<CardRow | null> {
  return [cards.region, cards.departement, cards.commune, cards.rue];
}

/** Projette une carte de slot vers la forme signable ; un monument est exclu. */
function signatureCardOf(card: CardRow | null): SignatureCard | null {
  if (card === null || !isTableauCategory(card.category)) return null;
  return { category: card.category, ref_code: card.ref_code, rarity: card.rarity };
}

function signatureOfSlots(slots: Array<CardRow | null>): string {
  return tableauSignature(slots.map(signatureCardOf));
}

/**
 * Forme canonique d'une composition, par la fonction partagée. Aucun site
 * n'assemble la chaîne à la main : `tableauSignature` est seule autorité.
 */
export function signatureOfSelected(cards: SelectedCards): string {
  return signatureOfSlots(slotsOf(cards));
}

/**
 * Enregistre la composition du joueur courant, puis rend son éligibilité pour la
 * semaine courante. L'upsert ne touche ni `first_submitted_at` ni
 * `last_crowned_period` : une couronne posée par le règlement n'est jamais
 * effacée par une soumission.
 */
export async function registerComposition(
  exec: Executor,
  userId: string,
  cards: SelectedCards,
  now: Date = new Date(),
): Promise<TableauEligibility> {
  const slots = slotsOf(cards);
  const signature = signatureOfSlots(slots);
  const composition = {
    slots: slots.map((card) =>
      card === null || !isTableauCategory(card.category)
        ? null
        : { category: card.category, refCode: card.ref_code, rarity: card.rarity },
    ),
  };

  await exec
    .insertInto('tableau_compositions')
    .values({ user_id: userId, signature, composition })
    .onConflict((oc) =>
      oc.column('user_id').column('signature').doUpdateSet({ last_submitted_at: now }),
    )
    .execute();

  const config = await readPalmaresConfig(exec);
  const crowns = await loadCompositionCrowns(exec, userId);

  return eligibilityOf(crowns.get(signature) ?? null, currentWeekLabel(now), config);
}

/**
 * Les couronnes d'un joueur, indexées par signature. Toute lecture filtre
 * `user_id` : la couronne est strictement personnelle.
 */
export async function loadCompositionCrowns(
  exec: Executor,
  userId: string,
): Promise<Map<string, string>> {
  const rows = await exec
    .selectFrom('tableau_compositions')
    .select(['signature', 'last_crowned_period'])
    .where('user_id', '=', userId)
    .where('last_crowned_period', 'is not', null)
    .execute();

  const crowns = new Map<string, string>();
  for (const row of rows) {
    if (row.last_crowned_period !== null) {
      crowns.set(row.signature, row.last_crowned_period);
    }
  }
  return crowns;
}

/** Applique la règle du verrou à une couronne et une semaine cible. */
export function eligibilityOf(
  lastCrownedPeriod: string | null,
  targetWeekLabel: string,
  config: Pick<PalmaresConfig, 'compositionLockWeeks'>,
): TableauEligibility {
  return compositionEligible(lastCrownedPeriod, targetWeekLabel, config.compositionLockWeeks);
}

/** Écriture d'un tableau : les quatre cartes et un nom facultatif. */
interface WriteTableauInput {
  name?: string;
  regionCardId: string;
  departementCardId: string;
  communeCardId: string;
  rueCardId: string;
}

/** Modification d'un tableau : tout champ absent vaut « inchangé ». */
interface PatchTableauInput {
  name?: string;
  regionCardId?: string;
  departementCardId?: string;
  communeCardId?: string;
  rueCardId?: string;
}

type SlotSelection = Record<TableauSlot, string | undefined>;

/** Une carte chargée pour un emplacement : un monument est un refus métier. */
function requireSlotCard(row: {
  id: string;
  category: DisplayCategory;
  ref_code: string;
  rarity: Rarity | null;
  score: number | null;
  locked: boolean;
}): CardRow {
  if (!isTableauCategory(row.category)) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
  }
  return requireGameCardFields(row) as CardRow;
}

/** Cartes possédées parmi `ids`, bornées au joueur, lues avec `exec`. */
async function loadOwnedCardRowsFrom(
  exec: Executor,
  userId: string,
  ids: string[],
): Promise<CardRow[]> {
  if (ids.length === 0) {
    return [];
  }
  const rows = await exec
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
    .where('id', 'in', ids)
    .where('user_id', '=', userId)
    .execute();
  return rows.map(requireSlotCard);
}

/** Cartes possédées parmi `ids`, bornées au joueur. */
export function loadOwnedCardRows(userId: string, ids: string[]): Promise<CardRow[]> {
  return loadOwnedCardRowsFrom(db, userId, ids);
}

/** Résout la géographie d'une sélection avec la connexion courante. */
export function resolveTableauGeography(cards: SelectedCards): Promise<TableauGeography> {
  return resolveGeography(db, cards);
}

function assertDistinctSlots(cardIds: readonly string[]): void {
  if (new Set(cardIds).size !== 4) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'Les quatre cartes doivent être distinctes.');
  }
}

function indexCardRows(rows: CardRow[]): Map<string, CardRow> {
  return new Map(rows.map((row) => [row.id, row]));
}

function selectSlots(byId: Map<string, CardRow>, ids: SlotSelection): SelectedCards {
  const pick = (id: string | undefined): CardRow | null => (id ? (byId.get(id) ?? null) : null);
  return {
    region: pick(ids.REGION),
    departement: pick(ids.DEPARTEMENT),
    commune: pick(ids.COMMUNE),
    rue: pick(ids.RUE),
  };
}

function assertSlotCategories(cards: SelectedCards): void {
  const checks: Array<[TableauSlot, CardRow | null]> = [
    ['REGION', cards.region],
    ['DEPARTEMENT', cards.departement],
    ['COMMUNE', cards.commune],
    ['RUE', cards.rue],
  ];
  for (const [slot, card] of checks) {
    if (card !== null && !slotMatchesCategory(slot, card.category)) {
      throw new HttpError(400, 'INVALID_CARD_SET', 'La carte ne correspond pas à son emplacement.');
    }
  }
}

function scoresOfSelection(cards: SelectedCards) {
  return {
    region: cards.region?.score ?? 0,
    departement: cards.departement?.score ?? 0,
    commune: cards.commune?.score ?? 0,
    rue: cards.rue?.score ?? 0,
  };
}

function ownsAllSlots(ids: string[], byId: Map<string, CardRow>): boolean {
  return ids.every((id) => byId.has(id));
}

/** Écriture du joueur, verrouillée pour la modification. */
function findTableauForUpdate(exec: Executor, userId: string, tableauId: string) {
  return exec
    .selectFrom('tableaux')
    .select([
      'id',
      'name',
      'score',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
    ])
    .where('id', '=', tableauId)
    .where('user_id', '=', userId)
    .forUpdate()
    .executeTakeFirst();
}

/** Cartes possédées et non verrouillées, verrouillées pour modification. */
async function lockWritableCards(
  exec: Executor,
  userId: string,
  cardIds: string[],
): Promise<CardRow[]> {
  const rows = await exec
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'score', 'rarity', 'locked'])
    .where('id', 'in', cardIds)
    .where('user_id', '=', userId)
    .where('locked', '=', false)
    .forUpdate()
    .execute();
  if (rows.length !== 4) {
    throw new HttpError(
      403,
      'CARD_NOT_OWNED',
      'Vous ne possédez pas toutes ces cartes ou elles sont verrouillées.',
    );
  }
  return rows.map(requireSlotCard);
}

/** Les 200 dernières écritures du joueur, score figé inclus. */
function listUserTableaux(userId: string) {
  return db
    .selectFrom('tableaux')
    .select([
      'id',
      'name',
      'created_at',
      'score',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
    ])
    .where('user_id', '=', userId)
    .orderBy('created_at', 'desc')
    .limit(200)
    .execute();
}

export type ListedTableau = Awaited<ReturnType<typeof listUserTableaux>>[number];

/** Badges de semaine des tableaux listés, du plus récent au plus ancien. */
function loadWeekBadges(userId: string, tableauIds: string[]) {
  return db
    .selectFrom('user_badges')
    .select(['source_tableau_id', 'badge_key', 'period_kind', 'period_label'])
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'WEEK')
    .where('source_tableau_id', 'in', tableauIds)
    .orderBy('earned_at', 'desc')
    .execute();
}

/** Contexte de liste d'un joueur : toutes les lectures faites avant l'enrichissement. */
export async function loadTableauListBase(userId: string) {
  const tableaux = await listUserTableaux(userId);

  if (tableaux.length === 0) {
    return { empty: true as const };
  }

  const weekBadges = await loadWeekBadges(
    userId,
    tableaux.map((tableau) => tableau.id),
  );

  // Une seule requête `user_cards` pour toutes les cartes référencées
  // (revérifie la possession : une FK ne garantit pas l'appartenance).
  const cardIds = tableaux
    .flatMap((tableau) => [
      tableau.region_card_id,
      tableau.departement_card_id,
      tableau.commune_card_id,
      tableau.rue_card_id,
    ])
    .filter((id): id is string => id !== null);
  const cardRows = await loadOwnedCardRowsFrom(db, userId, cardIds);
  const noms = await resolveCardNoms(db, cardRows);
  // Les badges des cartes de toute la liste se lisent en un appel, comme les noms.
  const cardBadges = await loadCardBadges(
    db,
    cardRows.map((row) => row.id),
  );
  // Résolution des référentiels en 4 requêtes max, puis index en Map O(1).
  const references = await loadGeographyReferences(db, cardRows);

  return {
    empty: false as const,
    tableaux,
    weekBadges,
    cardRows,
    noms,
    cardBadges,
    references,
  };
}

/** Configuration du Palmarès lue pour la liste des tableaux. */
export function loadTableauPalmaresConfig(): Promise<PalmaresConfig> {
  return readPalmaresConfig(db);
}

/** Couronnes de composition du joueur courant. */
export function loadUserCompositionCrowns(userId: string): Promise<Map<string, string>> {
  return loadCompositionCrowns(db, userId);
}

/** Départements d'une région ; ensemble vide si la région est inconnue. */
async function departementCodesOfRegion(regionCode: string | null): Promise<Set<string>> {
  if (regionCode === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('ref_departements')
    .select('code')
    .where('code_region', '=', regionCode)
    .execute();
  return new Set(rows.map((row) => row.code));
}

/** Communes d'un département ; ensemble vide si le département est inconnu. */
async function communeCodesOfDepartement(departementCode: string | null): Promise<Set<string>> {
  if (departementCode === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('ref_communes')
    .select('code_insee')
    .where('code_departement', '=', departementCode)
    .execute();
  return new Set(rows.map((row) => row.code_insee));
}

/** Communes où une rue est présente ; ensemble vide si l'odonyme est inconnu. */
async function communeCodesOfOdonyme(odonymeId: string | null): Promise<Set<string>> {
  if (odonymeId === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('commune_odonymes')
    .select('code_insee')
    .where('odonyme_id', '=', odonymeId)
    .execute();
  return new Set(rows.map((row) => row.code_insee));
}

/** Odonymes d'une commune ; ensemble vide si la commune est inconnue. */
async function odonymeIdsOfCommune(communeInsee: string | null): Promise<Set<string>> {
  if (communeInsee === null) {
    return new Set<string>();
  }
  const rows = await db
    .selectFrom('commune_odonymes')
    .select('odonyme_id')
    .where('code_insee', '=', communeInsee)
    .execute();
  return new Set(rows.map((row) => String(row.odonyme_id)));
}

function singleCode(value: string | null): Set<string> {
  return value === null ? new Set<string>() : new Set<string>([value]);
}

/** Contrainte imposée au slot REGION par le département déjà posé. */
function regionConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Set<string>[] {
  return filled.has('DEPARTEMENT') ? [singleCode(geography.departementRegionCode)] : [];
}

/** Contraintes imposées au slot DEPARTEMENT par la région et la commune posées. */
async function departementConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  const constraints: Set<string>[] = [];
  if (filled.has('REGION')) {
    constraints.push(await departementCodesOfRegion(geography.regionCode));
  }
  if (filled.has('COMMUNE')) {
    constraints.push(singleCode(geography.communeDepartementCode));
  }
  return constraints;
}

/** Contraintes imposées au slot COMMUNE par le département et la rue posés. */
async function communeConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  const constraints: Set<string>[] = [];
  if (filled.has('DEPARTEMENT')) {
    constraints.push(await communeCodesOfDepartement(geography.departementCode));
  }
  if (filled.has('RUE')) {
    constraints.push(await communeCodesOfOdonyme(geography.rueOdonymeId));
  }
  return constraints;
}

/** Contrainte imposée au slot RUE par la commune posée. */
async function rueConstraints(
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  return filled.has('COMMUNE') ? [await odonymeIdsOfCommune(geography.communeInsee)] : [];
}

/** Contraintes de `ref_code` qu'un emplacement rempli impose au tiroir visé. */
export async function loadCandidateConstraints(
  slot: TableauSlot,
  filled: ReadonlySet<TableauSlot>,
  geography: TableauGeography,
): Promise<Set<string>[]> {
  if (slot === 'REGION') {
    return regionConstraints(filled, geography);
  }
  if (slot === 'DEPARTEMENT') {
    return departementConstraints(filled, geography);
  }
  if (slot === 'COMMUNE') {
    return communeConstraints(filled, geography);
  }
  return rueConstraints(filled, geography);
}

/** Identifiants des cartes du joueur compatibles avec les codes autorisés. */
export async function loadCandidateCardIds(
  userId: string,
  slot: TableauSlot,
  refCodes: readonly string[],
): Promise<string[]> {
  const candidates = await db
    .selectFrom('user_cards')
    .select('id')
    .where('user_id', '=', userId)
    .where('category', '=', slot)
    .where('ref_code', 'in', [...refCodes])
    .execute();
  return candidates.map((row) => row.id);
}

function assertPatchChanges(body: PatchTableauInput): void {
  if (
    body.name !== undefined ||
    body.regionCardId !== undefined ||
    body.departementCardId !== undefined ||
    body.communeCardId !== undefined ||
    body.rueCardId !== undefined
  ) {
    return;
  }
  throw new HttpError(400, 'INVALID_CARD_SET', 'Aucune modification fournie.');
}

function patchKeepsSlots(body: PatchTableauInput, existing: TableauSlots): boolean {
  return (
    (body.regionCardId === undefined || body.regionCardId === existing.region_card_id) &&
    (body.departementCardId === undefined ||
      body.departementCardId === existing.departement_card_id) &&
    (body.communeCardId === undefined || body.communeCardId === existing.commune_card_id) &&
    (body.rueCardId === undefined || body.rueCardId === existing.rue_card_id)
  );
}

function patchedCardIds(
  body: PatchTableauInput,
  existing: TableauSlots,
): [string, string, string, string] {
  const regionCardId = body.regionCardId ?? existing.region_card_id;
  const departementCardId = body.departementCardId ?? existing.departement_card_id;
  const communeCardId = body.communeCardId ?? existing.commune_card_id;
  const rueCardId = body.rueCardId ?? existing.rue_card_id;
  if (
    regionCardId === null ||
    departementCardId === null ||
    communeCardId === null ||
    rueCardId === null
  ) {
    throw new HttpError(400, 'INVALID_CARD_SET', 'Les quatre cartes doivent être fournies.');
  }
  return [regionCardId, departementCardId, communeCardId, rueCardId];
}

/**
 * Crée un tableau : verrouille les cartes, résout la géographie, enregistre
 * l'écriture et la composition, puis attribue le palier de parrainage hors
 * transaction (un échec est journalisé sans bloquer l'enregistrement).
 */
export async function createTableau(userId: string, body: WriteTableauInput) {
  const cardIds = [body.regionCardId, body.departementCardId, body.communeCardId, body.rueCardId];
  const slots: SlotSelection = {
    REGION: body.regionCardId,
    DEPARTEMENT: body.departementCardId,
    COMMUNE: body.communeCardId,
    RUE: body.rueCardId,
  };

  const result = await db.transaction().execute(async (trx) => {
    assertDistinctSlots(cardIds);

    const owned = await lockWritableCards(trx, userId, cardIds);
    const cards = selectSlots(indexCardRows(owned), slots);

    assertSlotCategories(cards);

    const geography = await resolveGeography(trx, cards);
    const evaluation = evaluateTableau(scoresOfSelection(cards), geography);

    const inserted = await trx
      .insertInto('tableaux')
      .values({
        user_id: userId,
        name: body.name?.trim() || 'Mon tableau',
        region_card_id: body.regionCardId,
        departement_card_id: body.departementCardId,
        commune_card_id: body.communeCardId,
        rue_card_id: body.rueCardId,
        score: evaluation.total,
      })
      .returning(['id', 'name', 'created_at'])
      .executeTakeFirstOrThrow();

    const noms = await resolveCardNoms(trx, owned);
    const eligibility = await registerComposition(trx, userId, cards);
    await recordQuestEvent(trx, userId, 'SAVE_ONE_TABLEAU');

    const secretKeys = tableauSecrets({
      rarities: owned.map((row) => row.rarity),
      multiplier: evaluation.alignment.multiplier,
    });
    const unlocked = await unlockSecrets(trx, userId, secretKeys);

    return {
      tableau: {
        id: inserted.id,
        name: inserted.name,
        createdAt: inserted.created_at.toISOString(),
        alignment: evaluation.alignment,
        total: evaluation.total,
        eligibility,
        unlocked,
      },
      cards,
      noms,
    };
  });

  // Palier de parrainage hors transaction : un échec ne bloque jamais
  // l'enregistrement du tableau du filleul, mais il est journalisé.
  await db
    .transaction()
    .execute((trx) => awardReferralMilestone(trx, userId, 'FIRST_TABLEAU'))
    .catch((error) => {
      console.warn('[hexamap] palier de parrainage FIRST_TABLEAU non attribué', { userId }, error);
    });

  return result;
}

/** Modifie un tableau existant, en préservant le score figé quand seul le nom change. */
export async function updateTableau(userId: string, tableauId: string, body: PatchTableauInput) {
  return db.transaction().execute(async (trx) => {
    const existing = await findTableauForUpdate(trx, userId, tableauId);

    if (!existing) {
      throw new HttpError(404, 'TABLEAU_NOT_FOUND', 'Tableau introuvable.');
    }

    assertPatchChanges(body);

    // Emplacements inchangés : renommer ne doit ni exiger des cartes
    // déverrouillées ni recalculer le score figé.
    if (patchKeepsSlots(body, existing)) {
      const [regionCardId, departementCardId, communeCardId, rueCardId] = [
        existing.region_card_id,
        existing.departement_card_id,
        existing.commune_card_id,
        existing.rue_card_id,
      ];
      if (
        regionCardId === null ||
        departementCardId === null ||
        communeCardId === null ||
        rueCardId === null
      ) {
        throw new HttpError(400, 'INVALID_CARD_SET', 'Les quatre cartes doivent être fournies.');
      }
      const cardIds = [regionCardId, departementCardId, communeCardId, rueCardId];
      assertDistinctSlots(cardIds);

      const owned = await loadOwnedCardRowsFrom(trx, userId, cardIds);
      const byId = indexCardRows(owned);
      if (!ownsAllSlots(cardIds, byId)) {
        throw new HttpError(
          403,
          'CARD_NOT_OWNED',
          'Vous ne possédez pas toutes ces cartes ou elles sont verrouillées.',
        );
      }
      const cards = selectSlots(byId, {
        REGION: regionCardId,
        DEPARTEMENT: departementCardId,
        COMMUNE: communeCardId,
        RUE: rueCardId,
      });
      assertSlotCategories(cards);

      const geography = await resolveGeography(trx, cards);
      const evaluation = evaluateTableau(scoresOfSelection(cards), geography);

      const updated = await trx
        .updateTable('tableaux')
        .set({ name: body.name?.trim() || existing.name })
        .where('id', '=', existing.id)
        .returning(['id', 'name', 'created_at'])
        .executeTakeFirstOrThrow();

      const noms = await resolveCardNoms(trx, owned);
      const eligibility = await registerComposition(trx, userId, cards);
      const secretKeys = tableauSecrets({
        rarities: owned.map((row) => row.rarity),
        multiplier: evaluation.alignment.multiplier,
      });
      const unlocked = await unlockSecrets(trx, userId, secretKeys);

      return {
        tableau: {
          id: updated.id,
          name: updated.name,
          createdAt: updated.created_at.toISOString(),
          alignment: evaluation.alignment,
          total: existing.score,
          eligibility,
          unlocked,
        },
        cards,
        noms,
      };
    }

    const [regionCardId, departementCardId, communeCardId, rueCardId] = patchedCardIds(
      body,
      existing,
    );
    const cardIds = [regionCardId, departementCardId, communeCardId, rueCardId];
    assertDistinctSlots(cardIds);

    const owned = await lockWritableCards(trx, userId, cardIds);
    const cards = selectSlots(indexCardRows(owned), {
      REGION: regionCardId,
      DEPARTEMENT: departementCardId,
      COMMUNE: communeCardId,
      RUE: rueCardId,
    });

    assertSlotCategories(cards);

    const geography = await resolveGeography(trx, cards);
    const evaluation = evaluateTableau(scoresOfSelection(cards), geography);

    const updated = await trx
      .updateTable('tableaux')
      .set({
        name: body.name?.trim() || existing.name,
        region_card_id: regionCardId,
        departement_card_id: departementCardId,
        commune_card_id: communeCardId,
        rue_card_id: rueCardId,
        score: evaluation.total,
      })
      .where('id', '=', existing.id)
      .returning(['id', 'name', 'created_at'])
      .executeTakeFirstOrThrow();

    const noms = await resolveCardNoms(trx, owned);
    const eligibility = await registerComposition(trx, userId, cards);

    const secretKeys = tableauSecrets({
      rarities: owned.map((row) => row.rarity),
      multiplier: evaluation.alignment.multiplier,
    });
    const unlocked = await unlockSecrets(trx, userId, secretKeys);

    return {
      tableau: {
        id: updated.id,
        name: updated.name,
        createdAt: updated.created_at.toISOString(),
        alignment: evaluation.alignment,
        total: evaluation.total,
        eligibility,
        unlocked,
      },
      cards,
      noms,
    };
  });
}

/** Supprime un tableau du joueur ; rend `false` s'il n'existe pas ou ne lui appartient pas. */
export async function deleteTableau(userId: string, tableauId: string): Promise<boolean> {
  const removed = await db
    .deleteFrom('tableaux')
    .where('id', '=', tableauId)
    .where('user_id', '=', userId)
    .returning('id')
    .executeTakeFirst();
  return removed !== undefined;
}
