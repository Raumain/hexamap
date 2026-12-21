import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import {
  cleanupInactiveGuests,
  extractGuestClaimCookie,
  GUEST_CLAIM_COOKIE,
  signGuestClaimToken,
  verifyGuestClaimToken,
} from '@hexamap/api/services/guest-discovery';
import { createDb, runMigrations, sql } from '@hexamap/db';
import { RARITY, type Rarity, validatePseudo } from '@hexamap/shared';
import * as migration0037 from '../../db/migrations/0037_guest_discovery';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];
const seeded = {
  regionCodes: [] as string[],
  deptCodes: [] as string[],
  communeCodes: [] as string[],
  odonymeIds: [] as string[],
};

const GUEST_CONFIG = {
  GUEST_DISCOVERY_ENABLED: true,
  GUEST_DISCOVERY_TICKETS: 2,
  GUEST_DISCOVERY_TICKET_TTL_HOURS: 24,
} as const;

interface GuestSession {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

function extractSetCookies(response: Response): string[] {
  return response.headers.getSetCookie();
}

function extractSessionCookie(response: Response): string {
  return extractSetCookies(response)
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

function findNamedCookie(response: Response, name: string): string {
  const raw = extractSetCookies(response).find((cookie) => cookie.startsWith(`${name}=`));
  if (!raw) {
    throw new Error(`Cookie ${name} absent de la réponse.`);
  }
  return raw.split(';')[0] ?? '';
}

function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function signInGuest(): Promise<GuestSession> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-in/anonymous`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: '{}',
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as {
    user: { id: string; pseudo?: string; isAnonymous?: boolean };
  };
  expect(body.user.isAnonymous).toBe(true);
  expect(typeof body.user.pseudo).toBe('string');
  createdUserIds.push(body.user.id);
  return {
    cookie: extractSessionCookie(res),
    userId: body.user.id,
    pseudo: body.user.pseudo ?? '',
  };
}

async function signUp(label: string): Promise<{ cookie: string; userId: string }> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email: `guest-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-${label}-${crypto.randomUUID().slice(0, 4)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function guestClaimCookie(guest: GuestSession): Promise<string> {
  const res = await authFetch('/api/v1/guest/state', {}, guest.cookie);
  expect(res.status).toBe(200);
  return findNamedCookie(res, GUEST_CLAIM_COOKIE);
}

async function createGuestTicket(guest: GuestSession): Promise<{
  id: string;
  expiresAt: string | null;
  cells: Array<{ index: number; revealed: boolean }>;
}> {
  const res = await authFetch('/api/v1/tickets', { method: 'POST' }, guest.cookie);
  expect(res.status).toBe(201);
  const body = (await res.json()) as {
    ticket: {
      id: string;
      expiresAt: string | null;
      cells: Array<{ index: number; revealed: boolean }>;
    };
  };
  return body.ticket;
}

async function expireTicket(ticketId: string): Promise<void> {
  await db
    .updateTable('tickets')
    .set({ expires_at: new Date(Date.now() - 60_000) })
    .where('id', '=', ticketId)
    .execute();
}

async function countUserCards(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_cards')
    .select(db.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function scratchUntilCards(
  guest: GuestSession,
  ticket: { id: string; cells: Array<{ index: number; revealed: boolean }> },
  minCards: number,
): Promise<{ id: string; cells: Array<{ index: number; revealed: boolean }> }> {
  let held: { id: string; cells: Array<{ index: number; revealed: boolean }> } = ticket;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    if ((await countUserCards(guest.userId)) >= minCards) return held;
    const hidden = held.cells.find((cell) => !cell.revealed);
    if (!hidden) break;
    const res = await authFetch(
      `/api/v1/tickets/${held.id}/scratch`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cellIndex: hidden.index }),
      },
      guest.cookie,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ticket: { id: string; cells: Array<{ index: number; revealed: boolean }> };
    };
    held = body.ticket;
  }
  return held;
}

async function setGuestConfig(key: string, value: unknown): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', key)
    .execute();
}

