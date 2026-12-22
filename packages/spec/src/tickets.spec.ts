import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { consumeCharge } from '@hexamap/api/services/charges';
import {
  type DrawnCard,
  drawCard,
  type Executor,
  locateBucketOffset,
  TicketDrawBatch,
} from '@hexamap/api/services/draw';
import { createRng, RNG_VERSION } from '@hexamap/api/services/rng';
import { generateTicket, insertUserCard, type TicketCell } from '@hexamap/api/services/ticket';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  CATEGORY,
  type Category,
  departementPopulationBonus,
  EDITION_SCORE,
  RARITY,
  type Rarity,
} from '@hexamap/shared';
import { revealAdjacentBelvedere } from '../../../apps/api/src/services/ticket';

const databaseUrl = process.env.DATABASE_URL ?? '';
const db = createDb(databaseUrl);

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

type CellKind = 'CARD' | 'TREASURE' | 'TWIN' | 'STATION' | 'BELVEDERE' | 'RENOVATION';

interface MaskedCard {
  category: Category;
  refCode: string;
  rarity: Rarity;
  score: number;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
}

interface MaskedCell {
  index: number;
  revealed: boolean;
  distance: number | null;
  kind: CellKind | null;
  nom: string | null;
  card: MaskedCard | null;
}

interface MaskedTicket {
  id: string;
  status: 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED';
  scrapesRemaining: number;
  renovationPending: boolean;
  createdAt: string;
  expiresAt: string | null;
  cells: MaskedCell[];
  treasureFound: boolean;
  treasureIndex: number | null;
}

interface CardItem {
  id: string;
  category: Category;
  refCode: string;
  nom: string;
  rarity: Rarity;
  score: number;
  acquiredAt: string;
  source: 'TICKET' | 'MARKET' | 'REWARD';
  locked: boolean;
}

interface ScratchBody {
  ticket: MaskedTicket;
  revealed: MaskedCell[];
  effects: string[];
}

interface StatsBody {
  total: number;
  byRarity: { rarity: Rarity; count: number }[];
  byCategory: { category: Category; count: number }[];
}

// --- état du seed (préfixe unique par exécution pour ne jamais entrer en collision) ---
const prefix = crypto.randomUUID().slice(0, 8);
const seeded = {
  regionCodes: [] as string[],
  deptCodes: [] as string[],
  communeCodes: [] as string[],
  odonymeIds: [] as string[],
  /** Commune semée avec un blason **et** son attribution. */
  blasonCommuneCode: '',
  /** Commune semée avec un contour seul, sans blason ni attribution (repli visuel). */
  contourCommuneCode: '',
};
const createdUserIds: string[] = [];

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<{ cookie: string; userId: string }> {
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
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

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function createTicket(cookie: string): Promise<MaskedTicket> {
  const res = await authFetch('/api/v1/tickets', { method: 'POST' }, cookie);
  expect(res.status).toBe(201);
  const body = (await res.json()) as { ticket: MaskedTicket };
  return body.ticket;
}

async function scratch(cookie: string, ticketId: string, cellIndex: number): Promise<Response> {
  return authFetch(
    `/api/v1/tickets/${ticketId}/scratch`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cellIndex }),
    },
    cookie,
  );
}

interface ServerGridCard {
  category: Category;
  ref_code: string;
}

interface ServerGridCell {
  kind: string;
  card?: ServerGridCard;
}

/** Lit la grille stockée côté serveur (réservé à la mise en place des tests). */
function parseGrid(value: unknown): ServerGridCell[] {
  if (!Array.isArray(value)) return [];
  return value as ServerGridCell[];
}

/**
 * Vrai quand la ligne référentielle de la carte porte un blason **et** son attribution :
 * seule cette combinaison doit être restituée telle quelle par la révélation. Une ligne qui
 * n'a qu'un contour n'a pas de blason, et une ligne sans image ne prouve rien du contrat.
 */
async function hasReferenceBlason(card: ServerGridCard): Promise<boolean> {
  if (card.category === 'REGION') {
    const row = await db
      .selectFrom('ref_regions')
      .select(['blason_url', 'blason_credit'])
      .where('code', '=', card.ref_code)
      .executeTakeFirst();
    return row !== undefined && row.blason_url !== null && row.blason_credit !== null;
  }
  if (card.category === 'DEPARTEMENT') {
    const row = await db
      .selectFrom('ref_departements')
      .select(['blason_url', 'blason_credit'])
      .where('code', '=', card.ref_code)
      .executeTakeFirst();
    return row !== undefined && row.blason_url !== null && row.blason_credit !== null;
  }
  if (card.category === 'COMMUNE') {
    const row = await db
      .selectFrom('ref_communes')
      .select(['blason_url', 'blason_credit'])
      .where('code_insee', '=', card.ref_code)
      .executeTakeFirst();
    return row !== undefined && row.blason_url !== null && row.blason_credit !== null;
  }
  return false;
}

async function countReveals(ticketId: string): Promise<number> {
  const row = await db
    .selectFrom('ticket_reveals')
    .select(db.fn.countAll().as('total'))
    .where('ticket_id', '=', ticketId)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

/** Catégories dont la ligne référentielle peut porter un blason. */
const BLASON_CATEGORIES: ReadonlyArray<Category> = ['REGION', 'DEPARTEMENT', 'COMMUNE'];

/** Une case repérée dans la grille stockée, désignée par son index et son référentiel. */
interface BlasonChoice {
  index: number;
  refCode: string;
}

/** Anti-triche : aucune réponse de grattage ne doit laisser fuiter `treasure_index` ni `grid`. */
function expectNoGridLeak(raw: string): void {
  expect(raw).not.toContain('treasure_index');
  expect(raw).not.toContain('"grid"');
  expect(raw).not.toContain('grid:');
}

/** Épuise un ticket ACTIVE : un joueur ne peut en créer un autre qu'une fois celui-ci clos. */
async function drainTicket(cookie: string, ticket: MaskedTicket): Promise<MaskedTicket> {
  let current = ticket;
  for (let step = 0; step < 20 && current.status === 'ACTIVE'; step++) {
    const free = current.cells.find((c) => !c.revealed);
    if (free === undefined) break;
    const drained = await scratch(cookie, current.id, free.index);
    if (drained.status !== 200) break;
    current = ((await drained.json()) as ScratchBody).ticket;
  }
  return current;
}

/** Épuise un ticket en contrôlant chaque réponse ; renvoie le bilan brut du dernier grattage. */
async function drainTicketRaw(
  cookie: string,
  ticket: MaskedTicket,
): Promise<{ current: MaskedTicket; rawExhausted: string }> {
  let current = ticket;
  let rawExhausted = '';
  for (let step = 0; step < 20 && current.status === 'ACTIVE'; step++) {
    const target = current.cells.find((c) => !c.revealed);
    if (!target) break;
    const res = await scratch(cookie, current.id, target.index);
    if (res.status !== 200) break;
    const raw = await res.text();
    expectNoGridLeak(raw);
    current = (JSON.parse(raw) as ScratchBody).ticket;
    rawExhausted = raw;
  }
  return { current, rawExhausted };
}

/** Au bilan, la case de la Pépite est révélée si trouvée, sinon encore entièrement masquée. */
function expectExhaustedTreasureCell(found: boolean, cell: MaskedCell): void {
  if (found) {
    expect(cell.revealed).toBe(true);
    expect(cell.kind).toBe('TREASURE');
    expect(cell.distance).toBe(0);
  } else {
    expect(cell.revealed).toBe(false);
    expect(cell.kind).toBeNull();
    expect(cell.distance).toBeNull();
    expect(cell.nom).toBeNull();
    expect(cell.card).toBeNull();
  }
}

/**
 * Cherche dans la grille stockée une case blasonnée non révélée, et retient au
 * passage la commune semée sans blason mais avec un contour (repli visuel).
 */
async function findBlasonCell(
  ticket: MaskedTicket,
): Promise<{ target: BlasonChoice | null; contour: BlasonChoice | null }> {
  const row = await db
    .selectFrom('tickets')
    .select(['grid'])
    .where('id', '=', ticket.id)
    .executeTakeFirstOrThrow();
  const grid = parseGrid(row.grid);

  let target: BlasonChoice | null = null;
  let contour: BlasonChoice | null = null;

  for (let index = 0; index < grid.length; index++) {
    const cell = grid[index];
    const cellCard = cell?.card;
    if (cellCard === undefined) continue;
    // La case RENOVATION n'offre aucune carte (une grille antérieure peut en
    // porter une résiduelle) : seule une case porteuse de carte révèle un blason.
    if (cell?.kind !== 'CARD' && cell?.kind !== 'TREASURE' && cell?.kind !== 'TWIN') continue;
    if (!BLASON_CATEGORIES.includes(cellCard.category)) continue;
    if (ticket.cells.some((c) => c.index === index && c.revealed)) continue;
    if (await hasReferenceBlason(cellCard)) {
      target = { index, refCode: cellCard.ref_code };
      break;
    }
    if (cellCard.ref_code === seeded.contourCommuneCode) {
      contour = { index, refCode: cellCard.ref_code };
    }
  }

  return { target, contour };
}

/**
 * Cherche une case blasonnée sur au plus six tickets : le tirage ne garantit
 * aucune catégorie. Rend le ticket et le contour observé au dernier essai.
 */
async function findBlasonTicket(
  cookie: string,
  firstTicket: MaskedTicket,
): Promise<{ ticket: MaskedTicket; target: BlasonChoice | null; contour: BlasonChoice | null }> {
  let ticket = firstTicket;

  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) ticket = await createTicket(cookie);
    const found = await findBlasonCell(ticket);
    if (found.target !== null) {
      return { ticket, target: found.target, contour: found.contour };
    }
    ticket = await drainTicket(cookie, ticket);
  }

  return { ticket, target: null, contour: null };
}

