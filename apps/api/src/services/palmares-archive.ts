import type { Rarity } from '@hexamap/db';
import {
  type Category,
  isTableauCategory,
  PALMARES_ARCHIVE_LIMIT,
  type PalmaresArchiveKind,
  palmaresArchiveKind,
  TABLEAU_SLOTS,
  type TableauSlot,
} from '@hexamap/shared';
import { db } from '../db';
import { requireRarity, requireScore } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { type CardBadge, loadCardBadges } from './card-detail';
import { cardNomKey, type Executor, resolveCardAssets, resolveCardNoms } from './draw';
import { secretTitle } from './secrets';

/**
 * Les archives du Palmarès lisent le **règlement gelé**
 * (`palmares_settlements.winners`), jamais un recalcul. Une page publiée ne peut
 * donc pas contredire le versement : c'est la même ligne qui a payé et qui
 * s'affiche.
 *
 * Le règlement ne conserve que `{ rank, userId, tableauId | cardId, score }` :
 * le pseudo, les cartes et le badge se joignent **à la lecture**, en trois
 * lectures groupées, jamais une par gagnant. Un tableau supprimé depuis le
 * règlement rend `cards: []` — la page reste vraie (rang, joueur, score), et
 * n'écrit jamais « supprimé ».
 */

export interface ArchiveCard {
  cardId: string;
  category: Category;
  refCode: string;
  nom: string;
  rarity: Rarity;
  score: number;
  blasonUrl: string | null;
  blasonCredit: string | null;
  badge: CardBadge | null;
}

export interface ArchiveWinner {
  rank: number;
  score: number;
  tableauId: string | null;
  player: { id: string; pseudo: string; profilePublic: boolean; title: string | null };
  cards: ArchiveCard[];
}

export interface PalmaresArchive {
  kind: PalmaresArchiveKind;
  label: string;
  settledAt: string;
  winners: ArchiveWinner[];
}

interface RawWinner {
  rank: number;
  userId: string;
  score: number;
  tableauId?: string;
  cardId?: string;
}

interface CardRow {
  id: string;
  category: Category;
  ref_code: string;
  rarity: Rarity;
  score: number;
}

/** Le JSON du règlement est lu comme ce qu'il est : une donnée non fiable. */
function readWinners(value: unknown): RawWinner[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const row = item as Record<string, unknown>;
    const { rank, userId, score } = row;
    if (typeof rank !== 'number' || typeof userId !== 'string' || typeof score !== 'number') {
      return [];
    }
    return [
      {
        rank,
        userId,
        score,
        ...(typeof row.tableauId === 'string' ? { tableauId: row.tableauId } : {}),
        ...(typeof row.cardId === 'string' ? { cardId: row.cardId } : {}),
      },
    ];
  });
}

/** Correspondance explicite emplacement → colonne (`REGION` → `region_card_id`). */
const SLOT_CARD_ID_COLUMNS: { [Slot in TableauSlot]: `${Lowercase<Slot>}_card_id` } = {
  REGION: 'region_card_id',
  DEPARTEMENT: 'departement_card_id',
  COMMUNE: 'commune_card_id',
  RUE: 'rue_card_id',
};

function toArchiveCard(
  row: CardRow,
  noms: Map<string, string>,
  assets: Map<string, { blasonUrl: string | null; blasonCredit: string | null }>,
  badges: Map<string, CardBadge>,
): ArchiveCard {
  const key = cardNomKey(row.category, row.ref_code);
  const asset = assets.get(key);
  return {
    cardId: row.id,
    category: row.category,
    refCode: row.ref_code,
    nom: noms.get(key) ?? row.ref_code,
    rarity: row.rarity,
    score: row.score,
    blasonUrl: asset?.blasonUrl ?? null,
    blasonCredit: asset?.blasonCredit ?? null,
    badge: badges.get(row.id) ?? null,
  };
}

/** Les cartes d'une période, lues en une fois et indexées par identifiant. */
async function loadCardRows(exec: Executor, ids: readonly string[]): Promise<Map<string, CardRow>> {
  if (ids.length === 0) return new Map();
  const rows = await exec
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'rarity', 'score'])
    .where('id', 'in', [...ids])
    .execute();
  const cards = new Map<string, CardRow>();
  for (const row of rows) {
    if (!isTableauCategory(row.category)) continue;
    cards.set(row.id, {
      id: row.id,
      category: row.category,
      ref_code: row.ref_code,
      rarity: requireRarity(row.rarity),
      score: requireScore(row.score),
    });
  }
  return cards;
}

