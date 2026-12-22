import { evaluateTableau } from '@hexamap/shared';
import { tableauSecrets } from '@hexamap/shared/secrets';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import {
  assertDistinctCards,
  assertPatchChanges,
  assertSlotsMatch,
  type CardRow,
  indexCards,
  ownsAll,
  type PatchBody,
  patchedCardIds,
  patchKeepsSlots,
  requireSlotCard,
  type SlotIds,
  scoresOf,
  selectionOf,
} from '../lib/tableau-validation';
import { type Executor, resolveCardNoms } from './draw';
import { recordQuestEvent } from './quests';
import { awardReferralMilestone } from './referral';
import { unlockSecrets } from './secrets';
import { loadOwnedCardRowsFrom } from './tableau-cards';
import { registerComposition } from './tableau-composition';
import { resolveGeography } from './tableau-geography';

/** Écriture d'un tableau : les quatre cartes et un nom facultatif. */
interface WriteTableauInput {
  name?: string;
  regionCardId: string;
  departementCardId: string;
  communeCardId: string;
  rueCardId: string;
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

/**
 * Crée un tableau : verrouille les cartes, résout la géographie, enregistre
 * l'écriture et la composition, puis attribue le palier de parrainage hors
 * transaction (un échec est journalisé sans bloquer l'enregistrement).
 */
export async function createTableau(userId: string, body: WriteTableauInput) {
  const cardIds = [body.regionCardId, body.departementCardId, body.communeCardId, body.rueCardId];
  const slots: SlotIds = {
    REGION: body.regionCardId,
    DEPARTEMENT: body.departementCardId,
    COMMUNE: body.communeCardId,
    RUE: body.rueCardId,
  };

  const result = await db.transaction().execute(async (trx) => {
    assertDistinctCards(cardIds);

    const owned = await lockWritableCards(trx, userId, cardIds);
    const cards = selectionOf(indexCards(owned), slots);

    assertSlotsMatch(cards);

    const geography = await resolveGeography(trx, cards);
    const evaluation = evaluateTableau(scoresOf(cards), geography);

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
export async function updateTableau(userId: string, tableauId: string, body: PatchBody) {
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
      assertDistinctCards(cardIds);

      const owned = await loadOwnedCardRowsFrom(trx, userId, cardIds);
      const byId = indexCards(owned);
      if (!ownsAll(cardIds, byId)) {
        throw new HttpError(
          403,
          'CARD_NOT_OWNED',
          'Vous ne possédez pas toutes ces cartes ou elles sont verrouillées.',
        );
      }
      const cards = selectionOf(byId, {
        REGION: regionCardId,
        DEPARTEMENT: departementCardId,
        COMMUNE: communeCardId,
        RUE: rueCardId,
      });
      assertSlotsMatch(cards);

      const geography = await resolveGeography(trx, cards);
      const evaluation = evaluateTableau(scoresOf(cards), geography);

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
    assertDistinctCards(cardIds);

    const owned = await lockWritableCards(trx, userId, cardIds);
    const cards = selectionOf(indexCards(owned), {
      REGION: regionCardId,
      DEPARTEMENT: departementCardId,
      COMMUNE: communeCardId,
      RUE: rueCardId,
    });

    assertSlotsMatch(cards);

    const geography = await resolveGeography(trx, cards);
    const evaluation = evaluateTableau(scoresOf(cards), geography);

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
