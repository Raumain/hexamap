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
  type TableauGeography,
  tableauSignature,
} from '@hexamap/shared';
import { requireGameCardFields } from '../lib/card-fields';
import { type PalmaresConfig, readPalmaresConfig } from './config';
import type { Executor } from './draw';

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
 * figé à l'écriture (`.docs/01-architecture.md` §2.5) ; seul le multiplicateur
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