export async function loadPalmaresArchive(label: string): Promise<PalmaresArchive> {
  const kind = palmaresArchiveKind(label);
  if (kind === null) {
    throw new HttpError(400, 'PALMARES_INVALID_LABEL', `La période ${label} n'est pas valide.`);
  }

  const settlement = await db
    .selectFrom('palmares_settlements')
    .select(['winners', 'settled_at'])
    .where('period_kind', '=', kind)
    .where('period_label', '=', label)
    .executeTakeFirst();

  if (settlement === undefined) {
    // Une période non réglée n'a pas d'URL : elle n'a ni gagnant ni versement.
    throw new HttpError(404, 'ARCHIVE_NOT_FOUND', "Cette période n'a pas encore été réglée.");
  }

  const winners = readWinners(settlement.winners);

  const userIds = [...new Set(winners.map((winner) => winner.userId))];
  const users =
    userIds.length === 0
      ? []
      : await db
          .selectFrom('user')
          .leftJoin('user_profiles', 'user_profiles.user_id', 'user.id')
          .select([
            'user.id as id',
            'user.pseudo as pseudo',
            'user_profiles.profile_public as profile_public',
            'user_profiles.title as title',
          ])
          .where('user.id', 'in', userIds)
          .execute();
  const usersById = new Map(users.map((user) => [user.id, user]));

  const tableauIds = [
    ...new Set(
      winners.flatMap((winner) => (winner.tableauId === undefined ? [] : [winner.tableauId])),
    ),
  ];
  const tableaux =
    tableauIds.length === 0
      ? []
      : await db
          .selectFrom('tableaux')
          .select(['id', 'region_card_id', 'departement_card_id', 'commune_card_id', 'rue_card_id'])
          .where('id', 'in', tableauIds)
          .execute();
  const tableauxById = new Map(tableaux.map((tableau) => [tableau.id, tableau]));

  const cardIds = new Set<string>();
  for (const tableau of tableaux) {
    for (const slot of TABLEAU_SLOTS) {
      const id = tableau[SLOT_CARD_ID_COLUMNS[slot]];
      if (typeof id === 'string') cardIds.add(id);
    }
  }
  for (const winner of winners) {
    if (winner.tableauId === undefined && winner.cardId !== undefined) cardIds.add(winner.cardId);
  }

  const cardRows = await loadCardRows(db, [...cardIds]);
  const rows = [...cardRows.values()];
  const [noms, assets, badges] = await Promise.all([
    resolveCardNoms(db, rows),
    resolveCardAssets(db, rows),
    loadCardBadges(
      db,
      rows.map((row) => row.id),
    ),
  ]);

  const cardsOfTableau = (tableauId: string | undefined): ArchiveCard[] => {
    if (tableauId === undefined) return [];
    const tableau = tableauxById.get(tableauId);
    if (tableau === undefined) return [];
    return TABLEAU_SLOTS.flatMap((slot) => {
      const id = tableau[SLOT_CARD_ID_COLUMNS[slot]];
      if (typeof id !== 'string') return [];
      const row = cardRows.get(id);
      return row === undefined ? [] : [toArchiveCard(row, noms, assets, badges)];
    });
  };

  return {
    kind,
    label,
    settledAt: settlement.settled_at.toISOString(),
    winners: winners.map((winner) => {
      const user = usersById.get(winner.userId);
      const card =
        winner.tableauId === undefined && winner.cardId !== undefined
          ? cardRows.get(winner.cardId)
          : undefined;

      return {
        rank: winner.rank,
        score: winner.score,
        tableauId: winner.tableauId ?? null,
        player: {
          id: winner.userId,
          pseudo: user?.pseudo ?? 'Joueur',
          profilePublic: user?.profile_public !== false,
          title: secretTitle(user?.title ?? null),
        },
        cards:
          card !== undefined
            ? [toArchiveCard(card, noms, assets, badges)]
            : cardsOfTableau(winner.tableauId),
      };
    }),
  };
}

/**
 * Les semaines réglées, pour l'index des archives et le sitemap. Une seule
 * lecture, bornée : le plan n'a pas à porter des années de quotidien.
 */
export async function loadArchiveWeeks(
  limit: number = PALMARES_ARCHIVE_LIMIT,
): Promise<Array<{ label: string; settledAt: Date }>> {
  const rows = await db
    .selectFrom('palmares_settlements')
    .select(['period_label', 'settled_at'])
    .where('period_kind', '=', 'WEEK')
    .orderBy('period_label', 'desc')
    .limit(limit)
    .execute();

  return rows.map((row) => ({ label: row.period_label, settledAt: row.settled_at }));
}
