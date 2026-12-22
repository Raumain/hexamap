import type { AuctionStatus, CardCategory, Database, Rarity } from '@hexamap/db';
import { nextMinimumBid, shouldExtendAuction, validateAuctionDuration } from '@hexamap/shared';
import { type Kysely, sql, type Transaction } from 'kysely';
import { db } from '../db';
import { requireRarity, requireScore } from '../lib/card-fields';
import { HttpError } from '../lib/http-error';
import { invalidatePlayerSeoCache } from '../lib/seo-body-loader';
import { type AuctionsConfig, readAuctionsConfig } from './config';
import { cardNomKey, type Executor, resolveCardNoms } from './draw';
import { emitNotification } from './notifications';
import { recordCardRarityQuest } from './quests';
import { evaluateCadastre, evaluateMecene } from './secrets';

/**
 * Enchères encadrées.
 *
 * Une mise est débitée immédiatement et la mise précédente est remboursée dans
 * la même transaction ; le vendeur n'est crédité qu'au règlement. Toutes les
 * mutations verrouillent l'enchère puis les portefeuilles (`FOR UPDATE`,
 * utilisateurs par `ORDER BY id`) pour interdire tout solde négatif et tout
 * double traitement concurrent. L'horloge est injectable pour les specs.
 */

export interface AuctionCardView {
  category: CardCategory;
  refCode: string;
  rarity: Rarity;
  score: number;
  nom: string;
}

export interface AuctionSellerView {
  id: string;
  pseudo: string | null;
}

export interface AuctionView {
  id: string;
  card: AuctionCardView;
  seller: AuctionSellerView;
  startPrice: number;
  minIncrement: number;
  currentPrice: number | null;
  currentBidderPseudo: string | null;
  bidCount: number;
  status: AuctionStatus;
  endsAt: string;
  /** Montant de la dernière mise du lecteur sur cette enchère, ou `null`. */
  myBid: number | null;
  isSeller: boolean;
  isWinning: boolean;
}

export interface AuctionBidView {
  id: string;
  bidderPseudo: string | null;
  amount: number;
  createdAt: string;
  isViewer: boolean;
}

export interface AuctionListResult {
  enabled: boolean;
  auctions: AuctionView[];
}

export interface AuctionMineResult {
  enabled: boolean;
  selling: AuctionView[];
  bidding: AuctionView[];
  balance: number;
}

export interface AuctionDetailResult {
  auction: AuctionView;
  bids: AuctionBidView[];
}

export interface SettleAuctionsResult {
  sold: number;
  expired: number;
}

export interface CreateAuctionInput {
  userCardId: string;
  startPrice: number;
  minIncrement: number;
  durationHours: number;
}

export interface AuctionFilters {
  rarity?: Rarity;
  category?: CardCategory;
  limit?: number;
  offset?: number;
}

const MS_PER_HOUR = 3_600_000;

function auctionsDisabled(): HttpError {
  return new HttpError(503, 'AUCTIONS_DISABLED', 'Les enchères sont désactivées.');
}

function invalidDuration(config: AuctionsConfig): HttpError {
  return new HttpError(
    422,
    'AUCTION_INVALID_DURATION',
    `La durée doit être un nombre entier compris entre ${config.minDurationHours} et ${config.maxDurationHours} heures.`,
  );
}

