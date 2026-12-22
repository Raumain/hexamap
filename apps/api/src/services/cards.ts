import type { CardCategory, CardKind, CardSource, Rarity } from '@hexamap/db';
import {
  CATEGORY,
  type CollectionCardLike,
  collectionCardMatches,
  type DisplayCategory,
  groupExemplaires,
  RARITY,
} from '@hexamap/shared';
import { db } from '../db';
import { loadCardBadgeList, loadCardBadges, resolveCardDetail } from './card-detail';
import { loadChronique } from './chronique';
import { cardNomKey, resolveCardAssets, resolveCardNoms, resolveCardPostalCodes } from './draw';
import { loadEngagedCardIds } from './engagement';
import { secretTitle } from './secrets';
import { loadUsedInTableaux } from './tableau-score';

interface CardRow {
  id: string;
  category: CardCategory;
  ref_code: string;
  rarity: Rarity | null;
  score: number | null;
  acquired_at: Date;
  source: CardSource;
  kind: CardKind;
  locked: boolean;
}

async function enrichCardRows(
  userId: string,
  rows: readonly CardRow[],
  knownNoms?: ReadonlyMap<string, string>,
) {
  const noms = knownNoms ?? (await resolveCardNoms(db, rows));
  const assets = await resolveCardAssets(db, rows);
  // Une seule requête de plus, et seulement s'il y a des communes dans la page.
  const postalCodes = await resolveCardPostalCodes(db, rows);
  // Les badges de toute la page se lisent en un appel : jamais une requête par carte.
  const badges = await loadCardBadges(
    db,
    rows.map((r) => r.id),
  );
  const cardIds = rows.map((r) => r.id);
  const [usedInTableaux, engagedInOperations] = await Promise.all([
    loadUsedInTableaux(db, cardIds),
    loadEngagedCardIds(db, userId, cardIds),
  ]);

  return rows.map((r) => {
    const asset = assets.get(cardNomKey(r.category, r.ref_code));
    return {
      id: r.id,
      category: r.category,
      refCode: r.ref_code,
      nom: noms.get(cardNomKey(r.category, r.ref_code)) ?? '',
      codePostal:
        r.category === 'COMMUNE'
          ? (postalCodes.get(cardNomKey(r.category, r.ref_code)) ?? null)
          : null,
      blasonUrl: asset?.blasonUrl ?? null,
      blasonCredit: asset?.blasonCredit ?? null,
      rarity: r.rarity,
      score: r.score,
      acquiredAt: r.acquired_at.toISOString(),
      source: r.source,
      kind: r.kind,
      locked: r.locked,
      usedInTableaux: usedInTableaux.has(r.id),
      engaged: usedInTableaux.has(r.id) || engagedInOperations.has(r.id),
      badge: badges.get(r.id) ?? null,
    };
  });
}

export async function listUserCards(
  userId: string,
  filters: { category?: CardCategory; rarity?: Rarity; limit: number; offset: number },
) {
  const limit = filters.limit;
  const offset = filters.offset;

  let builder = db.selectFrom('user_cards').where('user_id', '=', userId);
  if (filters.category) {
    builder = builder.where('category', '=', filters.category);
  }
  if (filters.rarity) {
    builder = builder.where('rarity', '=', filters.rarity);
  }

  const totalRow = await builder.select(db.fn.countAll().as('total')).executeTakeFirstOrThrow();
  const total = Number(totalRow.total);

  const rows = await builder
    .select([
      'id',
      'category',
      'ref_code',
      'rarity',
      'score',
      'acquired_at',
      'source',
      'kind',
      'locked',
    ])
    .orderBy('acquired_at', 'desc')
    // Départage stable : deux cartes acquises au même instant gardent un ordre
    // déterministe d'une page à l'autre, donc `offset` ne saute ni ne duplique.
    .orderBy('id', 'desc')
    .limit(limit)
    .offset(offset)
    .execute();

  const items = await enrichCardRows(userId, rows);

  return { items, total };
}

const COLLECTION_SORT_COLUMNS = [
  'nom',
  'category',
  'rarity',
  'score',
  'codePostal',
  'exemplaireCount',
  'acquiredAt',
] as const;

type CollectionSortColumn = (typeof COLLECTION_SORT_COLUMNS)[number];

