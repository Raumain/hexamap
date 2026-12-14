import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import {
  addWeeks,
  type Category,
  isoWeekLabel,
  isoWeekOf,
  isoWeekRange,
  PALMARES_THEME_SLOTS,
  PALMARES_THEME_THRESHOLDS,
  palmaresThemeInitialOfName,
  tableauSignature,
} from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');
const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const regionI = `${prefix}-RI`;
const regionX = `${prefix}-RX`;
const regionZ = `${prefix}-RZ`;
const departementA = `${prefix}-DA`;
const departementB = `${prefix}-DB`;
const departementC = `${prefix}-DC`;
const communeCodes = Array.from(
  { length: 30 },
  (_, index) => `${prefix}-C${String(index).padStart(2, '0')}`,
);
const communeCode = communeCodes[0] ?? `${prefix}-C00`;
const seeded = {
  odonymeId: '',
  regionCodes: [regionI, regionX, regionZ],
  departementCodes: [departementA, departementB, departementC],
  communeCodes,
};

const createdUserIds: string[] = [];
const themeLabels = new Set<string>();

const REQUIRED_ROWS: Record<string, string> = {
  REGION: 'regionCardId',
  DEPARTEMENT: 'departementCardId',
  COMMUNE: 'communeCardId',
  RUE: 'rueCardId',
};

interface CardSet {
  region: string;
  departement: string;
  commune: string;
  rue: string;
}

interface ThemeConstraint {
  slot: string;
  letters: string[];
}

interface ThemeItem {
  rank: number;
  tableauId: string;
  score: number;
  yours: boolean;
  player: { id: string; pseudo: string };
}

