import { db } from '../db';
import { type CardRow, requireSlotCard } from '../lib/tableau-validation';
import type { Executor } from './draw';

/** Cartes possédées parmi `ids`, bornées au joueur, lues avec `exec`. */
export async function loadOwnedCardRowsFrom(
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
