import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';

/**
 * Le titre de profil accompagne le pseudo **partout** où un joueur est affiché.
 * La clé reste en base (`user_profiles.title`) : aucune réponse ne doit la
 * porter, seulement le libellé résolu (`secretTitle`), ou `null`.
 */

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 6);
const createdUserIds: string[] = [];

const TITLE_KEY = 'CARRE_OR';
const TITLE_LABEL = 'Le Platine';
/** Libellé de jour ISO que le catalogue accepte, jamais produit par un autre spec. */
const ARCHIVE_DAY = '1999-12-31';

type Category = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE';

interface Account {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface PlayerTitle {
  id: string;
  pseudo: string | null;
  title: string | null;
}

interface ListingBody {
  seller: PlayerTitle;
}

interface PalmaresItemBody {
  player: { id: string; pseudo: string; title: string | null };
}

interface FriendEntryBody {
  player: PlayerTitle & { profile_public: boolean };
}

interface FriendListBody {
  friends: FriendEntryBody[];
}

interface OfferBody {
  offer: {
    id: string;
    proposer: PlayerTitle;
    receiver: PlayerTitle;
  };
}

interface NotificationBody {
  items: Array<{ kind: string; payload: Record<string, unknown> }>;
}

interface ArchiveBody {
  winners: Array<{ player: { id: string; pseudo: string; title: string | null } }>;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Account> {
  const pseudo = `${prefix}-${label}-${crypto.randomUUID().slice(0, 4)}`;
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password: 'motdepasse-123', name: 'Spec', pseudo }),
    }),
  );
  const raw = await res.clone().text();
  expect(res.status, raw).toBeGreaterThanOrEqual(200);
  expect(res.status, raw).toBeLessThan(300);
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

/** Débloque une clé sans passer par le jeu : la condition est testée ailleurs. */
async function grantSecret(userId: string, key: string): Promise<void> {
  await db
    .insertInto('user_secrets')
    .values({ user_id: userId, secret_key: key })
    .onConflict((oc) => oc.columns(['user_id', 'secret_key']).doNothing())
    .execute();
}

async function chooseTitle(cookie: string, title: string | null): Promise<Response> {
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

/** Un titre choisi et débloqué, la clé restant la seule chose stockée. */
async function withTitle(label: string): Promise<Account> {
  const account = await signUp(label);
  await grantSecret(account.userId, TITLE_KEY);
  const res = await chooseTitle(account.cookie, TITLE_KEY);
  expect(res.status).toBe(200);
  return account;
}

async function insertCard(userId: string, category: Category, score = 100): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: `${prefix}-${category}-${crypto.randomUUID().slice(0, 8)}`,
      rarity: 'COMMUNE',
      score,
      locked: false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

/** Un tableau direct : seul `tableaux.score` est lu par le Palmarès de la semaine. */
async function insertTableau(userId: string, name: string, score: number): Promise<string> {
  const cardId = await insertCard(userId, 'REGION', score);
  const row = await db
    .insertInto('tableaux')
    .values({ user_id: userId, name, region_card_id: cardId, score })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

/** Une révélation du jour, lue par `ticket_reveals` — pas par `acquired_at`. */
async function insertReveal(userId: string, score: number): Promise<void> {
  // `COMMUNE` porte un `ref_code` textuel : `RUE` attend l'identifiant numérique
  // d'un odonyme, qu'un référentiel non semé ne fournit pas ici.
  const cardId = await insertCard(userId, 'COMMUNE', score);
  const card = await db
    .selectFrom('user_cards')
    .select(['category', 'ref_code', 'rarity', 'score'])
    .where('id', '=', cardId)
    .executeTakeFirstOrThrow();
  const ticket = await db
    .insertInto('tickets')
    .values({ user_id: userId, grid: [], treasure_index: 0, status: 'ACTIVE' })
    .returning('id')
    .executeTakeFirstOrThrow();
  await db
    .insertInto('ticket_reveals')
    .values({
      ticket_id: ticket.id,
      cell_index: 0,
      card_user_id: cardId,
      distance: 0,
      // L'instantané figé lu par le Palmarès du jour (migration 0030).
      card_category: card.category,
      card_ref_code: card.ref_code,
      card_rarity: card.rarity,
      card_score: card.score,
    })
    .execute();
}

async function postListing(cookie: string, userCardId: string, price: number): Promise<Response> {
  return authFetch(
    '/api/v1/market/listings',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userCardId, price }),
    },
    cookie,
  );
}

async function readJson<T>(response: Response): Promise<{ raw: string; body: T }> {
  const raw = await response.text();
  return { raw, body: JSON.parse(raw) as T };
}

