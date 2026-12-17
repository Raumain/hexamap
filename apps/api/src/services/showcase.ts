import type { Database } from '@hexamap/db';
import {
  isFrameUnlocked,
  isKnownFrame,
  type PinnedCard,
  type ProfileFrameKey,
  type ShowcaseCategory,
} from '@hexamap/shared';
import type { Kysely } from 'kysely';
import { HttpError } from '../lib/http-error';
import { cardNomKey, type Executor, resolveCardAssets, resolveCardNoms } from './draw';

/**
 * Vitrine épinglée et cadres gagnables (`.docs/02-database.md` §4.29).
 *
 * Les épingles exigent la possession réelle et gardent l'ordre du tableau ;
 * un cadre n'est accepté que s'il est connu et débloqué par le nombre de
 * cartes distinctes.
 */

/** Cartes épinglées d'un joueur, dans l'ordre des positions, enrichies du nom et du blason. */
export async function listPinnedCards(exec: Executor, userId: string): Promise<PinnedCard[]> {
  const rows = await exec
    .selectFrom('user_pinned_cards as p')
    .innerJoin('user_cards as uc', 'uc.id', 'p.user_card_id')
    .select([
      'p.position as position',
      'p.user_card_id as userCardId',
      'uc.category as category',
      'uc.ref_code as refCode',
      'uc.rarity as rarity',
      'uc.score as score',
    ])
    .where('p.user_id', '=', userId)
    .orderBy('p.position', 'asc')
    .execute();

  const cards = rows.map((row) => ({ category: row.category, ref_code: row.refCode }));
  const [noms, assets] = await Promise.all([
    resolveCardNoms(exec, cards),
    resolveCardAssets(exec, cards),
  ]);

  return rows.map((row) => {
    const key = cardNomKey(row.category, row.refCode);
    const cardAssets = assets.get(key) ?? { blasonUrl: null, blasonCredit: null };
    return {
      position: Number(row.position),
      userCardId: row.userCardId,
      category: row.category as ShowcaseCategory,
      refCode: row.refCode,
      rarity: row.rarity,
      nom: noms.get(key) ?? row.refCode,
      score: row.score,
      blasonUrl: cardAssets.blasonUrl,
      blasonCredit: cardAssets.blasonCredit,
    };
  });
}

/**
 * Remplace la liste des cartes épinglées : au plus 5, sans doublon, toutes
 * possédées par le joueur. L'ordre du tableau fixe la position 1 à 5.
 */
export async function setPins(
  exec: Executor,
  userId: string,
  userCardIds: string[],
): Promise<{ pins: PinnedCard[] }> {
  if (userCardIds.length > 5) {
    throw new HttpError(409, 'PIN_LIMIT_REACHED', 'Cinq cartes épinglées au maximum.');
  }
  if (new Set(userCardIds).size !== userCardIds.length) {
    throw new HttpError(409, 'PIN_DUPLICATE', 'Une même carte ne peut être épinglée qu’une fois.');
  }

  return (exec as Kysely<Database>).transaction().execute(async (trx) => {
    await trx
      .selectFrom('user')
      .select('id')
      .where('id', '=', userId)
      .forUpdate()
      .executeTakeFirst();

    if (userCardIds.length > 0) {
      const owned = await trx
        .selectFrom('user_cards')
        .select('id')
        .where('user_id', '=', userId)
        .where('id', 'in', userCardIds)
        .execute();
      if (owned.length !== userCardIds.length) {
        throw new HttpError(409, 'PIN_NOT_OWNED', 'Une carte épinglée ne vous appartient pas.');
      }
    }

    await trx.deleteFrom('user_pinned_cards').where('user_id', '=', userId).execute();

    if (userCardIds.length > 0) {
      await trx
        .insertInto('user_pinned_cards')
        .values(
          userCardIds.map((userCardId, index) => ({
            user_id: userId,
            position: index + 1,
            user_card_id: userCardId,
          })),
        )
        .execute();
    }

    return { pins: await listPinnedCards(trx, userId) };
  });
}

/** Cadre actif d'un joueur, ou `null` s'il n'en a pas choisi ou que la clé est inconnue. */
export async function getUserFrame(
  exec: Executor,
  userId: string,
): Promise<ProfileFrameKey | null> {
  const row = await exec
    .selectFrom('user_profiles')
    .select('frame')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (!row?.frame || !isKnownFrame(row.frame)) return null;
  return row.frame;
}

/**
 * Choisit ou retire (`null`) le cadre de profil. La clé doit être connue et
 * débloquée par le nombre de cartes distinctes possédées.
 */
export async function setFrame(
  exec: Executor,
  userId: string,
  frame: string | null,
): Promise<{ frame: ProfileFrameKey | null }> {
  let chosen: ProfileFrameKey | null = null;

  if (frame !== null) {
    if (!isKnownFrame(frame)) {
      throw new HttpError(422, 'FRAME_INVALID', "Ce cadre n'existe pas.");
    }

    const distinctRow = await exec
      .selectFrom(
        exec
          .selectFrom('user_cards')
          .select(['category', 'ref_code', 'rarity'])
          .where('user_id', '=', userId)
          .distinct()
          .as('distinct_cards'),
      )
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .executeTakeFirst();
    const distinctCount = Number(distinctRow?.count ?? 0);

    if (!isFrameUnlocked(frame, distinctCount)) {
      throw new HttpError(403, 'FRAME_NOT_UNLOCKED', "Ce cadre n'est pas encore débloqué.");
    }
    chosen = frame;
  }

  await exec
    .insertInto('user_profiles')
    .values({ user_id: userId, frame: chosen })
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet({
        frame: chosen,
        updated_at: new Date(),
      }),
    )
    .execute();

  return { frame: chosen };
}
