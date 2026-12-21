import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { runPalmaresSweep } from '@hexamap/api/services/palmares-scheduler';
import { settleTheme, settleWeek } from '@hexamap/api/services/palmares-settlement';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  addWeeks,
  type Category,
  currentWeekLabel,
  isoWeekRange,
  tableauSignature,
} from '@hexamap/shared';
import { installFailOnInsertTrigger } from './helpers/sql-failure-trigger';

const db = createDb(process.env.DATABASE_URL ?? '');
const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const regionI = `${prefix}-RI`;
const regionI2 = `${prefix}-RI2`;
const regionX = `${prefix}-RX`;
const departementA = `${prefix}-DA`;
const departementA2 = `${prefix}-DA2`;
const departementA3 = `${prefix}-DA3`;
const communeCode = `${prefix}-C01`;
const seeded = {
  regionCodes: [regionI, regionI2, regionX],
  departementCodes: [departementA, departementA2, departementA3],
  odonymeId: '',
};

const createdUserIds: string[] = [];
const themeLabels = new Set<string>();
const settlementLabels = new Set<string>();

const THEME_CONSTRAINTS = [
  { slot: 'REGION', letters: ['I'] },
  { slot: 'DEPARTEMENT', letters: ['A'] },
] as const;

interface CardSet {
  region: string;
  departement: string;
  commune: string;
  rue: string;
}

interface Scores {
  region: number;
  departement: number;
  commune: number;
  rue: number;
}

interface CreatedTableau {
  id: string;
  total: number;
}

