import type { Database } from '@hexamap/db';
import {
  ALBUM_MAX_COUNT,
  ALBUM_MAX_ENTRIES,
  type AlbumCategory,
  type AlbumDetail,
  type AlbumEntry,
  type AlbumListResponse,
  isAlbumCategory,
  isFrameUnlocked,
  isKnownFrame,
  normalizeAlbumName,
  type PinnedCard,
  type ProfileFrameKey,
} from '@hexamap/shared';
import { type Kysely, sql } from 'kysely';
import { HttpError } from '../lib/http-error';
import { cardNomKey, type Executor, resolveCardAssets, resolveCardNoms } from './draw';

/**
 * Albums personnalisés, vitrine épinglée et cadres gagnables
 * (`.docs/02-database.md` §4.29).
 *
 * Les albums restent privés et bornés à 5 albums / 50 entrées ; la possession
 * d'une entrée est recalculée à la lecture depuis `user_cards`. Les épingles
 * exigent la possession réelle et gardent l'ordre du tableau ; un cadre n'est
 * accepté que s'il est connu et débloqué par le nombre de cartes distinctes.
 */

const ALBUM_NOT_FOUND_MESSAGE = "Cet album n'existe pas.";
const ALBUM_REFERENCE_NOT_FOUND_MESSAGE = "Cette référence n'existe pas.";

function invalidName(message = 'Le nom doit contenir entre 1 et 60 caractères.'): HttpError {
  return new HttpError(422, 'ALBUM_INVALID_NAME', message);
}

function albumNotFound(): HttpError {
  return new HttpError(404, 'ALBUM_NOT_FOUND', ALBUM_NOT_FOUND_MESSAGE);
}

function referenceNotFound(): HttpError {
  return new HttpError(404, 'ALBUM_REFERENCE_NOT_FOUND', ALBUM_REFERENCE_NOT_FOUND_MESSAGE);
}

function normalizedAlbumName(rawName: string): string {
  const normalized = normalizeAlbumName(rawName);
  if (!normalized.ok) throw invalidName();
  return normalized.name;
}

function assertAlbumId(albumId: string): void {
  if (!/^\d+$/.test(albumId)) throw albumNotFound();
}

async function requireOwnedAlbum(
  exec: Executor,
  userId: string,
  albumId: string,
): Promise<{ id: string; name: string }> {
  assertAlbumId(albumId);
  const album = await exec
    .selectFrom('user_albums')
    .select(['id', 'name'])
    .where('id', '=', albumId)
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (!album) throw albumNotFound();
  return album;
}

async function loadAlbumDetail(
  exec: Executor,
  userId: string,
  albumId: string,
): Promise<AlbumDetail> {
  const album = await requireOwnedAlbum(exec, userId, albumId);

  const rows = await exec
    .selectFrom('user_album_entries as e')
    .select([
      'e.category as category',
      'e.ref_code as refCode',
      sql<boolean>`exists (
        select 1 from user_cards uc
        where uc.user_id = ${userId}
          and uc.category = e.category
          and uc.ref_code = e.ref_code
      )`.as('owned'),
    ])
    .where('e.album_id', '=', albumId)
    .orderBy('e.added_at', 'asc')
    .orderBy('e.category', 'asc')
    .orderBy('e.ref_code', 'asc')
    .execute();

  const noms = await resolveCardNoms(
    exec,
    rows.map((row) => ({ category: row.category, ref_code: row.refCode })),
  );

  const entries: AlbumEntry[] = rows.map((row) => ({
    category: row.category as AlbumCategory,
    refCode: row.refCode,
    nom: noms.get(cardNomKey(row.category, row.refCode)) ?? row.refCode,
    owned: Boolean(row.owned),
  }));

  return { id: album.id, name: album.name, entries };
}