async function resetGuestConfig(): Promise<void> {
  for (const [key, value] of Object.entries(GUEST_CONFIG)) {
    await setGuestConfig(key, value);
  }
}

/**
 * Référentiel minimal préfixé, cohérent pour tous les chemins de tirage (même
 * patron que `tickets.spec.ts`) : la suite complète tourne en parallèle sur une
 * base de test où les autres specs créent puis suppriment leurs propres lignes.
 */
async function seedReference(): Promise<void> {
  const regionA = `${prefix}-R1`;
  const regionB = `${prefix}-R2`;
  const deptA = `${prefix}-D1`;
  const deptB = `${prefix}-D2`;
  seeded.regionCodes = [regionA, regionB];
  seeded.deptCodes = [deptA, deptB];

  await db
    .insertInto('ref_regions')
    .values([
      { code: regionA, nom: `Région ${prefix} A` },
      { code: regionB, nom: `Région ${prefix} B` },
    ])
    .execute();

  await db
    .insertInto('ref_departements')
    .values([
      {
        code: deptA,
        nom: `Département ${prefix} A`,
        code_region: regionA,
        population: 1_000_000,
      },
      {
        code: deptB,
        nom: `Département ${prefix} B`,
        code_region: regionB,
        population: 500_000,
      },
    ])
    .execute();

  const communes = RARITY.flatMap((rarete, ri) =>
    [0, 1].map((d) => ({
      code_insee: `${prefix}-C-${rarete}-${d}`,
      nom: `${prefix} Commune ${rarete} ${d}`,
      code_departement: d === 0 ? deptA : deptB,
      code_region: d === 0 ? regionA : regionB,
      population: 1_000_000 - ri * 100_000 - d * 50_000,
      rarete,
      score_base: 100 + ri * 50,
    })),
  );
  seeded.communeCodes = communes.map((c) => c.code_insee);
  await db.insertInto('ref_communes').values(communes).execute();

  const odonymeRows = await db
    .insertInto('ref_odonymes')
    .values(
      RARITY.flatMap((rarete, ri) =>
        [0, 1].map((d) => ({
          nom_normalise: `${prefix}-rue-${rarete}-${d}`.toLowerCase(),
          nom_affichage: `${prefix} Rue ${rarete} ${d}`,
          nb_communes: 1,
          rarete,
          score_base: 100 + ri * 50,
        })),
      ),
    )
    .returning(['id', 'rarete'])
    .execute();
  seeded.odonymeIds = odonymeRows.map((o) => o.id);

  const odonymesByRarity = new Map<Rarity, string[]>();
  for (const o of odonymeRows) {
    const list = odonymesByRarity.get(o.rarete) ?? [];
    list.push(o.id);
    odonymesByRarity.set(o.rarete, list);
  }

  const twinOdonymes = [
    ...(odonymesByRarity.get('INHABITUELLE') ?? []),
    ...(odonymesByRarity.get('RARE') ?? []),
  ];
  const treasureOdonymes = [
    ...(odonymesByRarity.get('RARE') ?? []),
    ...(odonymesByRarity.get('EPIQUE') ?? []),
    ...(odonymesByRarity.get('LEGENDAIRE') ?? []),
    ...(odonymesByRarity.get('MYTHIQUE') ?? []),
  ];
  const treasureCommunes = communes.filter((c) =>
    (['RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE'] as Rarity[]).includes(c.rarete),
  );
  const twinCommunes = communes.filter((c) => c.rarete === 'INHABITUELLE' || c.rarete === 'RARE');

  const links = new Map<string, { code_insee: string; odonyme_id: string }>();
  for (const c of treasureCommunes) {
    for (const oid of twinOdonymes) {
      links.set(`${c.code_insee}|${oid}`, { code_insee: c.code_insee, odonyme_id: oid });
    }
  }
  for (const c of twinCommunes) {
    for (const oid of treasureOdonymes) {
      links.set(`${c.code_insee}|${oid}`, { code_insee: c.code_insee, odonyme_id: oid });
    }
  }
  if (links.size > 0) {
    await db
      .insertInto('commune_odonymes')
      .values([...links.values()])
      .execute();
  }
}

