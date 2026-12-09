import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const PAYOUTS_KEY = 'ACHIEVEMENT_PAYOUTS_ENABLED';
const CARRE_OR_KEY = 'CARRE_OR';
const CARRE_OR_PAYOUT = 1000;

type Category = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE';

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

interface SecretsBody {
  secrets: UnlockedSecretBody[];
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

/**
 * Sème une carte débloquée. Les `ref_code` sont arbitraires : la géographie
 * absente laisse les liens invalides sans faire échouer la route. La catégorie
 * `RUE` reçoit un code **numérique**, `ref_odonymes.id` étant un grand entier.
 */
async function insertCard(userId: string, category: Category): Promise<string> {
  const refCode =
    category === 'RUE'
      ? String(Math.floor(Math.random() * 1_000_000_000))
      : `${prefix}-${category}-${crypto.randomUUID().slice(0, 8)}`;
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCode,
      rarity: 'LEGENDAIRE',
      score: 100,
      locked: false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

interface CardSet {
  region: string;
  departement: string;
  commune: string;
  rue: string;
}

async function insertLegendarySet(userId: string): Promise<CardSet> {
  const [region, departement, commune, rue] = await Promise.all([
    insertCard(userId, 'REGION'),
    insertCard(userId, 'DEPARTEMENT'),
    insertCard(userId, 'COMMUNE'),
    insertCard(userId, 'RUE'),
  ]);
  return { region, departement, commune, rue };
}

async function postTableau(cookie: string, cards: CardSet): Promise<Response> {
  return authFetch(
    '/api/v1/tableaux',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        regionCardId: cards.region,
        departementCardId: cards.departement,
        communeCardId: cards.commune,
        rueCardId: cards.rue,
      }),
    },
    cookie,
  );
}

async function patchTableau(cookie: string, id: string, cards: CardSet): Promise<Response> {
  return authFetch(
    `/api/v1/tableaux/${id}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        regionCardId: cards.region,
        departementCardId: cards.departement,
        communeCardId: cards.commune,
        rueCardId: cards.rue,
      }),
    },
    cookie,
  );
}

async function getSecrets(cookie: string): Promise<SecretsBody> {
  const res = await authFetch('/api/v1/secrets', {}, cookie);
  expect(res.status).toBe(200);
  return (await res.json()) as SecretsBody;
}

async function readBalance(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();
  return row.currency ?? 0;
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

async function countLedger(userId: string, reason: string): Promise<number> {
  const row = await db
    .selectFrom('currency_ledger')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .where('reason', '=', reason)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function setPayoutsEnabled(enabled: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value: enabled })
    .where('key', '=', PAYOUTS_KEY)
    .execute();
}

describe('Easter eggs — le Carré d’or se débloque par les tableaux', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await setPayoutsEnabled(true);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
    }
    await db.destroy();
  });

  it('un tableau de quatre légendaires verse 1 000 écus une seule fois', async () => {
    const account = await signUp();
    const cards = await insertLegendarySet(account.userId);

    const first = await postTableau(account.cookie, cards);
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { tableau: { id: string } };
    expect(firstBody.tableau.id).toBeTruthy();

    expect(await countSecrets(account.userId, CARRE_OR_KEY)).toBe(1);
    expect(await countLedger(account.userId, 'SECRET')).toBe(1);
    expect(await readBalance(account.userId)).toBe(CARRE_OR_PAYOUT);

    // Rejeu par un second tableau identique : aucune ligne ni aucun écu de plus.
    const replay = await postTableau(account.cookie, cards);
    expect(replay.status).toBe(201);
    expect(await countSecrets(account.userId, CARRE_OR_KEY)).toBe(1);
    expect(await countLedger(account.userId, 'SECRET')).toBe(1);
    expect(await readBalance(account.userId)).toBe(CARRE_OR_PAYOUT);

    // Rejeu par modification du même tableau : pas davantage.
    const patched = await patchTableau(account.cookie, firstBody.tableau.id, cards);
    expect(patched.status).toBe(200);
    expect(await countSecrets(account.userId, CARRE_OR_KEY)).toBe(1);
    expect(await countLedger(account.userId, 'SECRET')).toBe(1);
    expect(await readBalance(account.userId)).toBe(CARRE_OR_PAYOUT);
  });

  it('GET /secrets ne rend que les secrets débloqués', async () => {
    const account = await signUp();

    // Compte neuf : aucun secret, pas même un compteur ou une clé verrouillée.
    const empty = await getSecrets(account.cookie);
    expect(empty.secrets).toEqual([]);

    const cards = await insertLegendarySet(account.userId);
    const created = await postTableau(account.cookie, cards);
    expect(created.status).toBe(201);

    const view = await getSecrets(account.cookie);
    expect(view.secrets.map((secret) => secret.key)).toEqual([CARRE_OR_KEY]);

    const [carre] = view.secrets;
    expect(carre).toBeDefined();
    expect(carre?.label).toBe("Le Carré d'or");
    expect(carre?.description).toBe('Composer un tableau de quatre cartes légendaires.');
    expect(carre?.payout).toBe(CARRE_OR_PAYOUT);
    expect(carre?.title).toBe('Le Platine');

    // Aucun autre secret du catalogue ne fuit, ni en clé ni en libellé.
    const keys = view.secrets.map((secret) => secret.key);
    expect(keys).not.toContain('CARRE_MYTHIQUE');
    expect(keys).not.toContain('CADASTRE');
    expect(keys).not.toContain('MECENE');
  });

  it('GET /secrets sans session répond 401', async () => {
    const res = await authFetch('/api/v1/secrets');
    expect(res.status).toBe(401);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe('UNAUTHORIZED');
  });

  it('l’interrupteur fermé ne débloque rien et ne paie rien', async () => {
    const account = await signUp();
    const cards = await insertLegendarySet(account.userId);

    try {
      await setPayoutsEnabled(false);

      const res = await postTableau(account.cookie, cards);
      expect(res.status).toBe(201);

      expect(await countSecrets(account.userId, CARRE_OR_KEY)).toBe(0);
      expect(await countLedger(account.userId, 'SECRET')).toBe(0);
      expect(await readBalance(account.userId)).toBe(0);
      expect((await getSecrets(account.cookie)).secrets).toEqual([]);
    } finally {
      await setPayoutsEnabled(true);
    }
  });
});