/** Liste les albums privés d'un joueur, du plus récemment modifié au plus ancien. */
export async function listAlbums(exec: Executor, userId: string): Promise<AlbumListResponse> {
  const rows = await exec
    .selectFrom('user_albums as a')
    .select([
      'a.id as id',
      'a.name as name',
      'a.updated_at as updatedAt',
      sql<string>`(
        select count(*) from user_album_entries e where e.album_id = a.id
      )`.as('entryCount'),
    ])
    .where('a.user_id', '=', userId)
    .orderBy('a.updated_at', 'desc')
    .orderBy('a.id', 'asc')
    .execute();

  return {
    albums: rows.map((row) => ({
      id: row.id,
      name: row.name,
      entryCount: Number(row.entryCount),
      updatedAt: row.updatedAt.toISOString(),
    })),
    maxAlbums: ALBUM_MAX_COUNT,
  };
}

/** Détail d'un album appartenant au joueur, avec possession réelle des entrées. */
export async function getAlbum(
  exec: Executor,
  userId: string,
  albumId: string,
): Promise<{ album: AlbumDetail; maxEntries: number }> {
  const album = await loadAlbumDetail(exec, userId, albumId);
  return { album, maxEntries: ALBUM_MAX_ENTRIES };
}

/** Crée un album privé ; 5 albums au plus, nom unique par joueur. */
export async function createAlbum(
  exec: Executor,
  userId: string,
  rawName: string,
): Promise<{ album: AlbumDetail }> {
  const name = normalizedAlbumName(rawName);

  return (exec as Kysely<Database>).transaction().execute(async (trx) => {
    await trx
      .selectFrom('user')
      .select('id')
      .where('id', '=', userId)
      .forUpdate()
      .executeTakeFirst();

    const duplicate = await trx
      .selectFrom('user_albums')
      .select('id')
      .where('user_id', '=', userId)
      .where('name', '=', name)
      .executeTakeFirst();
    if (duplicate) {
      throw new HttpError(409, 'ALBUM_NAME_TAKEN', 'Un album porte déjà ce nom.');
    }

    const countRow = await trx
      .selectFrom('user_albums')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('user_id', '=', userId)
      .executeTakeFirst();
    if (Number(countRow?.count ?? 0) >= ALBUM_MAX_COUNT) {
      throw new HttpError(
        409,
        'ALBUM_LIMIT_REACHED',
        `Un joueur ne peut pas avoir plus de ${ALBUM_MAX_COUNT} albums.`,
      );
    }

    const inserted = await trx
      .insertInto('user_albums')
      .values({ user_id: userId, name })
      .returning(['id', 'name'])
      .executeTakeFirstOrThrow();

    return { album: await loadAlbumDetail(trx, userId, inserted.id) };
  });
}

/** Renomme un album privé ; l'unicité du nom vaut pour le joueur. */
export async function renameAlbum(
  exec: Executor,
  userId: string,
  albumId: string,
  rawName: string,
): Promise<{ album: AlbumDetail }> {
  const name = normalizedAlbumName(rawName);

  return (exec as Kysely<Database>).transaction().execute(async (trx) => {
    await trx
      .selectFrom('user')
      .select('id')
      .where('id', '=', userId)
      .forUpdate()
      .executeTakeFirst();
    await requireOwnedAlbum(trx, userId, albumId);

    const duplicate = await trx
      .selectFrom('user_albums')
      .select('id')
      .where('user_id', '=', userId)
      .where('name', '=', name)
      .where('id', '!=', albumId)
      .executeTakeFirst();
    if (duplicate) {
      throw new HttpError(409, 'ALBUM_NAME_TAKEN', 'Un album porte déjà ce nom.');
    }

    await trx
      .updateTable('user_albums')
      .set({ name, updated_at: new Date() })
      .where('id', '=', albumId)
      .where('user_id', '=', userId)
      .execute();

    return { album: await loadAlbumDetail(trx, userId, albumId) };
  });
}

/** Supprime un album privé ; ses entrées partent par cascade. */
export async function deleteAlbum(
  exec: Executor,
  userId: string,
  albumId: string,
): Promise<{ deleted: boolean }> {
  return (exec as Kysely<Database>).transaction().execute(async (trx) => {
    await requireOwnedAlbum(trx, userId, albumId);
    await trx
      .deleteFrom('user_albums')
      .where('id', '=', albumId)
      .where('user_id', '=', userId)
      .execute();
    return { deleted: true };
  });
}