beforeAll(async () => {
  await runMigrations(db);
  await seedReference();
});

afterAll(async () => {
  await resetGuestConfig();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  if (seeded.odonymeIds.length > 0) {
    await db.deleteFrom('commune_odonymes').where('odonyme_id', 'in', seeded.odonymeIds).execute();
    await db.deleteFrom('ref_odonymes').where('id', 'in', seeded.odonymeIds).execute();
  }
  if (seeded.communeCodes.length > 0) {
    await db.deleteFrom('ref_communes').where('code_insee', 'in', seeded.communeCodes).execute();
  }
  if (seeded.deptCodes.length > 0) {
    await db.deleteFrom('ref_departements').where('code', 'in', seeded.deptCodes).execute();
  }
  if (seeded.regionCodes.length > 0) {
    await db.deleteFrom('ref_regions').where('code', 'in', seeded.regionCodes).execute();
  }
  await db.destroy();
});

describe('P0.5 — migration 0037 rejouable', () => {
  it('rejoue `up` deux fois et laisse colonne, tables et clés de configuration', async () => {
    const replay = migration0037.up as unknown as (exec: typeof db) => Promise<void>;
    await replay(db);
    await replay(db);

    const column = await sql<{ present: boolean }>`
      select exists (
        select 1 from information_schema.columns
        where table_name = 'user' and column_name = 'isAnonymous'
      ) as present
    `.execute(db);
    expect(column.rows[0]?.present).toBe(true);

    for (const table of ['guest_discovery_state', 'guest_discovery_claims']) {
      const relation = await sql<{ present: boolean }>`
        select to_regclass(${table}) is not null as present
      `.execute(db);
      expect(relation.rows[0]?.present).toBe(true);
    }

    const config = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', Object.keys(GUEST_CONFIG))
      .execute();
    const map = new Map(config.map((row) => [row.key, row.value]));
    expect(map.get('GUEST_DISCOVERY_ENABLED')).toBe(true);
    expect(map.get('GUEST_DISCOVERY_TICKETS')).toBe(2);
    expect(map.get('GUEST_DISCOVERY_TICKET_TTL_HOURS')).toBe(24);
  });
});

