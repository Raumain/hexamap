import type { CardCategory, Rarity } from '@hexamap/db';
import { sql } from '@hexamap/db';
import {
  isWishlistCategory,
  type WishlistCategory,
  type WishlistEntry,
  type WishlistMatch,
  type WishlistView,
} from '@hexamap/shared';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { readWishlistConfig } from './config';
import { cardNomKey, type Executor } from './draw';
import { emitNotifications, type NotificationInput } from './notifications';

interface ResolvedReference {
  nom: string;
  rarity: Rarity | null;
}

function invalidCategory(): HttpError {
  return new HttpError(422, 'WISHLIST_INVALID_CATEGORY', 'Catégorie de souhait invalide.');
}

function referenceNotFound(): HttpError {
  return new HttpError(404, 'WISHLIST_REFERENCE_NOT_FOUND', 'Référence de carte introuvable.');
}

function limitReached(): HttpError {
  return new HttpError(409, 'WISHLIST_LIMIT_REACHED', 'Votre liste de souhaits est pleine.');
}

/** Résout une référence dans le référentiel de sa catégorie, ou `null`. */
export async function resolveWishlistReference(
  exec: Executor,
  category: WishlistCategory,
  refCode: string,
): Promise<ResolvedReference | null> {
  if (category === 'REGION') {
    const row = await exec
      .selectFrom('ref_regions')
      .select('nom')
      .where('code', '=', refCode)
      .executeTakeFirst();
    return row ? { nom: row.nom, rarity: null } : null;
  }
  if (category === 'DEPARTEMENT') {
    const row = await exec
      .selectFrom('ref_departements')
      .select('nom')
      .where('code', '=', refCode)
      .executeTakeFirst();
    return row ? { nom: row.nom, rarity: null } : null;
  }
  if (category === 'COMMUNE') {
    const row = await exec
      .selectFrom('ref_communes')
      .select(['nom', 'rarete'])
      .where('code_insee', '=', refCode)
      .executeTakeFirst();
    return row ? { nom: row.nom, rarity: row.rarete } : null;
  }
  // `ref_odonymes.id` est un `bigserial` : un code non numérique est une
  // référence introuvable, jamais une erreur de cast PostgreSQL.
  if (!/^\d{1,18}$/.test(refCode)) return null;
  const row = await exec
    .selectFrom('ref_odonymes')
    .select(['nom_affichage', 'rarete'])
    .where('id', '=', refCode)
    .executeTakeFirst();
  return row ? { nom: row.nom_affichage, rarity: row.rarete } : null;
}

const NUMERIC_REF = /^\d{1,18}$/;

/** Une référence résolue, indexée par `cardNomKey(category, code)`. */
type ReferenceEntry = readonly [key: string, reference: ResolvedReference];

/** Les références d'une catégorie, en une seule requête groupée. */
async function referencesOfCategory(
  exec: Executor,
  category: WishlistCategory,
  codes: string[],
): Promise<ReferenceEntry[]> {
  switch (category) {
    case 'REGION': {
      const rows = await exec
        .selectFrom('ref_regions')
        .select(['code', 'nom'])
        .where('code', 'in', codes)
        .execute();
      return rows.map(
        (row) => [cardNomKey('REGION', row.code), { nom: row.nom, rarity: null }] as ReferenceEntry,
      );
    }
    case 'DEPARTEMENT': {
      const rows = await exec
        .selectFrom('ref_departements')
        .select(['code', 'nom'])
        .where('code', 'in', codes)
        .execute();
      return rows.map(
        (row) =>
          [cardNomKey('DEPARTEMENT', row.code), { nom: row.nom, rarity: null }] as ReferenceEntry,
      );
    }
    case 'COMMUNE': {
      const rows = await exec
        .selectFrom('ref_communes')
        .select(['code_insee', 'nom', 'rarete'])
        .where('code_insee', 'in', codes)
        .execute();
      return rows.map(
        (row) =>
          [
            cardNomKey('COMMUNE', row.code_insee),
            { nom: row.nom, rarity: row.rarete },
          ] as ReferenceEntry,
      );
    }
    case 'RUE': {
      // `ref_odonymes.id` est un `bigserial` : un code non numérique est une
      // référence introuvable, jamais une erreur de cast PostgreSQL.
      const numericCodes = codes.filter((code) => NUMERIC_REF.test(code));
      if (numericCodes.length === 0) return [];
      const rows = await exec
        .selectFrom('ref_odonymes')
        .select(['id', 'nom_affichage', 'rarete'])
        .where('id', 'in', numericCodes)
        .execute();
      return rows.map(
        (row) =>
          [
            cardNomKey('RUE', row.id),
            { nom: row.nom_affichage, rarity: row.rarete },
          ] as ReferenceEntry,
      );
    }
  }
}

