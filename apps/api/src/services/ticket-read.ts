import type { CardCategory, Rarity } from '@hexamap/db';
import type { Category } from '@hexamap/shared';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { cardNomKey, type Executor, resolveCardAssets, resolveCardNoms } from './draw';
import { expireStaleTicket } from './ticket-expiration';
import { parseGrid } from './ticket-grid';
import type {
  MaskedCard,
  MaskedCell,
  MaskedTicket,
  RevealInfo,
  TicketCell,
  TicketSummary,
} from './ticket-types';

export function maskTicket(
  row: TicketSummary,
  grid: TicketCell[],
  reveals: Map<number, RevealInfo>,
): MaskedTicket {
  const cells: MaskedCell[] = [];
  let treasureFound = false;

  for (let i = 0; i < 16; i++) {
    const cell = grid[i];
    const reveal = reveals.get(i);
    if (cell && reveal) {
      cells.push({
        index: i,
        revealed: true,
        distance: reveal.distance,
        kind: cell.kind,
        nom: reveal.card?.nom ?? null,
        card: reveal.card,
      });
      if (cell.kind === 'TREASURE') {
        treasureFound = true;
      }
    } else {
      cells.push({ index: i, revealed: false, distance: null, kind: null, nom: null, card: null });
    }
  }

  // Les cases cachées restent masquées ; la position de la Pépite n'est révélée
  // que dans le bilan d'un ticket EXHAUSTED (jamais tant qu'il est ACTIVE).
  const treasurePosition = grid.findIndex((cell) => cell?.kind === 'TREASURE');

  return {
    id: row.id,
    status: row.status,
    scrapesRemaining: row.scrapes_remaining,
    renovationPending: row.renovation_pending,
    createdAt: row.created_at.toISOString(),
    expiresAt: row.expires_at ? row.expires_at.toISOString() : null,
    cells,
    treasureFound,
    treasureIndex: row.status === 'EXHAUSTED' && treasurePosition >= 0 ? treasurePosition : null,
  };
}

interface TicketCategoryRow {
  id: string;
  category: CardCategory;
  ref_code: string;
  rarity: Rarity | null;
  score: number | null;
}

/** Garde d'une carte de ticket : `MONUMENT` n'est jamais une carte grattée. */
function isTicketCategoryRow(row: TicketCategoryRow): row is Omit<
  TicketCategoryRow,
  'category' | 'rarity' | 'score'
> & {
  category: Category;
  rarity: Rarity;
  score: number;
} {
  return row.category !== 'MONUMENT' && row.rarity !== null && row.score !== null;
}

/** Charge un ticket masqué : seules les cases déjà révélées sont exposées. */
export async function loadMaskedTicket(
  exec: Executor,
  ticketId: string,
  userId: string,
): Promise<MaskedTicket> {
  const row = await exec
    .selectFrom('tickets')
    .select(['id', 'status', 'scrapes_remaining', 'renovation_pending', 'created_at', 'expires_at'])
    .where('id', '=', ticketId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (!row) {
    throw new HttpError(404, 'TICKET_NOT_FOUND', 'Ticket introuvable.');
  }

  // Anti-triche : `grid` est lue via une requête dédiée, et seuls les indices
  // déjà révélés en sont extraits (pour connaître le `kind` d'un panneau) ; la
  // ligne brute, `grid` et `treasure_index` ne remontent jamais vers le
  // gestionnaire ni dans la réponse. La position de la Pépite est dérivée de la
  // grille, et uniquement pour le bilan d'un ticket EXHAUSTED.
  const gridRow = await exec
    .selectFrom('tickets')
    .select(['grid'])
    .where('id', '=', ticketId)
    .executeTakeFirst();
  const grid = gridRow ? parseGrid(gridRow.grid) : [];

  const reveals = await exec
    .selectFrom('ticket_reveals')
    .select(['cell_index', 'distance', 'card_user_id'])
    .where('ticket_id', '=', ticketId)
    .execute();

  const cardIds = reveals.map((r) => r.card_user_id).filter((id): id is string => id !== null);
  const cardsById = new Map<
    string,
    { category: Category; ref_code: string; rarity: Rarity; score: number }
  >();
  if (cardIds.length > 0) {
    const cardRows = (
      await exec
        .selectFrom('user_cards')
        .select(['id', 'category', 'ref_code', 'rarity', 'score'])
        .where('id', 'in', cardIds)
        .execute()
    ).filter(isTicketCategoryRow);
    for (const c of cardRows) {
      cardsById.set(c.id, {
        category: c.category,
        ref_code: c.ref_code,
        rarity: c.rarity,
        score: c.score,
      });
    }
  }

  const noms = await resolveCardNoms(exec, [...cardsById.values()]);
  // Assets résolus une fois pour tout le lot : au plus trois requêtes, pas une par case.
  const assets = await resolveCardAssets(exec, [...cardsById.values()]);

  const revealsMap = new Map<number, RevealInfo>();
  for (const r of reveals) {
    let card: MaskedCard | null = null;
    const stored = r.card_user_id ? cardsById.get(r.card_user_id) : undefined;
    if (stored) {
      const asset = assets.get(cardNomKey(stored.category, stored.ref_code));
      card = {
        category: stored.category,
        refCode: stored.ref_code,
        rarity: stored.rarity,
        score: stored.score,
        nom: noms.get(cardNomKey(stored.category, stored.ref_code)) ?? '',
        blasonUrl: asset?.blasonUrl ?? null,
        blasonCredit: asset?.blasonCredit ?? null,
      };
    }
    revealsMap.set(r.cell_index, { distance: r.distance, card });
  }

  return maskTicket(row, grid, revealsMap);
}

/**
 * Ticket actif du joueur, expirations balayées au passage. Rend `null` quand
 * aucun ticket n'est en cours.
 */
export async function loadCurrentTicket(userId: string): Promise<MaskedTicket | null> {
  await expireStaleTicket(db, userId);

  const row = await db
    .selectFrom('tickets')
    .select('id')
    .where('user_id', '=', userId)
    .where('status', '=', 'ACTIVE')
    .orderBy('created_at', 'desc')
    .executeTakeFirst();
  if (!row) return null;

  return loadMaskedTicket(db, row.id, userId);
}
