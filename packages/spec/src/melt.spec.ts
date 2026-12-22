import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { setChallengeClock } from '@hexamap/api/lib/challenge-clock';
import { createDb, runMigrations } from '@hexamap/db';
import {
  DAY_MS,
  EDITION_SCORE,
  eligibleCounts,
  isMeltRarity,
  MELT_DAILY_CAP_DEFAULT,
  MELT_RARITIES,
  MELT_SIZE,
  type MeltCandidate,
  RARITY,
  type Rarity,
  selectMeltCards,
} from '@hexamap/shared';
import { meltErrorText } from '../../../apps/web/src/content/atelier';
import * as migration0041 from '../../db/migrations/0041_duplicate_melt';
import * as migration0046 from '../../db/migrations/0046_equilibrage_atelier';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const MELT_CONFIG: {
  DUPLICATE_MELT_ENABLED: boolean;
  DUPLICATE_MELT_DAILY_CAP: number;
  DUPLICATE_MELT_SIZE: number;
} = {
  DUPLICATE_MELT_ENABLED: true,
  DUPLICATE_MELT_DAILY_CAP: 4,
  DUPLICATE_MELT_SIZE: 5,
};

/** Valeurs semées par la migration `0041`, avant l'équilibrage `0046`. */
const MELT_CONFIG_0041: typeof MELT_CONFIG = {
  DUPLICATE_MELT_ENABLED: true,
  DUPLICATE_MELT_DAILY_CAP: 2,
  DUPLICATE_MELT_SIZE: 10,
};

interface Player {
  cookie: string;
  userId: string;
}

interface ErrorBody {
  code: string;
  message: string;
  eligible?: number;
  required?: number;
}

interface MeltRarityStateBody {
  rarity: string;
  eligible: number;
  required: number;
  canMelt: boolean;
}

interface MeltStateBody {
  enabled: boolean;
  dailyCap: number;
  usedToday: number;
  remainingToday: number;
  rarities: MeltRarityStateBody[];
}

