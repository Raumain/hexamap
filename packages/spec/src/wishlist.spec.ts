import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import { DAY_MS } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];
const communeCodes = Array.from({ length: 21 }, (_, index) => `${prefix}-C${index}`);
const c0: string = `${prefix}-C0`;
const c1: string = `${prefix}-C1`;
const c2: string = `${prefix}-C2`;
const c3: string = `${prefix}-C3`;
let odonymeId = '';

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<{ cookie: string; userId: string; pseudo: string }> {
  const pseudo = `${prefix}-${label}-${crypto.randomUUID().slice(0, 6)}`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email: `wishlist-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id, pseudo };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function insertCard(
  userId: string,
  refCode: string,
  options: { locked?: boolean } = {},
): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: refCode,
      rarity: 'RARE',
      score: 500,
      locked: options.locked ?? false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function setAlertsEnabled(value: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', 'WISHLIST_ALERTS_ENABLED')
    .execute();
}

async function makeFriends(a: string, b: string): Promise<void> {
  await db
    .insertInto('friendships')
    .values({
      requester_id: a,
      addressee_id: b,
      status: 'ACCEPTED',
      responded_at: new Date(),
    })
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);

  await db
    .insertInto('ref_regions')
    .values({ code: `${prefix}-R`, nom: 'Région Souhaits' })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: `${prefix}-D`,
      nom: 'Département Souhaits',
      code_region: `${prefix}-R`,
      population: 1000,
    })
    .execute();
  for (const [index, code] of communeCodes.entries()) {
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: code,
        nom: `Commune Souhaits ${index}`,
        code_departement: `${prefix}-D`,
        code_region: `${prefix}-R`,
        population: 5000,
        rarete: 'RARE',
        score_base: 900,
      })
      .execute();
  }
  const odonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-odonyme`,
      nom_affichage: 'Rue Souhaits',
      nb_communes: 1,
      rarete: 'EPIQUE',
      score_base: 1200,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  odonymeId = odonyme.id;
});

afterAll(async () => {
  await setAlertsEnabled(true);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.deleteFrom('ref_communes').where('code_insee', 'in', communeCodes).execute();
  if (odonymeId !== '') {
    await db.deleteFrom('ref_odonymes').where('id', '=', odonymeId).execute();
  }
  await db.deleteFrom('ref_departements').where('code', '=', `${prefix}-D`).execute();
  await db.deleteFrom('ref_regions').where('code', '=', `${prefix}-R`).execute();
  await db.destroy();
});

