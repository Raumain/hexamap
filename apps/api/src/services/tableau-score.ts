import { evaluateTableau, type TableauGeography } from '@hexamap/shared';
import { sql } from 'kysely';
import { requireGameCardFields } from '../lib/card-fields';
import type { CardRow, ExistingTableauSlots, SelectedCards } from '../lib/tableau-validation';
import type { Executor } from './draw';
import {
  buildTableauGeography,
  type GeographyReferences,
  loadGeographyReferences,
} from './tableau-geography';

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

/** Carte d'un emplacement, `null` quand l'emplacement est vide ou la carte absente. */
function cardById(cardsById: Map<string, CardRow>, id: string | null): CardRow | null {
  return id === null ? null : (cardsById.get(id) ?? null);
}

/** Les quatre cartes d'un tableau, résolues par identifiant. */
function cardsOfTableau(
  tableau: ExistingTableauSlots,
  cardsById: Map<string, CardRow>,
): SelectedCards {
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

/** Construit la géographie d'une sélection depuis des référentiels déjà chargés. */
function geographyFromRefs(cards: SelectedCards, refs: GeographyReferences): TableauGeography {
  return buildTableauGeography(cards, {
    region: referenceOf(refs.regionByCode, cards.region),
    departement: referenceOf(refs.departementByCode, cards.departement),
    commune: referenceOf(refs.communeByInsee, cards.commune),
    odonymes: cards.commune ? (refs.odonymeByCommune.get(cards.commune.ref_code) ?? []) : [],
  });
}

/** Score d'un tableau : construit les cartes, la géographie, puis évalue. */
function scoreTableau(
  tableau: TableauRow,
  cardsById: Map<string, CardRow>,
  refs: GeographyReferences,
): TableauScore {
  const cards = cardsOfTableau(tableau, cardsById);
  const geography = geographyFromRefs(cards, refs);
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

/** Colonnes d'emplacement d'un tableau, chacune libérée si sa carte est cédée. */
function detachedSlots(
  row: ExistingTableauSlots,
  detached: ReadonlySet<string>,
): ExistingTableauSlots {
  const keep = (id: string | null): string | null => (id !== null && detached.has(id) ? null : id);
  return {
    region_card_id: keep(row.region_card_id),
    departement_card_id: keep(row.departement_card_id),
    commune_card_id: keep(row.commune_card_id),
    rue_card_id: keep(row.rue_card_id),
  };
}

/** Ligne de mise à jour groupée d'un tableau affecté. */
type TableauUpdate = ExistingTableauSlots & {
  id: string;
  score: number;
};

/** Recalcule score et emplacements d'un tableau depuis les cartes restantes. */
function recomputeTableauUpdate(
  id: string,
  slots: ExistingTableauSlots,
  cardsById: Map<string, CardRow>,
  refs: GeographyReferences,
): TableauUpdate {
  const cards = cardsOfTableau(slots, cardsById);
  const evaluation = evaluateTableau(
    {
      region: cards.region?.score ?? 0,
      departement: cards.departement?.score ?? 0,
      commune: cards.commune?.score ?? 0,
      rue: cards.rue?.score ?? 0,
    },
    geographyFromRefs(cards, refs),
  );
  return { id, ...slots, score: evaluation.total };
}

/** Applique en une seule requête SQL la mise à jour de tous les tableaux affectés. */
async function applyTableauUpdates(exec: Executor, updates: TableauUpdate[]): Promise<void> {
  const ids = updates.map((row) => row.id);
  const regionIds = updates.map((row) => row.region_card_id);
  const departementIds = updates.map((row) => row.departement_card_id);
  const communeIds = updates.map((row) => row.commune_card_id);
  const rueIds = updates.map((row) => row.rue_card_id);
  const scores = updates.map((row) => row.score);

  await sql`
    update tableaux as t
    set region_card_id = v.region_card_id,
        departement_card_id = v.departement_card_id,
        commune_card_id = v.commune_card_id,
        rue_card_id = v.rue_card_id,
        score = v.score
    from unnest(
      ${ids}::uuid[],
      ${regionIds}::uuid[],
      ${departementIds}::uuid[],
      ${communeIds}::uuid[],
      ${rueIds}::uuid[],
      ${scores}::integer[]
    ) as v(id, region_card_id, departement_card_id, commune_card_id, rue_card_id, score)
    where t.id = v.id
  `.execute(exec);
}

/**
 * Détache les cartes cédées de tous les tableaux qui les référencent, puis
 * recalcule le score figé de chaque tableau affecté, dans la transaction de
 * l'appelant. Les lignes `tableaux` sont verrouillées par identifiant croissant
 * pour éviter tout interblocage. Les référentiels géographiques sont chargés
 * une seule fois pour l'ensemble des cartes restantes, chaque tableau est
 * réévalué en mémoire, puis tous les emplacements et scores sont mis à jour
 * en une requête SQL groupée. Rend les identifiants des tableaux touchés.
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
  const refs = await loadGeographyReferences(exec, cardRows);

  const updates = slotRows.map(({ id, slots }) =>
    recomputeTableauUpdate(id, slots, cardsById, refs),
  );
  await applyTableauUpdates(exec, updates);

  return affected.map((row) => row.id);
}
