import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { HttpError } from '@hexamap/api/lib/http-error';
import { runAuctionSweep, startAuctionScheduler } from '@hexamap/api/services/auction-scheduler';
import { createAuction, placeBid, settleDueAuctions } from '@hexamap/api/services/auctions';
import { createDb, runMigrations } from '@hexamap/db';
import {
  AUCTION_DEFAULT_ANTISNIPE_SECONDS,
  AUCTION_DEFAULT_MAX_ACTIVE,
  AUCTION_DEFAULT_MAX_DURATION_HOURS,
  AUCTION_DEFAULT_MIN_DURATION_HOURS,
  auctionStatusLabel,
  DAY_MS,
  NOTIFICATION_FAMILY,
  NOTIFICATION_KINDS,
  nextMinimumBid,
  type Rarity,
  shouldExtendAuction,
  validateAuctionDuration,
} from '@hexamap/shared';
import * as migration0040 from '../../db/migrations/0040_market_auctions';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const AUCTION_CONFIG = {
  AUCTIONS_ENABLED: true,
  AUCTION_MAX_ACTIVE_PER_SELLER: 3,
  AUCTION_MIN_DURATION_HOURS: 1,
  AUCTION_MAX_DURATION_HOURS: 48,
  AUCTION_ANTISNIPE_SECONDS: 120,
} as const;

const FIXED_NOW = new Date('2030-01-01T10:00:00Z');
const MS_PER_HOUR = 3_600_000;

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface AuctionBody {
  id: string;
  card: {
    category: string;
    refCode: string;
    rarity: string;
    score: number;
    nom: string;
  };
  seller: { id: string; pseudo: string | null };
  startPrice: number;
  minIncrement: number;
  currentPrice: number | null;
  currentBidderPseudo: string | null;
  bidCount: number;
  status: string;
  endsAt: string;
  myBid: number | null;
  isSeller: boolean;
  isWinning: boolean;
}

interface BidBody {
  id: string;
  bidderPseudo: string | null;
  amount: number;
  createdAt: string;
  isViewer: boolean;
}

interface ListBody {
  enabled: boolean;
  auctions: AuctionBody[];
}

interface MineBody {
  enabled: boolean;
  selling: AuctionBody[];
  bidding: AuctionBody[];
  balance: number;
}

interface DetailBody {
  auction: AuctionBody;
  bids: BidBody[];
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `${prefix}-${crypto.randomUUID().slice(0, 5)}`;
  const email = `auctions-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password: 'motdepasse-123', name: 'Spec', pseudo }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id, pseudo };
}

async function signInGuest(): Promise<Player> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-in/anonymous`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: '{}',
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string; isAnonymous?: boolean } };
  expect(body.user.isAnonymous).toBe(true);
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id, pseudo: 'Invite' };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

function jsonBody(body: unknown, method = 'POST'): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function setCurrency(userId: string, amount: number): Promise<void> {
  await db.updateTable('user').set({ currency: amount }).where('id', '=', userId).execute();
}

async function newPlayer(label: string, currency: number | null = 500): Promise<Player> {
  const player = await signUp(label);
  if (currency !== null) await setCurrency(player.userId, currency);
  return player;
}

async function createCard(
  userId: string,
  refCode: string,
  rarity: Rarity = 'RARE',
  score = 100,
): Promise<string> {
  const inserted = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: refCode,
      rarity,
      score,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return inserted.id;
}

function uniqueRef(suffix: string): string {
  return `${prefix}-${suffix}-${crypto.randomUUID().slice(0, 4)}`;
}

async function seedCopies(userId: string, refCode: string, count = 2): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    ids.push(await createCard(userId, refCode));
  }
  return ids;
}

function firstCard(ids: string[]): string {
  const id = ids[0];
  if (!id) throw new Error('Carte de test absente.');
  return id;
}

async function setConfig(key: string, value: unknown): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', key)
    .execute();
}

async function resetConfig(): Promise<void> {
  for (const [key, value] of Object.entries(AUCTION_CONFIG)) {
    await setConfig(key, value);
  }
}

function createAuctionApi(player: Player, body: Record<string, unknown>): Promise<Response> {
  return authFetch('/api/v1/market/auctions', jsonBody(body), player.cookie);
}

function bidApi(player: Player, auctionId: string, amount: number): Promise<Response> {
  return authFetch(
    `/api/v1/market/auctions/${auctionId}/bids`,
    jsonBody({ amount }),
    player.cookie,
  );
}

async function expectError(response: Response, status: number, code: string): Promise<ErrorBody> {
  expect(response.status).toBe(status);
  const body = (await response.json()) as ErrorBody;
  expect(body.code).toBe(code);
  return body;
}

async function currencyOf(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  return Number(row.currency ?? 0);
}

async function ledgerOf(userId: string) {
  return db
    .selectFrom('currency_ledger')
    .selectAll()
    .where('user_id', '=', userId)
    .orderBy('id')
    .execute();
}

async function auctionRow(auctionId: string) {
  return db
    .selectFrom('market_auctions')
    .selectAll()
    .where('id', '=', auctionId)
    .executeTakeFirstOrThrow();
}

async function cardsOf(userId: string, refCode: string) {
  return db
    .selectFrom('user_cards')
    .selectAll()
    .where('user_id', '=', userId)
    .where('ref_code', '=', refCode)
    .orderBy('id')
    .execute();
}

async function createAuctionBody(
  seller: Player,
  userCardId: string,
  overrides: Record<string, unknown> = {},
): Promise<AuctionBody> {
  const response = await createAuctionApi(seller, {
    userCardId,
    startPrice: 50,
    minIncrement: 10,
    durationHours: 2,
    ...overrides,
  });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { auction: AuctionBody };
  return body.auction;
}