interface PalmaresThemeBody {
  period: string;
  week: string;
  weekStart: string;
  weekEnd: string;
  day: string | null;
  current: boolean;
  theme: { constraints: ThemeConstraint[] } | null;
  total: number;
  items: ThemeItem[];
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
  const email = `palmares-theme-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-pt-${crypto.randomUUID().slice(0, 6)}`,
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
    [regionX, `Xylophonie ${prefix}`],
    [regionZ, `Zélande ${prefix}`],
  ] as const) {
    await db.insertInto('ref_regions').values({ code, nom }).execute();
  }

  for (const [code, nom, codeRegion] of [
    [departementA, `Ain ${prefix}`, regionZ],
    [departementB, `Bouches-du-Rhône ${prefix}`, regionI],
    [departementC, `Corse ${prefix}`, regionI],
  ] as const) {
    await db
      .insertInto('ref_departements')
      .values({ code, nom, code_region: codeRegion, population: 1_000_000 })
      .execute();
  }

  for (const [index, codeInsee] of communeCodes.entries()) {
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: codeInsee,
        nom: `Commune C${String(index).padStart(2, '0')} ${prefix}`,
        code_departement: departementA,
        code_region: regionZ,
        population: 10_000,
        rarete: 'COMMUNE',
        score_base: 100,
      })
      .execute();
  }

  const odonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-rue-palmares-theme`.toLowerCase(),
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
  options: {
    region?: string;
    departement?: string;
    commune?: string;
    scores?: { region: number; departement: number; commune: number; rue: number };
  } = {},
): Promise<CardSet> {
  const scores = options.scores ?? { region: 300, departement: 500, commune: 700, rue: 900 };
  const [region, departement, commune, rue] = await Promise.all([
    insertCard(userId, 'REGION', options.region ?? regionI, scores.region),
    insertCard(userId, 'DEPARTEMENT', options.departement ?? departementA, scores.departement),
    insertCard(userId, 'COMMUNE', options.commune ?? communeCode, scores.commune),
    insertCard(userId, 'RUE', seeded.odonymeId, scores.rue),
  ]);
  return { region, departement, commune, rue };
}

async function submitTableau(
  cookie: string,
  cards: CardSet,
  name: string,
): Promise<{ id: string; total: number }> {
  const body: Record<string, unknown> = { name };
  for (const [category, field] of Object.entries(REQUIRED_ROWS)) {
    const value = cards[category.toLowerCase() as keyof CardSet];
    body[field] = value;
  }
  const res = await authFetch(
    '/api/v1/tableaux',
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    cookie,
  );
  expect(res.status).toBe(201);
  const payload = (await res.json()) as { tableau: { id: string; total: number } };
  return payload.tableau;
}

async function forceCreatedAt(tableauId: string, date: Date): Promise<void> {
  await db.updateTable('tableaux').set({ created_at: date }).where('id', '=', tableauId).execute();
}

async function getPalmares(cookie: string | undefined, query = ''): Promise<Response> {
  return authFetch(`/api/v1/palmares${query}`, {}, cookie);
}

async function readBody(res: Response): Promise<PalmaresThemeBody> {
  expect(res.status).toBe(200);
  return (await res.json()) as PalmaresThemeBody;
}

async function insertTheme(label: string, constraints: ThemeConstraint[]): Promise<void> {
  themeLabels.add(label);
  await db
    .insertInto('palmares_themes')
    .values({ period_label: label, constraints })
    .onConflict((oc) => oc.column('period_label').doUpdateSet({ constraints }))
    .execute();
}

async function countThemeRows(label: string): Promise<number> {
  const rows = await db
    .selectFrom('palmares_themes')
    .select('period_label')
    .where('period_label', '=', label)
    .execute();
  return rows.length;
}

type ThemeSlot = (typeof PALMARES_THEME_SLOTS)[number];

async function namesOfSlot(slot: ThemeSlot): Promise<string[]> {
  const rows =
    slot === 'REGION'
      ? await db.selectFrom('ref_regions').select('nom').execute()
      : slot === 'DEPARTEMENT'
        ? await db.selectFrom('ref_departements').select('nom').execute()
        : await db.selectFrom('ref_communes').select('nom').execute();
  return rows.map((row) => row.nom);
}

async function expectConstraintRespectsThreshold(constraint: ThemeConstraint): Promise<void> {
  expect(PALMARES_THEME_SLOTS as readonly string[]).toContain(constraint.slot);
  expect(constraint.letters.length).toBeGreaterThanOrEqual(1);
  expect(constraint.letters.length).toBeLessThanOrEqual(2);
  expect(new Set(constraint.letters).size).toBe(constraint.letters.length);
  for (const letter of constraint.letters) {
    expect(letter).toMatch(/^[A-Z]$/);
  }

  const slot = constraint.slot as ThemeSlot;
  const counts = new Map<string, number>();
  for (const name of await namesOfSlot(slot)) {
    const initial = palmaresThemeInitialOfName(name);
    if (initial !== null) counts.set(initial, (counts.get(initial) ?? 0) + 1);
  }
  const threshold = PALMARES_THEME_THRESHOLDS[slot];
  const total = constraint.letters.reduce((sum, letter) => sum + (counts.get(letter) ?? 0), 0);
  expect(total).toBeGreaterThanOrEqual(threshold);
  if (constraint.letters.length === 2) {
    const first = constraint.letters[0] ?? '';
    expect(counts.get(first) ?? 0).toBeLessThan(threshold);
  }
}

function weekInstant(label: string, minutes: number): Date {
  const { start } = rangeOf(label);
  return new Date(start.getTime() + minutes * 60_000);
}

function queryFor(label: string): string {
  const parsed = /^(\d{4})-W(\d{2})$/.exec(label);
  if (parsed === null) throw new Error(`libellé invalide : ${label}`);
  return `?period=theme&year=${parsed[1]}&week=${Number(parsed[2])}`;
}

beforeAll(async () => {
  await runMigrations(db);
  await seedReference();
});

afterAll(async () => {
  const labels = [...themeLabels];
  if (labels.length > 0) {
    await db.deleteFrom('palmares_themes').where('period_label', 'in', labels).execute();
  }
  if (createdUserIds.length > 0) {
    await db.deleteFrom('tableaux').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  if (seeded.odonymeId !== '') {
    await db.deleteFrom('commune_odonymes').where('odonyme_id', '=', seeded.odonymeId).execute();
    await db.deleteFrom('ref_odonymes').where('id', '=', seeded.odonymeId).execute();
  }
  await db.deleteFrom('ref_communes').where('code_insee', 'in', seeded.communeCodes).execute();
  await db.deleteFrom('ref_departements').where('code', 'in', seeded.departementCodes).execute();
  await db.deleteFrom('ref_regions').where('code', 'in', seeded.regionCodes).execute();
  await db.destroy();
});

describe('Phase 2 — GET /api/v1/palmares?period=theme', () => {
  it('Archi §2.5 — 401 sans cookie, 400 si year sans week, week/day inchangés', async () => {
    const anonymous = await getPalmares(undefined, '?period=theme');
    expect(anonymous.status).toBe(401);
    expect(((await anonymous.json()) as { code: string }).code).toBe('UNAUTHORIZED');

    const { cookie, userId } = await signUp();
    const invalid = await getPalmares(cookie, '?period=theme&year=2002');
    expect(invalid.status).toBe(400);
    expect(((await invalid.json()) as { code: string }).code).toBe('PALMARES_INVALID_WEEK');

    const week = await readBody(await getPalmares(cookie, '?period=week'));
    expect(week.period).toBe('week');
    expect(week.theme).toBeNull();

    const day = await readBody(await getPalmares(cookie, '?period=day'));
    expect(day.period).toBe('day');
    expect(day.theme).toBeNull();
    expect(userId).toBeTruthy();
  });

  it('Archi §2.5 — la semaine courante génère un thème valide, stocké et stable', async () => {
    const { cookie } = await signUp();
    const currentLabel = isoWeekLabel(isoWeekOf(new Date()));
    themeLabels.add(currentLabel);
    await db.deleteFrom('palmares_themes').where('period_label', '=', currentLabel).execute();

    const first = await readBody(await getPalmares(cookie, queryFor(currentLabel)));
    expect(first.period).toBe('theme');
    expect(first.week).toBe(currentLabel);
    expect(first.current).toBe(true);
    expect(first.theme).not.toBeNull();
    expect(first.theme?.constraints.length).toBe(2);

    const constraints = first.theme?.constraints ?? [];
    const slots = constraints.map((constraint) => constraint.slot);
    expect(new Set(slots).size).toBe(2);
    for (const constraint of constraints) {
      await expectConstraintRespectsThreshold(constraint);
    }

    expect(await countThemeRows(currentLabel)).toBe(1);
    const second = await readBody(await getPalmares(cookie, queryFor(currentLabel)));
    expect(second.theme).toEqual(first.theme);
    expect(await countThemeRows(currentLabel)).toBe(1);
  });

  it('Archi §2.5 — qualification exacte : lettre, type, accents, OR, sans contenance géographique', async () => {
    const label = '2002-W20';
    themeLabels.add(label);
    const constraints: ThemeConstraint[] = [
      { slot: 'REGION', letters: ['I'] },
      { slot: 'DEPARTEMENT', letters: ['A', 'B'] },
    ];
    await insertTheme(label, constraints);
    const instant = weekInstant(label, 60);

    const qualifying = await signUp();
    const qualifyingTableau = await submitTableau(
      qualifying.cookie,
      await insertCardSet(qualifying.userId),
      'Conforme accentué',
    );
    await forceCreatedAt(qualifyingTableau.id, instant);

    const wrongLetter = await signUp();
    const wrongLetterTableau = await submitTableau(
      wrongLetter.cookie,
      await insertCardSet(wrongLetter.userId, {
        region: regionX,
        scores: { region: 9000, departement: 9000, commune: 9000, rue: 9000 },
      }),
      'Mauvaise lettre',
    );
    await forceCreatedAt(wrongLetterTableau.id, new Date(instant.getTime() + 60_000));

    const wrongType = await signUp();
    const wrongTypeTableau = await submitTableau(
      wrongType.cookie,
      await insertCardSet(wrongType.userId, {
        departement: departementC,
        scores: { region: 8000, departement: 8000, commune: 8000, rue: 8000 },
      }),
      'Mauvais type',
    );
    await forceCreatedAt(wrongTypeTableau.id, new Date(instant.getTime() + 120_000));

    const orBranch = await signUp();
    const orTableau = await submitTableau(
      orBranch.cookie,
      await insertCardSet(orBranch.userId, {
        departement: departementB,
        scores: { region: 400, departement: 600, commune: 800, rue: 1000 },
      }),
      'Branche B',
    );
    await forceCreatedAt(orTableau.id, new Date(instant.getTime() + 180_000));

    const body = await readBody(await getPalmares(qualifying.cookie, queryFor(label)));
    expect(body.period).toBe('theme');
    expect(body.theme).toEqual({ constraints });
    expect(body.total).toBe(2);
    expect(body.items.map((item) => item.tableauId).sort()).toEqual(
      [qualifyingTableau.id, orTableau.id].sort(),
    );
    expect(body.items.map((item) => item.tableauId)).not.toContain(wrongLetterTableau.id);
    expect(body.items.map((item) => item.tableauId)).not.toContain(wrongTypeTableau.id);

    const mine = body.items.find((item) => item.tableauId === qualifyingTableau.id);
    const other = body.items.find((item) => item.tableauId === orTableau.id);
    expect(mine?.yours).toBe(true);
    expect(other?.yours).toBe(false);
    expect(mine?.score).toBe(qualifyingTableau.total);
    expect(other?.score).toBe(orTableau.total);
    expect(other?.rank).toBe(1);
    expect(mine?.rank).toBe(2);
  });

  it('Archi §2.5 — le filtre précède le dédoublonnage : meilleur tableau conforme retenu', async () => {
    const label = '2002-W21';
    const constraints: ThemeConstraint[] = [
      { slot: 'REGION', letters: ['I'] },
      { slot: 'DEPARTEMENT', letters: ['A', 'B'] },
    ];
    await insertTheme(label, constraints);
    const instant = weekInstant(label, 60);

    const trap = await signUp();
    const nonConforming = await submitTableau(
      trap.cookie,
      await insertCardSet(trap.userId, {
        region: regionX,
        scores: { region: 5000, departement: 5000, commune: 5000, rue: 5000 },
      }),
      'Non conforme mieux noté',
    );
    const conforming = await submitTableau(
      trap.cookie,
      await insertCardSet(trap.userId, {
        scores: { region: 300, departement: 400, commune: 500, rue: 600 },
      }),
      'Conforme moins bien noté',
    );
    await forceCreatedAt(nonConforming.id, instant);
    await forceCreatedAt(conforming.id, new Date(instant.getTime() + 60_000));

    const rival = await signUp();
    const rivalTableau = await submitTableau(
      rival.cookie,
      await insertCardSet(rival.userId, {
        scores: { region: 1000, departement: 1200, commune: 1400, rue: 1600 },
      }),
      'Rival conforme',
    );
    await forceCreatedAt(rivalTableau.id, new Date(instant.getTime() + 120_000));

    const body = await readBody(await getPalmares(trap.cookie, queryFor(label)));
    expect(body.total).toBe(2);
    const trapItem = body.items.find((item) => item.player.id === trap.userId);
    expect(trapItem?.tableauId).toBe(conforming.id);
    expect(trapItem?.score).toBe(conforming.total);
    expect(trapItem?.rank).toBe(2);
    expect(body.items.some((item) => item.tableauId === nonConforming.id)).toBe(false);
    expect(body.items.find((item) => item.tableauId === rivalTableau.id)?.rank).toBe(1);
  });

  it('Archi §2.5 — semaine passée sans ligne : thème nul, vide, aucune création', async () => {
    const label = '2002-W22';
    themeLabels.add(label);
    await db.deleteFrom('palmares_themes').where('period_label', '=', label).execute();
    const { cookie, userId } = await signUp();
    const tableau = await submitTableau(cookie, await insertCardSet(userId), 'Tableau sans thème');
    await forceCreatedAt(tableau.id, weekInstant(label, 60));

    const body = await readBody(await getPalmares(cookie, queryFor(label)));
    expect(body.period).toBe('theme');
    expect(body.week).toBe(label);
    expect(body.weekStart).toBe(rangeOf(label).start.toISOString());
    expect(body.weekEnd).toBe(rangeOf(label).end.toISOString());
    expect(body.current).toBe(false);
    expect(body.theme).toBeNull();
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
    expect(await countThemeRows(label)).toBe(0);
  });

  it('Archi §2.5 — l’éligibilité couronne reste appliquée au classement thématique', async () => {
    const label = '2002-W23';
    const constraints: ThemeConstraint[] = [
      { slot: 'REGION', letters: ['I'] },
      { slot: 'DEPARTEMENT', letters: ['A', 'B'] },
    ];
    await insertTheme(label, constraints);
    const { cookie, userId } = await signUp();
    const tableau = await submitTableau(cookie, await insertCardSet(userId), 'Couronnée');
    await forceCreatedAt(tableau.id, weekInstant(label, 60));

    const signature = tableauSignature([
      { category: 'REGION', ref_code: regionI, rarity: 'COMMUNE' },
      { category: 'DEPARTEMENT', ref_code: departementA, rarity: 'COMMUNE' },
      { category: 'COMMUNE', ref_code: communeCode, rarity: 'COMMUNE' },
      { category: 'RUE', ref_code: seeded.odonymeId, rarity: 'COMMUNE' },
    ]);
    await db
      .updateTable('tableau_compositions')
      .set({ last_crowned_period: addWeeks(label, -1) })
      .where('user_id', '=', userId)
      .where('signature', '=', signature)
      .execute();

    const body = await readBody(await getPalmares(cookie, queryFor(label)));
    expect(body.theme).toEqual({ constraints });
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
  });
});