/**
 * Résout par lots les références d'une liste de souhaits : au plus une requête
 * `where … in (…)` par catégorie présente, résultat indexé par `cardNomKey`.
 */
async function resolveWishlistReferences(
  exec: Executor,
  refs: ReadonlyArray<{ category: WishlistCategory; refCode: string }>,
): Promise<Map<string, ResolvedReference>> {
  const result = new Map<string, ResolvedReference>();
  const byCategory = new Map<WishlistCategory, Set<string>>();
  for (const ref of refs) {
    const codes = byCategory.get(ref.category) ?? new Set<string>();
    codes.add(ref.refCode);
    byCategory.set(ref.category, codes);
  }

  for (const [category, codes] of byCategory) {
    if (codes.size === 0) continue;
    for (const [key, reference] of await referencesOfCategory(exec, category, [...codes])) {
      result.set(key, reference);
    }
  }

  return result;
}

/** Liste les souhaits d'un joueur, avec le plafond courant. */
export async function getWishlist(exec: Executor, userId: string): Promise<WishlistView> {
  const config = await readWishlistConfig(exec);
  const rows = await exec
    .selectFrom('wanted_cards')
    .select(['category', 'ref_code', 'created_at'])
    .where('user_id', '=', userId)
    .orderBy('created_at', 'desc')
    .orderBy('category', 'asc')
    .orderBy('ref_code', 'asc')
    .execute();

  const validRows: Array<{ category: WishlistCategory; ref_code: string; created_at: Date }> = [];
  for (const row of rows) {
    if (!isWishlistCategory(row.category)) continue;
    validRows.push({ category: row.category, ref_code: row.ref_code, created_at: row.created_at });
  }

  const references = await resolveWishlistReferences(
    exec,
    validRows.map((row) => ({ category: row.category, refCode: row.ref_code })),
  );

  const items: WishlistEntry[] = [];
  for (const row of validRows) {
    const reference = references.get(cardNomKey(row.category, row.ref_code));
    if (!reference) continue;
    items.push({
      category: row.category,
      refCode: row.ref_code,
      nom: reference.nom,
      rarity: reference.rarity,
      createdAt: row.created_at.toISOString(),
    });
  }

  return { items, limit: config.max };
}

/**
 * Ajoute une référence aux souhaits. Le doublon est idempotent (même succès,
 * aucune nouvelle ligne) ; la limite est vérifiée avant l'insertion et relue
 * dans `game_config`.
 */
export async function addWishlistItem(
  exec: Executor,
  userId: string,
  rawCategory: string,
  refCode: string,
  now: Date = new Date(),
): Promise<{ added: boolean; item: WishlistEntry }> {
  if (!isWishlistCategory(rawCategory)) throw invalidCategory();
  const category: WishlistCategory = rawCategory;

  const reference = await resolveWishlistReference(exec, category, refCode);
  if (!reference) throw referenceNotFound();

  const existing = await exec
    .selectFrom('wanted_cards')
    .select('created_at')
    .where('user_id', '=', userId)
    .where('category', '=', category)
    .where('ref_code', '=', refCode)
    .executeTakeFirst();

  if (existing) {
    return {
      added: false,
      item: {
        category,
        refCode,
        nom: reference.nom,
        rarity: reference.rarity,
        createdAt: existing.created_at.toISOString(),
      },
    };
  }

  const config = await readWishlistConfig(exec);
  const countRow = await exec
    .selectFrom('wanted_cards')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .executeTakeFirst();
  const count = Number(countRow?.total ?? 0);
  if (count >= config.max) throw limitReached();

  const inserted = await exec
    .insertInto('wanted_cards')
    .values({ user_id: userId, category, ref_code: refCode, created_at: now })
    .onConflict((oc) => oc.columns(['user_id', 'category', 'ref_code']).doNothing())
    .returning('created_at')
    .executeTakeFirst();

  if (!inserted) {
    // Course entre deux ajouts simultanés : le doublon reste idempotent.
    return {
      added: false,
      item: {
        category,
        refCode,
        nom: reference.nom,
        rarity: reference.rarity,
        createdAt: now.toISOString(),
      },
    };
  }

  return {
    added: true,
    item: {
      category,
      refCode,
      nom: reference.nom,
      rarity: reference.rarity,
      createdAt: inserted.created_at.toISOString(),
    },
  };
}