describe('Les titres de profil dans les réponses API', () => {
  beforeAll(async () => {
    await runMigrations(db);
  });

  afterAll(async () => {
    await db.deleteFrom('palmares_settlements').where('period_label', '=', ARCHIVE_DAY).execute();
    if (createdUserIds.length > 0) {
      await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
    }
    await db.destroy();
  });

  it('le marché rend le titre du vendeur, jamais la clé', async () => {
    const titled = await withTitle('mkt');
    const plain = await signUp('mkt-b');

    const titledCard = await insertCard(titled.userId, 'REGION');
    const plainCard = await insertCard(plain.userId, 'REGION');
    expect((await postListing(titled.cookie, titledCard, 120)).status).toBe(201);
    expect((await postListing(plain.cookie, plainCard, 100)).status).toBe(201);

    const res = await authFetch('/api/v1/market/listings?limit=100', {}, plain.cookie);
    expect(res.status).toBe(200);
    const { raw, body } = await readJson<{ items: ListingBody[] }>(res);

    expect(raw).not.toContain(TITLE_KEY);
    const bySeller = new Map(body.items.map((item) => [item.seller.id, item.seller]));
    expect(bySeller.get(titled.userId)?.title).toBe(TITLE_LABEL);
    expect(bySeller.get(plain.userId)?.title).toBeNull();
  });

  it('le Palmarès de la semaine et du jour rend le titre du joueur', async () => {
    const titled = await withTitle('palm');
    const plain = await signUp('palm-b');

    await insertTableau(titled.userId, 'Semaine titrée', 9901);
    await insertTableau(plain.userId, 'Semaine nue', 9900);
    await insertReveal(titled.userId, 9801);
    await insertReveal(plain.userId, 9800);

    const weekRes = await authFetch('/api/v1/palmares?limit=100', {}, titled.cookie);
    expect(weekRes.status).toBe(200);
    const week = await readJson<{ items: PalmaresItemBody[] }>(weekRes);
    expect(week.raw).not.toContain(TITLE_KEY);
    const weekByPlayer = new Map(week.body.items.map((item) => [item.player.id, item.player]));
    expect(weekByPlayer.get(titled.userId)?.title).toBe(TITLE_LABEL);
    expect(weekByPlayer.get(plain.userId)?.title).toBeNull();

    const dayRes = await authFetch('/api/v1/palmares?period=day', {}, titled.cookie);
    expect(dayRes.status).toBe(200);
    const day = await readJson<{ items: PalmaresItemBody[] }>(dayRes);
    expect(day.raw).not.toContain(TITLE_KEY);
    const dayByPlayer = new Map(day.body.items.map((item) => [item.player.id, item.player]));
    expect(dayByPlayer.get(titled.userId)?.title).toBe(TITLE_LABEL);
    expect(dayByPlayer.get(plain.userId)?.title).toBeNull();
  });

  it('les archives du Palmarès gardent le titre du gagnant', async () => {
    const titled = await withTitle('arch');
    const cardId = await insertCard(titled.userId, 'REGION');

    await db
      .insertInto('palmares_settlements')
      .values({
        period_kind: 'DAY',
        period_label: ARCHIVE_DAY,
        winners: [{ rank: 1, userId: titled.userId, score: 500, cardId }],
      })
      .execute();

    const res = await authFetch(`/api/v1/archives/palmares/${ARCHIVE_DAY}`);
    expect(res.status).toBe(200);
    const { raw, body } = await readJson<ArchiveBody>(res);
    expect(raw).not.toContain(TITLE_KEY);
    expect(body.winners.length, raw).toBe(1);
    expect(body.winners[0]?.player.title, raw).toBe(TITLE_LABEL);
  });

  it('les amis, le troc et la notification portent le titre en libellé', async () => {
    const titled = await withTitle('soc');
    const plain = await signUp('soc-b');

    await db
      .insertInto('friendships')
      .values({ requester_id: titled.userId, addressee_id: plain.userId, status: 'ACCEPTED' })
      .execute();

    // Le titre de l'ami, vu par l'autre côté de la relation.
    const plainView = await authFetch('/api/v1/friends', {}, plain.cookie);
    expect(plainView.status).toBe(200);
    const plainList = await readJson<FriendListBody>(plainView);
    expect(plainList.raw).not.toContain(TITLE_KEY);
    const titledEntry = plainList.body.friends.find((entry) => entry.player.id === titled.userId);
    expect(titledEntry?.player.title).toBe(TITLE_LABEL);

    const titledView = await authFetch('/api/v1/friends', {}, titled.cookie);
    const titledList = await readJson<FriendListBody>(titledView);
    const plainEntry = titledList.body.friends.find((entry) => entry.player.id === plain.userId);
    expect(plainEntry?.player.title).toBeNull();

    // Le troc : l'auteur porte son titre, le destinataire sans titre porte `null`.
    const offeredCard = await insertCard(titled.userId, 'REGION');
    const requestedCard = await insertCard(plain.userId, 'COMMUNE');
    const proposal = await authFetch(
      '/api/v1/trades',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offeredCardId: offeredCard, requestedCardId: requestedCard }),
      },
      titled.cookie,
    );
    expect(proposal.status).toBe(201);
    const offer = await readJson<OfferBody>(proposal);
    expect(offer.raw).not.toContain(TITLE_KEY);
    expect(offer.body.offer.proposer.title).toBe(TITLE_LABEL);
    expect(offer.body.offer.receiver.title).toBeNull();

    // La notification est un instantané : le libellé y est résolu à la création.
    const notifRes = await authFetch('/api/v1/notifications', {}, plain.cookie);
    expect(notifRes.status).toBe(200);
    const notifs = await readJson<NotificationBody>(notifRes);
    expect(notifs.raw).not.toContain(TITLE_KEY);
    const tradeNotification = notifs.body.items.find(
      (item) => item.payload.offerId === offer.body.offer.id,
    );
    expect(tradeNotification?.payload.title).toBe(TITLE_LABEL);
  });
});