beforeAll(async () => {
  await runMigrations(db);
  await resetConfig();
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Enchères — migration 0040', () => {
  it('rejoue `up` deux fois et laisse tables et clés de configuration', async () => {
    const replay = migration0040.up as unknown as (exec: typeof db) => Promise<void>;
    await replay(db);
    await replay(db);

    const rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', Object.keys(AUCTION_CONFIG))
      .execute();
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row.value).toBe(AUCTION_CONFIG[row.key as keyof typeof AUCTION_CONFIG]);
    }

    expect(await db.selectFrom('market_auctions').select('id').limit(0).execute()).toEqual([]);
    expect(await db.selectFrom('market_bids').select('id').limit(0).execute()).toEqual([]);
  });
});

describe('Enchères — domaine pur (base §4.25)', () => {
  const bounds = { minDurationHours: 1, maxDurationHours: 48 };

  it('expose les constantes par défaut de la phase', () => {
    expect(AUCTION_DEFAULT_MAX_ACTIVE).toBe(3);
    expect(AUCTION_DEFAULT_MIN_DURATION_HOURS).toBe(1);
    expect(AUCTION_DEFAULT_MAX_DURATION_HOURS).toBe(48);
    expect(AUCTION_DEFAULT_ANTISNIPE_SECONDS).toBe(120);
  });

  it('valide une durée entière bornée', () => {
    expect(validateAuctionDuration(1, bounds)).toBe(true);
    expect(validateAuctionDuration(24, bounds)).toBe(true);
    expect(validateAuctionDuration(48, bounds)).toBe(true);
    expect(validateAuctionDuration(0, bounds)).toBe(false);
    expect(validateAuctionDuration(-1, bounds)).toBe(false);
    expect(validateAuctionDuration(49, bounds)).toBe(false);
    expect(validateAuctionDuration(1.5, bounds)).toBe(false);
    expect(validateAuctionDuration(Number.NaN, bounds)).toBe(false);
  });

  it('calcule le minimum de mise : départ puis prix courant + pas', () => {
    expect(nextMinimumBid(50, null, 10)).toBe(50);
    expect(nextMinimumBid(50, undefined, 10)).toBe(50);
    expect(nextMinimumBid(50, 50, 10)).toBe(60);
    expect(nextMinimumBid(50, 60, 10)).toBe(70);
  });

  it('prolonge seulement dans la fenêtre anti-snipe ouverte', () => {
    const now = new Date('2030-01-01T10:00:00Z');
    const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);
    expect(shouldExtendAuction(at(30), now, 120)).toBe(true);
    expect(shouldExtendAuction(at(120), now, 120)).toBe(true);
    expect(shouldExtendAuction(at(300), now, 120)).toBe(false);
    expect(shouldExtendAuction(at(0), now, 120)).toBe(false);
    expect(shouldExtendAuction(at(-1), now, 120)).toBe(false);
    expect(shouldExtendAuction(at(30), now, 0)).toBe(false);
  });

  it('rend les libellés français des statuts', () => {
    expect(auctionStatusLabel('OPEN')).toBe('En cours');
    expect(auctionStatusLabel('SOLD')).toBe('Vendue');
    expect(auctionStatusLabel('CANCELLED')).toBe('Annulée');
    expect(auctionStatusLabel('EXPIRED')).toBe('Expirée');
  });

  it('déclare AUCTION_WON et AUCTION_SOLD dans la famille MARKET', () => {
    expect(NOTIFICATION_KINDS).toContain('AUCTION_WON');
    expect(NOTIFICATION_KINDS).toContain('AUCTION_SOLD');
    expect(NOTIFICATION_FAMILY.AUCTION_WON).toBe('MARKET');
    expect(NOTIFICATION_FAMILY.AUCTION_SOLD).toBe('MARKET');
  });
});