interface MeltResultBody {
  melted: number;
  rarity: string;
  chargesGranted: number;
  remainingEligible: number;
  remainingToday: number;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `${prefix}-${crypto.randomUUID().slice(0, 5)}`;
  const email = `melt-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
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
  return { cookie: extractSessionCookie(res), userId: body.user.id };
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
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function setConfig(entries: Partial<typeof MELT_CONFIG>): Promise<void> {
  for (const [key, value] of Object.entries(entries)) {
    await db
      .insertInto('game_config')
      .values({ key, value })
      .onConflict((oc) => oc.column('key').doUpdateSet({ value, updated_at: new Date() }))
      .execute();
  }
}

const BASE_TIME = Date.UTC(2026, 0, 1, 12, 0, 0);

async function createCard(
  userId: string,
  refCode: string,
  acquiredAt: Date,
  rarity: Rarity = 'RARE',
): Promise<string> {
  const inserted = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: refCode,
      rarity,
      score: EDITION_SCORE[rarity],
      acquired_at: acquiredAt,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return inserted.id;
}

async function createManyCopies(
  userId: string,
  refCode: string,
  count: number,
  rarity: Rarity = 'RARE',
): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    ids.push(await createCard(userId, refCode, new Date(BASE_TIME + index * 1_000), rarity));
  }
  return ids;
}

interface TwelveFixture {
  refs: string[];
  protectedIds: Set<string>;
  eligibleIds: string[];
}

/** 12 exemplaires RARE sur 4 références, 3 par référence : 8 éligibles, 4 protégés. */
async function seedTwelve(player: Player, label: string): Promise<TwelveFixture> {
  const refs = [1, 2, 3, 4].map((index) => `${prefix}-${label}-R${index}`);
  const protectedIds = new Set<string>();
  const eligibleIds: string[] = [];
  let tick = 0;
  for (const refCode of refs) {
    for (let copy = 0; copy < 3; copy += 1) {
      const id = await createCard(player.userId, refCode, new Date(BASE_TIME + tick * 60_000));
      tick += 1;
      if (copy === 0) protectedIds.add(id);
      else eligibleIds.push(id);
    }
  }
  return { refs, protectedIds, eligibleIds };
}

/** Ajoute 2 exemplaires éligibles à la première référence : 10 éligibles au total. */
async function addTwoEligible(player: Player, fixture: TwelveFixture): Promise<string[]> {
  const refCode = fixture.refs[0];
  if (!refCode) throw new Error('Référence de fixture absente.');
  const first = await createCard(player.userId, refCode, new Date(BASE_TIME + 10_000_000));
  const second = await createCard(player.userId, refCode, new Date(BASE_TIME + 10_060_000));
  fixture.eligibleIds.push(first, second);
  return [first, second];
}

function meltState(player: Player): Promise<MeltStateBody> {
  return authFetch('/api/v1/atelier/melt', {}, player.cookie).then(async (response) => {
    expect(response.status).toBe(200);
    return (await response.json()) as MeltStateBody;
  });
}

function melt(player: Player, rarity: string): Promise<Response> {
  return authFetch(
    '/api/v1/atelier/melt',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rarity }),
    },
    player.cookie,
  );
}

async function rareState(player: Player): Promise<MeltRarityStateBody> {
  const state = await meltState(player);
  const rare = state.rarities.find((entry) => entry.rarity === 'RARE');
  if (!rare) throw new Error('Entrée RARE absente de l’état de fonte.');
  return rare;
}

type EngagementKind = 'market_listing' | 'trade_pending' | 'auction_open' | 'tableau' | 'locked';

async function engageCard(kind: EngagementKind, player: Player, cardId: string): Promise<void> {
  switch (kind) {
    case 'market_listing':
      await db
        .insertInto('market_listings')
        .values({ seller_id: player.userId, user_card_id: cardId, price: 10 })
        .execute();
      break;
    case 'trade_pending': {
      const receiver = await signUp('melt-trade-peer');
      const requested = await createCard(
        receiver.userId,
        `${prefix}-TRADE-REQ-${crypto.randomUUID().slice(0, 4)}`,
        new Date(BASE_TIME),
      );
      await db
        .insertInto('trade_offers')
        .values({
          proposer_id: player.userId,
          receiver_id: receiver.userId,
          offered_card_id: cardId,
          requested_card_id: requested,
          expires_at: new Date(Date.now() + DAY_MS),
        })
        .execute();
      break;
    }
    case 'auction_open':
      await db
        .insertInto('market_auctions')
        .values({
          seller_id: player.userId,
          user_card_id: cardId,
          start_price: 10,
          min_increment: 5,
          status: 'OPEN',
          ends_at: new Date(Date.now() + DAY_MS),
        })
        .execute();
      break;
    case 'tableau':
      await db
        .insertInto('tableaux')
        .values({
          user_id: player.userId,
          name: 'Spec fonte',
          commune_card_id: cardId,
          score: 100,
        })
        .execute();
      break;
    case 'locked':
      await db.updateTable('user_cards').set({ locked: true }).where('id', '=', cardId).execute();
      break;
  }
}

beforeAll(async () => {
  await runMigrations(db);
  await setConfig(MELT_CONFIG);
});

afterEach(async () => {
  setChallengeClock(null);
  await setConfig(MELT_CONFIG);
});

afterAll(async () => {
  setChallengeClock(null);
  await setConfig(MELT_CONFIG);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Fonte des doublons — domaine pur (base §4.26)', () => {
  it('expose les constantes et les six raretés fondables', () => {
    expect(MELT_SIZE).toBe(5);
    expect(MELT_DAILY_CAP_DEFAULT).toBe(4);
    expect(MELT_RARITIES).toEqual(RARITY);
    expect(MELT_RARITIES).toHaveLength(6);

    for (const rarity of RARITY) expect(isMeltRarity(rarity)).toBe(true);
    expect(isMeltRarity('rare')).toBe(false);
    expect(isMeltRarity('MONUMENT')).toBe(false);
    expect(isMeltRarity('INCONNUE')).toBe(false);
    expect(isMeltRarity(null)).toBe(false);
    expect(isMeltRarity(7)).toBe(false);
  });

  it('calcule le contingent éligible : premier exemplaire de chaque groupe protégé', () => {
    expect(eligibleCounts({})).toBe(0);
    expect(eligibleCounts({ 'COMMUNE:A:RARE': 1 })).toBe(0);
    expect(eligibleCounts({ 'COMMUNE:A:RARE': 3 })).toBe(2);
    expect(eligibleCounts({ 'COMMUNE:A:RARE': 3, 'COMMUNE:B:RARE': 1 })).toBe(2);
    expect(eligibleCounts({ 'COMMUNE:A:RARE': 3, 'COMMUNE:B:RARE': 4 })).toBe(5);
    expect(eligibleCounts({ 'COMMUNE:A:RARE': 0, 'COMMUNE:B:RARE': 2 })).toBe(1);

    const byGroup = new Map<string, number>([
      ['COMMUNE:A:RARE', 3],
      ['COMMUNE:B:EPIQUE', 2],
      ['RUE:C:COMMUNE', 1],
    ]);
    expect(eligibleCounts(byGroup)).toBe(3);
  });

  it('sélectionne les exemplaires éligibles dans l’ordre global (acquiredAt, id)', () => {
    const t = (minute: number) => new Date(BASE_TIME + minute * 60_000);
    const cards: MeltCandidate[] = [
      { id: 'a1', category: 'COMMUNE', refCode: 'A', rarity: 'RARE', acquiredAt: t(0) },
      { id: 'a2', category: 'COMMUNE', refCode: 'A', rarity: 'RARE', acquiredAt: t(1) },
      { id: 'a3', category: 'COMMUNE', refCode: 'A', rarity: 'RARE', acquiredAt: t(2) },
      { id: 'b1', category: 'COMMUNE', refCode: 'B', rarity: 'RARE', acquiredAt: t(0) },
      { id: 'b2', category: 'COMMUNE', refCode: 'B', rarity: 'RARE', acquiredAt: t(5) },
      { id: 'b3', category: 'COMMUNE', refCode: 'B', rarity: 'RARE', acquiredAt: t(6) },
      { id: 'c1', category: 'COMMUNE', refCode: 'C', rarity: 'EPIQUE', acquiredAt: t(0) },
    ];

    expect(selectMeltCards(cards, 1).map((card) => card.id)).toEqual(['a2']);
    expect(selectMeltCards(cards, 2).map((card) => card.id)).toEqual(['a2', 'a3']);
    expect(selectMeltCards(cards, 10).map((card) => card.id)).toEqual(['a2', 'a3', 'b2', 'b3']);
    // Le premier exemplaire libre de chaque groupe n'est jamais retenu.
    for (const protectedId of ['a1', 'b1', 'c1']) {
      expect(selectMeltCards(cards, 10).some((card) => card.id === protectedId)).toBe(false);
    }
    expect(selectMeltCards(cards, 0)).toEqual([]);
    expect(selectMeltCards([], 10)).toEqual([]);

    // Égalité d'instant : départage par id croissant.
    const tied: MeltCandidate[] = [
      { id: 'a1', category: 'COMMUNE', refCode: 'A', rarity: 'RARE', acquiredAt: t(0) },
      { id: 'b2', category: 'COMMUNE', refCode: 'A', rarity: 'RARE', acquiredAt: t(1) },
      { id: 'a2', category: 'COMMUNE', refCode: 'A', rarity: 'RARE', acquiredAt: t(1) },
    ];
    expect(selectMeltCards(tied, 10).map((card) => card.id)).toEqual(['a2', 'b2']);
  });
});

describe('Fonte des doublons — API (base §4.26)', () => {
  it('Setup : GET /melt rend les six raretés, RARE éligible 8 sur 5 requis', async () => {
    const player = await signUp('melt-setup');
    await seedTwelve(player, 'SETUP');

    const body = await meltState(player);
    expect(body.enabled).toBe(true);
    expect(body.dailyCap).toBe(4);
    expect(body.usedToday).toBe(0);
    expect(body.remainingToday).toBe(4);
    expect(body.rarities).toHaveLength(6);
    expect(body.rarities.map((entry) => entry.rarity)).toEqual([...RARITY]);
    expect(body.rarities).toEqual(
      RARITY.map((rarity) => ({
        rarity,
        eligible: rarity === 'RARE' ? 8 : 0,
        required: 5,
        canMelt: rarity === 'RARE',
      })),
    );
    expect(body.rarities.find((entry) => entry.rarity === 'RARE')).toEqual({
      rarity: 'RARE',
      eligible: 8,
      required: 5,
      canMelt: true,
    });
  });

  it('Happy path : 5 éligibles fondent en 1 charge, sans toucher aux engagées', async () => {
    const player = await signUp('melt-happy');
    const fixture = await seedTwelve(player, 'HAPPY');
    await addTwoEligible(player, fixture);

    // Cartes engagées hors contingent : elles ne doivent jamais être supprimées.
    const engaged: Array<{ kind: EngagementKind; id: string }> = [];
    for (const kind of [
      'market_listing',
      'trade_pending',
      'auction_open',
      'tableau',
      'locked',
    ] as const) {
      const id = await createCard(
        player.userId,
        `${prefix}-ENG-${kind}-${crypto.randomUUID().slice(0, 4)}`,
        new Date(BASE_TIME + 20_000_000),
      );
      await engageCard(kind, player, id);
      engaged.push({ kind, id });
    }

    const response = await melt(player, 'RARE');
    expect(response.status).toBe(200);
    expect((await response.json()) as MeltResultBody).toEqual({
      melted: 5,
      rarity: 'RARE',
      chargesGranted: 1,
      remainingEligible: 5,
      remainingToday: 3,
    });

    const remaining = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', player.userId)
      .where('category', '=', 'COMMUNE')
      .where('rarity', '=', 'RARE')
      .execute();
    const remainingIds = new Set(remaining.map((row) => row.id));
    for (const protectedId of fixture.protectedIds) {
      expect(remainingIds.has(protectedId)).toBe(true);
    }
    const consumedIds = fixture.eligibleIds.slice(0, 5);
    const keptEligibleIds = fixture.eligibleIds.slice(5);
    expect(consumedIds).toHaveLength(5);
    expect(keptEligibleIds).toHaveLength(5);
    for (const eligibleId of consumedIds) {
      expect(remainingIds.has(eligibleId)).toBe(false);
    }
    for (const eligibleId of keptEligibleIds) {
      expect(remainingIds.has(eligibleId)).toBe(true);
    }
    for (const entry of engaged) {
      expect(remainingIds.has(entry.id)).toBe(true);
    }

    // Les engagements restent intacts.
    const listings = await db
      .selectFrom('market_listings')
      .select(['user_card_id', 'status'])
      .where('seller_id', '=', player.userId)
      .execute();
    expect(listings.some((row) => row.status === 'OPEN')).toBe(true);
    const offers = await db
      .selectFrom('trade_offers')
      .select('status')
      .where('proposer_id', '=', player.userId)
      .execute();
    expect(offers).toHaveLength(1);
    expect(offers[0]?.status).toBe('PENDING');
    const auctions = await db
      .selectFrom('market_auctions')
      .select('status')
      .where('seller_id', '=', player.userId)
      .execute();
    expect(auctions).toHaveLength(1);
    expect(auctions[0]?.status).toBe('OPEN');
    const tableaux = await db
      .selectFrom('tableaux')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(tableaux).toHaveLength(1);
    const locked = await db
      .selectFrom('user_cards')
      .select('locked')
      .where('id', '=', engaged.find((entry) => entry.kind === 'locked')?.id ?? '')
      .executeTakeFirstOrThrow();
    expect(locked.locked).toBe(true);

    const events = await db
      .selectFrom('duplicate_melt_events')
      .select(['rarity', 'cards_consumed', 'charges_granted'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({
      rarity: 'RARE',
      cards_consumed: 5,
      charges_granted: 1,
    });

    const charges = await db
      .selectFrom('user_scratch_charges')
      .select(['bonus_charges', 'charges'])
      .where('user_id', '=', player.userId)
      .executeTakeFirstOrThrow();
    expect(charges.bonus_charges).toBe(1);
  });

  it('Happy path : une ligne de charges existante voit son bonus augmenter de 1', async () => {
    const player = await signUp('melt-bonus');
    const fixture = await seedTwelve(player, 'BONUS');
    await addTwoEligible(player, fixture);
    await db
      .insertInto('user_scratch_charges')
      .values({
        user_id: player.userId,
        charges: 4,
        bonus_charges: 2,
        last_regen_at: new Date(BASE_TIME),
      })
      .execute();

    const response = await melt(player, 'RARE');
    expect(response.status).toBe(200);

    const row = await db
      .selectFrom('user_scratch_charges')
      .select(['charges', 'bonus_charges'])
      .where('user_id', '=', player.userId)
      .executeTakeFirstOrThrow();
    expect(row.charges).toBe(4);
    expect(row.bonus_charges).toBe(3);
  });

  it('Edge case : moins de 5 éligibles répond 409 MELT_NOT_ENOUGH avec compteurs', async () => {
    const player = await signUp('melt-not-enough');
    const refA = `${prefix}-NE-A`;
    const refB = `${prefix}-NE-B`;
    for (let index = 0; index < 3; index += 1) {
      await createCard(player.userId, refA, new Date(BASE_TIME + index * 60_000));
      await createCard(player.userId, refB, new Date(BASE_TIME + (index + 3) * 60_000));
    }

    const response = await melt(player, 'RARE');
    expect(response.status).toBe(409);
    const body = (await response.json()) as ErrorBody;
    expect(body.code).toBe('MELT_NOT_ENOUGH');
    expect(body.eligible).toBe(4);
    expect(body.required).toBe(5);
    expect(body.message).toContain('5');
    expect(body.message).toContain('4');

    const cards = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(cards).toHaveLength(6);
    const events = await db
      .selectFrom('duplicate_melt_events')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toHaveLength(0);
    const charges = await db
      .selectFrom('user_scratch_charges')
      .select('bonus_charges')
      .where('user_id', '=', player.userId)
      .execute();
    expect(charges).toHaveLength(0);
  });

  for (const kind of [
    'market_listing',
    'trade_pending',
    'auction_open',
    'tableau',
    'locked',
  ] as const) {
    it(`Edge case : l’engagement ${kind} retire l’exemplaire du contingent éligible`, async () => {
      const player = await signUp(`melt-eng-${kind}`);
      const ref = `${prefix}-ENG-${kind}`;
      const ids: string[] = [];
      for (let index = 0; index < 4; index += 1) {
        ids.push(await createCard(player.userId, ref, new Date(BASE_TIME + index * 60_000)));
      }
      const protectedId = ids[0];
      const target = ids[1];
      if (!protectedId || !target) throw new Error('Fixture d’engagement incomplète.');

      const before = await rareState(player);
      expect(before.eligible).toBe(3);
      expect(before.canMelt).toBe(false);

      await engageCard(kind, player, target);
      const after = await rareState(player);
      expect(after.eligible).toBe(2);

      // La copie protégée (premier exemplaire libre du groupe) n'est jamais comptée
      // comme éligible : seule, elle laisse le contingent à zéro.
      const other = await signUp(`melt-single-${kind}`);
      await createCard(other.userId, `${prefix}-SINGLE-${kind}`, new Date(BASE_TIME));
      expect((await rareState(other)).eligible).toBe(0);
      expect(protectedId).not.toBe(target);
    });
  }

  it('Edge case : 5e fonte le même jour Paris refusée, autorisée après minuit', async () => {
    const beforeMidnight = new Date('2026-12-15T22:30:00Z'); // 23:30 Europe/Paris
    setChallengeClock(() => beforeMidnight);
    const player = await signUp('melt-cap');
    // 28 copies : 1 protégée et 27 éligibles, soit 4 fontes puis 7 éligibles restants.
    await createManyCopies(player.userId, `${prefix}-CAP`, 28);

    for (let index = 0; index < 4; index += 1) {
      const response = await melt(player, 'RARE');
      expect(response.status).toBe(200);
      expect((await response.json()) as MeltResultBody).toEqual({
        melted: 5,
        rarity: 'RARE',
        chargesGranted: 1,
        remainingEligible: 27 - (index + 1) * 5,
        remainingToday: 3 - index,
      });
    }

    const eventsAfterFour = await db
      .selectFrom('duplicate_melt_events')
      .select(['rarity', 'cards_consumed', 'charges_granted'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(eventsAfterFour).toHaveLength(4);
    for (const event of eventsAfterFour) {
      expect(event).toEqual({
        rarity: 'RARE',
        cards_consumed: 5,
        charges_granted: 1,
      });
    }

    const stateBefore = await meltState(player);
    expect(stateBefore.usedToday).toBe(4);
    expect(stateBefore.remainingToday).toBe(0);
    expect(stateBefore.rarities.find((entry) => entry.rarity === 'RARE')).toEqual({
      rarity: 'RARE',
      eligible: 7,
      required: 5,
      canMelt: false,
    });

    const fifth = await melt(player, 'RARE');
    expect(fifth.status).toBe(409);
    expect(((await fifth.json()) as ErrorBody).code).toBe('MELT_DAILY_CAP');

    const eventsAfterRefusal = await db
      .selectFrom('duplicate_melt_events')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(eventsAfterRefusal).toHaveLength(4);

    // Juste après minuit à Paris (16 décembre 00:05 = 15 décembre 23:05 UTC).
    setChallengeClock(() => new Date('2026-12-15T23:05:00Z'));
    const stateAfterMidnight = await meltState(player);
    expect(stateAfterMidnight.usedToday).toBe(0);
    expect(stateAfterMidnight.remainingToday).toBe(4);
    expect(stateAfterMidnight.rarities.find((entry) => entry.rarity === 'RARE')).toEqual({
      rarity: 'RARE',
      eligible: 7,
      required: 5,
      canMelt: true,
    });

    const afterMidnight = await melt(player, 'RARE');
    expect(afterMidnight.status).toBe(200);
    expect((await afterMidnight.json()) as MeltResultBody).toEqual({
      melted: 5,
      rarity: 'RARE',
      chargesGranted: 1,
      remainingEligible: 2,
      remainingToday: 3,
    });

    const eventsAfterMidnight = await db
      .selectFrom('duplicate_melt_events')
      .select(['cards_consumed', 'charges_granted'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(eventsAfterMidnight).toHaveLength(5);
    for (const event of eventsAfterMidnight) {
      expect(event).toEqual({ cards_consumed: 5, charges_granted: 1 });
    }
  });

  it('Edge case : désactivée, GET vide, POST 503, aucune écriture', async () => {
    const player = await signUp('melt-disabled');
    const fixture = await seedTwelve(player, 'DIS');
    await addTwoEligible(player, fixture);
    await setConfig({ DUPLICATE_MELT_ENABLED: false });

    const body = await meltState(player);
    expect(body).toEqual({
      enabled: false,
      dailyCap: 4,
      usedToday: 0,
      remainingToday: 0,
      rarities: [],
    });

    const response = await melt(player, 'RARE');
    expect(response.status).toBe(503);
    expect(((await response.json()) as ErrorBody).code).toBe('DUPLICATE_MELT_DISABLED');

    const cards = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(cards).toHaveLength(14);
    const events = await db
      .selectFrom('duplicate_melt_events')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toHaveLength(0);
    const charges = await db
      .selectFrom('user_scratch_charges')
      .select('bonus_charges')
      .where('user_id', '=', player.userId)
      .execute();
    expect(charges).toHaveLength(0);
  });

  it('Edge case : rareté inconnue, sans session, invité', async () => {
    const player = await signUp('melt-rarity');
    const fixture = await seedTwelve(player, 'RAR');
    await addTwoEligible(player, fixture);

    const invalid = await melt(player, 'INCONNUE');
    expect(invalid.status).toBe(422);
    expect(((await invalid.json()) as ErrorBody).code).toBe('MELT_INVALID_RARITY');
    const events = await db
      .selectFrom('duplicate_melt_events')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toHaveLength(0);

    const anonymousGet = await authFetch('/api/v1/atelier/melt');
    expect(anonymousGet.status).toBe(401);
    expect(((await anonymousGet.json()) as ErrorBody).code).toBe('UNAUTHORIZED');
    const anonymousPost = await authFetch('/api/v1/atelier/melt', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rarity: 'RARE' }),
    });
    expect(anonymousPost.status).toBe(401);
    expect(((await anonymousPost.json()) as ErrorBody).code).toBe('UNAUTHORIZED');

    const guest = await signInGuest();
    const guestGet = await authFetch('/api/v1/atelier/melt', {}, guest.cookie);
    expect(guestGet.status).toBe(403);
    expect(((await guestGet.json()) as ErrorBody).code).toBe('GUEST_REGISTRATION_REQUIRED');
    const guestPost = await melt(guest, 'RARE');
    expect(guestPost.status).toBe(403);
    expect(((await guestPost.json()) as ErrorBody).code).toBe('GUEST_REGISTRATION_REQUIRED');
    const guestEvents = await db
      .selectFrom('duplicate_melt_events')
      .select('id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(guestEvents).toHaveLength(0);
  });

  it('Edge case : deux fontes concurrentes avec 5 éligibles, une seule réussit', async () => {
    const player = await signUp('melt-race-one');
    const ref = `${prefix}-RACE1`;
    const ids = await createManyCopies(player.userId, ref, 6);

    const responses = await Promise.all([melt(player, 'RARE'), melt(player, 'RARE')]);
    const statuses = responses.map((response) => response.status).sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    const failed = responses.find((response) => response.status === 409);
    if (!failed) throw new Error('Aucune fonte concurrente refusée.');
    expect(((await failed.json()) as ErrorBody).code).toBe('MELT_NOT_ENOUGH');

    const remaining = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe(ids[0]);

    const events = await db
      .selectFrom('duplicate_melt_events')
      .select(['id', 'cards_consumed'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toHaveLength(1);
    expect(events[0]?.cards_consumed).toBe(5);
    const charges = await db
      .selectFrom('user_scratch_charges')
      .select('bonus_charges')
      .where('user_id', '=', player.userId)
      .executeTakeFirstOrThrow();
    expect(charges.bonus_charges).toBe(1);
  });

  it('Edge case : concurrence bornée par le plafond du jour, jamais de dépassement', async () => {
    const player = await signUp('melt-race-cap');
    const ref = `${prefix}-RACE2`;
    await createManyCopies(player.userId, ref, 25);

    const responses = await Promise.all([
      melt(player, 'RARE'),
      melt(player, 'RARE'),
      melt(player, 'RARE'),
      melt(player, 'RARE'),
      melt(player, 'RARE'),
    ]);
    const statuses = responses.map((response) => response.status).sort((a, b) => a - b);
    expect(statuses).toEqual([200, 200, 200, 200, 409]);
    const failed = responses.find((response) => response.status === 409);
    if (!failed) throw new Error('Aucune fonte concurrente refusée par le plafond.');
    expect(((await failed.json()) as ErrorBody).code).toBe('MELT_DAILY_CAP');

    const remaining = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(remaining).toHaveLength(5);

    const events = await db
      .selectFrom('duplicate_melt_events')
      .select('id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toHaveLength(4);
    const charges = await db
      .selectFrom('user_scratch_charges')
      .select('bonus_charges')
      .where('user_id', '=', player.userId)
      .executeTakeFirstOrThrow();
    expect(charges.bonus_charges).toBe(4);
  });
});

describe('Fonte des doublons — migration 0041', () => {
  it('rejoue up deux fois, down symétrique puis up, sans perdre clés ni table', async () => {
    const replay = migration0041.up as unknown as (exec: typeof db) => Promise<void>;
    const rollback = migration0041.down as unknown as (exec: typeof db) => Promise<void>;
    const keys = Object.keys(MELT_CONFIG);

    await setConfig(MELT_CONFIG_0041);
    await replay(db);
    await replay(db);

    let rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', keys)
      .execute();
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.value).toBe(MELT_CONFIG_0041[row.key as keyof typeof MELT_CONFIG_0041]);
    }
    expect(await db.selectFrom('duplicate_melt_events').select('id').limit(0).execute()).toEqual(
      [],
    );

    await rollback(db);
    rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', keys)
      .execute();
    expect(rows).toHaveLength(0);

    await replay(db);
    rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', keys)
      .execute();
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.value).toBe(MELT_CONFIG_0041[row.key as keyof typeof MELT_CONFIG_0041]);
    }
    expect(await db.selectFrom('duplicate_melt_events').select('id').limit(0).execute()).toEqual(
      [],
    );
  });
});

describe('Fonte des doublons — migration 0046', () => {
  it('passe 10/2 à 5/4, restaure 10/2 au down, rejoue et garde le journal', async () => {
    const replay = migration0046.up as unknown as (exec: typeof db) => Promise<void>;
    const rollback = migration0046.down as unknown as (exec: typeof db) => Promise<void>;
    const keys = Object.keys(MELT_CONFIG);

    // Base issue de `0041` : 10/2 semés et une ligne de journal existante.
    await setConfig(MELT_CONFIG_0041);
    const player = await signUp('melt-mig-0046');
    await db
      .insertInto('duplicate_melt_events')
      .values({
        user_id: player.userId,
        rarity: 'RARE',
        cards_consumed: 10,
        charges_granted: 1,
      })
      .execute();
    const eventsBefore = await db
      .selectFrom('duplicate_melt_events')
      .select(['rarity', 'cards_consumed', 'charges_granted'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(eventsBefore).toHaveLength(1);

    await replay(db);
    await replay(db);

    let rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', keys)
      .execute();
    expect(rows).toHaveLength(3);
    let byKey = new Map(rows.map((row) => [row.key, row.value]));
    expect(byKey.get('DUPLICATE_MELT_SIZE')).toBe(5);
    expect(byKey.get('DUPLICATE_MELT_DAILY_CAP')).toBe(4);
    expect(byKey.get('DUPLICATE_MELT_ENABLED')).toBe(true);
    let events = await db
      .selectFrom('duplicate_melt_events')
      .select(['rarity', 'cards_consumed', 'charges_granted'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toEqual(eventsBefore);

    await rollback(db);
    rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', keys)
      .execute();
    expect(rows).toHaveLength(3);
    byKey = new Map(rows.map((row) => [row.key, row.value]));
    expect(byKey.get('DUPLICATE_MELT_SIZE')).toBe(10);
    expect(byKey.get('DUPLICATE_MELT_DAILY_CAP')).toBe(2);
    expect(byKey.get('DUPLICATE_MELT_ENABLED')).toBe(true);
    events = await db
      .selectFrom('duplicate_melt_events')
      .select(['rarity', 'cards_consumed', 'charges_granted'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toEqual(eventsBefore);

    await replay(db);
    rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', keys)
      .execute();
    expect(rows).toHaveLength(3);
    byKey = new Map(rows.map((row) => [row.key, row.value]));
    expect(byKey.get('DUPLICATE_MELT_SIZE')).toBe(5);
    expect(byKey.get('DUPLICATE_MELT_DAILY_CAP')).toBe(4);
    events = await db
      .selectFrom('duplicate_melt_events')
      .select(['rarity', 'cards_consumed', 'charges_granted'])
      .where('user_id', '=', player.userId)
      .execute();
    expect(events).toEqual(eventsBefore);
  });

  it('crée les clés absentes au up sans toucher à la table du journal', async () => {
    const replay = migration0046.up as unknown as (exec: typeof db) => Promise<void>;
    await db
      .deleteFrom('game_config')
      .where('key', 'in', ['DUPLICATE_MELT_SIZE', 'DUPLICATE_MELT_DAILY_CAP'])
      .execute();

    await replay(db);

    const rows = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', ['DUPLICATE_MELT_SIZE', 'DUPLICATE_MELT_DAILY_CAP'])
      .execute();
    const byKey = new Map(rows.map((row) => [row.key, row.value]));
    expect(byKey.get('DUPLICATE_MELT_SIZE')).toBe(5);
    expect(byKey.get('DUPLICATE_MELT_DAILY_CAP')).toBe(4);
    expect(await db.selectFrom('duplicate_melt_events').select('id').limit(0).execute()).toEqual(
      [],
    );
  });
});

describe('Fonte des doublons — libellés web', () => {
  it('privilégie le message serveur chiffré puis retombe sur le libellé du code', () => {
    const serverMessage = `Vous avez atteint la limite de ${MELT_DAILY_CAP_DEFAULT + 3} fontes pour aujourd’hui.`;
    expect(meltErrorText('MELT_DAILY_CAP', serverMessage)).toBe(serverMessage);
    expect(meltErrorText('MELT_NOT_ENOUGH', '')).toBe(
      `Il faut ${MELT_SIZE} exemplaires éligibles pour fondre des doublons.`,
    );
    expect(meltErrorText('MELT_INVALID_RARITY', '')).toBe('Cette rareté ne peut pas être fondue.');
    expect(meltErrorText('DUPLICATE_MELT_DISABLED', '')).toBe(
      'La fonte des doublons est désactivée.',
    );
    expect(meltErrorText('CODE_INCONNU', '')).toBe('');
    expect(meltErrorText(null, '')).toBe('');
  });
});