describe('P0.5 — session invité et état', () => {
  it('crée une session anonyme, un pseudo réservé valide et unique, et un cookie de claim signé', async () => {
    const guest = await signInGuest();
    expect(guest.pseudo.startsWith('Invite-')).toBe(true);
    expect(validatePseudo(guest.pseudo).ok).toBe(true);

    const row = await db
      .selectFrom('user')
      .select(['pseudo', 'isAnonymous', 'currency'])
      .where('id', '=', guest.userId)
      .executeTakeFirstOrThrow();
    expect(row.isAnonymous).toBe(true);
    expect(row.pseudo).toBe(guest.pseudo);
    expect(row.currency).toBe(0);

    const res = await authFetch('/api/v1/guest/state', {}, guest.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      enabled: true,
      isGuest: true,
      ticketsCreated: 0,
      ticketsRemaining: 2,
      cardsCount: 0,
      claimable: false,
    });

    const current = await authFetch('/api/v1/guest/ticket', {}, guest.cookie);
    expect(current.status).toBe(200);
    expect(await current.json()).toEqual({ ticket: null });

    const rawCookie = extractSetCookies(res).find((cookie) =>
      cookie.startsWith(`${GUEST_CLAIM_COOKIE}=`),
    );
    expect(rawCookie).toBeDefined();
    expect(rawCookie?.toLowerCase()).toContain('httponly');
    const claimCookie = findNamedCookie(res, GUEST_CLAIM_COOKIE);
    const token = extractGuestClaimCookie(`other=1; ${claimCookie}`);
    const verified = verifyGuestClaimToken(token);
    expect(verified?.guestUserId).toBe(guest.userId);
    expect(verified?.expiresAt.getTime()).toBeGreaterThan(Date.now() + 71 * 60 * 60 * 1000);
  });

  it('refuse un pseudo normal réservé au préfixe Invite-', async () => {
    const res = await app.handle(
      new Request(`${baseUrl}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify({
          email: `reserved-${prefix}-${crypto.randomUUID()}@hexamap.test`,
          password: 'motdepasse-123',
          name: 'Spec',
          pseudo: `Invite-${crypto.randomUUID().slice(0, 8)}`,
        }),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});

describe('P0.5 — tickets invités, quota et absence de charges', () => {
  it('crée les deux tickets sans charges, puis refuse le troisième', async () => {
    const guest = await signInGuest();

    const first = await createGuestTicket(guest);
    expect(first.expiresAt).not.toBeNull();
    const ttl = new Date(first.expiresAt ?? 0).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(23 * 60 * 60 * 1000);
    expect(ttl).toBeLessThan(25 * 60 * 60 * 1000);

    const currentTicket = await authFetch('/api/v1/guest/ticket', {}, guest.cookie);
    expect(currentTicket.status).toBe(200);
    const currentBody = (await currentTicket.json()) as { ticket: { id: string } | null };
    expect(currentBody.ticket?.id).toBe(first.id);

    const chargesAfterFirst = await db
      .selectFrom('user_scratch_charges')
      .select('user_id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(chargesAfterFirst).toHaveLength(0);

    await expireTicket(first.id);
    const second = await createGuestTicket(guest);
    expect(second.id).not.toBe(first.id);

    const state = await authFetch('/api/v1/guest/state', {}, guest.cookie);
    expect(await state.json()).toMatchObject({
      ticketsCreated: 2,
      ticketsRemaining: 0,
      cardsCount: 1,
    });

    const chargesAfterSecond = await db
      .selectFrom('user_scratch_charges')
      .select('user_id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(chargesAfterSecond).toHaveLength(0);

    await expireTicket(second.id);
    const third = await authFetch('/api/v1/tickets', { method: 'POST' }, guest.cookie);
    expect(third.status).toBe(409);
    expect(((await third.json()) as ErrorBody).code).toBe('GUEST_TICKET_LIMIT_REACHED');

    const ticketCount = await db
      .selectFrom('tickets')
      .select(db.fn.countAll().as('total'))
      .where('user_id', '=', guest.userId)
      .executeTakeFirstOrThrow();
    expect(Number(ticketCount.total)).toBe(2);
  });

  it('gratte un ticket invité et range les cartes sans quête ni notification', async () => {
    const guest = await signInGuest();
    const ticket = await createGuestTicket(guest);
    expect(await countUserCards(guest.userId)).toBe(0);

    let held = ticket;
    let cardAdded = false;
    for (let attempt = 0; attempt < 6 && !cardAdded; attempt += 1) {
      const hidden = held.cells.find((cell) => !cell.revealed);
      if (!hidden) break;
      const res = await authFetch(
        `/api/v1/tickets/${held.id}/scratch`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ cellIndex: hidden.index }),
        },
        guest.cookie,
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ticket: {
          id: string;
          expiresAt: string | null;
          cells: Array<{ index: number; revealed: boolean }>;
        };
        effects: string[];
      };
      held = body.ticket;
      if (body.effects.includes('CARD_ADDED')) cardAdded = true;
    }

    expect(cardAdded).toBe(true);
    const ownedCards = await countUserCards(guest.userId);
    expect(ownedCards).toBeGreaterThan(0);

    const quests = await db
      .selectFrom('user_daily_quests')
      .select('user_id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(quests).toHaveLength(0);
    const notifications = await db
      .selectFrom('notifications')
      .select('id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(notifications).toHaveLength(0);
    const ledger = await db
      .selectFrom('currency_ledger')
      .select('id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(ledger).toHaveLength(0);

    const cards = await authFetch('/api/v1/cards', {}, guest.cookie);
    expect(cards.status).toBe(200);
    const body = (await cards.json()) as { items: unknown[]; total: number };
    expect(body.total).toBe(ownedCards);
    expect(body.items.length).toBe(ownedCards);
  });

  it('expire un ticket invité dépassé et refuse son grattage', async () => {
    const guest = await signInGuest();
    const ticket = await createGuestTicket(guest);
    await expireTicket(ticket.id);

    const hidden = ticket.cells.find((cell) => !cell.revealed);
    expect(hidden).toBeDefined();
    const res = await authFetch(
      `/api/v1/tickets/${ticket.id}/scratch`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cellIndex: hidden?.index ?? 0 }),
      },
      guest.cookie,
    );
    expect(res.status).toBe(409);
    expect(((await res.json()) as ErrorBody).code).toBe('TICKET_EXPIRED');

    const row = await db
      .selectFrom('tickets')
      .select('status')
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    expect(row.status).toBe('EXPIRED');

    const current = await authFetch('/api/v1/tickets/current', {}, guest.cookie);
    expect(current.status).toBe(404);
  });

  it('interdit toutes les routes enregistrées sauf tickets, guest et GET /cards', async () => {
    const guest = await signInGuest();

    const allowed = [
      ['/api/v1/guest/state', 'GET'],
      ['/api/v1/tickets/current', 'GET'],
      ['/api/v1/cards', 'GET'],
    ] as const;
    for (const [path, method] of allowed) {
      const res = await authFetch(path, { method }, guest.cookie);
      expect(res.status).not.toBe(403);
    }

    const forbidden = [
      ['/api/v1/welcome', 'GET'],
      ['/api/v1/welcome/claim', 'POST'],
      ['/api/v1/charges', 'GET'],
      ['/api/v1/quests/daily', 'GET'],
      ['/api/v1/referral', 'GET'],
      ['/api/v1/collection/stats', 'GET'],
      [`/api/v1/cards/${crypto.randomUUID()}`, 'GET'],
    ] as const;
    for (const [path, method] of forbidden) {
      const res = await authFetch(path, { method }, guest.cookie);
      expect(res.status, path).toBe(403);
      const body = (await res.json()) as ErrorBody;
      expect(body).toEqual({
        code: 'GUEST_REGISTRATION_REQUIRED',
        message: 'Créez un compte pour accéder à cette salle.',
      });
    }
  });

  it('respecte le quota sous créations concurrentes', async () => {
    const guest = await signInGuest();
    const first = await createGuestTicket(guest);
    await expireTicket(first.id);

    const responses = await Promise.all([
      authFetch('/api/v1/tickets', { method: 'POST' }, guest.cookie),
      authFetch('/api/v1/tickets', { method: 'POST' }, guest.cookie),
      authFetch('/api/v1/tickets', { method: 'POST' }, guest.cookie),
    ]);
    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 409, 409]);

    const state = await authFetch('/api/v1/guest/state', {}, guest.cookie);
    expect(await state.json()).toMatchObject({
      ticketsCreated: 2,
      ticketsRemaining: 0,
    });

    const active = await db
      .selectFrom('tickets')
      .select('id')
      .where('user_id', '=', guest.userId)
      .where('status', '=', 'ACTIVE')
      .execute();
    expect(active).toHaveLength(1);

    await expireTicket(active[0]?.id ?? '');
    const overQuota = await authFetch('/api/v1/tickets', { method: 'POST' }, guest.cookie);
    expect(overQuota.status).toBe(409);
    expect(((await overQuota.json()) as ErrorBody).code).toBe('GUEST_TICKET_LIMIT_REACHED');
  });
});

describe('P0.5 — réclamation des cartes', () => {
  it('transfère les cartes, supprime l’invité, garde bienvenue et parrainage intacts', async () => {
    const guest = await signInGuest();
    const ticket = await createGuestTicket(guest);
    const claimCookie = await guestClaimCookie(guest);

    // Le premier ticket invité ne pré-révèle aucune case : on gratte jusqu'à
    // obtenir au moins deux cartes.
    await scratchUntilCards(guest, ticket, 2);
    const before = await db
      .selectFrom('user_cards')
      .select('id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(before.length).toBeGreaterThan(0);

    const referrer = await signUp('referrer');
    const referral = await authFetch('/api/v1/referral', {}, referrer.cookie);
    expect(referral.status).toBe(200);
    const { code } = (await referral.json()) as { code: string };

    const target = await signUp('target');
    const claim = await authFetch(
      '/api/v1/guest/claim',
      { method: 'POST' },
      `${target.cookie}; ${claimCookie}`,
    );
    expect(claim.status).toBe(200);
    expect(await claim.json()).toEqual({
      claimed: true,
      alreadyClaimed: false,
      cardsTransferred: before.length,
    });
    expect(extractSetCookies(claim).join(';')).toMatch(new RegExp(`${GUEST_CLAIM_COOKIE}=;`));
    expect(extractSetCookies(claim).join(';')).toMatch(/Max-Age=0/i);

    expect(await countUserCards(target.userId)).toBe(before.length);
    expect(await countUserCards(guest.userId)).toBe(0);
    const guestRow = await db
      .selectFrom('user')
      .select('id')
      .where('id', '=', guest.userId)
      .executeTakeFirst();
    expect(guestRow).toBeUndefined();

    const stateRows = await db
      .selectFrom('guest_discovery_state')
      .select('user_id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(stateRows).toHaveLength(0);
    const ticketRows = await db
      .selectFrom('tickets')
      .select('id')
      .where('user_id', '=', guest.userId)
      .execute();
    expect(ticketRows).toHaveLength(0);

    const claimRow = await db
      .selectFrom('guest_discovery_claims')
      .selectAll()
      .where('guest_user_id', '=', guest.userId)
      .executeTakeFirstOrThrow();
    expect(claimRow.target_user_id).toBe(target.userId);
    expect(claimRow.cards_transferred).toBe(before.length);

    const welcome = await authFetch('/api/v1/welcome', {}, target.cookie);
    expect(welcome.status).toBe(200);
    expect(await welcome.json()).toMatchObject({ eligible: true });

    const welcomeClaim = await authFetch(
      '/api/v1/welcome/claim',
      { method: 'POST' },
      target.cookie,
    );
    expect(welcomeClaim.status).toBe(200);
    expect(await welcomeClaim.json()).toMatchObject({ granted: true });

    const referralClaim = await authFetch(
      '/api/v1/referral/claim',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      },
      target.cookie,
    );
    expect(referralClaim.status).toBe(200);
    expect(await referralClaim.json()).toMatchObject({ claimed: true });
  });

  it('reste idempotent et refuse sans cookie, expiré, invité ou déjà réclamé', async () => {
    const guest = await signInGuest();
    const ticket = await createGuestTicket(guest);
    await scratchUntilCards(guest, ticket, 1);
    const claimCookie = await guestClaimCookie(guest);
    const before = await countUserCards(guest.userId);

    const target = await signUp('idem');
    const first = await authFetch(
      '/api/v1/guest/claim',
      { method: 'POST' },
      `${target.cookie}; ${claimCookie}`,
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      claimed: true,
      alreadyClaimed: false,
      cardsTransferred: before,
    });

    const second = await authFetch(
      '/api/v1/guest/claim',
      { method: 'POST' },
      `${target.cookie}; ${claimCookie}`,
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({
      claimed: false,
      alreadyClaimed: true,
      cardsTransferred: before,
    });
    expect(await countUserCards(target.userId)).toBe(before);

    const other = await signUp('other');
    const stolen = await authFetch(
      '/api/v1/guest/claim',
      { method: 'POST' },
      `${other.cookie}; ${claimCookie}`,
    );
    expect(stolen.status).toBe(409);
    expect(((await stolen.json()) as ErrorBody).code).toBe('GUEST_ALREADY_CLAIMED');

    const noCookie = await authFetch('/api/v1/guest/claim', { method: 'POST' }, target.cookie);
    expect(noCookie.status).toBe(404);
    expect(((await noCookie.json()) as ErrorBody).code).toBe('GUEST_SESSION_NOT_FOUND');

    const guest2 = await signInGuest();
    const expiredToken = signGuestClaimToken(guest2.userId, new Date(Date.now() - 60_000));
    const expired = await authFetch(
      '/api/v1/guest/claim',
      { method: 'POST' },
      `${target.cookie}; ${GUEST_CLAIM_COOKIE}=${encodeURIComponent(expiredToken)}`,
    );
    expect(expired.status).toBe(404);
    expect(((await expired.json()) as ErrorBody).code).toBe('GUEST_SESSION_NOT_FOUND');

    const guestAsTarget = await authFetch('/api/v1/guest/claim', { method: 'POST' }, guest2.cookie);
    expect(guestAsTarget.status).toBe(403);
    expect(((await guestAsTarget.json()) as ErrorBody).code).toBe('GUEST_NOT_REGISTERED');

    const guest2Cookie = await guestClaimCookie(guest2);
    const alreadyTarget = await authFetch(
      '/api/v1/guest/claim',
      { method: 'POST' },
      `${target.cookie}; ${guest2Cookie}`,
    );
    expect(alreadyTarget.status).toBe(409);
    expect(((await alreadyTarget.json()) as ErrorBody).code).toBe('GUEST_ALREADY_CLAIMED');
  });

  it('est idempotent sous deux réclamations concurrentes', async () => {
    const guest = await signInGuest();
    const ticket = await createGuestTicket(guest);
    await scratchUntilCards(guest, ticket, 1);
    const claimCookie = await guestClaimCookie(guest);
    const before = await countUserCards(guest.userId);
    const target = await signUp('race');
    const cookieHeader = `${target.cookie}; ${claimCookie}`;

    const results = await Promise.all([
      authFetch('/api/v1/guest/claim', { method: 'POST' }, cookieHeader),
      authFetch('/api/v1/guest/claim', { method: 'POST' }, cookieHeader),
    ]);
    expect(results.map((res) => res.status)).toEqual([200, 200]);
    const bodies = (await Promise.all(results.map((res) => res.json()))) as Array<{
      claimed: boolean;
      alreadyClaimed: boolean;
      cardsTransferred: number;
    }>;
    expect(bodies.filter((body) => body.claimed)).toHaveLength(1);
    expect(bodies.filter((body) => body.alreadyClaimed)).toHaveLength(1);
    expect(bodies.every((body) => body.cardsTransferred === before)).toBe(true);

    expect(await countUserCards(target.userId)).toBe(before);
    const claims = await db
      .selectFrom('guest_discovery_claims')
      .select('guest_user_id')
      .where('guest_user_id', '=', guest.userId)
      .execute();
    expect(claims).toHaveLength(1);
    const guestRow = await db
      .selectFrom('user')
      .select('id')
      .where('id', '=', guest.userId)
      .executeTakeFirst();
    expect(guestRow).toBeUndefined();
  });
});

describe('P0.5 — nettoyage des invités inactifs', () => {
  it('supprime les invités inactifs depuis plus de 72 h et garde les actifs', async () => {
    const stale = await signInGuest();
    await createGuestTicket(stale);
    await guestClaimCookie(stale);
    const fresh = await signInGuest();
    await guestClaimCookie(fresh);

    const old = new Date(Date.now() - 73 * 60 * 60 * 1000);
    await db
      .updateTable('guest_discovery_state')
      .set({ last_seen_at: old })
      .where('user_id', '=', stale.userId)
      .execute();

    const removed = await cleanupInactiveGuests(db, new Date());
    expect(removed).toBeGreaterThanOrEqual(1);

    const staleRow = await db
      .selectFrom('user')
      .select('id')
      .where('id', '=', stale.userId)
      .executeTakeFirst();
    expect(staleRow).toBeUndefined();
    expect(await countUserCards(stale.userId)).toBe(0);

    const freshRow = await db
      .selectFrom('user')
      .select('id')
      .where('id', '=', fresh.userId)
      .executeTakeFirst();
    expect(freshRow).toBeDefined();
  });
});