interface ParsedCollectionSort {
  column: CollectionSortColumn;
  desc: boolean;
  wire: string;
}

function parseCollectionSort(value: string): ParsedCollectionSort | null {
  const parts = value.split(':');
  if (parts.length !== 2) return null;
  const [column, direction] = parts;
  if (column === undefined || direction === undefined) return null;
  if (!(COLLECTION_SORT_COLUMNS as readonly string[]).includes(column)) return null;
  if (direction !== 'asc' && direction !== 'desc') return null;
  return {
    column: column as CollectionSortColumn,
    desc: direction === 'desc',
    wire: `${column}:${direction}`,
  };
}

interface CollectionRowEntry extends CollectionCardLike {
  row: CardRow;
  id: string;
  acquiredAt: string;
  score: number | null;
  rarity: Rarity | null;
}

type GameCollectionRowEntry = CollectionRowEntry & { rarity: Rarity; score: number };

function isGameCollectionRowEntry(entry: CollectionRowEntry): entry is GameCollectionRowEntry {
  return entry.category !== 'MONUMENT' && entry.rarity !== null && entry.score !== null;
}

interface CollectionGroup {
  key: string;
  representative: CollectionRowEntry;
  count: number;
  rank: number;
}

/**
 * Regroupe les exemplaires côté serveur comme le faisait le Cadastre :
 * les cartes de jeu passent par le regroupement partagé ; un monument,
 * collection pure sans rareté ni score, est regroupé par son code.
 */
function groupCollectionEntries(entries: readonly CollectionRowEntry[]): CollectionGroup[] {
  const firstIndex = new Map<string, number>();
  entries.forEach((entry, index) => {
    const key =
      entry.category === 'MONUMENT'
        ? `MONUMENT:${entry.refCode}`
        : `${entry.category}:${entry.refCode}:${entry.rarity ?? ''}`;
    if (!firstIndex.has(key)) firstIndex.set(key, index);
  });

  const gameGroups: CollectionGroup[] = groupExemplaires(
    entries.filter(isGameCollectionRowEntry),
  ).map((group) => ({
    key: group.key,
    representative: group.representative,
    count: group.count,
    rank: group.rank,
  }));

  const monumentGroups = new Map<string, CollectionGroup>();
  for (const entry of entries) {
    if (entry.category !== 'MONUMENT') continue;
    const key = `MONUMENT:${entry.refCode}`;
    const existing = monumentGroups.get(key);
    if (!existing) {
      monumentGroups.set(key, { key, representative: entry, count: 1, rank: 0 });
      continue;
    }
    existing.count += 1;
    if (entry.acquiredAt > existing.representative.acquiredAt) existing.representative = entry;
  }

  return [...gameGroups, ...monumentGroups.values()]
    .sort((left, right) => (firstIndex.get(left.key) ?? 0) - (firstIndex.get(right.key) ?? 0))
    .map((group, rank) => ({ ...group, rank }));
}

function sortValueOf(
  group: CollectionGroup,
  column: CollectionSortColumn,
  noms: ReadonlyMap<string, string> | undefined,
  postalCodes: ReadonlyMap<string, string | null> | undefined,
): string | number | null {
  const { representative } = group;
  const key = cardNomKey(representative.row.category, representative.refCode);
  switch (column) {
    case 'nom':
      return noms?.get(key) ?? '';
    case 'codePostal':
      return representative.category === 'COMMUNE' ? (postalCodes?.get(key) ?? '') : '';
    case 'category':
      return representative.category;
    case 'rarity':
      return representative.rarity ?? '';
    case 'score':
      return representative.score;
    case 'exemplaireCount':
      return group.count;
    case 'acquiredAt':
      return representative.acquiredAt;
  }
}

function compareSortValues(
  left: string | number | null,
  right: string | number | null,
  column: CollectionSortColumn,
  desc: boolean,
): number {
  const leftEmpty = left === null || left === '';
  const rightEmpty = right === null || right === '';
  if (leftEmpty && rightEmpty) return 0;
  if (leftEmpty) return 1;
  if (rightEmpty) return -1;

  let order: number;
  switch (column) {
    case 'score':
    case 'exemplaireCount':
      order = Number(left) - Number(right);
      break;
    case 'acquiredAt':
      order = String(left) < String(right) ? -1 : String(left) > String(right) ? 1 : 0;
      break;
    default:
      order = String(left).localeCompare(String(right), 'fr', { sensitivity: 'base' });
      break;
  }
  return desc ? -order : order;
}