/** Repli contour : une commune sans blason mais avec un contour rend ce contour. */
async function expectContourReveal(
  cookie: string,
  ticketId: string,
  contour: BlasonChoice,
  contourPath: string,
): Promise<void> {
  const res = await scratch(cookie, ticketId, contour.index);
  if (res.status !== 200) return;
  const body = (await res.json()) as ScratchBody;
  const cell = body.revealed.find((c) => c.index === contour.index);
  expect(cell?.card?.refCode).toBe(contour.refCode);
  expect(cell?.card?.blasonUrl).toBe(contourPath);
  expect(cell?.card?.blasonCredit).toBeNull();
}

/** Une case RENOVATION révélée annonce toujours la rénovation en attente. */
function expectRenovationEffects(body: ScratchBody): void {
  for (const cell of body.revealed) {
    if (cell.kind === 'RENOVATION') {
      expect(body.effects).toContain('RENOVATION_PENDING');
      expect(body.ticket.renovationPending).toBe(true);
    }
  }
}

/** Ce qu'un grattage complet a montré, invariant par invariant. */
interface ScratchObservations {
  ticket: MaskedTicket;
  minScrapes: number;
  sawScrapesAdded: boolean;
}

/** Gratte le ticket case par case et vérifie chaque effet conditionnel au passage. */
async function scratchAndObserveEffects(
  cookie: string,
  ticket: MaskedTicket,
): Promise<ScratchObservations> {
  let current = ticket;
  let minScrapes = current.scrapesRemaining;
  let sawScrapesAdded = false;

  for (let step = 0; step < 16 && current.status === 'ACTIVE'; step++) {
    const target = current.cells.find((c) => !c.revealed);
    if (!target) break;
    const res = await scratch(cookie, current.id, target.index);
    expect(res.status).toBe(200);
    const body = (await res.json()) as ScratchBody;
    current = body.ticket;
    minScrapes = Math.min(minScrapes, current.scrapesRemaining);

    if (body.effects.includes('SCRAPES_ADDED')) sawScrapesAdded = true;
    if (body.effects.includes('ADJACENT_REVEALED')) {
      expect(body.revealed.length).toBeGreaterThan(1);
    }
    expectRenovationEffects(body);
  }

  return { ticket: current, minScrapes, sawScrapesAdded };
}

/** Invariants de masquage : une case révélée porte sa distance, une case cachée ne dit rien. */
function expectCellMasking(cells: MaskedCell[]): void {
  for (const cell of cells) {
    if (cell.revealed) {
      expect(cell.distance).not.toBeNull();
      if (cell.distance !== null) {
        expect(cell.distance).toBeGreaterThanOrEqual(0);
        expect(cell.distance).toBeLessThanOrEqual(6);
      }
    } else {
      expect(cell.distance).toBeNull();
      expect(cell.kind).toBeNull();
      expect(cell.card).toBeNull();
    }
  }
}

/**
 * Jeu de référence cohérent, préfixé, suffisant pour tous les chemins de tirage :
 * - 2 régions, 2 départements (avec population) ;
 * - 12 communes réparties sur les 2 départements, couvrant les 6 raretés (2 par rareté) ;
 * - 12 odonymes couvrant les 6 raretés ;
 * - liens commune_odonymes : chaque commune « pépite » (RARE+) est reliée à des odonymes
 *   jumelables (INHABITUELLE/RARE), et chaque odonyme « pépite » est relié à des communes
 *   jumelables, de sorte que les tirages de jumeaux réussissent quelle que soit la Pépite.
 */
