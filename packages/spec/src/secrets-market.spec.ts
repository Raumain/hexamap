import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import type { Category } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];
/** Référentiel synthétique semé seulement si la base de test n'en a aucun. */
const synthetic = { regions: [] as string[], departements: [] as string[] };

const PAYOUTS_KEY = 'ACHIEVEMENT_PAYOUTS_ENABLED';
const CADASTRE_KEY = 'CADASTRE';

interface Account {
  cookie: string;
  userId: string;
}

interface UnlockedSecretBody {
  key: string;
  label: string;
  description: string;
  payout: number;
  title?: string;
}

interface PurchaseBody {
  listing: { id: string; status: string };
  balance: number;
  unlocked: UnlockedSecretBody[];
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<Account> {
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  const cookie = extractSessionCookie(res);
  createdUserIds.push(body.user.id);
  return { cookie, userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function insertCard(userId: string, category: Category, refCode: string): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCode,
      rarity: 'COMMUNE',
      score: 10,
      locked: false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

/** Donne au joueur une carte par référence fournie, en une insertion. */
async function grantCards(
  userId: string,
  category: 'REGION' | 'DEPARTEMENT',
  refCodes: readonly string[],
): Promise<void> {
  if (refCodes.length === 0) return;
  await db
    .insertInto('user_cards')
    .values(
      refCodes.map((refCode) => ({
        user_id: userId,
        category,
        ref_code: refCode,
        rarity: 'COMMUNE' as const,
        score: 10,
      })),
    )
    .execute();
}

async function openListing(sellerId: string, userCardId: string, price: number): Promise<string> {
  const row = await db
    .insertInto('market_listings')
    .values({ seller_id: sellerId, user_card_id: userCardId, price, status: 'OPEN' })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function buy(cookie: string, listingId: string): Promise<Response> {
  return authFetch(`/api/v1/market/listings/${listingId}/buy`, { method: 'POST' }, cookie);
}

/** Fixture de test : fixe le solde sans passer par le grand-livre. */
async function setBalance(userId: string, amount: number): Promise<void> {
  await db.updateTable('user').set({ currency: amount }).where('id', '=', userId).execute();
}

async function countSecrets(userId: string, key: string): Promise<number> {
  const row = await db
    .selectFrom('user_secrets')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .where('secret_key', '=', key)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

/**
 * Le référentiel que lit le Cadastre. Une base de test vide (migrations seules)
 * n'a aucune région : on sème alors le minimum pour que `refs.length > 0` ait
 * un sens, et le `afterAll` le retire. Un référentiel déjà peuplé n'est jamais
 * modifié.
 */
async function ensureReferential(): Promise<{
  regionCodes: string[];
  departementCodes: string[];
}> {
  let regionCodes = (await db.selectFrom('ref_regions').select('code').execute()).map(
    (row) => row.code,
  );
  let departementCodes = (await db.selectFrom('ref_departements').select('code').execute()).map(
    (row) => row.code,
  );

  if (regionCodes.length === 0) {
    const code = `${prefix}-R1`;
    await db
      .insertInto('ref_regions')
      .values({ code, nom: `Région ${prefix}` })
      .execute();
    synthetic.regions.push(code);
    regionCodes = [code];
  }

  if (departementCodes.length === 0) {
    const anchor = regionCodes[0];
    if (anchor === undefined) {
      throw new Error('Référentiel sans région : impossible de semer un département.');
    }
    const code = `${prefix}-D1`;
    await db
      .insertInto('ref_departements')
      .values({ code, nom: `Département ${prefix}`, code_region: anchor, population: 0 })
      .execute();
    synthetic.departements.push(code);
    departementCodes = [code];
  }

  return { regionCodes, departementCodes };
}

async function setPayoutsEnabled(enabled: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value: enabled })
    .where('key', '=', PAYOUTS_KEY)
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await setPayoutsEnabled(true);
});

afterAll(async () => {
  if (synthetic.departements.length > 0) {
    await db.deleteFrom('ref_departements').where('code', 'in', synthetic.departements).execute();
  }
  if (synthetic.regions.length > 0) {
    await db.deleteFrom('ref_regions').where('code', 'in', synthetic.regions).execute();
  }
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Easter eggs — le Comptoir révèle les secrets débloqués', () => {
  it('un achat qui complète le Cadastre rend CADASTRE une seule fois, puis plus', async () => {
    const { regionCodes, departementCodes } = await ensureReferential();
    const missingRegion = regionCodes[0];
    if (missingRegion === undefined) {
      throw new Error('Référentiel sans région.');
    }

    const buyer = await signUp();
    const seller = await signUp();

    // L'acheteur couvre tout le référentiel sauf une région : c'est la carte
    // achetée au Comptoir qui ferme le Cadastre.
    await grantCards(
      buyer.userId,
      'REGION',
      regionCodes.filter((code) => code !== missingRegion),
    );
    await grantCards(buyer.userId, 'DEPARTEMENT', departementCodes);
    await setBalance(buyer.userId, 10);

    // Le Cadastre n'est pas encore acquis.
    expect(await countSecrets(buyer.userId, CADASTRE_KEY)).toBe(0);

    const missingCard = await insertCard(seller.userId, 'REGION', missingRegion);
    const listingId = await openListing(seller.userId, missingCard, 1);

    const first = await buy(buyer.cookie, listingId);
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as PurchaseBody;
    expect(firstBody.unlocked.map((secret) => secret.key)).toEqual([CADASTRE_KEY]);
    expect(firstBody.unlocked[0]?.label).toBeTruthy();
    expect(await countSecrets(buyer.userId, CADASTRE_KEY)).toBe(1);

    // Second achat : le Cadastre est déjà acquis, la réponse le dit sans le répéter.
    await setBalance(buyer.userId, 10);
    const extraCard = await insertCard(seller.userId, 'COMMUNE', `${prefix}-commune-1`);
    const secondListingId = await openListing(seller.userId, extraCard, 1);

    const second = await buy(buyer.cookie, secondListingId);
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as PurchaseBody;
    expect(secondBody.unlocked).toEqual([]);
    expect(await countSecrets(buyer.userId, CADASTRE_KEY)).toBe(1);
  });

  it('un achat qui ne débloque rien rend unlocked vide', async () => {
    const buyer = await signUp();
    const seller = await signUp();
    await setBalance(buyer.userId, 10);

    const card = await insertCard(seller.userId, 'COMMUNE', `${prefix}-commune-2`);
    const listingId = await openListing(seller.userId, card, 1);

    const res = await buy(buyer.cookie, listingId);
    expect(res.status).toBe(200);
    const body = (await res.json()) as PurchaseBody;
    expect(body.unlocked).toEqual([]);
    expect(await countSecrets(buyer.userId, CADASTRE_KEY)).toBe(0);
  });
});