function auctionNotFound(): HttpError {
  return new HttpError(404, 'AUCTION_NOT_FOUND', 'Enchère introuvable.');
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

async function inTransaction<T>(
  exec: Executor,
  run: (trx: Transaction<Database>) => Promise<T>,
): Promise<T> {
  // `Transaction` hérite de `Kysely` et surcharge `transaction()` pour lever :
  // seul le drapeau `isTransaction` distingue les deux à l'exécution.
  if (exec.isTransaction) {
    return run(exec as Transaction<Database>);
  }
  return (exec as Kysely<Database>).transaction().execute(run);
}

const AUCTION_SELECT = [
  'ma.id as id',
  'ma.seller_id as sellerId',
  'seller.pseudo as sellerPseudo',
  'uc.id as cardId',
  'uc.category as cardCategory',
  'uc.ref_code as cardRefCode',
  'uc.rarity as cardRarity',
  'uc.score as cardScore',
  'ma.start_price as startPrice',
  'ma.min_increment as minIncrement',
  'ma.current_price as currentPrice',
  'ma.current_bidder_id as currentBidderId',
  'current_bidder.pseudo as currentBidderPseudo',
  'ma.current_bid_id as currentBidId',
  'ma.status as status',
  'ma.ends_at as endsAt',
  'ma.created_at as createdAt',
  'ma.winner_id as winnerId',
  'ma.final_price as finalPrice',
  'ma.settled_at as settledAt',
] as const;

/** Charge les vues d'enchères en lot : noms, compteurs, mise du lecteur. */
async function loadAuctionViews(
  exec: Executor,
  auctionIds: readonly string[],
  viewerId: string,
): Promise<Map<string, AuctionView>> {
  const result = new Map<string, AuctionView>();
  if (auctionIds.length === 0) return result;

  const rows = await exec
    .selectFrom('market_auctions as ma')
    .innerJoin('user as seller', 'seller.id', 'ma.seller_id')
    .leftJoin('user as current_bidder', 'current_bidder.id', 'ma.current_bidder_id')
    .innerJoin('user_cards as uc', 'uc.id', 'ma.user_card_id')
    .select([...AUCTION_SELECT])
    .where('ma.id', 'in', [...auctionIds])
    .execute();

  if (rows.length === 0) return result;

  const ids = rows.map((row) => row.id);
  const noms = await resolveCardNoms(
    exec,
    rows.map((row) => ({ category: row.cardCategory, ref_code: row.cardRefCode })),
  );

  const bidCounts = await exec
    .selectFrom('market_bids')
    .select(['auction_id', exec.fn.countAll<string>().as('count')])
    .where('auction_id', 'in', ids)
    .groupBy('auction_id')
    .execute();
  const countByAuction = new Map(bidCounts.map((row) => [row.auction_id, Number(row.count)]));

  const myBids = await exec
    .selectFrom('market_bids')
    .select(['auction_id', 'amount'])
    .where('auction_id', 'in', ids)
    .where('bidder_id', '=', viewerId)
    .orderBy('auction_id', 'asc')
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .execute();
  const myBidByAuction = new Map<string, number>();
  for (const bid of myBids) {
    if (!myBidByAuction.has(bid.auction_id)) {
      myBidByAuction.set(bid.auction_id, Number(bid.amount));
    }
  }

  for (const row of rows) {
    result.set(row.id, {
      id: row.id,
      card: {
        category: row.cardCategory,
        refCode: row.cardRefCode,
        rarity: requireRarity(row.cardRarity),
        score: requireScore(row.cardScore),
        nom: noms.get(cardNomKey(row.cardCategory, row.cardRefCode)) ?? '',
      },
      seller: { id: row.sellerId, pseudo: row.sellerPseudo },
      startPrice: Number(row.startPrice),
      minIncrement: Number(row.minIncrement),
      currentPrice: row.currentPrice === null ? null : Number(row.currentPrice),
      currentBidderPseudo: row.currentBidderPseudo,
      bidCount: countByAuction.get(row.id) ?? 0,
      status: row.status,
      endsAt: toIso(row.endsAt),
      myBid: myBidByAuction.get(row.id) ?? null,
      isSeller: row.sellerId === viewerId,
      isWinning: row.status === 'OPEN' && row.currentBidderId === viewerId,
    });
  }

  return result;
}

/** Une carte est engagée si elle figure dans une annonce, un troc, un tableau ou une enchère. */
async function isCardEngaged(exec: Executor, cardId: string, sellerId: string): Promise<boolean> {
  const listed = await exec
    .selectFrom('market_listings')
    .select('id')
    .where('user_card_id', '=', cardId)
    .where('status', '=', 'OPEN')
    .executeTakeFirst();
  if (listed) return true;

  const traded = await exec
    .selectFrom('trade_offers')
    .select('id')
    .where('status', '=', 'PENDING')
    .where((eb) =>
      eb.or([eb('offered_card_id', '=', cardId), eb('requested_card_id', '=', cardId)]),
    )
    .executeTakeFirst();
  if (traded) return true;

  const tabled = await exec
    .selectFrom('tableaux')
    .select('id')
    .where((eb) =>
      eb.or([
        eb('region_card_id', '=', cardId),
        eb('departement_card_id', '=', cardId),
        eb('commune_card_id', '=', cardId),
        eb('rue_card_id', '=', cardId),
      ]),
    )
    .executeTakeFirst();
  if (tabled) return true;

  const auctioned = await exec
    .selectFrom('market_auctions')
    .select('id')
    .where('user_card_id', '=', cardId)
    .where('status', '=', 'OPEN')
    .where('seller_id', '=', sellerId)
    .executeTakeFirst();
  return Boolean(auctioned);
}

type AuctionableCard = {
  id: string;
  category: CardCategory;
  ref_code: string;
  rarity: Rarity;
};

/** Carte possédée, non verrouillée et engagée nulle part ailleurs. */
async function lockAuctionableCard(
  trx: Transaction<Database>,
  sellerId: string,
  userCardId: string,
): Promise<AuctionableCard> {
  const card = await trx
    .selectFrom('user_cards')
    .select(['id', 'category', 'ref_code', 'rarity', 'locked', 'user_id'])
    .where('id', '=', userCardId)
    .where('user_id', '=', sellerId)
    .forUpdate()
    .executeTakeFirst();
  if (!card) {
    throw new HttpError(404, 'CARD_NOT_FOUND', 'Carte introuvable.');
  }
  if (card.locked) {
    throw new HttpError(
      409,
      'CARD_LOCKED',
      'Cette carte est déjà verrouillée (vente en cours ou tableau).',
    );
  }
  if (await isCardEngaged(trx, card.id, sellerId)) {
    throw new HttpError(
      409,
      'CARD_ALREADY_ENGAGED',
      'Cette carte est déjà engagée dans une autre opération.',
    );
  }
  if (card.category === 'MONUMENT') {
    throw new HttpError(
      409,
      'MONUMENT_NOT_TRADEABLE',
      'Un monument ne peut pas être mis aux enchères.',
    );
  }
  return { ...card, rarity: requireRarity(card.rarity) };
}

async function assertNotLastCopy(
  trx: Transaction<Database>,
  sellerId: string,
  card: { category: CardCategory; ref_code: string },
): Promise<void> {
  const copies = await trx
    .selectFrom('user_cards')
    .select(trx.fn.countAll<string>().as('count'))
    .where('user_id', '=', sellerId)
    .where('category', '=', card.category)
    .where('ref_code', '=', card.ref_code)
    .executeTakeFirst();
  if (Number(copies?.count ?? 0) <= 1) {
    throw new HttpError(
      409,
      'AUCTION_LAST_COPY_PROTECTED',
      'Vous ne pouvez pas mettre aux enchères votre dernier exemplaire de cette carte.',
    );
  }
}

async function assertActiveAuctionLimit(
  trx: Transaction<Database>,
  sellerId: string,
  maxActive: number,
): Promise<void> {
  const active = await trx
    .selectFrom('market_auctions')
    .select(trx.fn.countAll<string>().as('count'))
    .where('seller_id', '=', sellerId)
    .where('status', '=', 'OPEN')
    .executeTakeFirst();
  if (Number(active?.count ?? 0) >= maxActive) {
    throw new HttpError(
      409,
      'AUCTION_LIMIT_REACHED',
      `Vous ne pouvez pas avoir plus de ${maxActive} enchères actives simultanément.`,
    );
  }
}

async function lockOpenAuctionForBid(
  trx: Transaction<Database>,
  auctionId: string,
  bidderId: string,
  now: Date,
): Promise<AuctionRecord> {
  const auction = await trx
    .selectFrom('market_auctions')
    .selectAll()
    .where('id', '=', auctionId)
    .forUpdate()
    .executeTakeFirst();
  if (!auction) throw auctionNotFound();
  if (auction.status !== 'OPEN' || new Date(auction.ends_at).getTime() <= now.getTime()) {
    throw new HttpError(409, 'AUCTION_NOT_OPEN', "Cette enchère n'est plus ouverte.");
  }
  if (auction.seller_id === bidderId) {
    throw new HttpError(
      409,
      'AUCTION_SELF_BID',
      'Vous ne pouvez pas miser sur votre propre enchère.',
    );
  }
  return auction;
}

type BidderRecord = { id: string; pseudo: string | null; currency: number | null };

async function lockBidParticipants(
  trx: Transaction<Database>,
  auction: { seller_id: string; current_bidder_id: string | null },
  bidderId: string,
  amount: number,
): Promise<BidderRecord> {
  const userIds = [bidderId, auction.seller_id];
  if (auction.current_bidder_id !== null) userIds.push(auction.current_bidder_id);
  const users = await trx
    .selectFrom('user')
    .select(['id', 'pseudo', 'currency'])
    .where('id', 'in', [...new Set(userIds)])
    .orderBy('id')
    .forUpdate()
    .execute();
  const bidder = users.find((u) => u.id === bidderId);
  if (!bidder) {
    throw new HttpError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
  }
  if (Number(bidder.currency ?? 0) < amount) {
    throw new HttpError(409, 'INSUFFICIENT_FUNDS', 'Solde insuffisant pour cette mise.');
  }
  return bidder;
}

async function applyBidLedger(
  trx: Transaction<Database>,
  auction: {
    id: string;
    current_bidder_id: string | null;
    current_bid_id: string | null;
    current_price: number | null;
  },
  bidderId: string,
  amount: number,
  bidId: string,
): Promise<void> {
  await trx
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) - ${amount}` })
    .where('id', '=', bidderId)
    .execute();
  await trx
    .insertInto('currency_ledger')
    .values({
      user_id: bidderId,
      delta: -amount,
      reason: `AUCTION_BID:${auction.id}:${bidId}`,
    })
    .execute();

  if (
    auction.current_bidder_id === null ||
    auction.current_bid_id === null ||
    auction.current_price === null
  ) {
    return;
  }
  const previousAmount = Number(auction.current_price);
  await trx
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) + ${previousAmount}` })
    .where('id', '=', auction.current_bidder_id)
    .execute();
  await trx
    .insertInto('currency_ledger')
    .values({
      user_id: auction.current_bidder_id,
      delta: previousAmount,
      reason: `AUCTION_REFUND:${auction.id}:${auction.current_bid_id}`,
    })
    .execute();
}