function rangeOf(label: string): { start: Date; end: Date } {
  const year = Number(label.slice(0, 4));
  const week = Number(label.slice(6));
  const range = isoWeekRange({ year, week });
  if (range === null) throw new Error(`semaine attendue valide : ${label}`);
  return range;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<{ cookie: string; userId: string }> {
  const email = `palmares-theme-settle-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-pts-${crypto.randomUUID().slice(0, 6)}`,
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
  for (const [code, nom] of [
    [regionI, `Île-de-France ${prefix}`],
    [regionI2, `Indre ${prefix}`],
    [regionX, `Xylophonie ${prefix}`],
  ] as const) {
    await db.insertInto('ref_regions').values({ code, nom }).execute();
  }

  for (const [code, nom] of [
    [departementA, `Ain ${prefix}`],
    [departementA2, `Aisne ${prefix}`],
    [departementA3, `Allier ${prefix}`],
  ] as const) {
    await db
      .insertInto('ref_departements')
      .values({ code, nom, code_region: regionI, population: 1_000_000 })
      .execute();
  }

  await db
    .insertInto('ref_communes')
    .values({
      code_insee: communeCode,
      nom: `Commune ${prefix}`,
      code_departement: departementA,
      code_region: regionI,
      population: 10_000,
      rarete: 'COMMUNE',
      score_base: 100,
    })
    .execute();

  const odonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-rue-palmares-theme-settle`.toLowerCase(),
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
    .values({ code_insee: communeCode, odonyme_id: seeded.odonymeId })
    .execute();
}

async function insertCard(
  userId: string,
  category: Category,
  refCode: string,
  score: number,
): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCode,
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
  options: { region?: string; scores?: Scores } = {},
): Promise<CardSet> {
  const scores = options.scores ?? { region: 200, departement: 400, commune: 600, rue: 800 };
  const [region, departement, commune, rue] = await Promise.all([
    insertCard(userId, 'REGION', options.region ?? regionI, scores.region),
    insertCard(userId, 'DEPARTEMENT', departementA, scores.departement),
    insertCard(userId, 'COMMUNE', communeCode, scores.commune),
    insertCard(userId, 'RUE', seeded.odonymeId, scores.rue),
  ]);
  return { region, departement, commune, rue };
}

async function submitTableau(cookie: string, cards: CardSet): Promise<CreatedTableau> {
  const res = await authFetch(
    '/api/v1/tableaux',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Thème du Palmarès',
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

async function forceCreatedAt(tableauId: string, date: Date): Promise<void> {
  await db.updateTable('tableaux').set({ created_at: date }).where('id', '=', tableauId).execute();
}

async function playerInWeek(
  label: string,
  scores: Scores,
  options: { region?: string } = {},
): Promise<{ userId: string; tableau: CreatedTableau; cookie: string }> {
  const { cookie, userId } = await signUp();
  const cards = await insertCardSet(userId, { ...options, scores });
  const tableau = await submitTableau(cookie, cards);
  await forceCreatedAt(tableau.id, new Date(rangeOf(label).start.getTime() + 3_600_000));
  return { userId, tableau, cookie };
}

async function insertTheme(label: string): Promise<void> {
  themeLabels.add(label);
  await db
    .insertInto('palmares_themes')
    .values({ period_label: label, constraints: THEME_CONSTRAINTS })
    .onConflict((oc) => oc.column('period_label').doUpdateSet({ constraints: THEME_CONSTRAINTS }))
    .execute();
}

function compositionSignature(): string {
  return tableauSignature([
    { category: 'REGION', ref_code: regionI, rarity: 'COMMUNE' },
    { category: 'DEPARTEMENT', ref_code: departementA, rarity: 'COMMUNE' },
    { category: 'COMMUNE', ref_code: communeCode, rarity: 'COMMUNE' },
    { category: 'RUE', ref_code: seeded.odonymeId, rarity: 'COMMUNE' },
  ]);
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

async function ledgerOf(userId: string): Promise<{ reason: string; delta: number }[]> {
  return db
    .selectFrom('currency_ledger')
    .select(['reason', 'delta'])
    .where('user_id', '=', userId)
    .execute();
}

async function badgesOf(userId: string): Promise<
  {
    period_kind: string;
    period_label: string;
    badge_key: string;
    source_tableau_id: string | null;
    source_card_id: string | null;
  }[]
> {
  return db
    .selectFrom('user_badges')
    .select(['period_kind', 'period_label', 'badge_key', 'source_tableau_id', 'source_card_id'])
    .where('user_id', '=', userId)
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

async function readFragments(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_patrimoine')
    .select('fragments')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.fragments ?? 0;
}

async function themeGrantsOf(userId: string): Promise<{ day: string; source: string }[]> {
  return db
    .selectFrom('user_patrimoine_grants')
    .select(['source', sql<string>`day::text`.as('day')])
    .where('user_id', '=', userId)
    .execute();
}

async function readCrown(userId: string): Promise<string | null> {
  const row = await db
    .selectFrom('tableau_compositions')
    .select('last_crowned_period')
    .where('user_id', '=', userId)
    .where('signature', '=', compositionSignature())
    .executeTakeFirst();
  return row?.last_crowned_period ?? null;
}

async function themeSettlements(label: string) {
  return db
    .selectFrom('palmares_settlements')
    .select(['winners', 'period_kind'])
    .where('period_kind', '=', 'THEME')
    .where('period_label', '=', label)
    .execute();
}

async function themeRows(label: string): Promise<number> {
  const rows = await db
    .selectFrom('palmares_themes')
    .select('period_label')
    .where('period_label', '=', label)
    .execute();
  return rows.length;
}

const PODIUM_SCORES: Scores[] = [
  { region: 200, departement: 400, commune: 600, rue: 800 },
  { region: 300, departement: 500, commune: 700, rue: 900 },
  { region: 400, departement: 600, commune: 800, rue: 1000 },
];

beforeAll(async () => {
  await runMigrations(db);
  await seedReference();
});

afterAll(async () => {
  const labels = [...settlementLabels];
  if (labels.length > 0) {
    await db.deleteFrom('palmares_settlements').where('period_label', 'in', labels).execute();
  }
  await db.deleteFrom('palmares_settlements').where('period_label', 'like', '2001-%').execute();
  await db.deleteFrom('palmares_settlements').where('period_label', 'like', '2003-%').execute();
  const themes = [...themeLabels];
  if (themes.length > 0) {
    await db.deleteFrom('palmares_themes').where('period_label', 'in', themes).execute();
  }
  await db.deleteFrom('palmares_themes').where('period_label', 'like', '2001-%').execute();
  await db.deleteFrom('palmares_themes').where('period_label', 'like', '2003-%').execute();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user_badges').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('currency_ledger').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('user_scratch_charges').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('tableau_compositions').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('tableaux').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  if (seeded.odonymeId !== '') {
    await db.deleteFrom('commune_odonymes').where('odonyme_id', '=', seeded.odonymeId).execute();
    await db.deleteFrom('ref_odonymes').where('id', '=', seeded.odonymeId).execute();
  }
  await db.deleteFrom('ref_communes').where('code_insee', '=', communeCode).execute();
  await db.deleteFrom('ref_departements').where('code', 'in', seeded.departementCodes).execute();
  await db.deleteFrom('ref_regions').where('code', 'in', seeded.regionCodes).execute();
  await db.destroy();
});

describe('Phase 3 — règlement THEME', () => {
  it('paie le podium majoré, badge THEME, couronne et exclut les non-qualifiés', async () => {
    const label = '2096-W10';
    settlementLabels.add(label);
    await insertTheme(label);

    const qualified = await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(label, scores)));
    const outsider = await playerInWeek(
      label,
      { region: 9000, departement: 9000, commune: 9000, rue: 9000 },
      { region: regionX },
    );

    const weeklyEcus = [
      await readConfigNumber('PALMARES_WEEKLY_ECUS_1'),
      await readConfigNumber('PALMARES_WEEKLY_ECUS_2'),
      await readConfigNumber('PALMARES_WEEKLY_ECUS_3'),
    ];
    const themeEcusBonus = await readConfigNumber('PALMARES_THEME_ECUS_BONUS');
    const weeklyCharges = [
      await readConfigNumber('PALMARES_WEEKLY_CHARGES_1'),
      await readConfigNumber('PALMARES_WEEKLY_CHARGES_2'),
    ];
    const themeChargesBonus = await readConfigNumber('PALMARES_THEME_CHARGES_BONUS');
    expect(weeklyEcus).toEqual([60, 30, 10]);
    expect(themeEcusBonus).toBe(15);
    expect(weeklyCharges).toEqual([3, 1]);
    expect(themeChargesBonus).toBe(1);

    const expectedEcus = [
      (weeklyEcus[0] ?? 0) + themeEcusBonus,
      (weeklyEcus[1] ?? 0) + themeEcusBonus,
      (weeklyEcus[2] ?? 0) + themeEcusBonus,
    ];
    const expectedCharges = [
      (weeklyCharges[0] ?? 0) + themeChargesBonus,
      (weeklyCharges[1] ?? 0) + themeChargesBonus,
      themeChargesBonus,
    ];
    expect(expectedEcus).toEqual([75, 45, 25]);
    expect(expectedCharges).toEqual([4, 2, 1]);

    const currencyBefore = new Map<string, number>();
    for (const player of [...qualified, outsider]) {
      currencyBefore.set(player.userId, await readCurrency(player.userId));
    }

    const outcome = await settleTheme(db, label);
    expect(outcome).toEqual({ settled: true, kind: 'THEME', label, winners: 3 });

    const settlements = await themeSettlements(label);
    expect(settlements).toHaveLength(1);
    const winners = settlements[0]?.winners as {
      rank: number;
      userId: string;
      tableauId: string;
      score: number;
    }[];
    const ranked = [...qualified].sort((a, b) => b.tableau.total - a.tableau.total);
    expect(winners.map((winner) => winner.userId)).toEqual(ranked.map((player) => player.userId));
    expect(winners.map((winner) => winner.rank)).toEqual([1, 2, 3]);
    expect(winners.map((winner) => winner.tableauId)).toEqual(
      ranked.map((player) => player.tableau.id),
    );

    const badgeKeys = ['OR', 'ARGENT', 'BRONZE'];
    for (const [index, player] of ranked.entries()) {
      const ledger = await ledgerOf(player.userId);
      const themeEntries = ledger.filter((entry) => entry.reason === `PALMARES_THEME:${label}`);
      expect(themeEntries).toHaveLength(1);
      expect(themeEntries[0]?.delta).toBe(expectedEcus[index] ?? 0);
      expect((await readCurrency(player.userId)) - (currencyBefore.get(player.userId) ?? 0)).toBe(
        expectedEcus[index] ?? 0,
      );
      expect(await bonusOf(player.userId)).toBe(expectedCharges[index] ?? 0);

      const badges = await badgesOf(player.userId);
      expect(badges).toHaveLength(1);
      expect(badges[0]?.period_kind).toBe('THEME');
      expect(badges[0]?.period_label).toBe(label);
      expect(badges[0]?.badge_key).toBe(badgeKeys[index] ?? '');
      expect(badges[0]?.source_tableau_id).toBe(player.tableau.id);
      expect(badges[0]?.source_card_id).toBeNull();
      expect(await readCrown(player.userId)).toBe(label);
    }

    const outsiderLedger = await ledgerOf(outsider.userId);
    expect(
      outsiderLedger.filter((entry) => entry.reason === `PALMARES_THEME:${label}`),
    ).toHaveLength(0);
    expect(await badgesOf(outsider.userId)).toHaveLength(0);
    expect(await bonusOf(outsider.userId)).toBe(0);
    expect(await readCurrency(outsider.userId)).toBe(currencyBefore.get(outsider.userId) ?? 0);
    expect(await readCrown(outsider.userId)).toBeNull();
  });

  it('crédite un fragment à chaque ex æquo de la 1re place, une seule fois par règlement', async () => {
    const label = '2096-W15';
    settlementLabels.add(label);
    await insertTheme(label);

    const topScores: Scores = { region: 400, departement: 600, commune: 800, rue: 1000 };
    const leaders = await Promise.all([
      playerInWeek(label, topScores),
      playerInWeek(label, topScores),
      playerInWeek(label, topScores),
      playerInWeek(label, topScores),
    ]);
    const runnerUp = await playerInWeek(label, PODIUM_SCORES[0] ?? topScores);
    const weekDay = rangeOf(label).start.toISOString().slice(0, 10);

    const outcome = await settleTheme(db, label);
    expect(outcome).toEqual({ settled: true, kind: 'THEME', label, winners: 3 });

    for (const leader of leaders) {
      expect(await readFragments(leader.userId)).toBe(1);
      expect(await themeGrantsOf(leader.userId)).toEqual([{ day: weekDay, source: 'THEME' }]);
    }
    expect(await readFragments(runnerUp.userId)).toBe(0);
    expect(await themeGrantsOf(runnerUp.userId)).toHaveLength(0);

    const replay = await settleTheme(db, label);
    expect(replay).toEqual({ settled: false, kind: 'THEME', label, winners: 0 });
    for (const leader of leaders) {
      expect(await readFragments(leader.userId)).toBe(1);
      expect(await themeGrantsOf(leader.userId)).toHaveLength(1);
    }
    expect(await readFragments(runnerUp.userId)).toBe(0);
  });

  it('échec de crédit d’un fragment : le règlement est annulé puis retenté sans perte ni double crédit', async () => {
    const label = '2096-W16';
    settlementLabels.add(label);
    await insertTheme(label);

    const topScores: Scores = { region: 400, departement: 600, commune: 800, rue: 1000 };
    const leaders = await Promise.all([
      playerInWeek(label, topScores),
      playerInWeek(label, topScores),
      playerInWeek(label, topScores),
    ]);
    const weekDay = rangeOf(label).start.toISOString().slice(0, 10);
    const barred = leaders[1];
    if (!barred) throw new Error('leader attendu');

    const cleanup = await installFailOnInsertTrigger(db, {
      name: `palmares_theme_patrimoine_${prefix}`,
      table: 'user_patrimoine_grants',
      column: 'user_id',
      value: barred.userId,
    });
    try {
      let caught: unknown;
      try {
        await settleTheme(db, label);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);

      // Tout le règlement est annulé : aucun leader n'a de fragment, de solde
      // ni de badge tant que la période n'est pas reprise en entier.
      expect(await themeSettlements(label)).toHaveLength(0);
      for (const leader of leaders) {
        expect(await readFragments(leader.userId)).toBe(0);
        expect(await themeGrantsOf(leader.userId)).toHaveLength(0);
        expect(
          (await ledgerOf(leader.userId)).filter((entry) => entry.reason.startsWith('PALMARES')),
        ).toHaveLength(0);
        expect(await badgesOf(leader.userId)).toHaveLength(0);
        expect(await readCrown(leader.userId)).toBeNull();
      }
    } finally {
      await cleanup();
    }

    const retry = await settleTheme(db, label);
    expect(retry).toEqual({ settled: true, kind: 'THEME', label, winners: 3 });
    expect(await themeSettlements(label)).toHaveLength(1);
    const balances = await Promise.all(leaders.map((leader) => readCurrency(leader.userId)));
    for (const leader of leaders) {
      expect(await readFragments(leader.userId)).toBe(1);
      expect(await themeGrantsOf(leader.userId)).toEqual([{ day: weekDay, source: 'THEME' }]);
      expect(
        (await ledgerOf(leader.userId)).filter(
          (entry) => entry.reason === `PALMARES_THEME:${label}`,
        ),
      ).toHaveLength(1);
      expect(await badgesOf(leader.userId)).toHaveLength(1);
      expect(await readCrown(leader.userId)).toBe(label);
    }

    const replay = await settleTheme(db, label);
    expect(replay).toEqual({ settled: false, kind: 'THEME', label, winners: 0 });
    for (const [index, leader] of leaders.entries()) {
      expect(await readFragments(leader.userId)).toBe(1);
      expect(await themeGrantsOf(leader.userId)).toHaveLength(1);
      expect(await readCurrency(leader.userId)).toBe(balances[index] ?? 0);
    }
  });

  it('est idempotent : un second appel ne double ni le solde ni les lignes', async () => {
    const label = '2096-W11';
    settlementLabels.add(label);
    await insertTheme(label);
    const podium = await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(label, scores)));

    const first = await settleTheme(db, label);
    expect(first.settled).toBe(true);
    expect(first.winners).toBe(3);

    const balances = await Promise.all(podium.map((player) => readCurrency(player.userId)));
    const badgeCounts = await Promise.all(
      podium.map(async (player) => (await badgesOf(player.userId)).length),
    );
    const ledgerCounts = await Promise.all(
      podium.map(async (player) => (await ledgerOf(player.userId)).length),
    );

    const second = await settleTheme(db, label);
    expect(second).toEqual({ settled: false, kind: 'THEME', label, winners: 0 });

    expect(await themeSettlements(label)).toHaveLength(1);
    for (const [index, player] of podium.entries()) {
      expect(await readCurrency(player.userId)).toBe(balances[index] ?? 0);
      expect((await badgesOf(player.userId)).length).toBe(badgeCounts[index] ?? 0);
      expect((await ledgerOf(player.userId)).length).toBe(ledgerCounts[index] ?? 0);
      expect(
        (await ledgerOf(player.userId)).filter(
          (entry) => entry.reason === `PALMARES_THEME:${label}`,
        ),
      ).toHaveLength(1);
    }
  });

  it('sans thème stocké : aucun règlement, aucune écriture, aucun solde ne bouge', async () => {
    const label = '2096-W12';
    settlementLabels.add(label);
    await db.deleteFrom('palmares_themes').where('period_label', '=', label).execute();
    const podium = await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(label, scores)));
    const balances = await Promise.all(podium.map((player) => readCurrency(player.userId)));

    const outcome = await settleTheme(db, label);

    expect(outcome).toEqual({ settled: false, kind: 'THEME', label, winners: 0 });
    expect(await themeSettlements(label)).toHaveLength(0);
    expect(await themeRows(label)).toBe(0);
    for (const [index, player] of podium.entries()) {
      expect(await readCurrency(player.userId)).toBe(balances[index] ?? 0);
      expect(
        (await ledgerOf(player.userId)).filter((entry) => entry.reason.startsWith('PALMARES')),
      ).toHaveLength(0);
      expect(await badgesOf(player.userId)).toHaveLength(0);
      expect(await bonusOf(player.userId)).toBe(0);
    }
  });

  it('sous PALMARES_MIN_ENTRIES : clôture vide, sans paiement ni badge', async () => {
    const label = '2096-W13';
    settlementLabels.add(label);
    await insertTheme(label);
    const players = await Promise.all([
      playerInWeek(label, { region: 200, departement: 400, commune: 600, rue: 800 }),
      playerInWeek(label, { region: 300, departement: 500, commune: 700, rue: 900 }),
    ]);
    const balances = await Promise.all(players.map((player) => readCurrency(player.userId)));

    const outcome = await settleTheme(db, label);

    expect(outcome).toEqual({ settled: true, kind: 'THEME', label, winners: 0 });
    const settlements = await themeSettlements(label);
    expect(settlements).toHaveLength(1);
    expect(settlements[0]?.winners).toEqual([]);
    for (const [index, player] of players.entries()) {
      expect(await readCurrency(player.userId)).toBe(balances[index] ?? 0);
      expect(
        (await ledgerOf(player.userId)).filter((entry) => entry.reason.startsWith('PALMARES')),
      ).toHaveLength(0);
      expect(await badgesOf(player.userId)).toHaveLength(0);
      expect(await bonusOf(player.userId)).toBe(0);
      expect(await readFragments(player.userId)).toBe(0);
      expect(await themeGrantsOf(player.userId)).toHaveLength(0);
    }
  });

  it('payouts désactivés : badges et couronne posés, ni écus ni charges', async () => {
    const label = '2096-W14';
    settlementLabels.add(label);
    await insertTheme(label);
    const podium = await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(label, scores)));
    const balances = await Promise.all(podium.map((player) => readCurrency(player.userId)));

    await db
      .updateTable('game_config')
      .set({ value: false })
      .where('key', '=', 'PALMARES_PAYOUTS_ENABLED')
      .execute();
    try {
      const outcome = await settleTheme(db, label);
      expect(outcome).toEqual({ settled: true, kind: 'THEME', label, winners: 3 });

      const ranked = [...podium].sort((a, b) => b.tableau.total - a.tableau.total);
      for (const [index, player] of ranked.entries()) {
        expect(await readCurrency(player.userId)).toBe(balances[podium.indexOf(player)] ?? 0);
        expect(
          (await ledgerOf(player.userId)).filter((entry) => entry.reason.startsWith('PALMARES')),
        ).toHaveLength(0);
        expect(await bonusOf(player.userId)).toBe(0);
        expect((await badgesOf(player.userId)).map((badge) => badge.badge_key)).toEqual([
          ['OR', 'ARGENT', 'BRONZE'][index] ?? '',
        ]);
        expect(await readCrown(player.userId)).toBe(label);
      }
    } finally {
      await db
        .updateTable('game_config')
        .set({ value: true })
        .where('key', '=', 'PALMARES_PAYOUTS_ENABLED')
        .execute();
    }
  });
});

describe('Phase 3 — ordonnanceur du thème', () => {
  it('règle WEEK puis THEME sur la même semaine sans exclusion mutuelle, et la relecture garde les gagnants', async () => {
    const label = '2003-W10';
    const nextWeek = addWeeks(label, 1);
    const now = new Date(rangeOf(nextWeek).start.getTime() + 12 * 3_600_000);
    const currentWeek = currentWeekLabel(now);
    expect(currentWeek).toBe(nextWeek);
    themeLabels.add(currentWeek);
    await insertTheme(label);

    const players = await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(label, scores)));
    const ranked = [...players].sort((a, b) => b.tableau.total - a.tableau.total);
    const reader = players[0]?.cookie;
    if (!reader) throw new Error('joueur attendu');

    const result = await runPalmaresSweep({ db, now });
    expect(result.locked).toBe(true);
    expect(result.weeksSettled).toBeGreaterThanOrEqual(1);
    expect(result.themesSettled).toBeGreaterThanOrEqual(1);

    const settlements = await db
      .selectFrom('palmares_settlements')
      .select(['period_kind', 'winners'])
      .where('period_label', '=', label)
      .orderBy('period_kind')
      .execute();
    expect(settlements.map((row) => row.period_kind)).toEqual(['THEME', 'WEEK']);
    for (const settlement of settlements) {
      const winners = settlement.winners as {
        rank: number;
        userId: string;
        tableauId: string;
        score: number;
      }[];
      expect(winners.map((winner) => winner.rank)).toEqual([1, 2, 3]);
      expect(winners.map((winner) => winner.userId)).toEqual(ranked.map((player) => player.userId));
      expect(winners.map((winner) => winner.tableauId)).toEqual(
        ranked.map((player) => player.tableau.id),
      );
    }

    const badgeKeys = ['OR', 'ARGENT', 'BRONZE'];
    const weeklyEcus = [60, 30, 10];
    const themeEcus = [75, 45, 25];
    const expectedCharges = [7, 3, 1];
    for (const [index, player] of ranked.entries()) {
      const ledger = await ledgerOf(player.userId);
      const weekEntries = ledger.filter((entry) => entry.reason === `PALMARES_WEEK:${label}`);
      const themeEntries = ledger.filter((entry) => entry.reason === `PALMARES_THEME:${label}`);
      expect(weekEntries).toHaveLength(1);
      expect(weekEntries[0]?.delta).toBe(weeklyEcus[index] ?? 0);
      expect(themeEntries).toHaveLength(1);
      expect(themeEntries[0]?.delta).toBe(themeEcus[index] ?? 0);
      expect(await bonusOf(player.userId)).toBe(expectedCharges[index] ?? 0);

      const badges = await badgesOf(player.userId);
      expect(badges).toHaveLength(2);
      expect(badges.map((badge) => badge.period_kind).sort()).toEqual(['THEME', 'WEEK']);
      for (const badge of badges) {
        expect(badge.period_label).toBe(label);
        expect(badge.badge_key).toBe(badgeKeys[index] ?? '');
        expect(badge.source_tableau_id).toBe(player.tableau.id);
      }
      expect(await readCrown(player.userId)).toBe(label);
    }

    // La relecture d'une semaine déjà réglée retrouve ses gagnants malgré la
    // couronne posée pendant son propre règlement.
    for (const query of [`?year=2003&week=10`, `?period=theme&year=2003&week=10`]) {
      const res = await authFetch(`/api/v1/palmares${query}`, {}, reader);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        items: { tableauId: string; player: { id: string } }[];
        total: number;
      };
      expect(body.total).toBe(3);
      expect(body.items.map((item) => item.tableauId)).toEqual(
        ranked.map((player) => player.tableau.id),
      );
    }
  });

  it('règlement THEME puis WEEK dans l’ordre inverse : mêmes podiums, idempotence préservée', async () => {
    const label = '2096-W21';
    settlementLabels.add(label);
    await insertTheme(label);
    const players = await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(label, scores)));
    const ranked = [...players].sort((a, b) => b.tableau.total - a.tableau.total);

    const themeFirst = await settleTheme(db, label);
    expect(themeFirst).toEqual({ settled: true, kind: 'THEME', label, winners: 3 });
    const weekAfter = await settleWeek(db, label);
    expect(weekAfter).toEqual({ settled: true, kind: 'WEEK', label, winners: 3 });

    const weekAgain = await settleWeek(db, label);
    const themeAgain = await settleTheme(db, label);
    expect(weekAgain).toEqual({ settled: false, kind: 'WEEK', label, winners: 0 });
    expect(themeAgain).toEqual({ settled: false, kind: 'THEME', label, winners: 0 });

    const settlements = await db
      .selectFrom('palmares_settlements')
      .select(['period_kind', 'winners'])
      .where('period_label', '=', label)
      .orderBy('period_kind')
      .execute();
    expect(settlements.map((row) => row.period_kind)).toEqual(['THEME', 'WEEK']);
    for (const settlement of settlements) {
      const winners = settlement.winners as { userId: string; tableauId: string }[];
      expect(winners.map((winner) => winner.userId)).toEqual(ranked.map((player) => player.userId));
      expect(winners.map((winner) => winner.tableauId)).toEqual(
        ranked.map((player) => player.tableau.id),
      );
    }

    for (const player of ranked) {
      const ledger = await ledgerOf(player.userId);
      expect(ledger.filter((entry) => entry.reason === `PALMARES_WEEK:${label}`)).toHaveLength(1);
      expect(ledger.filter((entry) => entry.reason === `PALMARES_THEME:${label}`)).toHaveLength(1);
      expect(await badgesOf(player.userId)).toHaveLength(2);
      expect(await readCrown(player.userId)).toBe(label);
    }
  });

  it('une couronne antérieure (S-1) exclut toujours des règlements WEEK et THEME de S', async () => {
    const label = '2096-W22';
    settlementLabels.add(label);
    await insertTheme(label);
    const players = await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(label, scores)));
    const crowned = await playerInWeek(label, {
      region: 2000,
      departement: 2000,
      commune: 2000,
      rue: 2000,
    });
    const previous = addWeeks(label, -1);
    await db
      .updateTable('tableau_compositions')
      .set({ last_crowned_period: previous })
      .where('user_id', '=', crowned.userId)
      .where('signature', '=', compositionSignature())
      .execute();

    const weekOutcome = await settleWeek(db, label);
    const themeOutcome = await settleTheme(db, label);
    expect(weekOutcome).toEqual({ settled: true, kind: 'WEEK', label, winners: 3 });
    expect(themeOutcome).toEqual({ settled: true, kind: 'THEME', label, winners: 3 });

    const ranked = [...players].sort((a, b) => b.tableau.total - a.tableau.total);
    const settlements = await db
      .selectFrom('palmares_settlements')
      .select(['period_kind', 'winners'])
      .where('period_label', '=', label)
      .execute();
    expect(settlements).toHaveLength(2);
    for (const settlement of settlements) {
      const winners = settlement.winners as { userId: string; tableauId: string }[];
      expect(winners.map((winner) => winner.userId)).toEqual(ranked.map((player) => player.userId));
      expect(winners.map((winner) => winner.userId)).not.toContain(crowned.userId);
      expect(winners.map((winner) => winner.tableauId)).not.toContain(crowned.tableau.id);
    }
    expect(await badgesOf(crowned.userId)).toHaveLength(0);
    expect(
      (await ledgerOf(crowned.userId)).filter((entry) => entry.reason.startsWith('PALMARES')),
    ).toHaveLength(0);
    expect(await readCrown(crowned.userId)).toBe(previous);
  });

  it('assure le thème courant, règle une semaine passée avec thème, jamais sans thème', async () => {
    await db.deleteFrom('palmares_settlements').where('period_label', 'like', '2001-%').execute();
    await db.deleteFrom('palmares_themes').where('period_label', 'like', '2001-%').execute();

    const now = new Date('2001-06-11T12:00:00.000Z');
    const currentWeek = currentWeekLabel(now);
    const pastWithTheme = addWeeks(currentWeek, -2);
    const pastWithoutTheme = addWeeks(currentWeek, -3);
    themeLabels.add(currentWeek);
    themeLabels.add(pastWithTheme);
    themeLabels.add(pastWithoutTheme);
    settlementLabels.add(pastWithTheme);
    settlementLabels.add(pastWithoutTheme);

    await insertTheme(pastWithTheme);
    await db.deleteFrom('palmares_themes').where('period_label', '=', pastWithoutTheme).execute();
    await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(pastWithTheme, scores)));
    await Promise.all(PODIUM_SCORES.map((scores) => playerInWeek(pastWithoutTheme, scores)));

    const result = await runPalmaresSweep({ db, now });

    expect(result.locked).toBe(true);
    expect(result.themesSettled).toBeGreaterThanOrEqual(1);
    expect((await themeSettlements(pastWithTheme)).length).toBe(1);
    expect(await themeSettlements(pastWithoutTheme)).toHaveLength(0);
    expect(await themeRows(currentWeek), 'Le thème de la semaine courante est créé.').toBe(1);
    expect(await themeRows(pastWithoutTheme), 'Aucun rattrapage rétroactif.').toBe(0);
  });
});