export interface ListUserCollectionInput {
  categorie: DisplayCategory[];
  rarete: Rarity[];
  q: string;
  sort: string;
  limit: number;
  offset: number;
}

export async function listUserCollection(userId: string, input: ListUserCollectionInput) {
  let rowsQuery = db
    .selectFrom('user_cards')
    .select([
      'id',
      'category',
      'ref_code',
      'rarity',
      'score',
      'acquired_at',
      'source',
      'kind',
      'locked',
    ]);
  rowsQuery = rowsQuery.where('user_id', '=', userId);
  if (input.categorie.length > 0) {
    rowsQuery = rowsQuery.where('category', 'in', input.categorie);
  }
  if (input.rarete.length > 0) {
    rowsQuery = rowsQuery.where('rarity', 'in', input.rarete);
  }

  const [rows, summaryRows] = await Promise.all([
    rowsQuery.orderBy('acquired_at', 'desc').orderBy('id', 'desc').execute(),
    db
      .selectFrom('user_cards')
      .select(['category', db.fn.countAll().as('count')])
      .where('user_id', '=', userId)
      .groupBy('category')
      .execute(),
  ]);

  const totalCards = summaryRows.reduce((sum, row) => sum + Number(row.count), 0);
  const countByCategory = new Map(summaryRows.map((row) => [row.category, Number(row.count)]));
  const byCategory = CATEGORY.map((category) => ({
    category,
    count: countByCategory.get(category) ?? 0,
  }));

  const parsedSort = parseCollectionSort(input.sort);
  const needsNoms = input.q.length > 0 || parsedSort?.column === 'nom';
  const noms = needsNoms ? await resolveCardNoms(db, rows) : undefined;

  let entries: CollectionRowEntry[] = rows.map((row) => ({
    row,
    id: row.id,
    category: row.category,
    refCode: row.ref_code,
    rarity: row.rarity,
    score: row.score,
    acquiredAt: row.acquired_at.toISOString(),
    nom: noms?.get(cardNomKey(row.category, row.ref_code)) ?? '',
  }));

  if (input.q.length > 0) {
    const filters = { categorie: input.categorie, rarete: input.rarete, q: input.q };
    entries = entries.filter((entry) => collectionCardMatches(entry, filters));
  }

  let groups = groupCollectionEntries(entries);
  let normalizedSort = '';

  if (parsedSort) {
    normalizedSort = parsedSort.wire;
    const postalCodes =
      parsedSort.column === 'codePostal'
        ? await resolveCardPostalCodes(
            db,
            groups.map((group) => group.representative.row),
          )
        : undefined;
    const sorted = [...groups];
    sorted.sort((left, right) => {
      const order = compareSortValues(
        sortValueOf(left, parsedSort.column, noms, postalCodes),
        sortValueOf(right, parsedSort.column, noms, postalCodes),
        parsedSort.column,
        parsedSort.desc,
      );
      return order !== 0 ? order : left.rank - right.rank;
    });
    groups = sorted;
  }

  const total = groups.length;
  const pageGroups = groups.slice(input.offset, input.offset + input.limit);
  const nextOffset =
    input.offset + pageGroups.length < total ? input.offset + pageGroups.length : null;

  const pageRows = pageGroups.map((group) => group.representative.row);
  const knownNoms =
    noms !== undefined && pageRows.every((row) => noms.has(cardNomKey(row.category, row.ref_code)))
      ? noms
      : undefined;
  const enriched = await enrichCardRows(userId, pageRows, knownNoms);

  const items = enriched.map((card, index) => ({
    ...card,
    exemplaireCount: pageGroups[index]?.count ?? 1,
  }));

  return { items, total, nextOffset, sort: normalizedSort, totalCards, byCategory };
}

