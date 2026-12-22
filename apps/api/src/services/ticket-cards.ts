import type { CardKind } from '@hexamap/db';
import type { Executor } from './draw';
import { recordCardRarityQuest } from './quests';
import type { TicketCardRef } from './ticket-types';

/** Insère une carte possédée et renvoie son id. `kind` est posé ici et ne se réécrit jamais. */
export async function insertUserCard(
  exec: Executor,
  userId: string,
  card: TicketCardRef,
  score: number,
  kind: CardKind,
  options: { skipRewards?: boolean } = {},
): Promise<string> {
  const row = await exec
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: card.category,
      ref_code: card.ref_code,
      rarity: card.rarity,
      score,
      kind,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  if (!options.skipRewards) {
    await recordCardRarityQuest(exec, userId, card.rarity);
  }
  return row.id;
}