async function seedReference(): Promise<void> {
  const region1 = `${prefix}-R1`;
  const region2 = `${prefix}-R2`;
  const dept1 = `${prefix}-D1`;
  const dept2 = `${prefix}-D2`;
  seeded.regionCodes = [region1, region2];
  seeded.deptCodes = [dept1, dept2];

  const blasonCommuneCode = `${prefix}-C-COMMUNE-0`;
  const contourCommuneCode = `${prefix}-C-INHABITUELLE-0`;
  seeded.blasonCommuneCode = blasonCommuneCode;
  seeded.contourCommuneCode = contourCommuneCode;

  await db
    .insertInto('ref_regions')
    .values([
      {
        code: region1,
        nom: `Région ${prefix} A`,
        blason_url: `/blasons/regions/${region1}.svg`,
        blason_credit: 'Licence Ouverte · Spec · Wikimedia Commons',
      },
      {
        code: region2,
        nom: `Région ${prefix} B`,
        blason_url: `/blasons/regions/${region2}.svg`,
        blason_credit: 'Licence Ouverte · Spec · Wikimedia Commons',
      },
    ])
    .execute();

  await db
    .insertInto('ref_departements')
    .values([
      {
        code: dept1,
        nom: `Département ${prefix} A`,
        code_region: region1,
        population: 1_000_000,
        blason_url: `/blasons/departements/${dept1}.svg`,
        blason_credit: 'Licence Ouverte · Spec · Wikimedia Commons',
      },
      {
        code: dept2,
        nom: `Département ${prefix} B`,
        code_region: region2,
        population: 500_000,
        blason_url: `/blasons/departements/${dept2}.svg`,
        blason_credit: 'Licence Ouverte · Spec · Wikimedia Commons',
      },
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
        // Buckets non nuls et distincts par ligne : le tirage par lot est couvert.
        draw_bucket: 1 + ri * 2 + d,
        // Les trois branches d'assets restent atteignables par le tirage :
        // blason + attribution, repli contour seul, aucune image.
        blason_url: codeInsee === blasonCommuneCode ? `/blasons/communes/${codeInsee}.svg` : null,
        contour_url:
          codeInsee === contourCommuneCode ? `/blasons/contours/communes/${codeInsee}.svg` : null,
        blason_credit:
          codeInsee === blasonCommuneCode ? 'Licence Ouverte · Spec · Wikimedia Commons' : null,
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

describe('Phase 5 — tickets, collection, référentiels', () => {
  it('Archi §4.2 — les routes protégées renvoient 401 sans cookie', async () => {
    const status = async (path: string, init: RequestInit = {}) =>
      (await authFetch(path, init)).status;

    expect(await status('/api/v1/tickets/current')).toBe(401);
    expect(await status('/api/v1/tickets', { method: 'POST' })).toBe(401);
    expect(
      await status(`/api/v1/tickets/${crypto.randomUUID()}/scratch`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cellIndex: 0 }),
      }),
    ).toBe(401);
    expect(await status('/api/v1/cards')).toBe(401);
    expect(await status('/api/v1/collection/stats')).toBe(401);
    expect(await status('/api/v1/ref/regions')).toBe(401);
  });

  it('A3 — le premier ticket d’un compte enregistré reste au régime normal : une case pré-révélée, sans kit', async () => {
    const { cookie, userId } = await signUp();
    const ticket = await createTicket(cookie);

    expect(ticket.cells.length).toBe(16);
    expect(ticket.scrapesRemaining).toBe(4);
    expect(ticket.status).toBe('ACTIVE');
    expect(ticket.treasureFound).toBe(false);

    const revealed = ticket.cells.filter((c) => c.revealed);
    expect(revealed.length).toBe(1);
    expect(revealed[0]?.kind).toBe('CARD');
    expect(revealed[0]?.card).not.toBeNull();
    expect(revealed[0]?.distance).not.toBeNull();
    expect(['COMMUNE', 'RUE']).toContain(revealed[0]?.card?.category ?? '');

    const owned = await db
      .selectFrom('user_cards')
      .select('category')
      .where('user_id', '=', userId)
      .execute();
    expect(owned).toHaveLength(1);
    expect(['COMMUNE', 'RUE']).toContain(owned[0]?.category ?? '');

    const row = await db
      .selectFrom('tickets')
      .select('grid')
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    const grid = parseGrid(row.grid);
    const cards = grid.flatMap((cell) =>
      cell.kind === 'CARD' && cell.card ? [cell.card.category] : [],
    );
    expect(cards).toHaveLength(10);
    expect(cards.every((category) => category === 'COMMUNE' || category === 'RUE')).toBe(true);
  });

  it('A3 — un compte disposant des quatre catégories peut composer et enregistrer un tableau', async () => {
    const { cookie, userId } = await signUp();
    const cards = [
      { category: 'REGION' as const, ref_code: seeded.regionCodes[0] ?? '' },
      { category: 'DEPARTEMENT' as const, ref_code: seeded.deptCodes[0] ?? '' },
      { category: 'COMMUNE' as const, ref_code: seeded.communeCodes[0] ?? '' },
      { category: 'RUE' as const, ref_code: seeded.odonymeIds[0] ?? '' },
    ];
    const byCategory = new Map<string, string>();
    for (const card of cards) {
      const id = await insertUserCard(db, userId, { ...card, rarity: 'COMMUNE' }, 100, 'BASE');
      byCategory.set(card.category, id);
    }
    const regionCardId = byCategory.get('REGION');
    const departementCardId = byCategory.get('DEPARTEMENT');
    const communeCardId = byCategory.get('COMMUNE');
    const rueCardId = byCategory.get('RUE');
    if (!regionCardId || !departementCardId || !communeCardId || !rueCardId) {
      throw new Error('les quatre catégories doivent être présentes');
    }

    const res = await authFetch(
      '/api/v1/tableaux',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Tableau des quatre catégories',
          regionCardId,
          departementCardId,
          communeCardId,
          rueCardId,
        }),
      },
      cookie,
    );
    expect(res.status).toBe(201);
  });

  it('A3 — le second ticket d’un compte enregistré reste normal avec un seul pré-grattage', async () => {
    const { cookie, userId } = await signUp();
    const first = await createTicket(cookie);
    await db
      .updateTable('tickets')
      .set({ status: 'EXHAUSTED', scrapes_remaining: 0 })
      .where('id', '=', first.id)
      .execute();

    const second = await createTicket(cookie);
    expect(second.id).not.toBe(first.id);
    const revealed = second.cells.filter((c) => c.revealed);
    expect(revealed.length).toBe(1);
    expect(revealed[0]?.kind).toBe('CARD');

    const cardCount = await db
      .selectFrom('user_cards')
      .select(db.fn.countAll().as('total'))
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
    expect(Number(cardCount.total)).toBe(2);
  });

  it('A3 — le premier grattage d’un ticket compte une seule fois pour SCRATCH_TICKETS', async () => {
    const { cookie, userId } = await signUp();
    const ticket = await createTicket(cookie);
    const revealed = ticket.cells.filter((c) => c.revealed);
    expect(revealed).toHaveLength(1);

    const firstHidden = ticket.cells.find((c) => !c.revealed);
    if (!firstHidden) throw new Error('case voilée attendue');
    const firstRes = await scratch(cookie, ticket.id, firstHidden.index);
    expect(firstRes.status).toBe(200);
    const firstBody = (await firstRes.json()) as ScratchBody;
    const progressAfterFirst = await db
      .selectFrom('user_daily_quests')
      .select(['quest_key', 'progress'])
      .where('user_id', '=', userId)
      .where('quest_key', '=', 'SCRATCH_TICKETS')
      .executeTakeFirst();
    expect(progressAfterFirst?.progress).toBe(1);

    if (firstBody.ticket.status === 'ACTIVE') {
      const secondHidden = firstBody.ticket.cells.find((cell) => !cell.revealed);
      if (secondHidden) {
        const secondRes = await scratch(cookie, ticket.id, secondHidden.index);
        expect(secondRes.status).toBe(200);
        const progressAfterSecond = await db
          .selectFrom('user_daily_quests')
          .select(['quest_key', 'progress'])
          .where('user_id', '=', userId)
          .where('quest_key', '=', 'SCRATCH_TICKETS')
          .executeTakeFirst();
        expect(progressAfterSecond?.progress).toBe(1);
      }
    }
  });

  it('GDD §2.6 — la réponse ne fuit jamais grid ni treasure_index', async () => {
    const { cookie } = await signUp();

    const created = await authFetch('/api/v1/tickets', { method: 'POST' }, cookie);
    expect(created.status).toBe(201);
    const rawCreated = await created.text();
    expect(rawCreated).not.toContain('treasure_index');
    expect(rawCreated).not.toContain('"grid"');
    expect(rawCreated).not.toContain('grid:');
    const createdBody = JSON.parse(rawCreated) as { ticket: MaskedTicket };
    expect(createdBody.ticket.treasureFound).toBe(false);

    const currentRes = await authFetch('/api/v1/tickets/current', {}, cookie);
    expect(currentRes.status).toBe(200);
    const rawCurrent = await currentRes.text();
    expect(rawCurrent).not.toContain('treasure_index');
    expect(rawCurrent).not.toContain('"grid"');
    expect(rawCurrent).not.toContain('grid:');
    const currentBody = JSON.parse(rawCurrent) as { ticket: MaskedTicket };

    let revealedCount = 0;
    for (const cell of currentBody.ticket.cells) {
      if (cell.revealed) {
        revealedCount += 1;
      } else {
        expect(cell.kind).toBeNull();
        expect(cell.card).toBeNull();
        expect(cell.nom).toBeNull();
        expect(cell.distance).toBeNull();
      }
    }
    expect(revealedCount).toBe(1);
  });

  it('GDD §2.6 — grid et treasure_index existent côté serveur (masquage, pas absence)', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);

    const row = await db
      .selectFrom('tickets')
      .select(['grid', 'treasure_index'])
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    expect(Array.isArray(row.grid)).toBe(true);
    if (Array.isArray(row.grid)) {
      expect(row.grid.length).toBe(16);
    }
    expect(row.treasure_index).toBeGreaterThanOrEqual(0);
    expect(row.treasure_index).toBeLessThanOrEqual(15);
  });

  it('Plan §5.5 — un second POST /api/v1/tickets renvoie 409 TICKET_ALREADY_ACTIVE', async () => {
    const { cookie } = await signUp();
    await createTicket(cookie);

    const res = await authFetch('/api/v1/tickets', { method: 'POST' }, cookie);
    expect(res.status).toBe(409);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe('TICKET_ALREADY_ACTIVE');
  });

  it('Plan §5.5 — gratter une case la révèle et décrémente scrapesRemaining', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);
    const before = ticket.scrapesRemaining;

    const target = ticket.cells.find((c) => !c.revealed);
    expect(target).toBeDefined();
    if (!target) throw new Error('aucune case non révélée');

    const res = await scratch(cookie, ticket.id, target.index);
    expect(res.status).toBe(200);
    // Anti-triche : la réponse brute du grattage ne doit jamais fuiter
    // `treasure_index` ni `grid` (comme sur POST /tickets et /current).
    const raw = await res.text();
    expect(raw).not.toContain('treasure_index');
    expect(raw).not.toContain('"grid"');
    expect(raw).not.toContain('grid:');
    const body = JSON.parse(raw) as ScratchBody;
    expect(body.revealed.length).toBeGreaterThanOrEqual(1);

    const updated = body.ticket.cells.find((c) => c.index === target.index);
    expect(updated?.revealed).toBe(true);

    // Un grattage coûte 1 ; chaque STATION révélée (y compris cascade belvédère) en rend 2.
    const stationCount = body.revealed.filter((c) => c.kind === 'STATION').length;
    expect(body.ticket.scrapesRemaining).toBe(before - 1 + stationCount * 2);

    const primary = body.revealed[0];
    if (primary === undefined) throw new Error('aucune case révélée');
    if (primary.kind === 'STATION') {
      expect(body.ticket.scrapesRemaining).toBe(before + 1);
    }
  });

  it('Archi §4.7 — la révélation porte le blason, l’attribution et le repli contour', async () => {
    const { cookie } = await signUp();
    const contourPath = `/blasons/contours/communes/${seeded.contourCommuneCode}.svg`;

    // La grille ne garantit aucune catégorie : on cherche une case dont la ligne
    // référentielle porte réellement un blason, borne à six tickets.
    const { ticket, target, contour } = await findBlasonTicket(cookie, await createTicket(cookie));

    if (target === null) {
      throw new Error(
        `aucune case REGION, DEPARTEMENT ou COMMUNE blasonnée dans 6 tickets (préfixe ${prefix})`,
      );
    }
    const targetIndex = target.index;
    const targetRefCode = target.refCode;

    const res = await scratch(cookie, ticket.id, targetIndex);
    expect(res.status).toBe(200);
    // Anti-triche : la révélation ne fuit jamais `treasure_index` ni `grid`.
    const raw = await res.text();
    expectNoGridLeak(raw);
    const body = JSON.parse(raw) as ScratchBody;

    const revealedCell = body.revealed.find((c) => c.index === targetIndex);
    if (revealedCell === undefined || revealedCell.card === null) {
      throw new Error('la case grattée ne figure pas dans la révélation');
    }
    const card = revealedCell.card;
    expect(card.refCode).toBe(targetRefCode);
    expect(card.blasonUrl).toMatch(/^\/blasons\//);
    expect(card.blasonCredit).toBeTypeOf('string');
    expect((card.blasonCredit ?? '').length).toBeGreaterThan(0);

    // Même contrat sur le chemin persistant : la relecture rend les mêmes trois valeurs.
    const currentRes = await authFetch('/api/v1/tickets/current', {}, cookie);
    expect(currentRes.status).toBe(200);
    const rawCurrent = await currentRes.text();
    expect(rawCurrent).not.toContain('treasure_index');
    expect(rawCurrent).not.toContain('"grid"');
    const currentBody = JSON.parse(rawCurrent) as { ticket: MaskedTicket };
    const persisted = currentBody.ticket.cells.find((c) => c.index === targetIndex);
    expect(persisted?.revealed).toBe(true);
    expect(persisted?.card?.refCode).toBe(card.refCode);
    expect(persisted?.card?.blasonUrl).toBe(card.blasonUrl);
    expect(persisted?.card?.blasonCredit).toBe(card.blasonCredit);

    // Repli contour : la commune semée sans blason mais avec un contour rend ce contour.
    // Le tirage ne la garantit pas, le cas l'observe dès qu'elle sort.
    if (contour !== null) await expectContourReveal(cookie, ticket.id, contour, contourPath);
  });

  it('GDD §2.6 — une case RENOVATION arme le palier suivant sans offrir de carte', async () => {
    const { cookie, userId } = await signUp();
    const ticket = await createTicket(cookie);

    const row = await db
      .selectFrom('tickets')
      .select('grid')
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    const grid = row.grid as Array<{ kind: string; card?: unknown }>;
    const renovationIndex = grid.findIndex((cell) => cell.kind === 'RENOVATION');
    expect(renovationIndex).toBeGreaterThanOrEqual(0);
    // La grille neuve ne tire plus de carte pour cette case.
    expect(grid[renovationIndex]?.card).toBeUndefined();

    const cardsBefore = await db
      .selectFrom('user_cards')
      .select(db.fn.countAll().as('total'))
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();

    const res = await scratch(cookie, ticket.id, renovationIndex);
    expect(res.status).toBe(200);
    const body = (await res.json()) as ScratchBody;

    expect(body.effects).toContain('RENOVATION_PENDING');
    expect(body.effects).not.toContain('CARD_ADDED');
    expect(body.ticket.renovationPending).toBe(true);
    const revealed = body.revealed.find((cell) => cell.index === renovationIndex);
    expect(revealed?.kind).toBe('RENOVATION');
    expect(revealed?.card).toBeNull();

    const cardsAfter = await db
      .selectFrom('user_cards')
      .select(db.fn.countAll().as('total'))
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
    expect(Number(cardsAfter.total)).toBe(Number(cardsBefore.total));

    const revealRow = await db
      .selectFrom('ticket_reveals')
      .select(['card_user_id', 'card_ref_code'])
      .where('ticket_id', '=', ticket.id)
      .where('cell_index', '=', renovationIndex)
      .executeTakeFirstOrThrow();
    expect(revealRow.card_user_id).toBeNull();
    expect(revealRow.card_ref_code).toBeNull();
  });

  it('GDD §2.6 — une case BELVEDERE ne porte aucune carte et ne crédite que le voisin révélé', async () => {
    const { cookie, userId } = await signUp();
    // Une case pré-révélée peut couvrir le seul voisin d'un Belvédère au coin :
    // on éprouve le cas sur un ticket ultérieur.
    const first = await createTicket(cookie);
    await db
      .updateTable('tickets')
      .set({ status: 'EXHAUSTED', scrapes_remaining: 0 })
      .where('id', '=', first.id)
      .execute();
    const ticket = await createTicket(cookie);

    const row = await db
      .selectFrom('tickets')
      .select('grid')
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    const grid = parseGrid(row.grid);
    const belvedereIndex = grid.findIndex((cell) => cell.kind === 'BELVEDERE');
    expect(belvedereIndex).toBeGreaterThanOrEqual(0);
    expect(grid[belvedereIndex]?.card).toBeUndefined();

    const cardsBefore = await db
      .selectFrom('user_cards')
      .select(db.fn.countAll().as('total'))
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();

    const res = await scratch(cookie, ticket.id, belvedereIndex);
    expect(res.status).toBe(200);
    const body = (await res.json()) as ScratchBody;

    const revealed = body.revealed.find((cell) => cell.index === belvedereIndex);
    expect(revealed?.kind).toBe('BELVEDERE');
    expect(revealed?.card).toBeNull();
    expect(body.effects).toContain('ADJACENT_REVEALED');
    expect(body.revealed.length).toBe(2);

    // Le panneau lui-même n'offre aucune carte : seule la case voisine en porte une.
    const expectedAdded = body.revealed.filter((cell) => cell.card !== null).length;
    const cardsAfter = await db
      .selectFrom('user_cards')
      .select(db.fn.countAll().as('total'))
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
    expect(Number(cardsAfter.total) - Number(cardsBefore.total)).toBe(expectedAdded);

    const revealRow = await db
      .selectFrom('ticket_reveals')
      .select(['card_user_id', 'card_ref_code'])
      .where('ticket_id', '=', ticket.id)
      .where('cell_index', '=', belvedereIndex)
      .executeTakeFirstOrThrow();
    expect(revealRow.card_user_id).toBeNull();
    expect(revealRow.card_ref_code).toBeNull();
  });

  it('Plan §5.6 — regratter la même case renvoie 409 CELL_ALREADY_REVEALED sans décrémenter', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);

    const target = ticket.cells.find((c) => !c.revealed);
    if (!target) throw new Error('aucune case non révélée');
    const first = await scratch(cookie, ticket.id, target.index);
    expect(first.status).toBe(200);

    const beforeRow = await db
      .selectFrom('tickets')
      .select(['scrapes_remaining'])
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();

    const second = await scratch(cookie, ticket.id, target.index);
    expect(second.status).toBe(409);
    const body = (await second.json()) as { code: string };
    expect(body.code).toBe('CELL_ALREADY_REVEALED');

    const afterRow = await db
      .selectFrom('tickets')
      .select(['scrapes_remaining'])
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    expect(afterRow.scrapes_remaining).toBe(beforeRow.scrapes_remaining);
  });

  it('Plan §5.5 — grattage borné : indices hors grille → 422, id inconnu ou étranger → 404', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);
    const other = await signUp();
    const otherTicket = await createTicket(other.cookie);

    for (const bad of [16, -1]) {
      const res = await scratch(cookie, ticket.id, bad);
      expect(res.status).toBe(422);
    }

    const unknown = await scratch(cookie, crypto.randomUUID(), 0);
    expect(unknown.status).toBe(404);
    const unknownBody = (await unknown.json()) as { code: string };
    expect(unknownBody.code).toBe('TICKET_NOT_FOUND');

    const foreign = await scratch(cookie, otherTicket.id, 0);
    expect(foreign.status).toBe(404);
    const foreignBody = (await foreign.json()) as { code: string };
    expect(foreignBody.code).toBe('TICKET_NOT_FOUND');
  });

  it('Plan §5.6 — deux grattages concurrents avec 1 coup restant : un seul réussit', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);

    await db
      .updateTable('tickets')
      .set({ scrapes_remaining: 1 })
      .where('id', '=', ticket.id)
      .execute();

    // Choisir deux cases sûres (ni STATION ni BELVEDERE) pour que le gagnant épuise le ticket.
    const row = await db
      .selectFrom('tickets')
      .select(['grid'])
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    const grid = parseGrid(row.grid);
    const alreadyRevealed = new Set(ticket.cells.filter((c) => c.revealed).map((c) => c.index));
    const safe = grid
      .map((cell, i) => ({ cell, i }))
      .filter(
        ({ cell, i }) =>
          !alreadyRevealed.has(i) && ['CARD', 'TWIN', 'TREASURE', 'RENOVATION'].includes(cell.kind),
      )
      .map(({ i }) => i);
    expect(safe.length).toBeGreaterThanOrEqual(2);
    const first = safe[0];
    const second = safe[1];
    if (first === undefined || second === undefined) throw new Error('pas assez de cases sûres');

    const revealsBefore = await countReveals(ticket.id);

    const [r1, r2] = await Promise.all([
      scratch(cookie, ticket.id, first),
      scratch(cookie, ticket.id, second),
    ]);
    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([200, 409]);

    const after = await db
      .selectFrom('tickets')
      .select(['status', 'scrapes_remaining'])
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    expect(after.status).toBe('EXHAUSTED');
    expect(after.scrapes_remaining).toBe(0);
    expect(await countReveals(ticket.id)).toBe(revealsBefore + 1);
  });

  it('Plan §5.5 — un ticket épuisé disparaît du current et un nouveau peut être créé', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);

    let current = ticket;
    for (let step = 0; step < 20 && current.status === 'ACTIVE'; step++) {
      const target = current.cells.find((c) => !c.revealed);
      if (!target) break;
      const res = await scratch(cookie, current.id, target.index);
      if (res.status !== 200) break;
      current = ((await res.json()) as ScratchBody).ticket;
    }
    expect(current.status).toBe('EXHAUSTED');

    const currentRes = await authFetch('/api/v1/tickets/current', {}, cookie);
    expect(currentRes.status).toBe(404);
    const currentBody = (await currentRes.json()) as { code: string };
    expect(currentBody.code).toBe('NO_ACTIVE_TICKET');

    const newTicket = await createTicket(cookie);
    expect(newTicket.status).toBe('ACTIVE');
    expect(newTicket.id).not.toBe(ticket.id);
  });

  it('A4 — la position de la Pépite n’est exposée qu’au bilan d’un ticket EXHAUSTED', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);
    expect(ticket.status).toBe('ACTIVE');
    expect(ticket.treasureIndex).toBeNull();

    const firstTarget = ticket.cells.find((c) => !c.revealed);
    if (!firstTarget) throw new Error('aucune case à gratter');
    const firstRes = await scratch(cookie, ticket.id, firstTarget.index);
    expect(firstRes.status).toBe(200);
    const rawFirst = await firstRes.text();
    expectNoGridLeak(rawFirst);
    const firstBody = JSON.parse(rawFirst) as ScratchBody;
    expect(firstBody.ticket.treasureIndex).toBeNull();

    const { current, rawExhausted } = await drainTicketRaw(cookie, firstBody.ticket);
    expect(current.status).toBe('EXHAUSTED');
    expect(rawExhausted).not.toBe('');

    const row = await db
      .selectFrom('tickets')
      .select(['treasure_index'])
      .where('id', '=', ticket.id)
      .executeTakeFirstOrThrow();
    expect(current.treasureIndex).toBe(row.treasure_index);
    expect(current.treasureIndex).toBeGreaterThanOrEqual(0);
    expect(current.treasureIndex).toBeLessThanOrEqual(15);
    if (current.treasureIndex === null) throw new Error('treasureIndex absent au bilan');
    const treasureCell = current.cells[current.treasureIndex];
    if (!treasureCell) throw new Error('case Pépite absente de la grille');
    expectExhaustedTreasureCell(current.treasureFound, treasureCell);
    expectNoGridLeak(rawExhausted);
    expectCellMasking(current.cells);
  });

  it('Archi §4.2 — GET /api/v1/cards liste les cartes et respecte les filtres', async () => {
    const { cookie } = await signUp();
    const ticket = await createTicket(cookie);

    let current = ticket;
    for (let step = 0; step < 3 && current.status === 'ACTIVE'; step++) {
      const target = current.cells.find((c) => !c.revealed);
      if (!target) break;
      const res = await scratch(cookie, current.id, target.index);
      if (res.status !== 200) break;
      current = ((await res.json()) as ScratchBody).ticket;
    }

    const res = await authFetch('/api/v1/cards', {}, cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: CardItem[]; total: number };
    expect(body.items.length).toBeGreaterThanOrEqual(1);
    expect(body.total).toBe(body.items.length);
    for (const item of body.items) {
      expect(item.id).toBeTypeOf('string');
      expect(item.category).toBeTypeOf('string');
      expect(item.refCode).toBeTypeOf('string');
      expect(item.nom).toBeTypeOf('string');
      expect(item.rarity).toBeTypeOf('string');
      expect(item.score).toBeTypeOf('number');
      expect(item.acquiredAt).toBeTypeOf('string');
      expect(item.source).toBeTypeOf('string');
      expect(item.locked).toBe(false);
    }

    const rareRes = await authFetch('/api/v1/cards?rarity=RARE', {}, cookie);
    const rare = (await rareRes.json()) as { items: CardItem[]; total: number };
    expect(rare.items.every((i) => i.rarity === 'RARE')).toBe(true);
    expect(rare.total).toBeLessThanOrEqual(body.total);

    const communeRes = await authFetch('/api/v1/cards?category=COMMUNE', {}, cookie);
    const commune = (await communeRes.json()) as { items: CardItem[]; total: number };
    expect(commune.items.every((i) => i.category === 'COMMUNE')).toBe(true);
    expect(commune.total).toBeLessThanOrEqual(body.total);
  });

  it('Archi §4.2 — GET /api/v1/cards accepte un limit supérieur à 5 000', async () => {
    const { cookie } = await signUp();
    await createTicket(cookie);

    const unlimited = await authFetch('/api/v1/cards?limit=100000', {}, cookie);
    expect(unlimited.status).toBe(200);
    const body = (await unlimited.json()) as { items: CardItem[]; total: number };
    expect(body.items.length).toBe(body.total);

    const overCap = await authFetch('/api/v1/cards?limit=5001', {}, cookie);
    expect(overCap.status).toBe(200);

    const invalid = await authFetch('/api/v1/cards?limit=0', {}, cookie);
    expect(invalid.status).toBe(422);
  });

  it('Archi §4.2 — GET /api/v1/cards pagine par offset dans un ordre stable à date égale', async () => {
    const { cookie, userId } = await signUp();
    const codes = seeded.communeCodes.slice(0, 5);
    expect(codes.length).toBe(5);
    const ids: string[] = [];
    for (const code of codes) {
      ids.push(
        await insertUserCard(
          db,
          userId,
          { category: 'COMMUNE', ref_code: code, rarity: 'COMMUNE' },
          100,
          'BASE',
          { skipRewards: true },
        ),
      );
    }
    // Même instant d'acquisition pour les cinq cartes : le départage par `id`
    // est seul responsable de la stabilité des pages.
    await db
      .updateTable('user_cards')
      .set({ acquired_at: new Date('2025-01-01T00:00:00.000Z') })
      .where('user_id', '=', userId)
      .execute();

    const seen: string[] = [];
    for (const offset of [0, 2, 4]) {
      const res = await authFetch(`/api/v1/cards?limit=2&offset=${offset}`, {}, cookie);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { items: CardItem[]; total: number };
      expect(body.total).toBe(5);
      expect(body.items.length).toBe(offset === 4 ? 1 : 2);
      seen.push(...body.items.map((item) => item.id));
    }
    expect(new Set(seen).size).toBe(5);
    expect([...seen].sort()).toEqual([...ids].sort());

    const page = async () => {
      const res = await authFetch('/api/v1/cards?limit=2&offset=2', {}, cookie);
      expect(res.status).toBe(200);
      return ((await res.json()) as { items: CardItem[] }).items.map((item) => item.id);
    };
    expect(await page()).toEqual(await page());

    const allRes = await authFetch('/api/v1/cards?limit=10', {}, cookie);
    const all = (await allRes.json()) as { items: CardItem[] };
    expect(all.items.map((item) => item.id)).toEqual([...ids].sort().reverse());
  });

  it('Archi §4.2 — GET /api/v1/collection/stats renvoie des totaux cohérents', async () => {
    const { cookie } = await signUp();
    await createTicket(cookie);

    const cardsRes = await authFetch('/api/v1/cards', {}, cookie);
    const cards = (await cardsRes.json()) as { items: CardItem[]; total: number };

    const res = await authFetch('/api/v1/collection/stats', {}, cookie);
    expect(res.status).toBe(200);
    const stats = (await res.json()) as StatsBody;

    expect(stats.total).toBe(cards.total);
    expect(stats.byRarity.map((r) => r.rarity)).toEqual([...RARITY]);
    expect(stats.byRarity.reduce((sum, r) => sum + r.count, 0)).toBe(stats.total);
    expect(stats.byCategory.map((c) => c.category)).toEqual([...CATEGORY]);
    expect(stats.byCategory.reduce((sum, c) => sum + c.count, 0)).toBe(stats.total);
  });

  it('Archi §4.2 — les référentiels sont servis avec limite et filtrage', async () => {
    const { cookie } = await signUp();

    const regionsRes = await authFetch('/api/v1/ref/regions', {}, cookie);
    expect(regionsRes.status).toBe(200);
    const regions = (await regionsRes.json()) as { items: { code: string; nom: string }[] };
    for (const code of seeded.regionCodes) {
      expect(regions.items.some((r) => r.code === code)).toBe(true);
    }

    const limit = 3;
    const communesRes = await authFetch(
      `/api/v1/ref/communes?q=${prefix}&limit=${limit}`,
      {},
      cookie,
    );
    expect(communesRes.status).toBe(200);
    const communes = (await communesRes.json()) as { items: { codeInsee: string }[] };
    expect(communes.items.length).toBeGreaterThanOrEqual(1);
    expect(communes.items.length).toBeLessThanOrEqual(limit);

    const odonymesRes = await authFetch(
      `/api/v1/ref/odonymes?q=${prefix}&limit=${limit}`,
      {},
      cookie,
    );
    expect(odonymesRes.status).toBe(200);
    const odonymes = (await odonymesRes.json()) as { items: { id: string }[] };
    expect(odonymes.items.length).toBeGreaterThanOrEqual(1);
    expect(odonymes.items.length).toBeLessThanOrEqual(limit);

    const overCommune = await authFetch('/api/v1/ref/communes?limit=500', {}, cookie);
    expect(overCommune.status).toBe(422);
    const overOdonyme = await authFetch('/api/v1/ref/odonymes?limit=500', {}, cookie);
    expect(overOdonyme.status).toBe(422);
  });

  it('Plan §5.6 — effets de grattage : invariants et effets conditionnels', async () => {
    const { cookie } = await signUp();
    const observed = await scratchAndObserveEffects(cookie, await createTicket(cookie));

    // Invariants : jamais négatif, distances bornées, masquage des cases non révélées.
    expect(observed.minScrapes).toBeGreaterThanOrEqual(0);
    expectCellMasking(observed.ticket.cells);

    // treasureFound vrai ssi une case TREASURE a été révélée.
    const sawTreasure = observed.ticket.cells.some((c) => c.revealed && c.kind === 'TREASURE');
    expect(observed.ticket.treasureFound).toBe(sawTreasure);

    // Si une STATION a été révélée, l'effet SCRAPES_ADDED a forcément été émis.
    const sawStation = observed.ticket.cells.some((c) => c.revealed && c.kind === 'STATION');
    if (sawStation) {
      expect(observed.sawScrapesAdded).toBe(true);
    }
  });
});