async function loadAuctionViewOrThrow(
  exec: Executor,
  auctionId: string,
  viewerId: string,
): Promise<AuctionView> {
  const views = await loadAuctionViews(exec, [auctionId], viewerId);
  const view = views.get(auctionId);
  if (!view) throw auctionNotFound();
  return view;
}

interface AuctionRecord {
  id: string;
  seller_id: string;
  user_card_id: string;
  start_price: number;
  min_increment: number;
  current_price: number | null;
  current_bidder_id: string | null;
  current_bid_id: string | null;
  status: AuctionStatus;
  ends_at: Date;
  created_at: Date;
  winner_id: string | null;
  final_price: number | null;
  settled_at: Date | null;
}

async function settleOne(
  trx: Transaction<Database>,
  auction: AuctionRecord,
  now: Date,
): Promise<'sold' | 'expired'> {
  const sellerId = auction.seller_id;

  if (
    auction.current_bidder_id === null ||
    auction.current_bid_id === null ||
    auction.current_price === null
  ) {
    await trx
      .updateTable('market_auctions')
      .set({ status: 'EXPIRED', settled_at: now })
      .where('id', '=', auction.id)
      .execute();
    await trx
      .updateTable('user_cards')
      .set({ locked: false })
      .where('id', '=', auction.user_card_id)
      .where('user_id', '=', sellerId)
      .execute();
    return 'expired';
  }

  const winnerId = auction.current_bidder_id;
  const finalPrice = Number(auction.current_price);

  const card = await trx
    .selectFrom('user_cards')
    .selectAll()
    .where('id', '=', auction.user_card_id)
    .forUpdate()
    .executeTakeFirst();

  if (!card || card.user_id !== sellerId) {
    await trx
      .updateTable('market_auctions')
      .set({ status: 'EXPIRED', settled_at: now })
      .where('id', '=', auction.id)
      .execute();
    if (card) {
      await trx
        .updateTable('user_cards')
        .set({ locked: false })
        .where('id', '=', card.id)
        .execute();
    }
    return 'expired';
  }

  // La création d'enchère refuse déjà `MONUMENT` : une carte vendue ici est
  // toujours une carte de jeu, donc porte une rareté (invariant `0044`).
  const rarity = requireRarity(card.rarity);

  const users = await trx
    .selectFrom('user')
    .select(['id', 'pseudo', 'currency'])
    .where('id', 'in', [winnerId, sellerId])
    .orderBy('id')
    .forUpdate()
    .execute();
  const winner = users.find((u) => u.id === winnerId);
  const seller = users.find((u) => u.id === sellerId);
  if (!winner || !seller) {
    throw new HttpError(409, 'AUCTION_PARTICIPANT_MISSING', 'Participant introuvable.');
  }

  await trx
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) + ${finalPrice}` })
    .where('id', '=', sellerId)
    .execute();
  await trx
    .insertInto('currency_ledger')
    .values({
      user_id: sellerId,
      delta: finalPrice,
      reason: `AUCTION_SALE:${auction.id}`,
    })
    .execute();

  const noms = await resolveCardNoms(trx, [{ category: card.category, ref_code: card.ref_code }]);
  const cardName = noms.get(cardNomKey(card.category, card.ref_code));

  await emitNotification(trx, {
    userId: sellerId,
    kind: 'AUCTION_SOLD',
    ref: `auction:${auction.id}:${sellerId}`,
    payload: {
      auctionId: auction.id,
      price: finalPrice,
      buyerPseudo: winner.pseudo,
      ...(cardName ? { cardName } : {}),
      rarity: rarity,
    },
  });
  await emitNotification(trx, {
    userId: winnerId,
    kind: 'AUCTION_WON',
    ref: `auction:${auction.id}:${winnerId}`,
    payload: {
      auctionId: auction.id,
      price: finalPrice,
      sellerPseudo: seller.pseudo,
      ...(cardName ? { cardName } : {}),
      rarity: rarity,
    },
  });

  await trx
    .updateTable('user_cards')
    .set({ user_id: winnerId, locked: false, source: 'MARKET' })
    .where('id', '=', card.id)
    .execute();
  await recordCardRarityQuest(trx, winnerId, rarity);

  await evaluateCadastre(trx, winnerId);
  await evaluateMecene(trx, sellerId, { rarity: rarity, price: finalPrice });

  await trx
    .updateTable('market_auctions')
    .set({
      status: 'SOLD',
      winner_id: winnerId,
      final_price: finalPrice,
      settled_at: now,
    })
    .where('id', '=', auction.id)
    .execute();

  return 'sold';
}

/**
 * Règle les enchères `OPEN` échues (`ends_at <= now`), une transaction par
 * enchère, sous `FOR UPDATE SKIP LOCKED`. Idempotent : un second passage ne
 * trouve plus de ligne `OPEN` et ne touche ni solde ni notification.
 */
export async function settleDueAuctions(
  exec: Executor,
  now: Date = new Date(),
): Promise<SettleAuctionsResult> {
  const config = await readAuctionsConfig(exec);
  if (!config.enabled) return { sold: 0, expired: 0 };

  let sold = 0;
  let expired = 0;

  for (;;) {
    const outcome = await inTransaction(exec, async (trx) => {
      const auction = await trx
        .selectFrom('market_auctions')
        .selectAll()
        .where('status', '=', 'OPEN')
        .where('ends_at', '<=', now)
        .orderBy('ends_at', 'asc')
        .orderBy('id', 'asc')
        .forUpdate()
        .skipLocked()
        .executeTakeFirst();
      if (!auction) return null;
      return settleOne(trx, auction, now);
    });

    if (outcome === null) break;
    if (outcome === 'sold') {
      sold += 1;
      // Une carte adjugée a changé de propriétaire : la page partagée et son
      // image OG en cache ne doivent plus afficher le vendeur.
      invalidatePlayerSeoCache();
    } else expired += 1;
  }

  return { sold, expired };
}

/** Crée une enchère sur une carte possédée au moins en double par le vendeur. */
export async function createAuction(
  exec: Executor,
  sellerId: string,
  input: CreateAuctionInput,
  now: Date = new Date(),
): Promise<AuctionView> {
  return inTransaction(exec, async (trx) => {
    const config = await readAuctionsConfig(trx);
    if (!config.enabled) throw auctionsDisabled();
    if (!validateAuctionDuration(input.durationHours, config)) throw invalidDuration(config);

    const card = await lockAuctionableCard(trx, sellerId, input.userCardId);
    if (card.category === 'MONUMENT') {
      throw new HttpError(
        409,
        'MONUMENT_NOT_TRADEABLE',
        'Un monument ne peut pas être mis aux enchères.',
      );
    }
    await assertNotLastCopy(trx, sellerId, card);
    await assertActiveAuctionLimit(trx, sellerId, config.maxActivePerSeller);

    const endsAt = new Date(now.getTime() + input.durationHours * MS_PER_HOUR);
    const inserted = await trx
      .insertInto('market_auctions')
      .values({
        seller_id: sellerId,
        user_card_id: card.id,
        start_price: input.startPrice,
        min_increment: input.minIncrement,
        current_price: null,
        current_bidder_id: null,
        current_bid_id: null,
        status: 'OPEN',
        ends_at: endsAt,
        created_at: now,
        winner_id: null,
        final_price: null,
        settled_at: null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    await trx.updateTable('user_cards').set({ locked: true }).where('id', '=', card.id).execute();

    return loadAuctionViewOrThrow(trx, inserted.id, sellerId);
  });
}

/** Place une mise : débite l'enchérisseur, rembourse le précédent, prolonge si anti-snipe. */
export async function placeBid(
  exec: Executor,
  auctionId: string,
  bidderId: string,
  amount: number,
  now: Date = new Date(),
): Promise<{ auction: AuctionView; balance: number }> {
  return inTransaction(exec, async (trx) => {
    const config = await readAuctionsConfig(trx);
    if (!config.enabled) throw auctionsDisabled();

    const auction = await lockOpenAuctionForBid(trx, auctionId, bidderId, now);
    const minimum = nextMinimumBid(
      Number(auction.start_price),
      auction.current_price === null ? null : Number(auction.current_price),
      Number(auction.min_increment),
    );
    if (!Number.isInteger(amount) || amount < minimum) {
      throw new HttpError(409, 'AUCTION_BID_TOO_LOW', `La mise minimale est de ${minimum} écus.`);
    }

    await lockBidParticipants(trx, auction, bidderId, amount);

    const bid = await trx
      .insertInto('market_bids')
      .values({
        auction_id: auctionId,
        bidder_id: bidderId,
        amount,
        created_at: now,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    await applyBidLedger(trx, auction, bidderId, amount, bid.id);

    const endsAt = new Date(auction.ends_at);
    const nextEndsAt = shouldExtendAuction(endsAt, now, config.antiSnipeSeconds)
      ? new Date(endsAt.getTime() + config.antiSnipeSeconds * 1000)
      : endsAt;

    await trx
      .updateTable('market_auctions')
      .set({
        current_price: amount,
        current_bidder_id: bidderId,
        current_bid_id: bid.id,
        ends_at: nextEndsAt,
      })
      .where('id', '=', auctionId)
      .execute();

    const finalBalance = await trx
      .selectFrom('user')
      .select('currency')
      .where('id', '=', bidderId)
      .executeTakeFirstOrThrow();

    const view = await loadAuctionViewOrThrow(trx, auctionId, bidderId);
    return { auction: view, balance: Number(finalBalance.currency ?? 0) };
  });
}

/** Annule une enchère sans aucune mise ; le vendeur seul le peut. */
export async function cancelAuction(
  exec: Executor,
  auctionId: string,
  sellerId: string,
  now: Date = new Date(),
): Promise<{ cancelled: true }> {
  return inTransaction(exec, async (trx) => {
    const config = await readAuctionsConfig(trx);
    if (!config.enabled) throw auctionsDisabled();

    const auction = await trx
      .selectFrom('market_auctions')
      .selectAll()
      .where('id', '=', auctionId)
      .forUpdate()
      .executeTakeFirst();
    if (!auction) throw auctionNotFound();
    if (auction.seller_id !== sellerId) {
      throw new HttpError(403, 'NOT_AUCTION_OWNER', "Vous n'êtes pas le vendeur de cette enchère.");
    }
    if (auction.status !== 'OPEN') {
      throw new HttpError(409, 'AUCTION_NOT_OPEN', "Cette enchère n'est plus ouverte.");
    }

    let hasBid = auction.current_bid_id !== null;
    if (!hasBid) {
      const bid = await trx
        .selectFrom('market_bids')
        .select('id')
        .where('auction_id', '=', auctionId)
        .limit(1)
        .executeTakeFirst();
      hasBid = Boolean(bid);
    }
    if (hasBid) {
      throw new HttpError(
        409,
        'AUCTION_HAS_BIDS',
        'Cette enchère a déjà reçu une mise : elle ne peut pas être annulée.',
      );
    }

    await trx
      .updateTable('market_auctions')
      .set({ status: 'CANCELLED', settled_at: now })
      .where('id', '=', auctionId)
      .execute();
    await trx
      .updateTable('user_cards')
      .set({ locked: false })
      .where('id', '=', auction.user_card_id)
      .where('user_id', '=', sellerId)
      .execute();

    return { cancelled: true as const };
  });
}

/** Enchères ouvertes triées par clôture croissante, après règlement paresseux. */
export async function listOpenAuctions(
  exec: Executor,
  viewerId: string,
  now: Date = new Date(),
  filters: AuctionFilters = {},
): Promise<AuctionListResult> {
  const config = await readAuctionsConfig(exec);
  if (!config.enabled) return { enabled: false, auctions: [] };

  await settleDueAuctions(exec, now);

  const safeLimit = Math.min(Math.max(Math.trunc(filters.limit ?? 20), 1), 100);
  const safeOffset = Math.max(Math.trunc(filters.offset ?? 0), 0);

  let query = exec
    .selectFrom('market_auctions as ma')
    .innerJoin('user_cards as uc', 'uc.id', 'ma.user_card_id')
    .select('ma.id as id')
    .where('ma.status', '=', 'OPEN')
    .where('ma.ends_at', '>', now);
  if (filters.category !== undefined) {
    query = query.where('uc.category', '=', filters.category);
  }
  if (filters.rarity !== undefined) {
    query = query.where('uc.rarity', '=', filters.rarity);
  }

  const rows = await query
    .orderBy('ma.ends_at', 'asc')
    .orderBy('ma.id', 'asc')
    .limit(safeLimit)
    .offset(safeOffset)
    .execute();

  const views = await loadAuctionViews(
    exec,
    rows.map((row) => row.id),
    viewerId,
  );
  const auctions = rows
    .map((row) => views.get(row.id))
    .filter((view): view is AuctionView => view !== undefined);

  return { enabled: true, auctions };
}

/** Enchères créées par le joueur, celles où il a misé, et son solde. */
export async function getMyAuctions(
  exec: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<AuctionMineResult> {
  const config = await readAuctionsConfig(exec);
  if (!config.enabled) {
    return { enabled: false, selling: [], bidding: [], balance: 0 };
  }

  await settleDueAuctions(exec, now);

  const sellingRows = await exec
    .selectFrom('market_auctions')
    .select('id')
    .where('seller_id', '=', userId)
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(50)
    .execute();

  const betAuctionRows = await exec
    .selectFrom('market_bids')
    .select('auction_id')
    .where('bidder_id', '=', userId)
    .groupBy('auction_id')
    .execute();
  const betAuctionIds = [...new Set(betAuctionRows.map((row) => row.auction_id))];
  const bettingRows =
    betAuctionIds.length === 0
      ? []
      : await exec
          .selectFrom('market_auctions')
          .select('id')
          .where('id', 'in', betAuctionIds)
          .orderBy('created_at', 'desc')
          .orderBy('id', 'desc')
          .limit(50)
          .execute();

  const allIds = [
    ...new Set([...sellingRows.map((row) => row.id), ...bettingRows.map((row) => row.id)]),
  ];
  const views = await loadAuctionViews(exec, allIds, userId);

  const balanceRow = await exec
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirst();

  return {
    enabled: true,
    selling: sellingRows
      .map((row) => views.get(row.id))
      .filter((view): view is AuctionView => view !== undefined),
    bidding: bettingRows
      .map((row) => views.get(row.id))
      .filter((view): view is AuctionView => view !== undefined),
    balance: Number(balanceRow?.currency ?? 0),
  };
}

/** Détail d'une enchère et ses 20 dernières mises. */
export async function getAuction(
  exec: Executor,
  auctionId: string,
  viewerId: string,
  now: Date = new Date(),
): Promise<AuctionDetailResult> {
  const config = await readAuctionsConfig(exec);
  if (!config.enabled) throw auctionsDisabled();

  await settleDueAuctions(exec, now);

  const views = await loadAuctionViews(exec, [auctionId], viewerId);
  const auction = views.get(auctionId);
  if (!auction) throw auctionNotFound();

  const bidRows = await exec
    .selectFrom('market_bids as b')
    .innerJoin('user as u', 'u.id', 'b.bidder_id')
    .select([
      'b.id as id',
      'b.bidder_id as bidderId',
      'u.pseudo as bidderPseudo',
      'b.amount as amount',
      'b.created_at as createdAt',
    ])
    .where('b.auction_id', '=', auctionId)
    .orderBy('b.created_at', 'desc')
    .orderBy('b.id', 'desc')
    .limit(20)
    .execute();

  const bids: AuctionBidView[] = bidRows.map((row) => ({
    id: row.id,
    bidderPseudo: row.bidderPseudo,
    amount: Number(row.amount),
    createdAt: toIso(row.createdAt),
    isViewer: row.bidderId === viewerId,
  }));

  return { auction, bids };
}

/** Enchères ouvertes pour la route : règlement paresseux puis lecture. */
export async function listOpenAuctionsForUser(
  viewerId: string,
  now: Date,
  filters: AuctionFilters = {},
): Promise<AuctionListResult> {
  await settleDueAuctions(db, now);
  return listOpenAuctions(db, viewerId, now, filters);
}

/** Enchères du joueur pour la route : règlement paresseux puis lecture. */
export async function getMyAuctionsForUser(userId: string, now: Date): Promise<AuctionMineResult> {
  await settleDueAuctions(db, now);
  return getMyAuctions(db, userId, now);
}

/** Création d'enchère pour la route : règlement préalable puis transaction. */
export async function createAuctionForUser(
  sellerId: string,
  input: CreateAuctionInput,
  now: Date,
): Promise<AuctionView> {
  await settleDueAuctions(db, now);
  return db.transaction().execute((trx) => createAuction(trx, sellerId, input, now));
}

/** Détail d'une enchère pour la route. */
export async function getAuctionForUser(
  auctionId: string,
  viewerId: string,
  now: Date,
): Promise<AuctionDetailResult> {
  return getAuction(db, auctionId, viewerId, now);
}

/** Mise sur une enchère pour la route : règlement préalable puis transaction. */
export async function placeBidForUser(
  auctionId: string,
  bidderId: string,
  amount: number,
  now: Date,
): Promise<{ auction: AuctionView; balance: number }> {
  await settleDueAuctions(db, now);
  return db.transaction().execute((trx) => placeBid(trx, auctionId, bidderId, amount, now));
}

/** Annulation d'enchère pour la route : règlement préalable puis transaction. */
export async function cancelAuctionForUser(
  auctionId: string,
  sellerId: string,
  now: Date,
): Promise<{ cancelled: true }> {
  await settleDueAuctions(db, now);
  return db.transaction().execute((trx) => cancelAuction(trx, auctionId, sellerId, now));
}
