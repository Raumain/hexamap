import { evaluateTableau, type TableauGeography } from '@hexamap/shared';
import { HttpError } from '../lib/http-error';
import {
  assertSlotsMatch,
  indexCards,
  isComplete,
  ownsAll,
  requestedSlots,
  type SlotIds,
  scoresOf,
  selectionOf,
} from '../lib/tableau-validation';
import { loadOwnedCardRows } from './tableau-cards';
import { resolveTableauGeography } from './tableau-geography';

/** Aperçu d'une sélection : géographie, alignement, total si complète. */
export async function previewTableau(
  userId: string,
  idsBySlot: SlotIds,
): Promise<{
  geography: TableauGeography;
  alignment: ReturnType<typeof evaluateTableau>['alignment'];
  total: number | null;
  complete: boolean;
}> {
  const ids = requestedSlots(idsBySlot).map(([, id]) => id);
  const byId = indexCards(await loadOwnedCardRows(userId, ids));

  if (!ownsAll(ids, byId)) {
    throw new HttpError(403, 'CARD_NOT_OWNED', 'Carte introuvable dans votre collection.');
  }

  const cards = selectionOf(byId, idsBySlot);
  assertSlotsMatch(cards);

  const geography = await resolveTableauGeography(cards);
  const evaluation = evaluateTableau(scoresOf(cards), geography);
  const complete = isComplete(cards);

  return {
    geography,
    alignment: evaluation.alignment,
    total: complete ? evaluation.total : null,
    complete,
  };
}