export async function loadCollectionStats(userId: string) {
  // Une seule requête groupée : le nombre de lignes rendues est borné par le
  // produit catégories × raretés, jamais par le nombre de cartes du joueur.
  const rows = await db
    .selectFrom('user_cards')
    .select(['category', 'rarity', db.fn.countAll().as('count')])
    .where('user_id', '=', userId)
    .groupBy(['category', 'rarity'])
    .execute();

  let total = 0;
  const rarityCounts = new Map<Rarity | null, number>();
  const categoryCounts = new Map<string, number>();
  for (const row of rows) {
    const count = Number(row.count);
    total += count;
    rarityCounts.set(row.rarity, (rarityCounts.get(row.rarity) ?? 0) + count);
    categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + count);
  }

  const byRarity = RARITY.map((rarity) => ({
    rarity,
    count: rarityCounts.get(rarity) ?? 0,
  }));
  const byCategory = CATEGORY.map((category) => ({
    category,
    count: categoryCounts.get(category) ?? 0,
  }));

  return { total, byRarity, byCategory };
}

export async function loadCardDetailForUser(userId: string, cardId: string) {
  const card = await db
    .selectFrom('user_cards')
    .select([
      'id',
      'user_id',
      'category',
      'ref_code',
      'rarity',
      'score',
      'acquired_at',
      'source',
      'kind',
      'locked',
    ])
    .where('id', '=', cardId)
    .executeTakeFirst();

  if (!card) {
    return { kind: 'not-found' as const };
  }

  const listing = await db
    .selectFrom('market_listings')
    .select(['id', 'price', 'status', 'created_at'])
    .where('user_card_id', '=', card.id)
    .where('status', '=', 'OPEN')
    .executeTakeFirst();

  // Une carte n'est exposée qu'à son propriétaire, tant qu'elle est en vente,
  // ou à la partie adverse d'une offre d'échange ouverte : sans cette
  // troisième voie, le destinataire ne pourrait pas ouvrir ce qu'on lui offre.
  if (card.user_id !== userId && !listing) {
    const engaged = await db
      .selectFrom('trade_offers')
      .select('id')
      .where('status', '=', 'PENDING')
      .where((eb) =>
        eb.and([
          eb.or([eb('offered_card_id', '=', card.id), eb('requested_card_id', '=', card.id)]),
          eb.or([eb('proposer_id', '=', userId), eb('receiver_id', '=', userId)]),
        ]),
      )
      .executeTakeFirst();

    if (!engaged) {
      return { kind: 'not-visible' as const };
    }
  }

  const refs = [{ category: card.category, ref_code: card.ref_code }];
  const key = cardNomKey(card.category, card.ref_code);
  const usedInTableaux = (await loadUsedInTableaux(db, [card.id])).has(card.id);
  const engaged =
    usedInTableaux || (await loadEngagedCardIds(db, card.user_id, [card.id])).has(card.id);

  const [owner, detail, noms, assets, badges, chronique] = await Promise.all([
    db
      .selectFrom('user')
      .leftJoin('user_profiles', 'user_profiles.user_id', 'user.id')
      .select(['user.id as id', 'user.pseudo as pseudo', 'user_profiles.title as title'])
      .where('user.id', '=', card.user_id)
      .executeTakeFirst(),
    resolveCardDetail(db, card.category, card.ref_code),
    resolveCardNoms(db, refs),
    resolveCardAssets(db, refs),
    loadCardBadgeList(db, card.id),
    loadChronique(card.category, card.ref_code),
  ]);

  const asset = assets.get(key);

  return {
    kind: 'ok' as const,
    card: {
      id: card.id,
      category: card.category,
      refCode: card.ref_code,
      nom: noms.get(key) ?? '',
      rarity: card.rarity,
      score: card.score,
      acquiredAt: card.acquired_at.toISOString(),
      source: card.source,
      kind: card.kind,
      locked: card.locked,
      usedInTableaux,
      engaged,
      blasonUrl: asset?.blasonUrl ?? null,
      blasonCredit: asset?.blasonCredit ?? null,
      owner: {
        id: owner?.id ?? card.user_id,
        pseudo: owner?.pseudo ?? null,
        title: secretTitle(owner?.title ?? null),
      },
      detail,
      listing: listing
        ? {
            id: listing.id,
            price: listing.price,
            status: listing.status,
            createdAt: listing.created_at.toISOString(),
          }
        : null,
      badge: badges[0] ?? null,
      badges,
      chronique,
    },
  };
}
