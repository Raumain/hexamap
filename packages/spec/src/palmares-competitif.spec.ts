import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { loadPalmaresDay } from '@hexamap/api/services/palmares';
import {
  PALMARES_SWEEP_LOCK_KEY,
  runPalmaresSweep,
} from '@hexamap/api/services/palmares-scheduler';
import {
  pruneColdCompositions,
  settleDay,
  settleWeek,
} from '@hexamap/api/services/palmares-settlement';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  addWeeks,
  type Category,
  currentWeekLabel,
  DAY_MS,
  isoWeekRange,
  tableauSignature,
} from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);

const seeded = {
  regionCode: `${prefix}-84`,
  departementCode: `${prefix}-69`,
  communeCode: `${prefix}-69123`,
  odonymeId: '',
};

/** Scores du jeu de référence : la chaîne est complète, donc 3 liens valides (×5). */
const SCORES = { region: 200, departement: 400, commune: 900, rue: 1000 };

const createdUserIds: string[] = [];

interface CardSet {
  region: string;
  departement: string;
  commune: string;
  rue: string;
}

interface Eligibility {
  eligible: boolean;
  retryFromPeriod: string | null;
}

interface CreatedTableau {
  id: string;
  name: string;
  createdAt: string;
  total: number;
  eligibility: Eligibility;
}

interface TableauListItem {
  id: string;
  name: string;
  total: number;
  eligibility: Eligibility;
  cards: Record<string, unknown>;
}

interface PalmaresItem {
  rank: number;
  tableauId: string;
  score: number;
  yours: boolean;
  player: { id: string; pseudo: string; profilePublic: boolean };
  cards: { cardId: string; category: Category; refCode: string; rarity: string; score: number }[];
}

interface PalmaresWeekBody {
  week: string;
  weekStart: string;
  weekEnd: string;
  current: boolean;
  total: number;
  items: PalmaresItem[];
}

interface PalmaresDayItem {
  rank: number;
  score: number;
  yours: boolean;
  player: { id: string; pseudo: string; profilePublic: boolean };
  card: {
    cardId: string;
    category: Category;
    refCode: string;
    nom: string;
    rarity: string;
    score: number;
    blasonUrl: string | null;
    blasonCredit: string | null;
  };
}

interface PalmaresDayBody {
  day: string;
  dayStart: string;
  dayEnd: string;
  current: boolean;
  total: number;
  items: PalmaresDayItem[];
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<{ cookie: string; userId: string }> {
  const email = `palmares-c-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-pc-${crypto.randomUUID().slice(0, 6)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

async function seedReference(): Promise<void> {
  await db
    .insertInto('ref_regions')
    .values({ code: seeded.regionCode, nom: `Région ${prefix}` })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: seeded.departementCode,
      nom: `Département ${prefix}`,
      code_region: seeded.regionCode,
      population: 1_000_000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values({
      code_insee: seeded.communeCode,
      nom: `Commune ${prefix}`,
      code_departement: seeded.departementCode,
      code_region: seeded.regionCode,
      population: 10_000,
      rarete: 'COMMUNE',
      score_base: 100,
    })
    .execute();
  const odonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-rue-palmares-competitif`.toLowerCase(),
      nom_affichage: `Rue ${prefix}`,
      nb_communes: 1,
      rarete: 'COMMUNE',
      score_base: 100,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  seeded.odonymeId = String(odonyme.id);
  await db
    .insertInto('commune_odonymes')
    .values({ code_insee: seeded.communeCode, odonyme_id: seeded.odonymeId })
    .execute();
}

function refCodeFor(category: Category): string {
  switch (category) {
    case 'REGION':
      return seeded.regionCode;
    case 'DEPARTEMENT':
      return seeded.departementCode;
    case 'COMMUNE':
      return seeded.communeCode;
    case 'RUE':
      return seeded.odonymeId;
  }
}

async function insertCard(userId: string, category: Category, score: number): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCodeFor(category),
      rarity: 'COMMUNE',
      score,
      locked: false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function insertCardSet(
  userId: string,
  scores: { region: number; departement: number; commune: number; rue: number } = SCORES,
): Promise<CardSet> {
  const [region, departement, commune, rue] = await Promise.all([
    insertCard(userId, 'REGION', scores.region),
    insertCard(userId, 'DEPARTEMENT', scores.departement),
    insertCard(userId, 'COMMUNE', scores.commune),
    insertCard(userId, 'RUE', scores.rue),
  ]);
  return { region, departement, commune, rue };
}

function compositionSignature(): string {
  return tableauSignature([
    { category: 'REGION', ref_code: seeded.regionCode, rarity: 'COMMUNE' },
    { category: 'DEPARTEMENT', ref_code: seeded.departementCode, rarity: 'COMMUNE' },
    { category: 'COMMUNE', ref_code: seeded.communeCode, rarity: 'COMMUNE' },
    { category: 'RUE', ref_code: seeded.odonymeId, rarity: 'COMMUNE' },
  ]);
}

async function submitTableau(
  cookie: string,
  cards: CardSet,
  name = 'Palmarès compétitif',
): Promise<CreatedTableau> {
  const res = await authFetch(
    '/api/v1/tableaux',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name,
        regionCardId: cards.region,
        departementCardId: cards.departement,
        communeCardId: cards.commune,
        rueCardId: cards.rue,
      }),
    },
    cookie,
  );
  expect(res.status).toBe(201);
  const body = (await res.json()) as { tableau: CreatedTableau };
  return body.tableau;
}

