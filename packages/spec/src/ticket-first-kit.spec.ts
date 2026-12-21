import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import {
  initialRevealCount,
  isInitialRevealSet,
  parseGrid,
  pasDistance,
  persistTicket,
  prepareTicket,
} from '@hexamap/api/services/ticket';
import { createDb, runMigrations } from '@hexamap/db';
import { CATEGORY, RARITY, type Rarity } from '@hexamap/shared';

const databaseUrl = process.env.DATABASE_URL ?? '';
const db = createDb(databaseUrl);

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const seeded = {
  regionCodes: [] as string[],
  deptCodes: [] as string[],
  communeCodes: [] as string[],
  odonymeIds: [] as string[],
};
const createdUserIds: string[] = [];

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<{ cookie: string; userId: string }> {
  const email = `spec-kit-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-spec-${crypto.randomUUID().slice(0, 6)}`,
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

async function signInGuest(): Promise<{ cookie: string; userId: string }> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-in/anonymous`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: '{}',
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  const cookie = extractSessionCookie(res);
  createdUserIds.push(body.user.id);
  return { cookie, userId: body.user.id };
}

function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

interface KitCard {
  category: string;
  refCode: string;
  rarity: string;
  score: number;
  nom: string;
}

interface KitCell {
  index: number;
  revealed: boolean;
  distance: number | null;
  kind: string | null;
  nom: string | null;
  card: KitCard | null;
}

interface KitTicket {
  id: string;
  status: string;
  scrapesRemaining: number;
  cells: KitCell[];
}

interface ScratchKitBody {
  ticket: KitTicket;
  revealed: KitCell[];
  effects: string[];
}

async function createTicketFor(cookie: string): Promise<{ ticket: KitTicket; raw: string }> {
  const res = await authFetch('/api/v1/tickets', { method: 'POST' }, cookie);
  expect(res.status).toBe(201);
  const raw = await res.text();
  const body = JSON.parse(raw) as { ticket: KitTicket };
  return { ticket: body.ticket, raw };
}

async function scratchKitCell(
  cookie: string,
  ticketId: string,
  cellIndex: number,
): Promise<{ status: number; body: ScratchKitBody }> {
  const res = await authFetch(
    `/api/v1/tickets/${ticketId}/scratch`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cellIndex }),
    },
    cookie,
  );
  const body = (await res.json()) as ScratchKitBody;
  return { status: res.status, body };
}

async function guestClaimCookie(cookie: string): Promise<string> {
  const res = await authFetch('/api/v1/guest/state', {}, cookie);
  expect(res.status).toBe(200);
  const raw = res.headers.getSetCookie().find((item) => item.startsWith('hexamap_guest_claim='));
  if (!raw) throw new Error('Cookie de réclamation invité absent.');
  return raw.split(';')[0] ?? '';
}

async function countUserCards(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_cards')
    .select(db.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function scratchGuestUntilCards(
  guest: { cookie: string; userId: string },
  ticket: KitTicket,
  minCards: number,
): Promise<KitTicket> {
  let held = ticket;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    if ((await countUserCards(guest.userId)) >= minCards) return held;
    const hidden = held.cells.find((cell) => !cell.revealed);
    if (!hidden) break;
    const res = await scratchKitCell(guest.cookie, held.id, hidden.index);
    expect(res.status).toBe(200);
    held = res.body.ticket;
  }
  return held;
}

async function scratchEveryCell(
  guest: { cookie: string },
  ticket: KitTicket,
): Promise<{ held: KitTicket; revealedCards: Map<number, KitCard> }> {
  let held = ticket;
  const revealedCards = new Map<number, KitCard>();
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const hidden = held.cells.find((cell) => !cell.revealed);
    if (!hidden) break;
    const res = await scratchKitCell(guest.cookie, held.id, hidden.index);
    expect(res.status).toBe(200);
    held = res.body.ticket;
    for (const cell of res.body.revealed) {
      if (cell.card) revealedCards.set(cell.index, cell.card);
    }
  }
  return { held, revealedCards };
}

function expectNoGridLeak(raw: string): void {
  expect(raw).not.toContain('treasure_index');
  expect(raw).not.toContain('"grid"');
  expect(raw).not.toContain('grid:');
  expect(raw).not.toContain('"seed"');
  expect(raw).not.toContain('rng_version');
}

/** Jeu de référence minimal cohérent, préfixé, suffisant pour tous les tirages. */
async function seedReference(): Promise<void> {
  const region1 = `${prefix}-R1`;
  const region2 = `${prefix}-R2`;
  const dept1 = `${prefix}-D1`;
  const dept2 = `${prefix}-D2`;
  seeded.regionCodes = [region1, region2];
  seeded.deptCodes = [dept1, dept2];

  await db
    .insertInto('ref_regions')
    .values([
      { code: region1, nom: `Région ${prefix} A` },
      { code: region2, nom: `Région ${prefix} B` },
    ])
    .execute();

  await db
    .insertInto('ref_departements')
    .values([
      { code: dept1, nom: `Département ${prefix} A`, code_region: region1, population: 1_000_000 },
      { code: dept2, nom: `Département ${prefix} B`, code_region: region2, population: 500_000 },
    ])
    .execute();

  const communes = RARITY.flatMap((rarete, ri) =>
    [0, 1].map((d) => {
      const codeInsee = `${prefix}-C-${rarete}-${d}`;
      return {
        code_insee: codeInsee,
        nom: `${prefix} Commune ${rarete} ${d}`,
        code_departement: d === 0 ? dept1 : dept2,
        code_region: d === 0 ? region1 : region2,
        population: 1_000_000 - ri * 100_000 - d * 50_000,
        rarete,
        score_base: 100 + ri * 50,
        draw_bucket: 1 + ri * 2 + d,
        blason_url: null,
        contour_url: null,
        blason_credit: null,
      };
    }),
  );
  seeded.communeCodes = communes.map((c) => c.code_insee);
  await db.insertInto('ref_communes').values(communes).execute();

  const odonymes = RARITY.flatMap((rarete, ri) =>
    [0, 1].map((d) => ({
      nom_normalise: `${prefix}-rue-${rarete}-${d}`.toLowerCase(),
      nom_affichage: `${prefix} Rue ${rarete} ${d}`,
      nb_communes: 1,
      rarete,
      score_base: 100 + ri * 50,
      draw_bucket: 101 + ri * 2 + d,
    })),
  );
  const odonymeRows = await db
    .insertInto('ref_odonymes')
    .values(odonymes)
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

async function countReveals(ticketId: string): Promise<number> {
  const row = await db
    .selectFrom('ticket_reveals')
    .select(db.fn.countAll().as('total'))
    .where('ticket_id', '=', ticketId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function ownedCategories(userId: string): Promise<string[]> {
  const rows = await db
    .selectFrom('user_cards')
    .select('category')
    .where('user_id', '=', userId)
    .execute();
  return rows.map((row) => row.category).sort();
}

async function storedTicket(ticketId: string) {
  const row = await db
    .selectFrom('tickets')
    .select(['grid', 'seed', 'rng_version'])
    .where('id', '=', ticketId)
    .executeTakeFirstOrThrow();
  return { grid: parseGrid(row.grid), seed: row.seed, rngVersion: row.rng_version };
}

function gridCardCategories(grid: ReturnType<typeof parseGrid>): string[] {
  return grid.flatMap((cell) => (cell.kind === 'CARD' ? [cell.card.category] : []));
}

beforeAll(async () => {
  await runMigrations(db);
  await seedReference();
});

afterAll(async () => {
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
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('A3 — kit du premier ticket de la découverte invité', () => {
  it('offre le kit 4 catégories sans aucune case pré-révélée ni fuite de grille', async () => {
    const guest = await signInGuest();
    const { ticket, raw } = await createTicketFor(guest.cookie);
    expectNoGridLeak(raw);

    expect(ticket.cells).toHaveLength(16);
    for (const cell of ticket.cells) {
      expect(cell.revealed).toBe(false);
      expect(cell.kind).toBeNull();
      expect(cell.nom).toBeNull();
      expect(cell.card).toBeNull();
      expect(cell.distance).toBeNull();
    }

    const current = await authFetch('/api/v1/guest/ticket', {}, guest.cookie);
    expect(current.status).toBe(200);
    expectNoGridLeak(await current.text());

    expect(await countReveals(ticket.id)).toBe(0);
    expect(await ownedCategories(guest.userId)).toEqual([]);
    expect(await countUserCards(guest.userId)).toBe(0);

    const { grid } = await storedTicket(ticket.id);
    const categories = gridCardCategories(grid);
    expect(categories).toHaveLength(10);
    expect(categories.filter((category) => category === 'REGION')).toHaveLength(1);
    expect(categories.filter((category) => category === 'DEPARTEMENT')).toHaveLength(1);
    expect(categories.filter((category) => category === 'COMMUNE').length).toBeGreaterThanOrEqual(
      1,
    );
    expect(categories.filter((category) => category === 'RUE').length).toBeGreaterThanOrEqual(1);
    expect(initialRevealCount(grid)).toBe(0);
  });

  it('ne révèle les cartes du kit que par le grattage du joueur', async () => {
    const guest = await signInGuest();
    const { ticket } = await createTicketFor(guest.cookie);
    const { grid } = await storedTicket(ticket.id);
    expect(await countReveals(ticket.id)).toBe(0);

    // Le test autorise assez de coups pour parcourir les seize cases.
    await db
      .updateTable('tickets')
      .set({ scrapes_remaining: 20 })
      .where('id', '=', ticket.id)
      .execute();

    const { held, revealedCards } = await scratchEveryCell(guest, ticket);
    expect(held.cells.every((cell) => cell.revealed)).toBe(true);
    expect(await countReveals(ticket.id)).toBe(16);

    const cardCategories = new Set<string>();
    for (const [index, cell] of grid.entries()) {
      if (cell.kind !== 'CARD') continue;
      const revealed = revealedCards.get(index);
      expect(revealed).toBeDefined();
      expect(revealed?.category).toBe(cell.card.category);
      expect(revealed?.refCode).toBe(cell.card.ref_code);
      cardCategories.add(cell.card.category);
    }
    expect([...cardCategories].sort()).toEqual([...CATEGORY].sort());
  });

  it('le second ticket invité reste au régime normal avec une seule case pré-révélée', async () => {
    const guest = await signInGuest();
    const first = await createTicketFor(guest.cookie);
    await db
      .updateTable('tickets')
      .set({ expires_at: new Date(Date.now() - 60_000) })
      .where('id', '=', first.ticket.id)
      .execute();

    const { ticket: second } = await createTicketFor(guest.cookie);
    expect(second.id).not.toBe(first.ticket.id);
    const revealed = second.cells.filter((cell) => cell.revealed);
    expect(revealed).toHaveLength(1);
    expect(revealed[0]?.kind).toBe('CARD');
    expect(['COMMUNE', 'RUE']).toContain(revealed[0]?.card?.category ?? '');

    const { grid } = await storedTicket(second.id);
    const categories = gridCardCategories(grid);
    expect(categories).toHaveLength(10);
    expect(categories.every((category) => category === 'COMMUNE' || category === 'RUE')).toBe(true);
    expect(initialRevealCount(grid)).toBe(1);
    expect(await countReveals(second.id)).toBe(1);
  });

  it('le premier ticket d’un compte enregistré reste au régime normal, sans kit', async () => {
    const { cookie, userId } = await signUp();
    const { ticket } = await createTicketFor(cookie);

    const revealed = ticket.cells.filter((cell) => cell.revealed);
    expect(revealed).toHaveLength(1);
    expect(revealed[0]?.kind).toBe('CARD');
    expect(['COMMUNE', 'RUE']).toContain(revealed[0]?.card?.category ?? '');

    const { grid } = await storedTicket(ticket.id);
    const categories = gridCardCategories(grid);
    expect(categories).toHaveLength(10);
    expect(categories.every((category) => category === 'COMMUNE' || category === 'RUE')).toBe(true);
    expect(categories).not.toContain('REGION');
    expect(categories).not.toContain('DEPARTEMENT');
    expect(initialRevealCount(grid)).toBe(1);
    expect(await countReveals(ticket.id)).toBe(1);
    expect(await ownedCategories(userId)).toHaveLength(1);
  });

  it('conserve les cartes découvertes après inscription, sans second kit', async () => {
    const guest = await signInGuest();
    const { ticket } = await createTicketFor(guest.cookie);
    const claimCookie = await guestClaimCookie(guest.cookie);
    await scratchGuestUntilCards(guest, ticket, 2);

    const guestCards = await db
      .selectFrom('user_cards')
      .select(['id', 'category', 'ref_code', 'rarity', 'score'])
      .where('user_id', '=', guest.userId)
      .execute();
    expect(guestCards.length).toBeGreaterThanOrEqual(2);

    const target = await signUp();
    const claim = await authFetch(
      '/api/v1/guest/claim',
      { method: 'POST' },
      `${target.cookie}; ${claimCookie}`,
    );
    expect(claim.status).toBe(200);
    expect(await claim.json()).toEqual({
      claimed: true,
      alreadyClaimed: false,
      cardsTransferred: guestCards.length,
    });

    const transferred = await db
      .selectFrom('user_cards')
      .select(['id', 'category', 'ref_code', 'rarity', 'score'])
      .where(
        'id',
        'in',
        guestCards.map((card) => card.id),
      )
      .where('user_id', '=', target.userId)
      .execute();
    expect(transferred).toHaveLength(guestCards.length);
    expect(transferred.map((card) => card.category).sort()).toEqual(
      guestCards.map((card) => card.category).sort(),
    );

    // Le premier ticket du compte enregistré, juste après la réclamation, ne
    // redonne pas de kit : régime normal, une seule pré-révélation.
    const { ticket: registeredTicket } = await createTicketFor(target.cookie);
    expect(registeredTicket.cells.filter((cell) => cell.revealed)).toHaveLength(1);
    const { grid } = await storedTicket(registeredTicket.id);
    expect(
      gridCardCategories(grid).every((category) => category === 'COMMUNE' || category === 'RUE'),
    ).toBe(true);
    expect(initialRevealCount(grid)).toBe(1);
    expect(await countUserCards(target.userId)).toBe(guestCards.length + 1);
  });
});

describe('A3 — kit de la découverte revérifié sous la transaction', () => {
  const seed = 'c3300000000000000000000000000002';

  it('un véritable premier ticket invité conserve le kit 4 catégories sans pré-révélation', async () => {
    const { userId } = await signInGuest();
    const prepared = await prepareTicket(db, userId, { seed });
    expect(prepared.isFirstDiscoveryTicket).toBe(true);
    expect(prepared.reveals).toHaveLength(0);

    const { ticketId } = await db
      .transaction()
      .execute((trx) => persistTicket(trx, userId, prepared));

    expect(await countReveals(ticketId)).toBe(0);
    expect(await ownedCategories(userId)).toEqual([]);

    const { grid } = await storedTicket(ticketId);
    const categories = gridCardCategories(grid);
    expect(categories).toHaveLength(10);
    expect(categories.filter((category) => category === 'REGION')).toHaveLength(1);
    expect(categories.filter((category) => category === 'DEPARTEMENT')).toHaveLength(1);
    expect(categories.filter((category) => category === 'COMMUNE').length).toBeGreaterThanOrEqual(
      1,
    );
    expect(categories.filter((category) => category === 'RUE').length).toBeGreaterThanOrEqual(1);
    expect(initialRevealCount(grid)).toBe(0);
  });

  it('un ticket invité créé entre préparation et persistance ne donne pas le kit', async () => {
    const { userId } = await signInGuest();
    // Deux créations concurrentes préparent le kit avant qu'aucune n'ait inséré.
    const prepared = await prepareTicket(db, userId, { seed });
    expect(prepared.isFirstDiscoveryTicket).toBe(true);
    expect(prepared.reveals).toHaveLength(0);

    // Le premier ticket concurrent a été créé puis clos avant la persistance du second.
    await db
      .insertInto('tickets')
      .values({
        id: crypto.randomUUID(),
        user_id: userId,
        status: 'EXHAUSTED',
        grid: [],
        treasure_index: 0,
        scrapes_remaining: 0,
        renovation_pending: false,
      })
      .execute();

    const { ticketId } = await db
      .transaction()
      .execute((trx) => persistTicket(trx, userId, prepared));

    // Recalcul sous verrou : seule la pré-révélation normale est accordée.
    expect(await countReveals(ticketId)).toBe(1);
    expect(await ownedCategories(userId)).toHaveLength(1);

    // La grille insérée est une grille normale, pas le kit de la découverte.
    const { grid, seed: persistedSeed, rngVersion } = await storedTicket(ticketId);
    const categories = gridCardCategories(grid);
    expect(categories).toHaveLength(10);
    expect(categories.every((category) => category === 'COMMUNE' || category === 'RUE')).toBe(true);
    expect(categories).not.toContain('REGION');
    expect(categories).not.toContain('DEPARTEMENT');
    expect(initialRevealCount(grid)).toBe(1);

    // La seed persistée rejoue exactement la grille normale insérée.
    expect(persistedSeed).not.toBeNull();
    expect(rngVersion).not.toBeNull();
    if (persistedSeed !== null) {
      const replayed = await prepareTicket(db, userId, { seed: persistedSeed });
      expect(replayed.isFirstDiscoveryTicket).toBe(false);
      expect(replayed.shuffled).toEqual(grid);
      expect(replayed.reveals).toHaveLength(1);
    }
  });

  it('deux préparations concurrentes : une seule obtient le kit 4 catégories', async () => {
    const { userId } = await signInGuest();
    const [first, second] = await Promise.all([
      prepareTicket(db, userId, { seed }),
      prepareTicket(db, userId, { seed }),
    ]);
    expect(first.isFirstDiscoveryTicket).toBe(true);
    expect(second.isFirstDiscoveryTicket).toBe(true);

    // La première persistance obtient le kit, puis le ticket est clos avant la seconde.
    const persistedFirst = await db
      .transaction()
      .execute((trx) => persistTicket(trx, userId, first));
    expect(await countReveals(persistedFirst.ticketId)).toBe(0);
    await db
      .updateTable('tickets')
      .set({ status: 'EXHAUSTED', scrapes_remaining: 0 })
      .where('id', '=', persistedFirst.ticketId)
      .execute();

    const persistedSecond = await db
      .transaction()
      .execute((trx) => persistTicket(trx, userId, second));
    expect(await countReveals(persistedSecond.ticketId)).toBe(1);
    expect(await ownedCategories(userId)).toHaveLength(1);

    const { grid: secondGrid } = await storedTicket(persistedSecond.ticketId);
    expect(gridCardCategories(secondGrid)).toHaveLength(10);
    expect(initialRevealCount(secondGrid)).toBe(1);
  });
});

describe('A3 — anciens tickets kit pré-révélés (comptes enregistrés)', () => {
  const seed = 'c3300000000000000000000000000003';
  const kitCategories = new Set<string>(['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE']);

  function legacyKitIndices(grid: ReturnType<typeof parseGrid>): number[] {
    const indices: number[] = [];
    const seen = new Set<string>();
    for (const [index, cell] of grid.entries()) {
      if (
        cell.kind === 'CARD' &&
        kitCategories.has(cell.card.category) &&
        !seen.has(cell.card.category)
      ) {
        seen.add(cell.card.category);
        indices.push(index);
      }
    }
    return indices;
  }

  it('crédite SCRATCH_TICKETS au premier grattage d’un ancien kit à 4 pré-révélations', async () => {
    const { cookie, userId } = await signUp();
    // Grille kit préparée pour un invité, puis persistée comme l'ancien premier
    // ticket d'un compte enregistré (avant E38) avec ses 4 pré-révélations.
    const donor = await signInGuest();
    const kit = await prepareTicket(db, donor.userId, { seed });
    expect(kit.isFirstDiscoveryTicket).toBe(true);
    expect(initialRevealCount(kit.shuffled)).toBe(0);

    const legacyIndices = legacyKitIndices(kit.shuffled);
    expect(legacyIndices).toHaveLength(4);
    const legacyReveals = legacyIndices.map((cellIndex) => {
      const cell = kit.shuffled[cellIndex];
      if (cell?.kind !== 'CARD') throw new Error('case kit attendue');
      return {
        cellIndex,
        card: cell.card,
        score: 100,
        kind: 'BASE' as const,
        distance: pasDistance(cellIndex, kit.treasureIndex),
      };
    });

    const { ticketId } = await db.transaction().execute((trx) =>
      persistTicket(trx, userId, {
        ...kit,
        reveals: legacyReveals,
        isFirstDiscoveryTicket: false,
        isGuest: false,
      }),
    );
    expect(await countReveals(ticketId)).toBe(4);

    const hiddenIndex = kit.shuffled.findIndex((_, index) => !legacyIndices.includes(index));
    expect(hiddenIndex).toBeGreaterThanOrEqual(0);
    const res = await scratchKitCell(cookie, ticketId, hiddenIndex);
    expect(res.status).toBe(200);

    const progress = await db
      .selectFrom('user_daily_quests')
      .select(['progress'])
      .where('user_id', '=', userId)
      .where('quest_key', '=', 'SCRATCH_TICKETS')
      .executeTakeFirst();
    expect(progress?.progress).toBe(1);
  });

  it('isInitialRevealSet distingue kit découverte, kit historique et régime normal', async () => {
    const guest = await signInGuest();
    const kit = await prepareTicket(db, guest.userId, { seed });
    const legacyIndices = legacyKitIndices(kit.shuffled);
    expect(isInitialRevealSet(kit.shuffled, new Set())).toBe(true);
    expect(isInitialRevealSet(kit.shuffled, new Set(legacyIndices))).toBe(true);
    expect(isInitialRevealSet(kit.shuffled, new Set(legacyIndices.slice(0, 1)))).toBe(false);

    const { userId } = await signUp();
    const normal = await prepareTicket(db, userId, { seed });
    expect(initialRevealCount(normal.shuffled)).toBe(1);
    const normalIndices = normal.reveals.map((reveal) => reveal.cellIndex);
    expect(normalIndices).toHaveLength(1);
    expect(isInitialRevealSet(normal.shuffled, new Set())).toBe(true);
    expect(isInitialRevealSet(normal.shuffled, new Set(normalIndices))).toBe(true);
    const extraIndex = normal.shuffled.findIndex((_, index) => !normalIndices.includes(index));
    expect(isInitialRevealSet(normal.shuffled, new Set([...normalIndices, extraIndex]))).toBe(
      false,
    );
  });
});