describe('Enchères — API (base §4.25)', () => {
  it('happy path : création verrouille la carte, les mises débitent et remboursent', async () => {
    const seller = await newPlayer('seller-happy', 0);
    const bidderA = await newPlayer('a-happy', 500);
    const bidderB = await newPlayer('b-happy', 500);
    const ref = uniqueRef('HAPPY');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));

    const response = await createAuctionApi(seller, {
      userCardId: cardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    expect(response.status).toBe(201);
    const created = (await response.json()) as { auction: AuctionBody };
    const auction = created.auction;
    expect(auction.status).toBe('OPEN');
    expect(auction.startPrice).toBe(50);
    expect(auction.minIncrement).toBe(10);
    expect(auction.currentPrice).toBeNull();
    expect(auction.bidCount).toBe(0);
    expect(auction.myBid).toBeNull();
    expect(auction.isSeller).toBe(true);
    expect(auction.card.category).toBe('COMMUNE');
    expect(auction.card.refCode).toBe(ref);
    expect(auction.card.rarity).toBe('RARE');
    expect(auction.seller.id).toBe(seller.userId);
    expect(auction.seller.pseudo).toBe(seller.pseudo);
    expect(Date.parse(auction.endsAt)).toBeGreaterThan(Date.now());

    const cardRow = await db
      .selectFrom('user_cards')
      .select(['locked', 'user_id'])
      .where('id', '=', cardId)
      .executeTakeFirstOrThrow();
    expect(cardRow.locked).toBe(true);
    expect(cardRow.user_id).toBe(seller.userId);

    const firstBid = await bidApi(bidderA, auction.id, 50);
    expect(firstBid.status).toBe(200);
    const firstBody = (await firstBid.json()) as { auction: AuctionBody; balance: number };
    expect(firstBody.balance).toBe(450);
    expect(firstBody.auction.currentPrice).toBe(50);
    expect(firstBody.auction.bidCount).toBe(1);
    expect(firstBody.auction.currentBidderPseudo).toBe(bidderA.pseudo);
    expect(firstBody.auction.isWinning).toBe(true);
    expect(await currencyOf(bidderA.userId)).toBe(450);
    const bidsAfterFirst = await db
      .selectFrom('market_bids')
      .selectAll()
      .where('auction_id', '=', auction.id)
      .orderBy('id')
      .execute();
    expect(bidsAfterFirst).toHaveLength(1);
    const firstBidId = bidsAfterFirst[0]?.id ?? '';
    const ledgerAFirst = await ledgerOf(bidderA.userId);
    expect(ledgerAFirst).toHaveLength(1);
    expect(ledgerAFirst[0]?.reason).toBe(`AUCTION_BID:${auction.id}:${firstBidId}`);
    expect(ledgerAFirst[0]?.delta).toBe(-50);

    const secondBid = await bidApi(bidderB, auction.id, 60);
    expect(secondBid.status).toBe(200);
    const secondBody = (await secondBid.json()) as { auction: AuctionBody; balance: number };
    expect(secondBody.balance).toBe(440);
    expect(secondBody.auction.currentPrice).toBe(60);
    expect(secondBody.auction.bidCount).toBe(2);
    expect(secondBody.auction.currentBidderPseudo).toBe(bidderB.pseudo);
    expect(secondBody.auction.isWinning).toBe(true);
    expect(await currencyOf(bidderB.userId)).toBe(440);
    expect(await currencyOf(bidderA.userId)).toBe(500);

    const bids = await db
      .selectFrom('market_bids')
      .selectAll()
      .where('auction_id', '=', auction.id)
      .orderBy('id')
      .execute();
    expect(bids).toHaveLength(2);
    const secondBidId = bids[1]?.id ?? '';
    const row = await auctionRow(auction.id);
    expect(Number(row.current_price)).toBe(60);
    expect(row.current_bidder_id).toBe(bidderB.userId);
    expect(row.current_bid_id).toBe(secondBidId);

    const ledgerA = await ledgerOf(bidderA.userId);
    expect(ledgerA.map((entry) => [entry.reason, entry.delta])).toEqual([
      [`AUCTION_BID:${auction.id}:${firstBidId}`, -50],
      [`AUCTION_REFUND:${auction.id}:${firstBidId}`, 50],
    ]);
    const ledgerB = await ledgerOf(bidderB.userId);
    expect(ledgerB.map((entry) => [entry.reason, entry.delta])).toEqual([
      [`AUCTION_BID:${auction.id}:${secondBidId}`, -60],
    ]);

    const listAsA = await authFetch('/api/v1/market/auctions', {}, bidderA.cookie);
    expect(listAsA.status).toBe(200);
    const listBody = (await listAsA.json()) as ListBody;
    expect(listBody.enabled).toBe(true);
    const seenByA = listBody.auctions.find((entry) => entry.id === auction.id);
    expect(seenByA?.currentPrice).toBe(60);
    expect(seenByA?.currentBidderPseudo).toBe(bidderB.pseudo);
    expect(seenByA?.myBid).toBe(50);
    expect(seenByA?.isWinning).toBe(false);
    expect(seenByA?.isSeller).toBe(false);

    const detailResponse = await authFetch(
      `/api/v1/market/auctions/${auction.id}`,
      {},
      bidderB.cookie,
    );
    expect(detailResponse.status).toBe(200);
    const detail = (await detailResponse.json()) as DetailBody;
    expect(detail.auction.currentPrice).toBe(60);
    expect(detail.auction.myBid).toBe(60);
    expect(detail.bids).toHaveLength(2);
    expect(detail.bids[0]?.amount).toBe(60);
    expect(detail.bids[0]?.bidderPseudo).toBe(bidderB.pseudo);
    expect(detail.bids[0]?.isViewer).toBe(true);
    expect(detail.bids[1]?.amount).toBe(50);
    expect(detail.bids[1]?.isViewer).toBe(false);

    const mineSeller = await authFetch('/api/v1/market/auctions/mine', {}, seller.cookie);
    expect(mineSeller.status).toBe(200);
    const sellerMine = (await mineSeller.json()) as MineBody;
    expect(sellerMine.enabled).toBe(true);
    expect(sellerMine.selling.some((entry) => entry.id === auction.id)).toBe(true);
    expect(sellerMine.bidding).toEqual([]);
    expect(sellerMine.balance).toBe(0);

    const mineA = await authFetch('/api/v1/market/auctions/mine', {}, bidderA.cookie);
    const aMine = (await mineA.json()) as MineBody;
    expect(aMine.bidding.find((entry) => entry.id === auction.id)?.myBid).toBe(50);
    expect(aMine.balance).toBe(500);

    const mineB = await authFetch('/api/v1/market/auctions/mine', {}, bidderB.cookie);
    const bMine = (await mineB.json()) as MineBody;
    expect(bMine.bidding.find((entry) => entry.id === auction.id)?.myBid).toBe(60);
    expect(bMine.balance).toBe(440);
  });

  it('edge : self bid, mise trop basse et solde insuffisant ne laissent aucun mouvement', async () => {
    const seller = await newPlayer('seller-edge', 0);
    const bidderA = await newPlayer('a-edge', 500);
    const bidderB = await newPlayer('b-edge', 10);
    const ref = uniqueRef('EDGE');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
    const auction = await createAuctionBody(seller, cardId);

    const selfBid = await bidApi(seller, auction.id, 50);
    expect((await expectError(selfBid, 409, 'AUCTION_SELF_BID')).message).toContain('propre');

    const first = await bidApi(bidderA, auction.id, 50);
    expect(first.status).toBe(200);
    expect(await currencyOf(bidderA.userId)).toBe(450);
    const bidCountAfterFirst = (await db
      .selectFrom('market_bids')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('auction_id', '=', auction.id)
      .executeTakeFirstOrThrow()) as { count: string };
    expect(Number(bidCountAfterFirst.count)).toBe(1);

    const tooLow = await bidApi(bidderA, auction.id, 55);
    const tooLowBody = await expectError(tooLow, 409, 'AUCTION_BID_TOO_LOW');
    expect(tooLowBody.message).toContain('60');

    const poorBid = await bidApi(bidderB, auction.id, 100);
    await expectError(poorBid, 409, 'INSUFFICIENT_FUNDS');

    const ledgerA = await ledgerOf(bidderA.userId);
    expect(ledgerA).toHaveLength(1);
    expect(ledgerA[0]?.delta).toBe(-50);
    expect(await ledgerOf(bidderB.userId)).toHaveLength(0);
    expect(await currencyOf(bidderA.userId)).toBe(450);
    expect(await currencyOf(bidderB.userId)).toBe(10);

    const bids = await db
      .selectFrom('market_bids')
      .selectAll()
      .where('auction_id', '=', auction.id)
      .execute();
    expect(bids).toHaveLength(1);
    expect(Number(bids[0]?.amount)).toBe(50);
    const row = await auctionRow(auction.id);
    expect(Number(row.current_price)).toBe(50);
  });

  it('edge : dernier exemplaire, carte verrouillée ou engagée sont refusés sans annonce', async () => {
    const seller = await newPlayer('seller-guard', 0);
    const other = await newPlayer('other-guard', 100);
    const otherRef = uniqueRef('OTHER');
    const otherCardId = firstCard(await seedCopies(other.userId, otherRef, 2));
    void otherCardId;

    const singleRef = uniqueRef('SINGLE');
    const singleCardId = firstCard(await seedCopies(seller.userId, singleRef, 1));
    const beforeSingle = await db
      .selectFrom('market_auctions')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('seller_id', '=', seller.userId)
      .executeTakeFirstOrThrow();
    const singleRes = await createAuctionApi(seller, {
      userCardId: singleCardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await expectError(singleRes, 409, 'AUCTION_LAST_COPY_PROTECTED');
    const afterSingle = await db
      .selectFrom('market_auctions')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('seller_id', '=', seller.userId)
      .executeTakeFirstOrThrow();
    expect(Number(afterSingle.count)).toBe(Number(beforeSingle.count));
    expect((await cardsOf(seller.userId, singleRef))[0]?.locked).toBe(false);

    const lockedRef = uniqueRef('LOCKED');
    const lockedCardId = firstCard(await seedCopies(seller.userId, lockedRef, 2));
    await db
      .updateTable('user_cards')
      .set({ locked: true })
      .where('id', '=', lockedCardId)
      .execute();
    const lockedRes = await createAuctionApi(seller, {
      userCardId: lockedCardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await expectError(lockedRes, 409, 'CARD_LOCKED');

    const listedRef = uniqueRef('LISTED');
    const listedCardId = firstCard(await seedCopies(seller.userId, listedRef, 2));
    await db
      .insertInto('market_listings')
      .values({ seller_id: seller.userId, user_card_id: listedCardId, price: 10 })
      .execute();
    const listedRes = await createAuctionApi(seller, {
      userCardId: listedCardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await expectError(listedRes, 409, 'CARD_ALREADY_ENGAGED');

    const tradedRef = uniqueRef('TRADED');
    const tradedCardId = firstCard(await seedCopies(seller.userId, tradedRef, 2));
    const requestedCardId = firstCard(await seedCopies(other.userId, uniqueRef('REQ'), 1));
    await db
      .insertInto('trade_offers')
      .values({
        proposer_id: seller.userId,
        receiver_id: other.userId,
        offered_card_id: tradedCardId,
        requested_card_id: requestedCardId,
        expires_at: new Date(Date.now() + DAY_MS),
      })
      .execute();
    const tradedRes = await createAuctionApi(seller, {
      userCardId: tradedCardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await expectError(tradedRes, 409, 'CARD_ALREADY_ENGAGED');

    const tabledRef = uniqueRef('TABLED');
    const tabledCardId = firstCard(await seedCopies(seller.userId, tabledRef, 2));
    await db
      .insertInto('tableaux')
      .values({ user_id: seller.userId, commune_card_id: tabledCardId })
      .execute();
    const tabledRes = await createAuctionApi(seller, {
      userCardId: tabledCardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await expectError(tabledRes, 409, 'CARD_ALREADY_ENGAGED');

    const doubleRef = uniqueRef('DOUBLE');
    const doubleCardId = firstCard(await seedCopies(seller.userId, doubleRef, 2));
    await createAuctionBody(seller, doubleCardId);
    const againRes = await createAuctionApi(seller, {
      userCardId: doubleCardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await expectError(againRes, 409, 'CARD_LOCKED');
  });

  it('edge : une carte en enchère est refusée par le marché, le troc et l’Atelier', async () => {
    const seller = await newPlayer('seller-lock', 0);
    const other = await newPlayer('other-lock', 100);
    const ref = uniqueRef('CROSS');
    const cardIds = await seedCopies(seller.userId, ref, 3);
    const auctionCardId = firstCard(cardIds);
    const otherCardId = await createCard(other.userId, uniqueRef('CROSS-OTHER'));
    await createAuctionBody(seller, auctionCardId);

    const listingRes = await authFetch(
      '/api/v1/market/listings',
      jsonBody({ userCardId: auctionCardId, price: 10 }),
      seller.cookie,
    );
    await expectError(listingRes, 409, 'CARD_LOCKED');

    const tradeRes = await authFetch(
      '/api/v1/trades',
      jsonBody({ offeredCardId: auctionCardId, requestedCardId: otherCardId }),
      seller.cookie,
    );
    await expectError(tradeRes, 409, 'CARD_LOCKED');

    const craftRes = await authFetch(
      '/api/v1/atelier/craft',
      jsonBody({ category: 'COMMUNE', refCode: ref, rarity: 'RARE' }),
      seller.cookie,
    );
    await expectError(craftRes, 409, 'CARD_ENGAGED');

    const card = await db
      .selectFrom('user_cards')
      .select(['user_id', 'locked'])
      .where('id', '=', auctionCardId)
      .executeTakeFirstOrThrow();
    expect(card.user_id).toBe(seller.userId);
    expect(card.locked).toBe(true);
    const listings = await db
      .selectFrom('market_listings')
      .select('id')
      .where('user_card_id', '=', auctionCardId)
      .execute();
    expect(listings).toHaveLength(0);
    const offers = await db
      .selectFrom('trade_offers')
      .select('id')
      .where('offered_card_id', '=', auctionCardId)
      .execute();
    expect(offers).toHaveLength(0);
  });

  it('edge : anti-snipe prolonge de 120 s à 30 s de la fin, pas à 5 minutes', async () => {
    const seller = await newPlayer('seller-snipe', 0);
    const bidderA = await newPlayer('a-snipe', 500);
    const bidderB = await newPlayer('b-snipe', 500);
    const ref = uniqueRef('SNIPE');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
    const auction = await createAuction(
      db,
      seller.userId,
      {
        userCardId: cardId,
        startPrice: 50,
        minIncrement: 10,
        durationHours: 2,
      },
      FIXED_NOW,
    );
    const originalEnd = new Date(auction.endsAt);
    expect(originalEnd.getTime()).toBe(FIXED_NOW.getTime() + 2 * MS_PER_HOUR);

    const first = await placeBid(db, auction.id, bidderA.userId, 50, FIXED_NOW);
    expect(first.auction.currentPrice).toBe(50);

    const closeNow = new Date(originalEnd.getTime() - 30_000);
    const extended = await placeBid(db, auction.id, bidderB.userId, 60, closeNow);
    expect(extended.auction.status).toBe('OPEN');
    expect(extended.auction.currentPrice).toBe(60);
    const rowAfter = await auctionRow(auction.id);
    expect(new Date(rowAfter.ends_at).getTime()).toBe(originalEnd.getTime() + 120_000);

    const ref2 = uniqueRef('SNIPE-LATE');
    const cardId2 = firstCard(await seedCopies(seller.userId, ref2, 2));
    const auction2 = await createAuction(
      db,
      seller.userId,
      {
        userCardId: cardId2,
        startPrice: 50,
        minIncrement: 10,
        durationHours: 2,
      },
      FIXED_NOW,
    );
    const end2 = new Date(auction2.endsAt);
    const earlyNow = new Date(end2.getTime() - 5 * 60_000);
    await placeBid(db, auction2.id, bidderA.userId, 50, earlyNow);
    const row2 = await auctionRow(auction2.id);
    expect(new Date(row2.ends_at).getTime()).toBe(end2.getTime());
  });

  it('happy path : règlement transfère la carte, crédite le vendeur et notifie une fois', async () => {
    const seller = await newPlayer('seller-settle', 100);
    const bidderA = await newPlayer('a-settle', 500);
    const bidderB = await newPlayer('b-settle', 500);
    const ref = uniqueRef('SETTLE');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
    const auction = await createAuction(db, seller.userId, {
      userCardId: cardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await placeBid(db, auction.id, bidderA.userId, 50);
    await placeBid(db, auction.id, bidderB.userId, 60);
    expect(await currencyOf(seller.userId)).toBe(100);
    expect(await currencyOf(bidderA.userId)).toBe(500);
    expect(await currencyOf(bidderB.userId)).toBe(440);

    await db
      .updateTable('market_auctions')
      .set({ ends_at: new Date(Date.now() - 60_000) })
      .where('id', '=', auction.id)
      .execute();

    const result = await settleDueAuctions(db, new Date());
    expect(result).toEqual({ sold: 1, expired: 0 });

    const settled = await auctionRow(auction.id);
    expect(settled.status).toBe('SOLD');
    expect(settled.winner_id).toBe(bidderB.userId);
    expect(Number(settled.final_price)).toBe(60);
    expect(settled.settled_at).not.toBeNull();

    const card = await db
      .selectFrom('user_cards')
      .select(['user_id', 'locked', 'source'])
      .where('id', '=', cardId)
      .executeTakeFirstOrThrow();
    expect(card.user_id).toBe(bidderB.userId);
    expect(card.locked).toBe(false);
    expect(card.source).toBe('MARKET');

    expect(await currencyOf(seller.userId)).toBe(160);
    expect(await currencyOf(bidderB.userId)).toBe(440);
    expect(await currencyOf(bidderA.userId)).toBe(500);
    const sellerLedger = await ledgerOf(seller.userId);
    const saleRows = sellerLedger.filter((entry) => entry.reason === `AUCTION_SALE:${auction.id}`);
    expect(saleRows).toHaveLength(1);
    expect(Number(saleRows[0]?.delta)).toBe(60);

    const notifSeller = await db
      .selectFrom('notifications')
      .selectAll()
      .where('user_id', '=', seller.userId)
      .where('kind', '=', 'AUCTION_SOLD')
      .execute();
    const notifWinner = await db
      .selectFrom('notifications')
      .selectAll()
      .where('user_id', '=', bidderB.userId)
      .where('kind', '=', 'AUCTION_WON')
      .execute();
    expect(notifSeller).toHaveLength(1);
    expect(notifWinner).toHaveLength(1);
    expect(notifSeller[0]?.dedupe_key).toBe(`AUCTION_SOLD:auction:${auction.id}:${seller.userId}`);
    expect(notifWinner[0]?.dedupe_key).toBe(`AUCTION_WON:auction:${auction.id}:${bidderB.userId}`);
    expect((notifSeller[0]?.payload as { price: number } | undefined)?.price).toBe(60);
    expect((notifWinner[0]?.payload as { price: number } | undefined)?.price).toBe(60);

    const replay = await settleDueAuctions(db, new Date());
    expect(replay).toEqual({ sold: 0, expired: 0 });
    expect(await currencyOf(seller.userId)).toBe(160);
    expect(await currencyOf(bidderB.userId)).toBe(440);
    const sellerLedgerAfter = await ledgerOf(seller.userId);
    expect(
      sellerLedgerAfter.filter((entry) => entry.reason === `AUCTION_SALE:${auction.id}`),
    ).toHaveLength(1);
    const notifSellerAfter = await db
      .selectFrom('notifications')
      .selectAll()
      .where('user_id', '=', seller.userId)
      .where('kind', '=', 'AUCTION_SOLD')
      .execute();
    expect(notifSellerAfter).toHaveLength(1);

    const listAfter = await authFetch('/api/v1/market/auctions', {}, bidderB.cookie);
    expect(listAfter.status).toBe(200);
    const listBody = (await listAfter.json()) as ListBody;
    expect(listBody.auctions.some((entry) => entry.id === auction.id)).toBe(false);
    expect(await currencyOf(seller.userId)).toBe(160);
  });

  it('edge : expiration sans mise, annulation avant et après une mise', async () => {
    const seller = await newPlayer('seller-expire', 0);
    const bidder = await newPlayer('a-expire', 500);
    const refExpire = uniqueRef('EXPIRE');
    const expireCardId = firstCard(await seedCopies(seller.userId, refExpire, 2));
    const expiredAuction = await createAuction(db, seller.userId, {
      userCardId: expireCardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await db
      .updateTable('market_auctions')
      .set({ ends_at: new Date(Date.now() - 60_000) })
      .where('id', '=', expiredAuction.id)
      .execute();
    const lazyList = await authFetch('/api/v1/market/auctions', {}, bidder.cookie);
    expect(lazyList.status).toBe(200);
    const lazyBody = (await lazyList.json()) as ListBody;
    expect(lazyBody.auctions.some((entry) => entry.id === expiredAuction.id)).toBe(false);
    const expiredRow = await auctionRow(expiredAuction.id);
    expect(expiredRow.status).toBe('EXPIRED');
    const expiredCard = await db
      .selectFrom('user_cards')
      .select(['locked', 'user_id'])
      .where('id', '=', expireCardId)
      .executeTakeFirstOrThrow();
    expect(expiredCard.locked).toBe(false);
    expect(expiredCard.user_id).toBe(seller.userId);
    expect(await ledgerOf(seller.userId)).toHaveLength(0);
    expect(await ledgerOf(bidder.userId)).toHaveLength(0);

    const refCancel = uniqueRef('CANCEL');
    const cancelCardId = firstCard(await seedCopies(seller.userId, refCancel, 2));
    const cancelAuctionBody = await createAuctionBody(seller, cancelCardId);
    const foreignCancel = await authFetch(
      `/api/v1/market/auctions/${cancelAuctionBody.id}`,
      { method: 'DELETE' },
      bidder.cookie,
    );
    await expectError(foreignCancel, 403, 'NOT_AUCTION_OWNER');
    const cancelRes = await authFetch(
      `/api/v1/market/auctions/${cancelAuctionBody.id}`,
      { method: 'DELETE' },
      seller.cookie,
    );
    expect(cancelRes.status).toBe(200);
    expect(await cancelRes.json()).toEqual({ cancelled: true });
    const cancelledRow = await auctionRow(cancelAuctionBody.id);
    expect(cancelledRow.status).toBe('CANCELLED');
    const cancelledCard = await db
      .selectFrom('user_cards')
      .select('locked')
      .where('id', '=', cancelCardId)
      .executeTakeFirstOrThrow();
    expect(cancelledCard.locked).toBe(false);
    const bidCancelled = await bidApi(bidder, cancelAuctionBody.id, 50);
    await expectError(bidCancelled, 409, 'AUCTION_NOT_OPEN');
    expect(await ledgerOf(bidder.userId)).toHaveLength(0);
    const bidsCancelled = await db
      .selectFrom('market_bids')
      .select('id')
      .where('auction_id', '=', cancelAuctionBody.id)
      .execute();
    expect(bidsCancelled).toHaveLength(0);

    const refBidCancel = uniqueRef('BIDCANCEL');
    const bidCancelCardId = firstCard(await seedCopies(seller.userId, refBidCancel, 2));
    const bidCancelAuction = await createAuctionBody(seller, bidCancelCardId);
    const bidRes = await bidApi(bidder, bidCancelAuction.id, 50);
    expect(bidRes.status).toBe(200);
    const deleteWithBid = await authFetch(
      `/api/v1/market/auctions/${bidCancelAuction.id}`,
      { method: 'DELETE' },
      seller.cookie,
    );
    await expectError(deleteWithBid, 409, 'AUCTION_HAS_BIDS');
    const stillOpen = await auctionRow(bidCancelAuction.id);
    expect(stillOpen.status).toBe('OPEN');
  });

  it('edge : 4e enchère active, rejeu d’une expirée, non authentifié et invité', async () => {
    const seller = await newPlayer('seller-limit', 0);
    const bidder = await newPlayer('a-limit', 500);
    const createdIds: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const ref = uniqueRef(`LIMIT${index}`);
      const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
      if (index < 3) {
        const auction = await createAuctionBody(seller, cardId);
        createdIds.push(auction.id);
      } else {
        const fourth = await createAuctionApi(seller, {
          userCardId: cardId,
          startPrice: 50,
          minIncrement: 10,
          durationHours: 2,
        });
        await expectError(fourth, 409, 'AUCTION_LIMIT_REACHED');
        const fourthCard = await db
          .selectFrom('user_cards')
          .select('locked')
          .where('id', '=', cardId)
          .executeTakeFirstOrThrow();
        expect(fourthCard.locked).toBe(false);
      }
    }
    const activeCount = await db
      .selectFrom('market_auctions')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('seller_id', '=', seller.userId)
      .where('status', '=', 'OPEN')
      .executeTakeFirstOrThrow();
    expect(Number(activeCount.count)).toBe(3);

    const expiredId = firstCard(createdIds);
    await db
      .updateTable('market_auctions')
      .set({ ends_at: new Date(Date.now() - 60_000) })
      .where('id', '=', expiredId)
      .execute();
    const sweep = await settleDueAuctions(db, new Date());
    expect(sweep.expired).toBeGreaterThanOrEqual(1);
    const replayBid = await bidApi(bidder, expiredId, 50);
    await expectError(replayBid, 409, 'AUCTION_NOT_OPEN');
    expect(await ledgerOf(bidder.userId)).toHaveLength(0);

    const anonymousList = await authFetch('/api/v1/market/auctions');
    expect(anonymousList.status).toBe(401);
    expect(await anonymousList.json()).toEqual({
      code: 'UNAUTHORIZED',
      message: 'Non authentifié',
    });
    const validCardId = '00000000-0000-4000-8000-000000000001';
    const anonymousCreate = await authFetch(
      '/api/v1/market/auctions',
      jsonBody({ userCardId: validCardId, startPrice: 50, minIncrement: 10, durationHours: 2 }),
    );
    expect(anonymousCreate.status).toBe(401);

    const guest = await signInGuest();
    const guestRequests: Array<[string, RequestInit]> = [
      ['/api/v1/market/auctions', { method: 'GET' }],
      ['/api/v1/market/auctions/mine', { method: 'GET' }],
      [`/api/v1/market/auctions/${expiredId}`, { method: 'GET' }],
      [
        '/api/v1/market/auctions',
        jsonBody({ userCardId: validCardId, startPrice: 50, minIncrement: 10, durationHours: 2 }),
      ],
    ];
    for (const [path, init] of guestRequests) {
      const response = await authFetch(path, init, guest.cookie);
      expect(response.status, `${init.method ?? 'GET'} ${path}`).toBe(403);
      expect(await response.json()).toEqual({
        code: 'GUEST_REGISTRATION_REQUIRED',
        message: 'Créez un compte pour accéder à cette salle.',
      });
    }
  });

  it('edge : deux mises concurrentes au même minimum, un seul bid accepté', async () => {
    const seller = await newPlayer('seller-concur', 0);
    const bidderA = await newPlayer('a-concur', 500);
    const bidderB = await newPlayer('b-concur', 500);
    const ref = uniqueRef('CONCUR');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
    const auction = await createAuction(db, seller.userId, {
      userCardId: cardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });

    const outcomes = await Promise.allSettled([
      placeBid(db, auction.id, bidderA.userId, 50),
      placeBid(db, auction.id, bidderB.userId, 50),
    ]);
    const fulfilled = outcomes.filter((outcome) => outcome.status === 'fulfilled');
    const rejected = outcomes.filter((outcome) => outcome.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const reason = rejected[0]?.status === 'rejected' ? rejected[0].reason : null;
    expect(reason).toBeInstanceOf(HttpError);
    expect((reason as HttpError).code).toBe('AUCTION_BID_TOO_LOW');

    const bids = await db
      .selectFrom('market_bids')
      .selectAll()
      .where('auction_id', '=', auction.id)
      .execute();
    expect(bids).toHaveLength(1);
    expect(Number(bids[0]?.amount)).toBe(50);
    const row = await auctionRow(auction.id);
    expect(Number(row.current_price)).toBe(50);

    const balanceA = await currencyOf(bidderA.userId);
    const balanceB = await currencyOf(bidderB.userId);
    expect([balanceA, balanceB].sort((left, right) => left - right)).toEqual([450, 500]);
    expect(balanceA).toBeGreaterThanOrEqual(0);
    expect(balanceB).toBeGreaterThanOrEqual(0);
    const ledgerA = await ledgerOf(bidderA.userId);
    const ledgerB = await ledgerOf(bidderB.userId);
    expect(ledgerA.length + ledgerB.length).toBe(1);
    expect(
      ledgerA.some((entry) => entry.delta < 0) || ledgerB.some((entry) => entry.delta < 0),
    ).toBe(true);
  });

  it('edge : deux règlements simultanés ne produisent qu’un transfert et un crédit', async () => {
    const seller = await newPlayer('seller-concur-settle', 50);
    const bidder = await newPlayer('a-concur-settle', 500);
    const ref = uniqueRef('CONCUR-SETTLE');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
    const auction = await createAuction(db, seller.userId, {
      userCardId: cardId,
      startPrice: 50,
      minIncrement: 10,
      durationHours: 2,
    });
    await placeBid(db, auction.id, bidder.userId, 50);
    await db
      .updateTable('market_auctions')
      .set({ ends_at: new Date(Date.now() - 60_000) })
      .where('id', '=', auction.id)
      .execute();

    const now = new Date();
    const [first, second] = await Promise.all([
      settleDueAuctions(db, now),
      settleDueAuctions(db, now),
    ]);
    expect(first.sold + second.sold).toBe(1);
    expect(first.expired + second.expired).toBe(0);

    const row = await auctionRow(auction.id);
    expect(row.status).toBe('SOLD');
    expect(row.winner_id).toBe(bidder.userId);
    expect(Number(row.final_price)).toBe(50);
    const card = await db
      .selectFrom('user_cards')
      .select(['user_id', 'locked', 'source'])
      .where('id', '=', cardId)
      .executeTakeFirstOrThrow();
    expect(card.user_id).toBe(bidder.userId);
    expect(card.locked).toBe(false);
    expect(card.source).toBe('MARKET');
    expect(await currencyOf(seller.userId)).toBe(100);
    expect(await currencyOf(bidder.userId)).toBe(450);
    const saleRows = (await ledgerOf(seller.userId)).filter(
      (entry) => entry.reason === `AUCTION_SALE:${auction.id}`,
    );
    expect(saleRows).toHaveLength(1);
    const notif = await db
      .selectFrom('notifications')
      .select('id')
      .where('user_id', '=', bidder.userId)
      .where('kind', '=', 'AUCTION_WON')
      .execute();
    expect(notif).toHaveLength(1);
  });

  it('edge : désactivation n’écrit rien et rend les formes documentées', async () => {
    const seller = await newPlayer('seller-off', 0);
    const bidder = await newPlayer('a-off', 500);
    const ref = uniqueRef('OFF');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
    const auction = await createAuctionBody(seller, cardId);
    const ref2 = uniqueRef('OFF2');
    const cardId2 = firstCard(await seedCopies(seller.userId, ref2, 2));

    await setConfig('AUCTIONS_ENABLED', false);
    try {
      const listRes = await authFetch('/api/v1/market/auctions', {}, bidder.cookie);
      expect(listRes.status).toBe(200);
      expect(await listRes.json()).toEqual({ enabled: false, auctions: [] });

      const mineRes = await authFetch('/api/v1/market/auctions/mine', {}, bidder.cookie);
      expect(mineRes.status).toBe(200);
      expect(await mineRes.json()).toEqual({
        enabled: false,
        selling: [],
        bidding: [],
        balance: 0,
      });

      const detailRes = await authFetch(`/api/v1/market/auctions/${auction.id}`, {}, bidder.cookie);
      await expectError(detailRes, 503, 'AUCTIONS_DISABLED');

      const createRes = await createAuctionApi(seller, {
        userCardId: cardId2,
        startPrice: 50,
        minIncrement: 10,
        durationHours: 2,
      });
      await expectError(createRes, 503, 'AUCTIONS_DISABLED');
      const createdRows = await db
        .selectFrom('market_auctions')
        .select('id')
        .where('user_card_id', '=', cardId2)
        .execute();
      expect(createdRows).toHaveLength(0);
      const cardRow2 = await db
        .selectFrom('user_cards')
        .select('locked')
        .where('id', '=', cardId2)
        .executeTakeFirstOrThrow();
      expect(cardRow2.locked).toBe(false);

      const bidRes = await bidApi(bidder, auction.id, 50);
      await expectError(bidRes, 503, 'AUCTIONS_DISABLED');
      expect(await ledgerOf(bidder.userId)).toHaveLength(0);
      const bids = await db
        .selectFrom('market_bids')
        .select('id')
        .where('auction_id', '=', auction.id)
        .execute();
      expect(bids).toHaveLength(0);

      const deleteRes = await authFetch(
        `/api/v1/market/auctions/${auction.id}`,
        { method: 'DELETE' },
        seller.cookie,
      );
      await expectError(deleteRes, 503, 'AUCTIONS_DISABLED');
      const row = await auctionRow(auction.id);
      expect(row.status).toBe('OPEN');
    } finally {
      await resetConfig();
    }
  });

  it('edge : durée hors bornes répond 422 AUCTION_INVALID_DURATION', async () => {
    const seller = await newPlayer('seller-duration', 0);
    const ref = uniqueRef('DUR');
    const cardId = firstCard(await seedCopies(seller.userId, ref, 2));
    for (const durationHours of [0, 49, -2]) {
      const response = await createAuctionApi(seller, {
        userCardId: cardId,
        startPrice: 50,
        minIncrement: 10,
        durationHours,
      });
      await expectError(response, 422, 'AUCTION_INVALID_DURATION');
    }
    expect(await cardsOf(seller.userId, ref)).toHaveLength(2);
    const cardRow = await db
      .selectFrom('user_cards')
      .select('locked')
      .where('id', '=', cardId)
      .executeTakeFirstOrThrow();
    expect(cardRow.locked).toBe(false);
    const auctions = await db
      .selectFrom('market_auctions')
      .select('id')
      .where('seller_id', '=', seller.userId)
      .execute();
    expect(auctions).toHaveLength(0);
  });

  it('edge : un id d’enchère non numérique est refusé sans 500 sur toutes les routes', async () => {
    const player = await newPlayer('id-guard', 500);
    const invalidId = 'not-a-number';
    const allowed = new Set([400, 404, 422]);

    const detail = await authFetch(`/api/v1/market/auctions/${invalidId}`, {}, player.cookie);
    expect(allowed.has(detail.status)).toBe(true);
    expect(detail.status).not.toBe(500);

    const bid = await bidApi(player, invalidId, 10);
    expect(allowed.has(bid.status)).toBe(true);
    expect(bid.status).not.toBe(500);

    const remove = await authFetch(
      `/api/v1/market/auctions/${invalidId}`,
      { method: 'DELETE' },
      player.cookie,
    );
    expect(allowed.has(remove.status)).toBe(true);
    expect(remove.status).not.toBe(500);

    const missingId = '999999999';
    const missing = await authFetch(`/api/v1/market/auctions/${missingId}`, {}, player.cookie);
    await expectError(missing, 404, 'AUCTION_NOT_FOUND');
    const missingBid = await bidApi(player, missingId, 10);
    await expectError(missingBid, 404, 'AUCTION_NOT_FOUND');
    const missingRemove = await authFetch(
      `/api/v1/market/auctions/${missingId}`,
      { method: 'DELETE' },
      player.cookie,
    );
    await expectError(missingRemove, 404, 'AUCTION_NOT_FOUND');

    const overflowId = '99999999999999999999999999999';
    const overflow = await authFetch(`/api/v1/market/auctions/${overflowId}`, {}, player.cookie);
    await expectError(overflow, 404, 'AUCTION_NOT_FOUND');
    const overflowBid = await bidApi(player, overflowId, 10);
    await expectError(overflowBid, 404, 'AUCTION_NOT_FOUND');
    const overflowRemove = await authFetch(
      `/api/v1/market/auctions/${overflowId}`,
      { method: 'DELETE' },
      player.cookie,
    );
    await expectError(overflowRemove, 404, 'AUCTION_NOT_FOUND');
  });

  it('scheduler des enchères démarre, balaie et s’arrête proprement', async () => {
    const sweep = await runAuctionSweep({ db, now: new Date('2020-01-01T00:00:00Z') });
    expect(sweep.locked).toBe(true);
    expect(sweep.sold).toBe(0);
    expect(sweep.expired).toBe(0);

    const scheduler = startAuctionScheduler();
    await new Promise((resolve) => setTimeout(resolve, 20));
    scheduler.stop();
    expect(typeof scheduler.stop).toBe('function');
  });
});