async function patchTableau(cookie: string, tableauId: string, cards: CardSet): Promise<Response> {
  return authFetch(
    `/api/v1/tableaux/${tableauId}`,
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

async function listTableaux(cookie: string): Promise<Response> {
  return authFetch('/api/v1/tableaux', {}, cookie);
}

async function weekBody(cookie: string, label: string): Promise<PalmaresWeekBody> {
  const year = Number(label.slice(0, 4));
  const week = Number(label.slice(6));
  const res = await authFetch(`/api/v1/palmares?year=${year}&week=${week}`, {}, cookie);
  expect(res.status).toBe(200);
  return (await res.json()) as PalmaresWeekBody;
}

function rangeOf(label: string): { start: Date; end: Date } {
  const year = Number(label.slice(0, 4));
  const week = Number(label.slice(6));
  const range = isoWeekRange({ year, week });
  if (range === null) throw new Error(`semaine attendue valide : ${label}`);
  return range;
}

async function forceCreatedAt(tableauId: string, date: Date): Promise<void> {
  await db.updateTable('tableaux').set({ created_at: date }).where('id', '=', tableauId).execute();
}

async function setCrown(userId: string, signature: string, label: string | null): Promise<void> {
  await db
    .updateTable('tableau_compositions')
    .set({ last_crowned_period: label })
    .where('user_id', '=', userId)
    .where('signature', '=', signature)
    .execute();
}

async function readCrown(userId: string, signature: string): Promise<string | null> {
  const row = await db
    .selectFrom('tableau_compositions')
    .select('last_crowned_period')
    .where('user_id', '=', userId)
    .where('signature', '=', signature)
    .executeTakeFirstOrThrow();
  return row.last_crowned_period;
}

/** Soumet un tableau puis le replace dans une semaine ISO passée ou future choisie. */
async function playerInWeek(
  label: string,
  scores: { region: number; departement: number; commune: number; rue: number },
): Promise<{
  userId: string;
  cookie: string;
  cards: CardSet;
  tableau: CreatedTableau;
}> {
  const { cookie, userId } = await signUp();
  const cards = await insertCardSet(userId, scores);
  const tableau = await submitTableau(cookie, cards);
  const range = rangeOf(label);
  await forceCreatedAt(tableau.id, new Date(range.start.getTime() + 3_600_000));
  return { userId, cookie, cards, tableau };
}

interface TicketFixture {
  ticketId: string;
  cardId: string;
}

/**
 * Un ticket et une révélation à l'instant voulu. Le tirage n'est pas rejoué : la
 * spec écrit la révélation, qui est la seule chose que le classement quotidien lit.
 */
async function reveal(userId: string, score: number, revealedAt: Date): Promise<TicketFixture> {
  const ticket = await db
    .insertInto('tickets')
    .values({
      user_id: userId,
      // `status: 'EXHAUSTED'` : plusieurs tickets de fixture par joueur, sans
      // percuter l'index unique partiel qui n'autorise qu'un ticket ACTIVE.
      status: 'EXHAUSTED',
      grid: Array.from({ length: 16 }, () => null),
      treasure_index: 0,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  const card = await insertCard(userId, 'COMMUNE', score);
  await db
    .insertInto('ticket_reveals')
    .values({
      ticket_id: ticket.id,
      cell_index: 0,
      card_user_id: card,
      // L'instantané est écrit au grattage, comme la route le fait : le jour le
      // relit même après la fusion de la carte.
      card_score: score,
      card_ref_code: refCodeFor('COMMUNE'),
      card_rarity: 'COMMUNE',
      card_category: 'COMMUNE',
      distance: 0,
      revealed_at: revealedAt,
    })
    .execute();
  return { ticketId: ticket.id, cardId: card };
}

async function ledgerReasons(userId: string): Promise<string[]> {
  const rows = await db
    .selectFrom('currency_ledger')
    .select('reason')
    .where('user_id', '=', userId)
    .orderBy('reason', 'asc')
    .execute();
  return rows.map((row) => row.reason);
}

async function badgesOf(
  userId: string,
): Promise<
  { badge_key: string; source_tableau_id: string | null; source_card_id: string | null }[]
> {
  return db
    .selectFrom('user_badges')
    .select(['badge_key', 'source_tableau_id', 'source_card_id'])
    .where('user_id', '=', userId)
    .orderBy('badge_key', 'asc')
    .execute();
}

async function bonusOf(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_scratch_charges')
    .select('bonus_charges')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.bonus_charges ?? 0;
}

async function readCurrency(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user')
    .select('currency')
    .where('id', '=', userId)
    .executeTakeFirst();
  return row?.currency ?? 0;
}

async function readConfigNumber(key: string): Promise<number> {
  const row = await db
    .selectFrom('game_config')
    .select('value')
    .where('key', '=', key)
    .executeTakeFirstOrThrow();
  return Number(row.value);
}

beforeAll(async () => {
  await runMigrations(db);
  await seedReference();
});

afterAll(async () => {
  await sql`delete from palmares_settlements where period_label like '2099-%'`.execute(db);
  await sql`delete from palmares_settlements where period_label like '2098-%'`.execute(db);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  if (seeded.odonymeId !== '') {
    await db.deleteFrom('commune_odonymes').where('odonyme_id', '=', seeded.odonymeId).execute();
    await db.deleteFrom('ref_odonymes').where('id', '=', seeded.odonymeId).execute();
  }
  await db.deleteFrom('ref_communes').where('code_insee', '=', seeded.communeCode).execute();
  await db.deleteFrom('ref_departements').where('code', '=', seeded.departementCode).execute();
  await db.deleteFrom('ref_regions').where('code', '=', seeded.regionCode).execute();
  await db.destroy();
});

describe('Palmarès §4.1 — la composition et sa couronne', () => {
  it('la soumission enregistre la composition et rend une éligibilité', async () => {
    const { cookie, userId } = await signUp();
    const cards = await insertCardSet(userId);

    const tableau = await submitTableau(cookie, cards);

    expect(tableau.eligibility).toEqual({ eligible: true, retryFromPeriod: null });
    const composition = await db
      .selectFrom('tableau_compositions')
      .select(['signature', 'composition'])
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
    expect(composition.signature).toBe(compositionSignature());
  });

  it('une resoumission verrouillée est acceptée avec eligible = false, sans 409', async () => {
    const { cookie, userId } = await signUp();
    const cards = await insertCardSet(userId);
    await submitTableau(cookie, cards);

    const current = currentWeekLabel();
    await setCrown(userId, compositionSignature(), current);

    const res = await authFetch(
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
    expect(res.status).toBe(201);
    const body = (await res.json()) as { tableau: CreatedTableau };
    expect(body.tableau.eligibility.eligible).toBe(false);
    expect(body.tableau.eligibility.retryFromPeriod).toBe(addWeeks(current, 2));
  });

  it('C26 — une variante cosmétique (autres exemplaires, autre nom) reste verrouillée par la couronne', async () => {
    const { cookie, userId } = await signUp();
    const firstCards = await insertCardSet(userId);
    const original = await submitTableau(cookie, firstCards, 'Tableau couronné');
    const current = currentWeekLabel();
    const crowned = addWeeks(current, -1);
    await setCrown(userId, compositionSignature(), crowned);

    // Autres exemplaires physiques, mêmes références et même rareté : la
    // signature de composition est identique. Le second tableau reste accepté
    // (une carte sert dans plusieurs tableaux) mais n'est pas classé cette semaine.
    const variantCards = await insertCardSet(userId);
    const variant = await submitTableau(cookie, variantCards, 'Variante cosmétique');

    expect(variant.id).not.toBe(original.id);
    expect(variant.eligibility).toEqual({
      eligible: false,
      retryFromPeriod: addWeeks(crowned, 2),
    });
    const compositions = await db
      .selectFrom('tableau_compositions')
      .select('signature')
      .where('user_id', '=', userId)
      .execute();
    expect(compositions).toHaveLength(1);
    expect(compositions[0]?.signature).toBe(compositionSignature());

    const week = await weekBody(cookie, current);
    const ids = week.items.map((item) => item.tableauId);
    expect(ids).not.toContain(original.id);
    expect(ids).not.toContain(variant.id);
  });

  it('une couronne en S-1 rend la composition inéligible en S, une couronne en S reste classée en S', async () => {
    const label = '2098-W05';
    const { userId, cookie, tableau } = await playerInWeek(label, {
      region: 210,
      departement: 410,
      commune: 910,
      rue: 1010,
    });
    const signature = compositionSignature();

    // Une couronne datant de S est écrite par le règlement de S : elle ne retire
    // pas sa composition des classements de S.
    await setCrown(userId, signature, label);
    const crowned = await weekBody(cookie, label);
    expect(crowned.items.some((item) => item.tableauId === tableau.id)).toBe(true);

    await setCrown(userId, signature, addWeeks(label, -1));
    const previous = await weekBody(cookie, label);
    expect(previous.items.some((item) => item.tableauId === tableau.id)).toBe(false);

    await setCrown(userId, signature, addWeeks(label, -2));
    const eligible = await weekBody(cookie, label);
    expect(eligible.items.some((item) => item.tableauId === tableau.id)).toBe(true);
  });

  it('la couronne est personnelle : deux joueurs sur la même composition sont tous deux éligibles', async () => {
    const label = '2098-W06';
    const first = await playerInWeek(label, {
      region: 220,
      departement: 420,
      commune: 920,
      rue: 1020,
    });
    const second = await playerInWeek(label, {
      region: 220,
      departement: 420,
      commune: 920,
      rue: 1020,
    });

    await setCrown(first.userId, compositionSignature(), addWeeks(label, -1));

    const before = await weekBody(first.cookie, label);
    const idsBefore = before.items.map((item) => item.tableauId);
    expect(idsBefore).not.toContain(first.tableau.id);
    expect(idsBefore).toContain(second.tableau.id);

    await setCrown(first.userId, compositionSignature(), addWeeks(label, -2));

    const after = await weekBody(first.cookie, label);
    const idsAfter = after.items.map((item) => item.tableauId);
    expect(idsAfter).toContain(first.tableau.id);
    expect(idsAfter).toContain(second.tableau.id);
  });

  it('`PATCH` refige le score et accepte une composition verrouillée sans la classer', async () => {
    const { cookie, userId } = await signUp();
    const firstCards = await insertCardSet(userId, {
      region: 230,
      departement: 430,
      commune: 930,
      rue: 1030,
    });
    const tableau = await submitTableau(cookie, firstCards);

    // Une seconde composition, non couronnée, que le PATCH va verrouiller.
    const secondCards = await insertCardSet(userId, {
      region: 240,
      departement: 440,
      commune: 940,
      rue: 1040,
    });
    const second = await submitTableau(cookie, secondCards);
    const current = currentWeekLabel();
    await setCrown(userId, compositionSignature(), addWeeks(current, -1));

    const res = await patchTableau(cookie, second.id, secondCards);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { tableau: CreatedTableau };
    expect(body.tableau.eligibility.eligible).toBe(false);

    const frozen = await db
      .selectFrom('tableaux')
      .select('score')
      .where('id', '=', second.id)
      .executeTakeFirstOrThrow();
    expect(frozen.score).toBe(second.total);

    const week = await weekBody(cookie, current);
    expect(week.items.some((item) => item.tableauId === second.id)).toBe(false);
    expect(tableau.id).not.toBe(second.id);
  });

  it('`DELETE` d’un tableau ne touche ni la couronne ni le badge', async () => {
    const label = '2099-W13';
    const podium = await Promise.all([
      playerInWeek(label, { region: 250, departement: 450, commune: 950, rue: 1050 }),
      playerInWeek(label, { region: 260, departement: 460, commune: 960, rue: 1060 }),
      playerInWeek(label, { region: 270, departement: 470, commune: 970, rue: 1070 }),
    ]);
    await settleWeek(db, label);

    const champion = podium[2];
    if (!champion) throw new Error('podium attendu');
    const badgesBefore = await badgesOf(champion.userId);
    expect(badgesBefore).toHaveLength(1);

    const res = await authFetch(
      `/api/v1/tableaux/${champion.tableau.id}`,
      { method: 'DELETE' },
      champion.cookie,
    );
    expect(res.status).toBe(204);

    const badgesAfter = await badgesOf(champion.userId);
    expect(badgesAfter).toHaveLength(1);
    expect(badgesAfter[0]?.badge_key).toBe('OR');
    expect(badgesAfter[0]?.source_tableau_id).toBeNull();
    expect(await readCrown(champion.userId, compositionSignature())).toBe(label);
  });

  it('`DELETE` refuse le tableau d’un autre joueur', async () => {
    const owner = await signUp();
    const intruder = await signUp();
    const cards = await insertCardSet(owner.userId);
    const tableau = await submitTableau(owner.cookie, cards);

    const res = await authFetch(
      `/api/v1/tableaux/${tableau.id}`,
      { method: 'DELETE' },
      intruder.cookie,
    );
    expect(res.status).toBe(404);

    const still = await db
      .selectFrom('tableaux')
      .select('id')
      .where('id', '=', tableau.id)
      .executeTakeFirst();
    expect(still?.id).toBe(tableau.id);
  });
});

describe('Palmarès §4.2 — une entrée par joueur à la semaine', () => {
  it('deux tableaux du même joueur ne font qu’une entrée, la meilleure', async () => {
    const label = '2098-W01';
    const { cookie, userId } = await signUp();
    const low = await insertCardSet(userId, { region: 10, departement: 20, commune: 30, rue: 40 });
    const high = await insertCardSet(userId, { region: 90, departement: 90, commune: 90, rue: 90 });
    const lowTableau = await submitTableau(cookie, low, 'Faible');
    const highTableau = await submitTableau(cookie, high, 'Forte');
    const range = rangeOf(label);
    await forceCreatedAt(lowTableau.id, new Date(range.start.getTime() + 3_600_000));
    await forceCreatedAt(highTableau.id, new Date(range.start.getTime() + 7_200_000));

    const body = await weekBody(cookie, label);
    const mine = body.items.filter((item) => item.player.id === userId);

    expect(mine).toHaveLength(1);
    expect(mine[0]?.tableauId).toBe(highTableau.id);
    expect(body.total).toBe(1);
  });

  it('le total compte des joueurs distincts, jamais des lignes', async () => {
    const label = '2098-W02';
    const first = await signUp();
    const second = await signUp();
    const range = rangeOf(label);
    for (const account of [first, second]) {
      for (let index = 0; index < 2; index += 1) {
        const cards = await insertCardSet(account.userId, {
          region: 100 + index,
          departement: 200 + index,
          commune: 300 + index,
          rue: 400 + index,
        });
        const tableau = await submitTableau(account.cookie, cards);
        await forceCreatedAt(tableau.id, new Date(range.start.getTime() + 3_600_000));
      }
    }

    const body = await weekBody(first.cookie, label);
    expect(body.items).toHaveLength(2);
    expect(body.total).toBe(2);
    expect(new Set(body.items.map((item) => item.player.id)).size).toBe(2);
  });

  it('`GET /tableaux` lit le score figé, jamais un recalcul', async () => {
    const { cookie, userId } = await signUp();
    const cards = await insertCardSet(userId, {
      region: 260,
      departement: 460,
      commune: 960,
      rue: 1060,
    });
    const tableau = await submitTableau(cookie, cards);

    await db
      .updateTable('user_cards')
      .set({ score: 0 })
      .where('id', 'in', [cards.region, cards.departement, cards.commune, cards.rue])
      .execute();

    const res = await listTableaux(cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: TableauListItem[] };
    const item = body.items.find((entry) => entry.id === tableau.id);
    expect(item?.total).toBe(tableau.total);
    expect(item?.eligibility.eligible).toBe(true);
  });

  it('la semaine inexistante 2027-W53 reste refusée', async () => {
    const { cookie } = await signUp();
    const res = await authFetch('/api/v1/palmares?year=2027&week=53', {}, cookie);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe('PALMARES_INVALID_WEEK');
  });
});

describe('Palmarès §4.3 — le jour, lu par les révélations', () => {
  it('une entrée par joueur, la meilleure carte grattée du jour UTC', async () => {
    const { userId } = await signUp();
    const other = await signUp();
    const instant = new Date('2099-03-15T12:00:00.000Z');
    await reveal(userId, 900, new Date('2099-03-15T08:00:00.000Z'));
    const best = await reveal(userId, 2_500, new Date('2099-03-15T09:00:00.000Z'));
    await reveal(other.userId, 1_200, new Date('2099-03-15T10:00:00.000Z'));

    const body = (await loadPalmaresDay(instant, userId)) as unknown as PalmaresDayBody;
    const mine = body.items.filter((item) => item.player.id === userId);
    const theirs = body.items.find((item) => item.player.id === other.userId);

    expect(mine).toHaveLength(1);
    expect(mine[0]?.card.cardId).toBe(best.cardId);
    expect(mine[0]?.score).toBe(2_500);
    expect(mine[0]?.rank).toBe(1);

    // Le joueur moins bien classé est rendu, après le sommet, et n'est jamais premier.
    expect(theirs?.score).toBe(1_200);
    expect(theirs?.rank).toBeGreaterThan(1);
    expect(body.items.map((item) => item.score)).toEqual(
      [...body.items.map((item) => item.score)].sort((a, b) => b - a),
    );
    expect(body.day).toBe('2099-03-15');
    expect(body.total).toBeGreaterThanOrEqual(2);
  });

  it('la borne haute inclut 23:59:59.999 et exclut 00:00:00.000 du lendemain', async () => {
    const { userId } = await signUp();
    const lastMoment = await reveal(userId, 3_000, new Date('2099-03-16T23:59:59.999Z'));
    const nextDay = await reveal(userId, 3_500, new Date('2099-03-17T00:00:00.000Z'));

    const body = (await loadPalmaresDay(
      new Date('2099-03-16T12:00:00.000Z'),
      userId,
    )) as unknown as PalmaresDayBody;
    const mine = body.items.filter((item) => item.player.id === userId);

    expect(mine).toHaveLength(1);
    expect(mine[0]?.card.cardId).toBe(lastMoment.cardId);
    expect(mine[0]?.card.cardId).not.toBe(nextDay.cardId);
  });

  it('un achat au marché ne crée pas de candidat pour l’acheteur', async () => {
    const seller = await signUp();
    const buyer = await signUp();
    const fixture = await reveal(seller.userId, 2_700, new Date('2099-03-18T10:00:00.000Z'));
    await db
      .updateTable('user_cards')
      .set({ user_id: buyer.userId })
      .where('id', '=', fixture.cardId)
      .execute();

    const body = (await loadPalmaresDay(
      new Date('2099-03-18T23:00:00.000Z'),
      buyer.userId,
    )) as unknown as PalmaresDayBody;
    const sellerEntry = body.items.find((item) => item.player.id === seller.userId);
    const buyerEntry = body.items.find((item) => item.player.id === buyer.userId);

    expect(sellerEntry?.card.cardId).toBe(fixture.cardId);
    expect(buyerEntry).toBeUndefined();
  });

  it('une carte fusionnée laisse l’entrée du jour, avec son score figé', async () => {
    const { userId } = await signUp();
    const fixture = await reveal(userId, 2_800, new Date('2099-04-07T10:00:00.000Z'));

    await db.deleteFrom('user_cards').where('id', '=', fixture.cardId).execute();

    const body = (await loadPalmaresDay(
      new Date('2099-04-07T12:00:00.000Z'),
      userId,
    )) as unknown as PalmaresDayBody;
    const entry = body.items.find((item) => item.player.id === userId);

    // La révélation survit à la carte : le jour lit l'instantané figé, jamais
    // `user_cards`, et la fusion de L'Atelier ne réécrit pas le passé.
    expect(entry).toBeDefined();
    expect(entry?.score).toBe(2_800);
    expect(entry?.card.score).toBe(2_800);
    expect(entry?.card.category).toBe('COMMUNE');
    expect(entry?.card.refCode).toBe(seeded.communeCode);
    // Le lien vers la fiche a perdu sa cible : `cardId` nul, assumé et documenté.
    expect(entry?.card.cardId).toBeNull();
  });

  it('le jour classe tous les joueurs, les ex æquo du sommet restent premiers', async () => {
    const first = await signUp();
    const second = await signUp();
    const third = await signUp();
    await reveal(first.userId, 3_600, new Date('2099-04-05T10:00:00.000Z'));
    await reveal(second.userId, 3_600, new Date('2099-04-05T11:00:00.000Z'));
    await reveal(third.userId, 1_200, new Date('2099-04-05T12:00:00.000Z'));

    const body = (await loadPalmaresDay(
      new Date('2099-04-05T13:00:00.000Z'),
      first.userId,
    )) as unknown as PalmaresDayBody;

    // Aucun plafond : le total annoncé est le nombre de joueurs rendus.
    expect(body.total).toBe(body.items.length);
    expect(body.items.length).toBeGreaterThanOrEqual(3);

    const seededIds = [first.userId, second.userId, third.userId];
    const seededEntries = body.items.filter((item) => seededIds.includes(item.player.id));
    expect(seededEntries).toHaveLength(3);

    // L'ordre est strictement décroissant : le troisième joueur vient après.
    expect(seededEntries.map((item) => item.score)).toEqual([3_600, 3_600, 1_200]);

    const leaders = seededEntries.filter((item) => item.score === 3_600);
    expect(leaders).toHaveLength(2);
    for (const leader of leaders) {
      expect(leader.rank).toBe(1);
      expect(leader.card.rarity).toBe('COMMUNE');
      expect(leader.card.refCode).toBe(seeded.communeCode);
      expect(leader.card.blasonUrl).toBeNull();
    }

    // Rang de compétition : les deux ex æquo partagent 1, le suivant prend la
    // place qui suit tous ceux qui le devancent.
    const thirdEntry = seededEntries.find((item) => item.player.id === third.userId);
    const above = body.items.filter((item) => item.score > 1_200).length;
    expect(thirdEntry?.score).toBe(1_200);
    expect(thirdEntry?.rank).toBe(above + 1);
    expect(thirdEntry?.rank).toBeGreaterThan(1);
  });
});

describe('Palmarès §6 — le règlement est idempotent', () => {
  it('deux exécutions rendent un paiement, un badge et une charge', async () => {
    const label = '2099-W10';
    const podium = await Promise.all([
      playerInWeek(label, { region: 310, departement: 410, commune: 510, rue: 610 }),
      playerInWeek(label, { region: 320, departement: 420, commune: 520, rue: 620 }),
      playerInWeek(label, { region: 330, departement: 430, commune: 530, rue: 630 }),
    ]);

    const currencyBefore = new Map<string, number>();
    for (const player of podium) {
      currencyBefore.set(player.userId, await readCurrency(player.userId));
    }
    const weeklyFirstEcus = await readConfigNumber('PALMARES_WEEKLY_ECUS_1');

    const firstRun = await settleWeek(db, label);

    const currencyAfterFirst = new Map<string, number>();
    for (const player of podium) {
      currencyAfterFirst.set(player.userId, await readCurrency(player.userId));
    }

    const secondRun = await settleWeek(db, label);

    expect(firstRun.settled).toBe(true);
    expect(secondRun.settled).toBe(false);

    const ranked = [...podium].sort((a, b) => b.tableau.total - a.tableau.total);
    const deltas = [60, 30, 10];
    const bonuses = [3, 1, 0];
    const keys = ['OR', 'ARGENT', 'BRONZE'];

    for (const [index, player] of ranked.entries()) {
      const reasons = await ledgerReasons(player.userId);
      const paid = reasons.filter((reason) => reason === `PALMARES_WEEK:${label}`);
      expect(paid).toHaveLength(1);

      const delta = await db
        .selectFrom('currency_ledger')
        .select('delta')
        .where('user_id', '=', player.userId)
        .where('reason', '=', `PALMARES_WEEK:${label}`)
        .executeTakeFirstOrThrow();
      expect(delta.delta).toBe(deltas[index] ?? 0);

      // `"user".currency` suit le grand-livre du règlement, et le second rejeu la fige.
      const before = currencyBefore.get(player.userId) ?? 0;
      const after = currencyAfterFirst.get(player.userId) ?? 0;
      expect(after - before).toBe(deltas[index] ?? 0);
      if (index === 0) {
        expect(after - before).toBe(weeklyFirstEcus);
      }
      expect(await readCurrency(player.userId)).toBe(after);

      expect(await bonusOf(player.userId)).toBe(bonuses[index] ?? 0);

      const badges = await badgesOf(player.userId);
      expect(badges).toHaveLength(1);
      expect(badges[0]?.badge_key).toBe(keys[index] ?? '');
      expect(await readCrown(player.userId, compositionSignature())).toBe(label);
    }
  });

  it('sous trois joueurs distincts, la semaine est close sans paiement ni badge', async () => {
    const label = '2099-W11';
    const players = await Promise.all([
      playerInWeek(label, { region: 340, departement: 440, commune: 540, rue: 640 }),
      playerInWeek(label, { region: 350, departement: 450, commune: 550, rue: 650 }),
    ]);

    const outcome = await settleWeek(db, label);
    expect(outcome.settled).toBe(true);

    const settlement = await db
      .selectFrom('palmares_settlements')
      .select('period_label')
      .where('period_kind', '=', 'WEEK')
      .where('period_label', '=', label)
      .executeTakeFirstOrThrow();
    expect(settlement.period_label).toBe(label);

    for (const player of players) {
      // Composer un tableau de quatre communes débloque le secret `UNIFORME` :
      // son versement est légitime et n'est pas un paiement du Palmarès.
      const reasons = await ledgerReasons(player.userId);
      expect(reasons.filter((reason) => reason.startsWith('PALMARES'))).toHaveLength(0);
      expect(await badgesOf(player.userId)).toHaveLength(0);
      expect(await bonusOf(player.userId)).toBe(0);
    }
  });

  it('les ex æquo du jour touchent chacun le montant plein, en or seulement', async () => {
    const label = '2099-03-20';
    const first = await signUp();
    const second = await signUp();
    const follower = await signUp();
    const firstCard = await reveal(first.userId, 3_000, new Date('2099-03-20T10:00:00.000Z'));
    await reveal(second.userId, 3_000, new Date('2099-03-20T11:00:00.000Z'));
    // Un troisième joueur, visible au classement mais jamais premier : le
    // règlement ne doit ni le payer ni le badger.
    const followerCard = await reveal(follower.userId, 1_200, new Date('2099-03-20T12:00:00.000Z'));

    const outcome = await settleDay(db, label);
    expect(outcome.settled).toBe(true);

    for (const player of [first, second]) {
      const reasons = await ledgerReasons(player.userId);
      expect(reasons.filter((reason) => reason === `PALMARES_DAY:${label}`)).toHaveLength(1);
      const delta = await db
        .selectFrom('currency_ledger')
        .select('delta')
        .where('user_id', '=', player.userId)
        .where('reason', '=', `PALMARES_DAY:${label}`)
        .executeTakeFirstOrThrow();
      expect(delta.delta).toBe(10);
      expect(await bonusOf(player.userId)).toBe(0);
      expect((await badgesOf(player.userId)).map((badge) => badge.badge_key)).toEqual(['OR']);
    }

    // Le joueur moins bien classé est rendu par le classement, jamais récompensé.
    expect(await ledgerReasons(follower.userId)).toHaveLength(0);
    expect(await badgesOf(follower.userId)).toHaveLength(0);
    expect(await bonusOf(follower.userId)).toBe(0);

    const settlement = await db
      .selectFrom('palmares_settlements')
      .select('winners')
      .where('period_kind', '=', 'DAY')
      .where('period_label', '=', label)
      .executeTakeFirstOrThrow();
    const winners = settlement.winners as { userId: string; cardId: string }[];
    expect(winners.map((winner) => winner.userId)).toEqual([first.userId, second.userId]);
    expect(winners.map((winner) => winner.cardId)).not.toContain(followerCard.cardId);

    const badge = await db
      .selectFrom('user_badges')
      .select(['source_card_id', 'period_kind'])
      .where('user_id', '=', first.userId)
      .executeTakeFirstOrThrow();
    expect(badge.period_kind).toBe('DAY');
    expect(badge.source_card_id).toBe(firstCard.cardId);
  });

  it('six ex æquo du jour reçoivent tous grand-livre, solde et badge OR, une seule fois', async () => {
    const label = '2099-03-21';
    const players = await Promise.all(Array.from({ length: 6 }, () => signUp()));
    const fixtures = await Promise.all(
      players.map((player, index) =>
        reveal(
          player.userId,
          3_700,
          new Date(`${label}T${String(8 + index).padStart(2, '0')}:00:00.000Z`),
        ),
      ),
    );

    const currencyBefore = new Map<string, number>();
    for (const player of players) {
      currencyBefore.set(player.userId, await readCurrency(player.userId));
    }

    const outcome = await settleDay(db, label);
    expect(outcome.settled).toBe(true);
    expect(outcome.kind).toBe('DAY');
    expect(outcome.label).toBe(label);
    expect(outcome.winners).toBe(6);

    const currencyAfterFirst = new Map<string, number>();
    for (const [index, player] of players.entries()) {
      const reasons = await ledgerReasons(player.userId);
      expect(reasons.filter((reason) => reason === `PALMARES_DAY:${label}`)).toHaveLength(1);

      const delta = await db
        .selectFrom('currency_ledger')
        .select('delta')
        .where('user_id', '=', player.userId)
        .where('reason', '=', `PALMARES_DAY:${label}`)
        .executeTakeFirstOrThrow();
      expect(delta.delta).toBe(10);

      const before = currencyBefore.get(player.userId) ?? 0;
      const after = await readCurrency(player.userId);
      expect(after - before).toBe(10);
      currencyAfterFirst.set(player.userId, after);

      expect(await bonusOf(player.userId)).toBe(0);

      const badges = await badgesOf(player.userId);
      expect(badges).toHaveLength(1);
      expect(badges[0]?.badge_key).toBe('OR');
      expect(badges[0]?.source_tableau_id).toBeNull();
      expect(badges[0]?.source_card_id).toBe(fixtures[index]?.cardId ?? null);
    }

    const replay = await settleDay(db, label);
    expect(replay.settled).toBe(false);
    expect(replay.winners).toBe(0);

    for (const player of players) {
      expect(await readCurrency(player.userId)).toBe(currencyAfterFirst.get(player.userId) ?? 0);
      const reasons = await ledgerReasons(player.userId);
      expect(reasons.filter((reason) => reason === `PALMARES_DAY:${label}`)).toHaveLength(1);
      expect(await badgesOf(player.userId)).toHaveLength(1);
    }
  });

  it('`PALMARES_PAYOUTS_ENABLED = false` garde les badges et coupe écus et charges', async () => {
    const label = '2099-W12';
    const podium = await Promise.all([
      playerInWeek(label, { region: 360, departement: 460, commune: 560, rue: 660 }),
      playerInWeek(label, { region: 370, departement: 470, commune: 570, rue: 670 }),
      playerInWeek(label, { region: 380, departement: 480, commune: 580, rue: 680 }),
    ]);

    await db
      .updateTable('game_config')
      .set({ value: false })
      .where('key', '=', 'PALMARES_PAYOUTS_ENABLED')
      .execute();
    try {
      const outcome = await settleWeek(db, label);
      expect(outcome.settled).toBe(true);

      for (const player of podium) {
        // Le secret `UNIFORME` a pu être versé à la composition ; seule
        // l'absence de versement du Palmarès est exigée ici.
        const reasons = await ledgerReasons(player.userId);
        expect(reasons.filter((reason) => reason.startsWith('PALMARES'))).toHaveLength(0);
        expect(await bonusOf(player.userId)).toBe(0);
        expect(await badgesOf(player.userId)).toHaveLength(1);
      }
    } finally {
      await db
        .updateTable('game_config')
        .set({ value: true })
        .where('key', '=', 'PALMARES_PAYOUTS_ENABLED')
        .execute();
    }
  });

  it('élague les compositions froides de plus de douze mois', async () => {
    const { userId, cookie } = await signUp();
    const cards = await insertCardSet(userId);
    await submitTableau(cookie, cards);

    const now = new Date('2027-06-01T00:00:00.000Z');
    await db
      .updateTable('tableau_compositions')
      .set({ last_submitted_at: new Date(now.getTime() - 400 * DAY_MS) })
      .where('user_id', '=', userId)
      .execute();

    const removed = await pruneColdCompositions(db, now);
    expect(removed).toBeGreaterThanOrEqual(1);

    const remaining = await db
      .selectFrom('tableau_compositions')
      .select('signature')
      .where('user_id', '=', userId)
      .execute();
    expect(remaining).toHaveLength(0);
  });
});

describe('Palmarès §6 — l’ordonnanceur', () => {
  it('utilise la clé neuve 2147483044 et, au repos, ne règle plus rien', async () => {
    expect(PALMARES_SWEEP_LOCK_KEY).toBe(2_147_483_044);

    const now = new Date('2000-06-15T12:00:00.000Z');
    const first = await runPalmaresSweep({ db, now });
    expect(first.locked).toBe(true);

    // Les périodes closes de la fenêtre sont bien réglées, même si une exécution
    // précédente du fichier les avait déjà fermées.
    const settled = await db
      .selectFrom('palmares_settlements')
      .select((eb) => eb.fn.countAll().as('total'))
      .where('period_label', 'like', '2000-%')
      .executeTakeFirstOrThrow();
    expect(Number(settled.total)).toBeGreaterThan(0);

    const startedAt = performance.now();
    const second = await runPalmaresSweep({ db, now });
    const elapsed = performance.now() - startedAt;

    expect(second.locked).toBe(true);
    expect(second.weeksSettled).toBe(0);
    expect(second.daysSettled).toBe(0);
    // Au repos : aucune écriture de période, seulement la purge et les deux lectures.
    console.log(`[palmares] battement au repos : ${elapsed.toFixed(1)} ms`);
    expect(elapsed).toBeLessThan(1_000);
  });
});

describe('Palmarès §8 — les surfaces de lecture', () => {
  it('la fiche de la carte gagnante porte son badge, et la vitrine les siens', async () => {
    const label = '2099-03-25';
    const player = await signUp();
    const viewer = await signUp();
    const fixture = await reveal(player.userId, 3_400, new Date(`${label}T10:00:00.000Z`));
    await settleDay(db, label);

    const cardRes = await authFetch(`/api/v1/cards/${fixture.cardId}`, {}, player.cookie);
    expect(cardRes.status).toBe(200);
    const cardBody = (await cardRes.json()) as {
      card: { badge: { key: string; periodLabel: string; label: string } | null };
    };
    expect(cardBody.card.badge?.key).toBe('OR');
    expect(cardBody.card.badge?.periodLabel).toBe(label);
    expect(cardBody.card.badge?.label).toBe('25/03/2099');

    const profileRes = await authFetch(`/api/v1/players/${player.userId}`, {}, viewer.cookie);
    expect(profileRes.status).toBe(200);
    const profileBody = (await profileRes.json()) as {
      player: { badges: { key: string; periodLabel: string; label: string }[] };
    };
    expect(profileBody.player.badges.map((badge) => badge.key)).toEqual(['OR']);
    expect(profileBody.player.badges[0]?.periodLabel).toBe(label);

    // La carte d'un tiers reste invisible : le badge ne change pas la règle.
    const hidden = await authFetch(`/api/v1/cards/${fixture.cardId}`, {}, viewer.cookie);
    expect(hidden.status).toBe(403);
  });
});