/** Retire une référence des souhaits ; absent, l'appel reste sans erreur. */
export async function removeWishlistItem(
  exec: Executor,
  userId: string,
  rawCategory: string,
  refCode: string,
): Promise<{ removed: boolean }> {
  if (!isWishlistCategory(rawCategory)) throw invalidCategory();
  const deleted = await exec
    .deleteFrom('wanted_cards')
    .where('user_id', '=', userId)
    .where('category', '=', rawCategory)
    .where('ref_code', '=', refCode)
    .executeTakeFirst();
  return { removed: Number(deleted.numDeletedRows) > 0 };
}

async function acceptedFriendIds(exec: Executor, userId: string): Promise<string[]> {
  const rows = await exec
    .selectFrom('friendships')
    .select(['requester_id', 'addressee_id'])
    .where('status', '=', 'ACCEPTED')
    .where((eb) => eb.or([eb('requester_id', '=', userId), eb('addressee_id', '=', userId)]))
    .execute();

  const friendIds = new Set<string>();
  for (const row of rows) {
    friendIds.add(row.requester_id === userId ? row.addressee_id : row.requester_id);
  }
  if (friendIds.size === 0) return [];

  const blocks = await exec
    .selectFrom('blocks')
    .select(['blocker_id', 'blocked_id'])
    .where((eb) => eb.or([eb('blocker_id', '=', userId), eb('blocked_id', '=', userId)]))
    .execute();
  for (const block of blocks) {
    if (block.blocker_id === userId) friendIds.delete(block.blocked_id);
    if (block.blocked_id === userId) friendIds.delete(block.blocker_id);
  }

  return [...friendIds];
}

interface MatchRow {
  user_id: string;
  category: WishlistCategory;
  ref_code: string;
  copies: number;
}

/**
 * Amis acceptés qui possèdent au moins deux exemplaires libres d'une référence
 * souhaitée. Une copie libre n'est ni verrouillée, ni en annonce ouverte, ni
 * engagée dans un troc en attente.
 *
 * Écart assumé : la matrice souhaits × amis tient en **une** instruction `sql`
 * brute, comme `listCraftGroups` (Atelier). Le `count(*) filter (where …)` et
 * les deux `exists` corrélés par copie s'expriment mal via le constructeur
 * typé ; les paramètres passent par `sql`, jamais par concaténation.
 */
export async function findWishMatches(exec: Executor, userId: string): Promise<WishlistMatch[]> {
  const friendIds = await acceptedFriendIds(exec, userId);
  if (friendIds.length === 0) return [];

  const wishes = await getWishlist(exec, userId);
  if (wishes.items.length === 0) return [];

  const friendsRows = await exec
    .selectFrom('user')
    .select(['id', 'pseudo', 'name'])
    .where('id', 'in', friendIds)
    .execute();
  const pseudoById = new Map(friendsRows.map((row) => [row.id, row.pseudo ?? row.name] as const));
  const wishesByKey = new Map(
    wishes.items.map((wish) => [cardNomKey(wish.category, wish.refCode), wish] as const),
  );

  const result = await sql<MatchRow>`
    with friend_cards as (
      select uc.id, uc.user_id, uc.category, uc.ref_code,
        (
          not uc.locked
          and not exists (
            select 1 from market_listings ml
            where ml.user_card_id = uc.id and ml.status = 'OPEN'
          )
          and not exists (
            select 1 from trade_offers t
            where t.status = 'PENDING'
              and (t.offered_card_id = uc.id or t.requested_card_id = uc.id)
          )
        ) as free
      from user_cards uc
      where uc.user_id in (${sql.join(friendIds)})
    )
    select fc.user_id, fc.category, fc.ref_code,
      (count(*) filter (where fc.free))::int as copies
    from friend_cards fc
    join wanted_cards wc
      on wc.user_id = ${userId}
      and wc.category = fc.category
      and wc.ref_code = fc.ref_code
    group by fc.user_id, fc.category, fc.ref_code
    having (count(*) filter (where fc.free)) >= 2
  `.execute(exec);

  const matches: WishlistMatch[] = [];
  for (const row of result.rows) {
    const wish = wishesByKey.get(cardNomKey(row.category, row.ref_code));
    if (!wish) continue;
    matches.push({
      category: wish.category,
      refCode: wish.refCode,
      nom: wish.nom,
      friendId: row.user_id,
      pseudo: pseudoById.get(row.user_id) ?? 'un ami',
      copies: row.copies,
    });
  }

  return matches.sort(
    (a, b) =>
      a.nom.localeCompare(b.nom, 'fr') ||
      a.category.localeCompare(b.category) ||
      a.refCode.localeCompare(b.refCode) ||
      a.pseudo.localeCompare(b.pseudo, 'fr') ||
      a.friendId.localeCompare(b.friendId),
  );
}