async function assertReferenceExists(
  exec: Executor,
  category: AlbumCategory,
  refCode: string,
): Promise<void> {
  if (refCode.length === 0) throw referenceNotFound();

  let exists = false;
  switch (category) {
    case 'REGION': {
      const row = await exec
        .selectFrom('ref_regions')
        .select('code')
        .where('code', '=', refCode)
        .executeTakeFirst();
      exists = row !== undefined;
      break;
    }
    case 'DEPARTEMENT': {
      const row = await exec
        .selectFrom('ref_departements')
        .select('code')
        .where('code', '=', refCode)
        .executeTakeFirst();
      exists = row !== undefined;
      break;
    }
    case 'COMMUNE': {
      const row = await exec
        .selectFrom('ref_communes')
        .select('code_insee')
        .where('code_insee', '=', refCode)
        .executeTakeFirst();
      exists = row !== undefined;
      break;
    }
    case 'RUE': {
      if (!/^\d+$/.test(refCode)) break;
      const row = await exec
        .selectFrom('ref_odonymes')
        .select('id')
        .where('id', '=', refCode)
        .executeTakeFirst();
      exists = row !== undefined;
      break;
    }
    case 'MONUMENT': {
      const row = await exec
        .selectFrom('ref_monuments')
        .select('code')
        .where('code', '=', refCode)
        .executeTakeFirst();
      exists = row !== undefined;
      break;
    }
  }

  if (!exists) throw referenceNotFound();
}

/** Ajoute une référence à un album ; un doublon existant est idempotent. */
export async function addEntry(
  exec: Executor,
  userId: string,
  albumId: string,
  category: string,
  refCode: string,
): Promise<{ album: AlbumDetail }> {
  if (!isAlbumCategory(category)) throw referenceNotFound();

  return (exec as Kysely<Database>).transaction().execute(async (trx) => {
    await trx
      .selectFrom('user')
      .select('id')
      .where('id', '=', userId)
      .forUpdate()
      .executeTakeFirst();
    await requireOwnedAlbum(trx, userId, albumId);
    await assertReferenceExists(trx, category, refCode);

    const existing = await trx
      .selectFrom('user_album_entries')
      .select('album_id')
      .where('album_id', '=', albumId)
      .where('category', '=', category)
      .where('ref_code', '=', refCode)
      .executeTakeFirst();

    if (!existing) {
      const countRow = await trx
        .selectFrom('user_album_entries')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('album_id', '=', albumId)
        .executeTakeFirst();
      if (Number(countRow?.count ?? 0) >= ALBUM_MAX_ENTRIES) {
        throw new HttpError(
          409,
          'ALBUM_ENTRY_LIMIT_REACHED',
          `Un album ne peut pas dépasser ${ALBUM_MAX_ENTRIES} entrées.`,
        );
      }

      await trx
        .insertInto('user_album_entries')
        .values({ album_id: albumId, category, ref_code: refCode })
        .execute();

      await trx
        .updateTable('user_albums')
        .set({ updated_at: new Date() })
        .where('id', '=', albumId)
        .where('user_id', '=', userId)
        .execute();
    }

    return { album: await loadAlbumDetail(trx, userId, albumId) };
  });
}

/** Retire une entrée d'un album ; l'absence de l'entrée n'est pas une erreur. */
export async function removeEntry(
  exec: Executor,
  userId: string,
  albumId: string,
  category: string,
  refCode: string,
): Promise<{ album: AlbumDetail }> {
  return (exec as Kysely<Database>).transaction().execute(async (trx) => {
    await requireOwnedAlbum(trx, userId, albumId);

    if (isAlbumCategory(category)) {
      const result = await trx
        .deleteFrom('user_album_entries')
        .where('album_id', '=', albumId)
        .where('category', '=', category)
        .where('ref_code', '=', refCode)
        .executeTakeFirst();
      if (Number(result.numDeletedRows) > 0) {
        await trx
          .updateTable('user_albums')
          .set({ updated_at: new Date() })
          .where('id', '=', albumId)
          .where('user_id', '=', userId)
          .execute();
      }
    }

    return { album: await loadAlbumDetail(trx, userId, albumId) };
  });
}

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
      category: row.category as AlbumCategory,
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
