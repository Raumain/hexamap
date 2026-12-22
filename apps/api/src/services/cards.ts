import type { CardCategory, Rarity } from '@hexamap/db';
import { CATEGORY, RARITY } from '@hexamap/shared';
import { db } from '../db';
import { loadCardBadgeList, loadCardBadges, resolveCardDetail } from './card-detail';
import { loadChronique } from './chronique';
import { cardNomKey, resolveCardAssets, resolveCardNoms, resolveCardPostalCodes } from './draw';
import { loadEngagedCardIds } from './engagement';
import { secretTitle } from './secrets';
import { loadUsedInTableaux } from './tableau-score';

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

  const noms = await resolveCardNoms(db, rows);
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

  const items = rows.map((r) => {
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

  return { items, total };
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