export interface WishlistListingInput {
  id: string;
  sellerId: string;
  category: CardCategory;
  refCode: string;
  price: number;
  cardName?: string;
  rarity?: Rarity;
}

/**
 * À la création d'une annonce `OPEN`, notifie les joueurs qui attendent cette
 * référence, hors vendeur et hors blocage. L'interrupteur `WISHLIST_ALERTS_ENABLED`
 * coupe l'émission sans couper le CRUD des souhaits.
 */
export async function notifyWishlistMatchesForListing(
  exec: Executor,
  listing: WishlistListingInput,
): Promise<void> {
  const config = await readWishlistConfig(exec);
  if (!config.alertsEnabled) return;

  const wanted = await exec
    .selectFrom('wanted_cards')
    .select('user_id')
    .where('category', '=', listing.category)
    .where('ref_code', '=', listing.refCode)
    .where('user_id', '!=', listing.sellerId)
    .execute();
  if (wanted.length === 0) return;

  const blocks = await exec
    .selectFrom('blocks')
    .select(['blocker_id', 'blocked_id'])
    .where((eb) =>
      eb.or([eb('blocker_id', '=', listing.sellerId), eb('blocked_id', '=', listing.sellerId)]),
    )
    .execute();
  const blockedIds = new Set<string>();
  for (const block of blocks) {
    if (block.blocker_id === listing.sellerId) blockedIds.add(block.blocked_id);
    if (block.blocked_id === listing.sellerId) blockedIds.add(block.blocker_id);
  }

  const seller = await exec
    .selectFrom('user')
    .select(['pseudo', 'name'])
    .where('id', '=', listing.sellerId)
    .executeTakeFirst();

  const inputs: NotificationInput[] = [];
  for (const row of wanted) {
    if (blockedIds.has(row.user_id)) continue;
    inputs.push({
      userId: row.user_id,
      kind: 'WISHLIST_MATCH',
      ref: listing.id,
      payload: {
        listingId: listing.id,
        category: listing.category,
        refCode: listing.refCode,
        cardName: listing.cardName ?? null,
        rarity: listing.rarity ?? null,
        price: listing.price,
        sellerId: listing.sellerId,
        sellerPseudo: seller?.pseudo ?? seller?.name ?? null,
        link: '/market',
      },
    });
  }
  await emitNotifications(exec, inputs);
}

/** Souhaits du joueur pour la route. */
export async function getWishlistForUser(userId: string): Promise<WishlistView> {
  return getWishlist(db, userId);
}

/** Ajout d'un souhait pour la route, dans sa transaction. */
export async function addWishlistItemForUser(
  userId: string,
  rawCategory: string,
  refCode: string,
): Promise<{ added: boolean; item: WishlistEntry }> {
  return db.transaction().execute((trx) => addWishlistItem(trx, userId, rawCategory, refCode));
}

/** Retrait d'un souhait pour la route. */
export async function removeWishlistItemForUser(
  userId: string,
  rawCategory: string,
  refCode: string,
): Promise<{ removed: boolean }> {
  return removeWishlistItem(db, userId, rawCategory, refCode);
}

/** Correspondances d'amis pour la route. */
export async function findWishMatchesForUser(userId: string): Promise<WishlistMatch[]> {
  return findWishMatches(db, userId);
}
