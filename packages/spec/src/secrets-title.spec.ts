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
const CARRE_OR_TITLE = 'Le Platine';

type Category = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE';

interface Account {
  cookie: string;
  userId: string;
}

interface TitleBody {
  title: string | null;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface PlayerBody {
  id: string;
  title: string | null;
}

interface UnlockedSecretBody {
  key: string;
  label: string;
  description: string;
  payout: number;
  title?: string;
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

/** Débloque une clé sans passer par le jeu : les conditions sont déjà testées ailleurs. */
async function grantSecret(userId: string, key: string): Promise<void> {
  await db
    .insertInto('user_secrets')
    .values({ user_id: userId, secret_key: key })
    .onConflict((oc) => oc.columns(['user_id', 'secret_key']).doNothing())
    .execute();
}

async function patchTitle(cookie: string, title: unknown): Promise<Response> {
  return authFetch(
    '/api/v1/profile/title',
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title }),
    },
    cookie,
  );
}

async function getPublicPlayer(userId: string): Promise<PlayerBody> {
  const res = await authFetch(`/api/v1/players/${userId}`);
  expect(res.status).toBe(200);
  return ((await res.json()) as { player: PlayerBody }).player;
}

async function readStoredTitle(userId: string): Promise<string | null> {
  const row = await db
    .selectFrom('user_profiles')
    .select('title')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.title ?? null;
}

async function countProfiles(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_profiles')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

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

async function postLegendaryTableau(cookie: string, userId: string): Promise<Response> {
  const [region, departement, commune, rue] = await Promise.all([
    insertCard(userId, 'REGION'),
    insertCard(userId, 'DEPARTEMENT'),
    insertCard(userId, 'COMMUNE'),
    insertCard(userId, 'RUE'),
  ]);
  return authFetch(
    '/api/v1/tableaux',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        regionCardId: region,
        departementCardId: departement,
        communeCardId: commune,
        rueCardId: rue,
      }),
    },
    cookie,
  );
}

describe('Easter eggs — le titre de profil', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await db
      .updateTable('game_config')
      .set({ value: true })
      .where('key', '=', PAYOUTS_KEY)
      .execute();
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
    }
    await db.destroy();
  });

  it('un titre débloqué s’enregistre et se relit en libellé sur le profil public', async () => {
    const account = await signUp();
    await grantSecret(account.userId, CARRE_OR_KEY);

    const res = await patchTitle(account.cookie, CARRE_OR_KEY);
    expect(res.status).toBe(200);
    const body = (await res.json()) as TitleBody;
    expect(body.title).toBe(CARRE_OR_TITLE);

    // La clé est stockée, le libellé est rendu : les deux ne se confondent pas.
    expect(await readStoredTitle(account.userId)).toBe(CARRE_OR_KEY);

    const player = await getPublicPlayer(account.userId);
    expect(player.title).toBe(CARRE_OR_TITLE);
  });

  it('une clé non débloquée est refusée en 403 et n’écrit aucune ligne', async () => {
    const account = await signUp();

    const res = await patchTitle(account.cookie, CARRE_OR_KEY);
    expect(res.status).toBe(403);
    const body = (await res.json()) as ErrorBody;
    expect(body.code).toBe('SECRET_NOT_UNLOCKED');

    // Aucun upsert : le refus n'écrit pas même une ligne neutre.
    expect(await countProfiles(account.userId)).toBe(0);
  });

  it('une clé hors catalogue est refusée en 422 par le schéma', async () => {
    const account = await signUp();
    await grantSecret(account.userId, CARRE_OR_KEY);

    const res = await patchTitle(account.cookie, 'TITRE_INVENTE');
    expect(res.status).toBe(422);
    expect(await countProfiles(account.userId)).toBe(0);
  });

  it('null efface le titre', async () => {
    const account = await signUp();
    await grantSecret(account.userId, CARRE_OR_KEY);

    expect((await patchTitle(account.cookie, CARRE_OR_KEY)).status).toBe(200);
    expect(await readStoredTitle(account.userId)).toBe(CARRE_OR_KEY);

    const cleared = await patchTitle(account.cookie, null);
    expect(cleared.status).toBe(200);
    expect(((await cleared.json()) as TitleBody).title).toBeNull();

    expect(await readStoredTitle(account.userId)).toBeNull();
    expect((await getPublicPlayer(account.userId)).title).toBeNull();
  });

  it('le profil public n’expose ni clé brute ni titre non choisi', async () => {
    const account = await signUp();
    // Le joueur possède le secret mais ne l'a pas choisi comme titre.
    await grantSecret(account.userId, CARRE_OR_KEY);

    const res = await authFetch(`/api/v1/players/${account.userId}`);
    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(raw).not.toContain(CARRE_OR_KEY);

    const body = JSON.parse(raw) as { player: PlayerBody };
    expect(body.player.title).toBeNull();
  });

  it('la réponse 201 d’un tableau de quatre légendaires porte unlocked, une seule fois', async () => {
    const account = await signUp();

    const first = await postLegendaryTableau(account.cookie, account.userId);
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { tableau: { unlocked: UnlockedSecretBody[] } };
    expect(firstBody.tableau.unlocked.map((secret) => secret.key)).toEqual([CARRE_OR_KEY]);
    expect(firstBody.tableau.unlocked[0]?.label).toBe("Le Carré d'or");

    // Un second tableau identique ne redébloque ni ne repayé : `unlocked` est vide.
    const second = await postLegendaryTableau(account.cookie, account.userId);
    expect(second.status).toBe(201);
    const secondBody = (await second.json()) as { tableau: { unlocked: UnlockedSecretBody[] } };
    expect(secondBody.tableau.unlocked).toEqual([]);
  });
});
