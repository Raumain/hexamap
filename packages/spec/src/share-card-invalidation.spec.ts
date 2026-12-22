import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { invalidatePlayerSeoCache, resolveSeoBody } from '@hexamap/api/lib/seo-body-loader';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const regionCode = `${prefix}-11`;
const createdUserIds: string[] = [];

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `${prefix}-${label}-${crypto.randomUUID().slice(0, 4)}`;
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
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

async function createRegionCard(userId: string): Promise<string> {
  const inserted = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'REGION',
      ref_code: regionCode,
      rarity: 'COMMUNE',
      score: 100,
      locked: false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return inserted.id;
}

beforeAll(async () => {
  await runMigrations(db);
  await db
    .insertInto('ref_regions')
    .values({ code: regionCode, nom: `Région ${prefix}` })
    .execute();
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.deleteFrom('ref_regions').where('code', '=', regionCode).execute();
  invalidatePlayerSeoCache();
  await db.destroy();
});

describe('Partage de carte — invalidation après transfert de propriétaire', () => {
  it('un troc accepté vide le cache de la page partagée préchargée', async () => {
    const alice = await signUp('alice');
    const bob = await signUp('bob');
    const aliceCardId = await createRegionCard(alice.userId);
    const bobCardId = await createRegionCard(bob.userId);

    invalidatePlayerSeoCache();
    const path = `/partage/carte/${aliceCardId}`;
    const before = await resolveSeoBody(path);
    expect(before ?? '').toContain(alice.pseudo);
    expect(before ?? '').not.toContain(bob.pseudo);

    const proposal = await app.handle(
      new Request(`${baseUrl}/api/v1/trades`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, cookie: alice.cookie },
        body: JSON.stringify({ offeredCardId: aliceCardId, requestedCardId: bobCardId }),
      }),
    );
    expect(proposal.status).toBe(201);
    const proposalBody = (await proposal.json()) as { offer: { id: string } };

    const accept = await app.handle(
      new Request(`${baseUrl}/api/v1/trades/${proposalBody.offer.id}/accept`, {
        method: 'POST',
        headers: { origin, cookie: bob.cookie },
      }),
    );
    expect(accept.status).toBe(200);

    // Cache vidé après le commit : la page partagée nomme désormais l'acheteur.
    const after = await resolveSeoBody(path);
    expect(after ?? '').toContain(bob.pseudo);
    expect(after ?? '').not.toContain(alice.pseudo);
  });

  it('une réclamation d’invité vide le cache de la page partagée après le commit', async () => {
    const guestRes = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-in/anonymous`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: '{}',
      }),
    );
    expect(guestRes.status).toBeGreaterThanOrEqual(200);
    expect(guestRes.status).toBeLessThan(300);
    const guestBody = (await guestRes.json()) as { user: { id: string } };
    createdUserIds.push(guestBody.user.id);
    const guestCookie = extractSessionCookie(guestRes);
    const guestCardId = await createRegionCard(guestBody.user.id);

    const stateRes = await app.handle(
      new Request(`${baseUrl}/api/v1/guest/state`, {
        headers: { origin, cookie: guestCookie },
      }),
    );
    expect(stateRes.status).toBe(200);
    const claimCookie = stateRes.headers
      .getSetCookie()
      .map((cookie) => cookie.split(';')[0] ?? '')
      .find((cookie) => cookie.startsWith('hexamap_guest_claim='));
    if (!claimCookie) throw new Error('cookie de réclamation invité absent');

    const target = await signUp('target');

    invalidatePlayerSeoCache();
    const path = `/partage/carte/${guestCardId}`;
    const before = await resolveSeoBody(path);
    expect(before ?? '').not.toContain(target.pseudo);

    const claim = await app.handle(
      new Request(`${baseUrl}/api/v1/guest/claim`, {
        method: 'POST',
        headers: { origin, cookie: `${target.cookie}; ${claimCookie}` },
      }),
    );
    expect(claim.status).toBe(200);
    expect(await claim.json()).toEqual({
      claimed: true,
      alreadyClaimed: false,
      cardsTransferred: 1,
    });

    // Cache vidé par la route après le commit : la page nomme le nouveau propriétaire.
    const after = await resolveSeoBody(path);
    expect(after ?? '').toContain(target.pseudo);
  });
});