describe('Plan §5.6 — robustesse du tirage', () => {
  const rng = () => 0.5;

  interface GridCard {
    category: string;
    ref_code: string;
    rarity: string;
  }

  interface GridCell {
    kind: string;
    card?: GridCard;
  }

  function parseFullGrid(value: unknown): GridCell[] {
    if (!Array.isArray(value)) return [];
    return value as GridCell[];
  }

  it("dessine une carte d'un palier voisin quand le palier demandé est vide", async () => {
    const results: DrawnCard[] = [];
    try {
      await db.transaction().execute(async (trx) => {
        const mythCodes = (
          await trx
            .selectFrom('ref_communes')
            .select('code_insee')
            .where('rarete', '=', 'MYTHIQUE')
            .execute()
        ).map((c) => c.code_insee);
        await trx.deleteFrom('commune_odonymes').where('code_insee', 'in', mythCodes).execute();
        await trx.deleteFrom('ref_communes').where('rarete', '=', 'MYTHIQUE').execute();

        const communeOdoIds = (
          await trx
            .selectFrom('ref_odonymes')
            .select('id')
            .where('rarete', '=', 'COMMUNE')
            .execute()
        ).map((o) => o.id);
        await trx.deleteFrom('commune_odonymes').where('odonyme_id', 'in', communeOdoIds).execute();
        await trx.deleteFrom('ref_odonymes').where('rarete', '=', 'COMMUNE').execute();

        results.push(await drawCard(trx, 'COMMUNE', 'MYTHIQUE', rng));
        results.push(await drawCard(trx, 'RUE', 'COMMUNE', rng));
        throw new Error('__rollback__');
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
    }

    const commune = results[0];
    const rue = results[1];
    expect(commune).toBeDefined();
    expect(rue).toBeDefined();
    if (!commune || !rue) throw new Error('tirage non défini');

    expect(commune.card.rarity).not.toBe('MYTHIQUE');
    expect(rue.card.rarity).not.toBe('COMMUNE');

    const communeRow = await db
      .selectFrom('ref_communes')
      .select('rarete')
      .where('code_insee', '=', commune.card.ref_code)
      .executeTakeFirstOrThrow();
    expect(commune.card.rarity).toBe(communeRow.rarete);

    const rueRow = await db
      .selectFrom('ref_odonymes')
      .select('rarete')
      .where('id', '=', rue.card.ref_code)
      .executeTakeFirstOrThrow();
    expect(rue.card.rarity).toBe(rueRow.rarete);
  });

  it('une rue unique (N = 1) produit quand même deux jumelés', async () => {
    const { userId } = await signUp();
    const grids: unknown[] = [];
    try {
      await db.transaction().execute(async (trx) => {
        const { ticketId } = await generateTicket(trx, userId, { rng: () => 0.999999 });
        const row = await trx
          .selectFrom('tickets')
          .select('grid')
          .where('id', '=', ticketId)
          .executeTakeFirstOrThrow();
        grids.push(row.grid);
        throw new Error('__rollback__');
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
    }

    const grid = parseFullGrid(grids[0]);
    expect(grid.length).toBe(16);

    const kinds = grid.map((c) => c.kind);
    expect(kinds.filter((k) => k === 'TREASURE').length).toBe(1);
    expect(kinds.filter((k) => k === 'TWIN').length).toBe(2);
    expect(kinds.filter((k) => k === 'STATION').length).toBe(1);
    expect(kinds.filter((k) => k === 'BELVEDERE').length).toBe(1);
    expect(kinds.filter((k) => k === 'RENOVATION').length).toBe(1);
    expect(kinds.filter((k) => k === 'CARD').length).toBe(10);

    const twinRefs = grid
      .filter((c) => c.kind === 'TWIN')
      .map((c) => `${c.card?.category}:${c.card?.ref_code}`);
    expect(new Set(twinRefs).size).toBe(2);
  });

  it('Archi §2.6 — un jumelé ne dépasse jamais la rareté RARE, même quand la Pépite est une rue', async () => {
    const { userId } = await signUp();
    const grids: unknown[] = [];
    try {
      await db.transaction().execute(async (trx) => {
        // Référentiel réduit à une seule rue : la Pépite est donc cette rue.
        await sql`truncate table commune_odonymes, ref_odonymes`.execute(trx);

        const region = `${prefix}-T-R`;
        const departement = `${prefix}-T-D`;
        const commune = `${prefix}-T-C`;
        await trx
          .insertInto('ref_regions')
          .values({ code: region, nom: `Région ${prefix} jumelés` })
          .execute();
        await trx
          .insertInto('ref_departements')
          .values({
            code: departement,
            nom: `Département ${prefix} jumelés`,
            code_region: region,
            population: 1_000,
          })
          .execute();
        // Commune hors du vivier jumelable (MYTHIQUE) reliée à la rue : c'est
        // exactement le chemin qui laissait fuir une rareté supérieure.
        await trx
          .insertInto('ref_communes')
          .values({
            code_insee: commune,
            nom: `Commune ${prefix} jumelés`,
            code_departement: departement,
            code_region: region,
            population: 250_000,
            rarete: 'MYTHIQUE',
            score_base: 3_500,
          })
          .execute();
        const rue = await trx
          .insertInto('ref_odonymes')
          .values({
            nom_normalise: `${prefix}-rue-jumeles`,
            nom_affichage: `${prefix} Rue jumelés`,
            nb_communes: 1,
            rarete: 'MYTHIQUE',
            score_base: 3_000,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        await trx
          .insertInto('commune_odonymes')
          .values({ code_insee: commune, odonyme_id: rue.id })
          .execute();

        const { ticketId } = await generateTicket(trx, userId, { rng: () => 0.999999 });
        const row = await trx
          .selectFrom('tickets')
          .select('grid')
          .where('id', '=', ticketId)
          .executeTakeFirstOrThrow();
        grids.push(row.grid);
        throw new Error('__rollback__');
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
    }

    const grid = parseFullGrid(grids[0]);
    expect(grid.length).toBe(16);

    const treasure = grid.find((cell) => cell.kind === 'TREASURE');
    expect(treasure?.card?.category).toBe('RUE');

    const twins = grid.filter((cell) => cell.kind === 'TWIN');
    expect(twins.length).toBe(2);
    for (const twin of twins) {
      if (!twin.card) throw new Error('un jumelé doit porter une carte');
      expect(['INHABITUELLE', 'RARE']).toContain(twin.card.rarity);
    }
    expect(grid.filter((cell) => cell.kind === 'CARD').length).toBe(10);
  });

  it('un référentiel totalement vide reste une erreur explicite', async () => {
    const errors: { code: string }[] = [];
    try {
      await db.transaction().execute(async (trx) => {
        // TRUNCATE plutôt qu'un DELETE ligne à ligne : sur un référentiel importé
        // (≈1 M odonymes, ≈2,2 M liens) le DELETE dépasse le délai de 5 s de bun:test.
        // TRUNCATE est transactionnel et indépendant du volume. Aucun autre tableau ne
        // référence ces deux tables, donc pas de CASCADE.
        await sql`truncate table commune_odonymes, ref_odonymes`.execute(trx);
        try {
          await drawCard(trx, 'RUE', 'RARE', rng);
        } catch (e) {
          errors.push({ code: (e as { code?: string }).code ?? '' });
        }
        throw new Error('__rollback__');
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
    }
    expect(errors).toHaveLength(1);
    expect(errors[0]?.code).toBe('REFERENCE_DATA_MISSING');
  });

  it("Archi §2.1 — une région et un département portent le palier tiré et le score de l'édition", async () => {
    // Une région et un département n'ont aucune rareté intrinsèque : le serveur
    // tire le palier, l'écrit sur la carte et en dérive le score. Les six paliers
    // sont éprouvés, sans quoi la règle ne serait tenue que pour un seul.
    for (const rarity of RARITY) {
      const region = await drawCard(db, 'REGION', rarity, rng);
      expect(region.card.category).toBe('REGION');
      expect(region.card.rarity).toBe(rarity);
      expect(region.score).toBe(EDITION_SCORE[rarity]);
      expect(region.editionBonus).toBe(0);

      const departement = await drawCard(db, 'DEPARTEMENT', rarity, rng);
      expect(departement.card.category).toBe('DEPARTEMENT');
      expect(departement.card.rarity).toBe(rarity);

      const row = await db
        .selectFrom('ref_departements')
        .select('population')
        .where('code', '=', departement.card.ref_code)
        .executeTakeFirstOrThrow();
      const bonus = departementPopulationBonus(row.population);
      expect(departement.editionBonus).toBe(bonus);
      expect(departement.score).toBe(EDITION_SCORE[rarity] + bonus);
    }
  });
});

describe('Belvédère — RNG injecté', () => {
  function makeRun(): Parameters<typeof revealAdjacentBelvedere>[0] {
    const grid = Array.from({ length: 16 }, (): TicketCell => ({ kind: 'STATION' }));
    const fakeTrx = {
      insertInto: () => ({
        values: () => ({
          execute: async () => {},
        }),
      }),
    };
    return {
      trx: fakeTrx as unknown as Parameters<typeof revealAdjacentBelvedere>[0]['trx'],
      userId: 'user-test',
      ticketId: 'ticket-test',
      grid,
      treasureIndex: 15,
      revealedSet: new Set<number>(),
      revealed: [],
      effects: [],
      scrapesRemaining: 4,
      renovationPending: false,
      isGuest: true,
    };
  }

  it('choisit le voisin attendu selon le rng injecté et émet ADJACENT_REVEALED', async () => {
    const cases = [
      { value: 0, expected: 1 },
      { value: 0.999999, expected: 6 },
      { value: 0.26, expected: 9 },
    ];
    for (const { value, expected } of cases) {
      const run = makeRun();
      await revealAdjacentBelvedere(run, 5, () => value);
      expect(run.revealedSet.has(expected)).toBe(true);
      expect(run.revealed.map((cell) => cell.index)).toEqual([expected]);
      expect(run.effects).toContain('ADJACENT_REVEALED');
    }
  });
});

describe('B20 — seed CSPRNG persistée sans fuite', () => {
  it('persiste seed et rng_version à la création et ne les expose jamais', async () => {
    const { cookie } = await signUp();
    const res = await authFetch('/api/v1/tickets', { method: 'POST' }, cookie);
    expect(res.status).toBe(201);
    const raw = await res.text();
    expect(raw).not.toContain('"seed"');
    expect(raw).not.toContain('rng_version');
    expect(raw).not.toContain('rngVersion');
    const body = JSON.parse(raw) as { ticket: MaskedTicket };

    const row = await db
      .selectFrom('tickets')
      .select(['seed', 'rng_version'])
      .where('id', '=', body.ticket.id)
      .executeTakeFirstOrThrow();
    expect(row.seed).toMatch(/^[0-9a-f]{32}$/);
    expect(row.rng_version).toBe(RNG_VERSION);

    const currentRes = await authFetch('/api/v1/tickets/current', {}, cookie);
    expect(currentRes.status).toBe(200);
    const rawCurrent = await currentRes.text();
    expect(rawCurrent).not.toContain('"seed"');
    expect(rawCurrent).not.toContain('rng_version');
    expect(rawCurrent).not.toContain('rngVersion');
  });

  it('un même RNG injecté produit la même grille de ticket', async () => {
    const { userId } = await signUp();
    const gridFor = async (): Promise<string> => {
      let grid = '';
      try {
        await db.transaction().execute(async (trx) => {
          const { ticketId } = await generateTicket(trx, userId, { rng: createRng(4242) });
          const row = await trx
            .selectFrom('tickets')
            .select('grid')
            .where('id', '=', ticketId)
            .executeTakeFirstOrThrow();
          grid = JSON.stringify(row.grid);
          throw new Error('__rollback__');
        });
      } catch (e) {
        if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
      }
      return grid;
    };

    const first = await gridFor();
    const second = await gridFor();
    expect(first).not.toBe('');
    expect(first).toBe(second);
  });

  it('la grille se rejoue à l’identique depuis la seed persistée et rng_version', async () => {
    const { userId } = await signUp();
    const generateAndRollback = async (options?: {
      seed?: string;
    }): Promise<{ grid: string; seed: string | null; rngVersion: string | null } | null> => {
      let result: { grid: string; seed: string | null; rngVersion: string | null } | null = null;
      try {
        await db.transaction().execute(async (trx) => {
          const { ticketId } = await generateTicket(trx, userId, options);
          const row = await trx
            .selectFrom('tickets')
            .select(['grid', 'seed', 'rng_version'])
            .where('id', '=', ticketId)
            .executeTakeFirstOrThrow();
          result = {
            grid: JSON.stringify(row.grid),
            seed: row.seed,
            rngVersion: row.rng_version,
          };
          throw new Error('__rollback__');
        });
      } catch (e) {
        if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
      }
      return result;
    };

    const first = await generateAndRollback();
    if (!first?.seed) throw new Error('seed persistée absente');
    expect(first.seed).toMatch(/^[0-9a-f]{32}$/);
    expect(first.rngVersion).toBe(RNG_VERSION);

    const replayed = await generateAndRollback({ seed: first.seed });
    if (!replayed) throw new Error('rejeu impossible');
    expect(replayed.seed).toBe(first.seed);
    expect(replayed.rngVersion).toBe(RNG_VERSION);
    expect(replayed.grid).toBe(first.grid);
  });
});

describe('C33 — tirage par lots et concurrence', () => {
  interface C33Card {
    category: string;
    ref_code: string;
    rarity: string;
  }

  interface C33Cell {
    kind: string;
    card?: C33Card;
  }

  function parseC33Grid(value: unknown): C33Cell[] {
    if (!Array.isArray(value)) return [];
    return value as C33Cell[];
  }

  async function deleteCommuneTier(trx: Executor): Promise<void> {
    const communeCodes = (
      await trx
        .selectFrom('ref_communes')
        .select('code_insee')
        .where('rarete', '=', 'COMMUNE')
        .execute()
    ).map((c) => c.code_insee);
    const odonymeIds = (
      await trx.selectFrom('ref_odonymes').select('id').where('rarete', '=', 'COMMUNE').execute()
    ).map((o) => o.id);
    if (communeCodes.length > 0) {
      await trx.deleteFrom('commune_odonymes').where('code_insee', 'in', communeCodes).execute();
    }
    if (odonymeIds.length > 0) {
      await trx.deleteFrom('commune_odonymes').where('odonyme_id', 'in', odonymeIds).execute();
    }
    await trx.deleteFrom('ref_communes').where('rarete', '=', 'COMMUNE').execute();
    await trx.deleteFrom('ref_odonymes').where('rarete', '=', 'COMMUNE').execute();
  }

  async function expectCardExistsInReference(card: C33Card): Promise<void> {
    const { category, ref_code, rarity } = card;
    if (category === 'REGION') {
      const row = await db
        .selectFrom('ref_regions')
        .select('code')
        .where('code', '=', ref_code)
        .executeTakeFirst();
      expect(row).toBeDefined();
      return;
    }
    if (category === 'DEPARTEMENT') {
      const row = await db
        .selectFrom('ref_departements')
        .select('code')
        .where('code', '=', ref_code)
        .executeTakeFirst();
      expect(row).toBeDefined();
      return;
    }
    if (category === 'COMMUNE') {
      const row = await db
        .selectFrom('ref_communes')
        .select('rarete')
        .where('code_insee', '=', ref_code)
        .executeTakeFirst();
      expect(row).toBeDefined();
      if (row) expect(rarity).toBe(row.rarete);
      expect(rarity).not.toBe('COMMUNE');
      return;
    }
    if (category === 'RUE') {
      const row = await db
        .selectFrom('ref_odonymes')
        .select('rarete')
        .where('id', '=', ref_code)
        .executeTakeFirst();
      expect(row).toBeDefined();
      if (row) expect(rarity).toBe(row.rarete);
      expect(rarity).not.toBe('COMMUNE');
    }
  }

  it('locateBucketOffset est une bijection offset global → bucket + offset local', () => {
    const buckets = [
      { bucket: 5, count: 3 },
      { bucket: 2, count: 0 },
      { bucket: 1, count: 2 },
      { bucket: 9, count: 1 },
    ];
    const total = 6;
    const seen = new Set<string>();
    for (let offset = 0; offset < total; offset++) {
      const located = locateBucketOffset(buckets, offset);
      const key = `${located.bucket}:${located.offset}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      const source = buckets.find((b) => b.bucket === located.bucket);
      expect(source).toBeDefined();
      expect(located.offset).toBeGreaterThanOrEqual(0);
      if (source) expect(located.offset).toBeLessThan(source.count);
    }
    expect(seen.size).toBe(total);
    expect(locateBucketOffset(buckets, 0)).toEqual({ bucket: 1, offset: 0 });
    expect(locateBucketOffset(buckets, 2)).toEqual({ bucket: 5, offset: 0 });
    expect(locateBucketOffset(buckets, 5)).toEqual({ bucket: 9, offset: 0 });
    expect(() => locateBucketOffset(buckets, -1)).toThrow();
    expect(() => locateBucketOffset(buckets, total)).toThrow();
    expect(() => locateBucketOffset(buckets, 1.5)).toThrow();
    expect(() => locateBucketOffset([], 0)).toThrow();
    expect(() => locateBucketOffset([{ bucket: 0, count: 0 }], 0)).toThrow();
  });

  it('une seed hmac-sha256-drbg-v1 reste identique à l’ancien ordre global code_insee|id', async () => {
    const communeCodes = ['A', 'B', 'C'].map((suffix) => `${prefix}-RARE-${suffix}`);
    const odonymeIds: string[] = [];
    // Seeds v1 dont la première valeur DRBG cible exactement l’offset 0, 1 puis 2
    // dans un palier de 3 lignes.
    const seedForOffset = (offset: number): string => {
      for (let i = 0; i < 10_000; i++) {
        const candidate = `c0de${i.toString(16).padStart(28, '0')}`;
        if (Math.floor(createRng(candidate)() * 3) === offset) {
          return candidate;
        }
      }
      throw new Error(`aucune seed pour l’offset ${offset}`);
    };
    const seeds = [0, 1, 2].map(seedForOffset);

    try {
      await db.transaction().execute(async (trx) => {
        // Isole le palier RARE avec des buckets strictement inverses de l’ordre
        // global : un parcours bucket-major choisirait C, B, A au lieu de A, B, C
        // (et les rues dans l’ordre inverse des ids).
        await trx.deleteFrom('ref_communes').where('rarete', '=', 'RARE').execute();
        await trx.deleteFrom('ref_odonymes').where('rarete', '=', 'RARE').execute();
        await trx
          .insertInto('ref_communes')
          .values(
            communeCodes.map((codeInsee, index) => ({
              code_insee: codeInsee,
              nom: `${prefix} Commune RARE ${index}`,
              code_departement: `${prefix}-D1`,
              code_region: `${prefix}-R1`,
              population: 100,
              rarete: 'RARE' as const,
              score_base: 100,
              draw_bucket: 30 - index * 10,
            })),
          )
          .execute();
        const insertedOdonymes = await trx
          .insertInto('ref_odonymes')
          .values(
            [0, 1, 2].map((index) => ({
              nom_normalise: `${prefix}-rue-rue-extra-${index}`,
              nom_affichage: `${prefix} Rue extra ${index}`,
              nb_communes: 1,
              rarete: 'RARE' as const,
              score_base: 100,
              draw_bucket: 900 - index * 400,
            })),
          )
          .returning('id')
          .execute();
        odonymeIds.push(...insertedOdonymes.map((row) => row.id));

        for (const [index, seed] of seeds.entries()) {
          const expectedCommune = communeCodes[index];
          const expectedOdonyme = odonymeIds[index];
          if (!expectedCommune || !expectedOdonyme) throw new Error('fixture RARE incomplète');

          // COMMUNE : l’ancien tirage parcourt code_insee croissant (A, B, C).
          const legacyCommune = await drawCard(trx, 'COMMUNE', 'RARE', createRng(seed));
          const communeBatch = new TicketDrawBatch(trx);
          const communeReservation = await communeBatch.reserve('COMMUNE', 'RARE', createRng(seed));
          const communeDrawn = await communeBatch.resolve(communeReservation);
          expect(communeDrawn.card).toEqual(legacyCommune.card);
          expect(communeDrawn.card.ref_code).toBe(expectedCommune);

          // RUE : l’ancien tirage parcourt id croissant (ordre d’insertion).
          const legacyRue = await drawCard(trx, 'RUE', 'RARE', createRng(seed));
          const rueBatch = new TicketDrawBatch(trx);
          const rueReservation = await rueBatch.reserve('RUE', 'RARE', createRng(seed));
          const rueDrawn = await rueBatch.resolve(rueReservation);
          expect(rueDrawn.card).toEqual(legacyRue.card);
          expect(rueDrawn.card.ref_code).toBe(expectedOdonyme);
        }
        throw new Error('__rollback__');
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
    }
  });

  it('le chemin par lots se replie sur un palier voisin sans carte orpheline', async () => {
    const { userId } = await signUp();
    const grids: C33Cell[][] = [];
    try {
      await db.transaction().execute(async (trx) => {
        await deleteCommuneTier(trx);
        const { ticketId } = await generateTicket(trx, userId, {
          seed: 'c3300000000000000000000000000001',
        });
        const row = await trx
          .selectFrom('tickets')
          .select('grid')
          .where('id', '=', ticketId)
          .executeTakeFirstOrThrow();
        grids.push(parseC33Grid(row.grid));
        throw new Error('__rollback__');
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
    }

    const grid = grids[0];
    expect(grid).toBeDefined();
    if (!grid) throw new Error('grille absente');
    expect(grid.length).toBe(16);

    const cards = grid.filter(
      (cell): cell is C33Cell & { card: C33Card } => cell.card !== undefined,
    );
    expect(cards.length).toBeGreaterThan(0);
    for (const cell of cards) {
      await expectCardExistsInReference(cell.card);
    }
  });

  it('deux POST /api/v1/tickets concurrents : un 201, un 409, une seule charge consommée', async () => {
    const { cookie, userId } = await signUp();
    await db
      .insertInto('user_scratch_charges')
      .values({ user_id: userId, charges: 3, bonus_charges: 0, last_regen_at: new Date() })
      .onConflict((oc) =>
        oc.column('user_id').doUpdateSet({
          charges: 3,
          bonus_charges: 0,
          last_regen_at: new Date(),
        }),
      )
      .execute();

    const [r1, r2] = await Promise.all([
      authFetch('/api/v1/tickets', { method: 'POST' }, cookie),
      authFetch('/api/v1/tickets', { method: 'POST' }, cookie),
    ]);
    const [raw1, raw2] = await Promise.all([r1.text(), r2.text()]);
    expectNoGridLeak(raw1);
    expectNoGridLeak(raw2);
    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 409]);

    const conflictRaw = r1.status === 409 ? raw1 : raw2;
    const conflict = JSON.parse(conflictRaw) as { code: string };
    expect(conflict.code).toBe('TICKET_ALREADY_ACTIVE');

    const tickets = await db
      .selectFrom('tickets')
      .select(['id', 'status'])
      .where('user_id', '=', userId)
      .execute();
    expect(tickets).toHaveLength(1);
    expect(tickets[0]?.status).toBe('ACTIVE');

    const ledger = await db
      .selectFrom('user_scratch_charges')
      .select(['charges', 'bonus_charges'])
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
    expect(ledger.charges).toBe(2);
    expect(ledger.bonus_charges).toBe(0);
  });

  /*
   * Mesure avant/après de référence (2026-12-19, branche feat/vague-c-orchestration).
   *
   * Méthode reproductible :
   * - base dédiée `hexamap_test_c33` ;
   * - fixture : 2 régions / 2 départements / 12 communes / 12 odonymes avec `draw_bucket` variés ;
   * - nombre de requêtes SQL : journal Kysely `log({ level: 'query' })`, 20 seeds fixes ;
   * - latence HTTP : 20 échantillons `POST /api/v1/tickets` via `app.handle`.
   *
   * Nombre de requêtes SQL (mesure déterministe) :
   * - premier ticket : 69 avant -> 48 après ;
   * - ticket normal (min / médiane / p95 / max) : 50 / 51 / 53 / 54 avant
   *   -> 30 / 31 / 33 / 34 après ;
   * - parcours `consumeCharge + generateTicket` compté dans ce spec : ~51-54 -> 24 requêtes.
   *
   * Latence POST (indicative, variable selon la machine) :
   * - p50 : 30,5 ms avant -> 31,45 ms après ;
   * - p95 : 48,5 ms avant -> 42,27 ms après.
   *
   * Seul le nombre de requêtes SQL est déterministe et mérite d'être borné en assertion ;
   * la latence n'est documentée qu'à titre d'ordre de grandeur et n'a pas d'assertion de temps.
   */
  it('le tirage par lots borne le nombre de requêtes SQL de generateTicket', async () => {
    const statements: string[] = [];
    const counted = createDb(databaseUrl, {
      log: (event) => {
        if (event.level === 'query') statements.push(event.query.sql);
      },
    });
    const seed = 'c3300000000000000000000000000002';

    const countGenerate = async (userId: string): Promise<number> => {
      statements.length = 0;
      try {
        await counted.transaction().execute(async (trx) => {
          await generateTicket(trx, userId, { seed });
          throw new Error('__rollback__');
        });
      } catch (e) {
        if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
      }
      return statements.length;
    };

    try {
      const firstUser = await signUp();
      const firstCount = await countGenerate(firstUser.userId);

      const normalUser = await signUp();
      await db
        .insertInto('tickets')
        .values({
          id: crypto.randomUUID(),
          user_id: normalUser.userId,
          status: 'EXPIRED',
          grid: [],
          treasure_index: 0,
          scrapes_remaining: 4,
          renovation_pending: false,
        })
        .execute();
      const normalCount = await countGenerate(normalUser.userId);

      await db
        .insertInto('user_scratch_charges')
        .values({
          user_id: normalUser.userId,
          charges: 6,
          bonus_charges: 0,
          last_regen_at: new Date(),
        })
        .onConflict((oc) =>
          oc.column('user_id').doUpdateSet({
            charges: 6,
            bonus_charges: 0,
            last_regen_at: new Date(),
          }),
        )
        .execute();
      statements.length = 0;
      try {
        await counted.transaction().execute(async (trx) => {
          await consumeCharge(trx, normalUser.userId);
          await generateTicket(trx, normalUser.userId, { seed });
          throw new Error('__rollback__');
        });
      } catch (e) {
        if (!(e instanceof Error) || e.message !== '__rollback__') throw e;
      }
      const flowCount = statements.length;

      // Mesuré sur la fixture 2/2/12/12 : 31 (premier), 20 (normal), 24 (charge +
      // tirage), contre 69 / ~51–54 avant le tirage par lots. Marge conservée.
      expect(firstCount).toBeGreaterThan(0);
      expect(normalCount).toBeGreaterThan(0);
      expect(firstCount).toBeLessThanOrEqual(40);
      expect(normalCount).toBeLessThanOrEqual(28);
      expect(flowCount).toBeLessThanOrEqual(32);
    } finally {
      await counted.destroy();
    }
  });
});