describe('P0.4 — souhaits, alertes marché et matching troc', () => {
  it('ajoute un souhait de façon idempotente et rend la limite de 20', async () => {
    const a = await signUp('a');

    const initial = await authFetch('/api/v1/wishlist', {}, a.cookie);
    expect(initial.status).toBe(200);
    expect(await initial.json()).toEqual({ items: [], limit: 20 });

    const added = await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'COMMUNE', refCode: c0 }),
      a.cookie,
    );
    expect(added.status).toBe(200);
    const addedBody = (await added.json()) as {
      added: boolean;
      item: { category: string; refCode: string; nom: string };
    };
    expect(addedBody.added).toBe(true);
    expect(addedBody.item.category).toBe('COMMUNE');
    expect(addedBody.item.refCode).toBe(c0);
    expect(addedBody.item.nom).toBe('Commune Souhaits 0');

    const duplicate = await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'COMMUNE', refCode: c0 }),
      a.cookie,
    );
    expect(duplicate.status).toBe(200);
    expect(((await duplicate.json()) as { added: boolean }).added).toBe(false);

    const list = await authFetch('/api/v1/wishlist', {}, a.cookie);
    const listBody = (await list.json()) as { items: unknown[]; limit: number };
    expect(listBody.items).toHaveLength(1);
    expect(listBody.limit).toBe(20);
  });

  it('refuse une catégorie inconnue et une référence absente sans rien écrire', async () => {
    const player = await signUp('invalid');

    const category = await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'NOPE', refCode: c0 }),
      player.cookie,
    );
    expect(category.status).toBe(422);
    expect(((await category.json()) as { code: string }).code).toBe('WISHLIST_INVALID_CATEGORY');

    const missing = await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'COMMUNE', refCode: `${prefix}-missing` }),
      player.cookie,
    );
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as { code: string }).code).toBe('WISHLIST_REFERENCE_NOT_FOUND');

    const list = await authFetch('/api/v1/wishlist', {}, player.cookie);
    expect(((await list.json()) as { items: unknown[] }).items).toHaveLength(0);
  });

  it('refuse la 21e référence distincte', async () => {
    const player = await signUp('limit');
    for (const code of communeCodes.slice(1, 21)) {
      const res = await authFetch(
        '/api/v1/wishlist',
        jsonInit('POST', { category: 'COMMUNE', refCode: code }),
        player.cookie,
      );
      expect(res.status).toBe(200);
    }

    const overflow = await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'COMMUNE', refCode: c0 }),
      player.cookie,
    );
    expect(overflow.status).toBe(409);
    expect(((await overflow.json()) as { code: string }).code).toBe('WISHLIST_LIMIT_REACHED');
  });

  it('notifie les souhaiteurs non vendeurs et non bloqués à la création d’une annonce', async () => {
    const seller = await signUp('seller');
    const wisher = await signUp('wisher');
    const blocked = await signUp('blocked');

    await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'COMMUNE', refCode: c0 }),
      wisher.cookie,
    );
    await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'COMMUNE', refCode: c0 }),
      blocked.cookie,
    );
    await db
      .insertInto('blocks')
      .values({ blocker_id: seller.userId, blocked_id: blocked.userId })
      .execute();

    const cardId = await insertCard(seller.userId, c0);
    const listingRes = await authFetch(
      '/api/v1/market/listings',
      jsonInit('POST', { userCardId: cardId, price: 120 }),
      seller.cookie,
    );
    expect(listingRes.status).toBe(201);
    const listingBody = (await listingRes.json()) as { listing: { id: string } };

    const wisherNotifications = await authFetch(
      '/api/v1/notifications?family=MARKET',
      {},
      wisher.cookie,
    );
    const wisherBody = (await wisherNotifications.json()) as {
      items: Array<{ kind: string; payload: Record<string, unknown> }>;
    };
    const match = wisherBody.items.find((item) => item.kind === 'WISHLIST_MATCH');
    expect(match).toBeDefined();
    expect(match?.payload.listingId).toBe(listingBody.listing.id);
    expect(match?.payload.price).toBe(120);

    const sellerNotifications = await authFetch(
      '/api/v1/notifications?family=MARKET',
      {},
      seller.cookie,
    );
    expect(
      ((await sellerNotifications.json()) as { items: Array<{ kind: string }> }).items.some(
        (item) => item.kind === 'WISHLIST_MATCH',
      ),
    ).toBe(false);

    const blockedNotifications = await authFetch(
      '/api/v1/notifications?family=MARKET',
      {},
      blocked.cookie,
    );
    expect(
      ((await blockedNotifications.json()) as { items: Array<{ kind: string }> }).items.some(
        (item) => item.kind === 'WISHLIST_MATCH',
      ),
    ).toBe(false);

    // Annuler une annonce après coup ne retire pas l'avis déjà émis, mais ne
    // produit aucune nouvelle émission ; désactiver les alertes non plus.
    const secondCard = await insertCard(seller.userId, c0);
    const secondListing = await authFetch(
      '/api/v1/market/listings',
      jsonInit('POST', { userCardId: secondCard, price: 130 }),
      seller.cookie,
    );
    expect(secondListing.status).toBe(201);
    const secondId = ((await secondListing.json()) as { listing: { id: string } }).listing.id;
    const cancel = await authFetch(
      `/api/v1/market/listings/${secondId}`,
      { method: 'DELETE' },
      seller.cookie,
    );
    expect(cancel.status).toBe(200);

    await setAlertsEnabled(false);
    try {
      const thirdCard = await insertCard(seller.userId, c0);
      const thirdListing = await authFetch(
        '/api/v1/market/listings',
        jsonInit('POST', { userCardId: thirdCard, price: 140 }),
        seller.cookie,
      );
      expect(thirdListing.status).toBe(201);

      const after = await authFetch('/api/v1/notifications?family=MARKET', {}, wisher.cookie);
      const afterBody = (await after.json()) as { items: Array<{ kind: string }> };
      const matches = afterBody.items.filter((item) => item.kind === 'WISHLIST_MATCH');
      expect(matches).toHaveLength(2);

      const crud = await authFetch('/api/v1/wishlist', {}, wisher.cookie);
      expect(crud.status).toBe(200);
    } finally {
      await setAlertsEnabled(true);
    }
  });

  it('le matching troc ne cite que les amis acceptés avec au moins deux copies libres', async () => {
    const a = await signUp('match-a');
    const friend = await signUp('match-b');
    const stranger = await signUp('match-c');

    await makeFriends(a.userId, friend.userId);
    await authFetch(
      '/api/v1/wishlist',
      jsonInit('POST', { category: 'COMMUNE', refCode: c1 }),
      a.cookie,
    );

    await insertCard(friend.userId, c1);
    await insertCard(friend.userId, c1);
    await insertCard(stranger.userId, c1);
    await insertCard(stranger.userId, c1);

    const res = await authFetch('/api/v1/wishlist/matches', {}, a.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<{
        category: string;
        refCode: string;
        friendId: string;
        pseudo: string;
        copies: number;
      }>;
      nextCursor: string | null;
    };
    const cited = body.items.find((item) => item.friendId === friend.userId);
    expect(cited).toBeDefined();
    expect(cited?.copies).toBe(2);
    expect(cited?.pseudo).toBe(friend.pseudo);
    expect(body.items.some((item) => item.friendId === stranger.userId)).toBe(false);

    // Une copie verrouillée ne compte pas : il n'en reste qu'une libre.
    await db
      .updateTable('user_cards')
      .set({ locked: true })
      .where('user_id', '=', friend.userId)
      .where('ref_code', '=', c1)
      .executeTakeFirst();
    const afterLock = await authFetch('/api/v1/wishlist/matches', {}, a.cookie);
    const afterLockBody = (await afterLock.json()) as {
      items: Array<{ friendId: string }>;
    };
    expect(afterLockBody.items.some((item) => item.friendId === friend.userId)).toBe(false);

    const removed = await authFetch(
      `/api/v1/wishlist/COMMUNE/${c1}`,
      { method: 'DELETE' },
      a.cookie,
    );
    expect(removed.status).toBe(200);
    expect(((await removed.json()) as { removed: boolean }).removed).toBe(true);
    const empty = await authFetch('/api/v1/wishlist', {}, a.cookie);
    expect(((await empty.json()) as { items: unknown[] }).items).toHaveLength(0);
  });

  it('regroupe les correspondances sur plusieurs souhaits et filtres de disponibilité', async () => {
    const wisher = await signUp('matrix-w');
    const friendA = await signUp('matrix-a');
    const friendB = await signUp('matrix-b');
    const outsider = await signUp('matrix-o');

    await makeFriends(wisher.userId, friendA.userId);
    await makeFriends(wisher.userId, friendB.userId);

    for (const refCode of [c2, c3]) {
      const added = await authFetch(
        '/api/v1/wishlist',
        jsonInit('POST', { category: 'COMMUNE', refCode }),
        wisher.cookie,
      );
      expect(added.status).toBe(200);
    }

    // friendA : 3 copies libres de c2 ; 3 copies de c3 dont une demandée dans
    // un troc PENDING → 2 copies libres.
    for (let index = 0; index < 3; index += 1) await insertCard(friendA.userId, c2);
    const friendAc3: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      friendAc3.push(await insertCard(friendA.userId, c3));
    }
    // friendB : 3 copies de c2 dont une offerte dans un troc PENDING → 2
    // copies libres ; 2 copies de c3 dont une en annonce OPEN → 1 seule libre.
    const friendBc2: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      friendBc2.push(await insertCard(friendB.userId, c2));
    }
    const friendBc3: string[] = [];
    for (let index = 0; index < 2; index += 1) {
      friendBc3.push(await insertCard(friendB.userId, c3));
    }
    // L'étranger possède tout en double mais n'est pas ami : rien ne sort.
    for (let index = 0; index < 4; index += 1) {
      await insertCard(outsider.userId, c2);
      await insertCard(outsider.userId, c3);
    }

    const wisherOfferedCard = await insertCard(wisher.userId, `${prefix}-C4`);
    const wisherRequestedCard = await insertCard(wisher.userId, `${prefix}-C5`);
    const expiresAt = new Date(Date.now() + DAY_MS);

    // Carte demandée par le wisher à friendA : la copie c3 est engagée.
    await db
      .insertInto('trade_offers')
      .values({
        proposer_id: wisher.userId,
        receiver_id: friendA.userId,
        offered_card_id: wisherOfferedCard,
        requested_card_id: friendAc3[0] as string,
        status: 'PENDING',
        expires_at: expiresAt,
      })
      .execute();
    // Carte offerte par friendB au wisher : la copie c2 est engagée.
    await db
      .insertInto('trade_offers')
      .values({
        proposer_id: friendB.userId,
        receiver_id: wisher.userId,
        offered_card_id: friendBc2[0] as string,
        requested_card_id: wisherRequestedCard,
        status: 'PENDING',
        expires_at: expiresAt,
      })
      .execute();
    // Annonce ouverte sur une copie c3 de friendB : une seule reste libre.
    await db
      .insertInto('market_listings')
      .values({
        seller_id: friendB.userId,
        user_card_id: friendBc3[0] as string,
        price: 100,
      })
      .execute();

    const res = await authFetch('/api/v1/wishlist/matches', {}, wisher.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<{
        category: string;
        refCode: string;
        friendId: string;
        pseudo: string;
        copies: number;
      }>;
    };
    expect(body.items).toHaveLength(3);
    const byKey = new Map(
      body.items.map((item) => [`${item.refCode}:${item.friendId}`, item] as const),
    );

    const aC2 = byKey.get(`${c2}:${friendA.userId}`);
    expect(aC2?.copies).toBe(3);
    expect(aC2?.pseudo).toBe(friendA.pseudo);

    const bC2 = byKey.get(`${c2}:${friendB.userId}`);
    expect(bC2?.copies).toBe(2);
    expect(bC2?.pseudo).toBe(friendB.pseudo);

    const aC3 = byKey.get(`${c3}:${friendA.userId}`);
    expect(aC3?.copies).toBe(2);

    expect(byKey.has(`${c3}:${friendB.userId}`)).toBe(false);
    expect(body.items.some((item) => item.friendId === outsider.userId)).toBe(false);
  });

  it('résout les références de plusieurs catégories par lots et ignore les orphelines', async () => {
    const player = await signUp('grouped');
    const base = Date.UTC(2026, 0, 1);
    const stamp = (offset: number): Date => new Date(base + offset * 1000);

    await db
      .insertInto('wanted_cards')
      .values([
        {
          user_id: player.userId,
          category: 'REGION',
          ref_code: `${prefix}-R`,
          created_at: stamp(0),
        },
        {
          user_id: player.userId,
          category: 'COMMUNE',
          ref_code: c0,
          created_at: stamp(1),
        },
        {
          user_id: player.userId,
          category: 'RUE',
          ref_code: odonymeId,
          created_at: stamp(2),
        },
        {
          user_id: player.userId,
          category: 'REGION',
          ref_code: `${prefix}-orphan`,
          created_at: stamp(3),
        },
        {
          user_id: player.userId,
          category: 'RUE',
          ref_code: '999999999999999999',
          created_at: stamp(4),
        },
        {
          user_id: player.userId,
          category: 'RUE',
          ref_code: `${prefix}-rue-non-numerique`,
          created_at: stamp(5),
        },
      ])
      .execute();

    const res = await authFetch('/api/v1/wishlist', {}, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<{
        category: string;
        refCode: string;
        nom: string;
        rarity: string | null;
        createdAt: string;
      }>;
      limit: number;
    };
    expect(body.limit).toBe(20);
    expect(body.items).toEqual([
      {
        category: 'RUE',
        refCode: odonymeId,
        nom: 'Rue Souhaits',
        rarity: 'EPIQUE',
        createdAt: stamp(2).toISOString(),
      },
      {
        category: 'COMMUNE',
        refCode: c0,
        nom: 'Commune Souhaits 0',
        rarity: 'RARE',
        createdAt: stamp(1).toISOString(),
      },
      {
        category: 'REGION',
        refCode: `${prefix}-R`,
        nom: 'Région Souhaits',
        rarity: null,
        createdAt: stamp(0).toISOString(),
      },
    ]);
  });

  it('exige une session', async () => {
    expect((await authFetch('/api/v1/wishlist')).status).toBe(401);
    expect((await authFetch('/api/v1/wishlist/matches')).status).toBe(401);
    expect(
      (await authFetch('/api/v1/wishlist', jsonInit('POST', { category: 'COMMUNE', refCode: c0 })))
        .status,
    ).toBe(401);
    expect((await authFetch(`/api/v1/wishlist/COMMUNE/${c0}`, { method: 'DELETE' })).status).toBe(
      401,
    );
  });
});
