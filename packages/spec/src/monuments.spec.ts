import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { setChallengeClock } from '@hexamap/api/lib/challenge-clock';
import { drawCard, weightedCategory } from '@hexamap/api/services/draw';
import {
  drawMonument,
  grantPatrimoineFragment,
  loadActiveMonuments,
} from '@hexamap/api/services/monuments';
import { claimDailyQuest, recordQuestEvent } from '@hexamap/api/services/quests';
import { createRng } from '@hexamap/api/services/rng';
import { createDb, orphanUserCards, runMigrations, sql } from '@hexamap/db';
import {
  CATEGORY,
  DAILY_QUEST_KEYS,
  dailyQuestTarget,
  EDITION_SCORE,
  FRENCH_REGION_CODES,
  fragmentsAfterDraw,
  isCraftableCategory,
  isMonument,
  isMonumentAvailable,
  isPalmaresThemeSlot,
  isTableauCategory,
  MONUMENTS_DRAW_FRAGMENTS_DEFAULT,
  type MonumentAvailability,
  PATRIMOINE_FRAGMENT_SOURCES,
  palmaresThemeSlotOf,
  type Rarity,
  slotMatchesCategory,
  TABLEAU_SLOTS,
} from '@hexamap/shared';
import * as migration0042 from '../../db/migrations/0042_monuments';
import * as migration0044 from '../../db/migrations/0044_monuments_collection';
import * as migration0049 from '../../db/migrations/0049_patrimoine_theme';
import { MONUMENTS_SEED } from '../../db/src/seed/monuments';

const db = createDb(process.env.DATABASE_URL ?? '');
const migrationUp = migration0042.up as unknown as (exec: typeof db) => Promise<void>;
const migration0044Up = migration0044.up as unknown as (exec: typeof db) => Promise<void>;

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const FIXED_NOW = new Date('2026-12-15T10:00:00Z');
const DAY = '2026-12-15';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

interface Player {
  cookie: string;
  userId: string;
}

interface MonumentBody {
  code: string;
  nom: string;
  codeDepartement: string;
  codeRegion: string;
  departementNom: string | null;
  regionNom: string | null;
  description: string;
  edition: string | null;
  imageUrl: string | null;
  imageCredit: string | null;
  availableFrom: string | null;
  availableTo: string | null;
  owned: boolean;
}

interface MonumentsStateBody {
  enabled: boolean;
  fragments: number;
  drawCost: number;
  monuments: MonumentBody[];
}

interface DrawResultBody {
  monument: MonumentBody;
  cardId: string;
  fragments: number;
}

async function insertUser(suffix: string): Promise<string> {
  const id = `${prefix}-user-${suffix}`;
  await db
    .insertInto('user')
    .values({
      id,
      name: 'Spec Monuments',
      email: `${prefix}-${suffix}@hexamap.test`,
      emailVerified: true,
      pseudo: `${prefix}-${suffix}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .execute();
  createdUserIds.push(id);
  return id;
}

async function insertMonumentCard(userId: string, refCode: string): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'MONUMENT',
      ref_code: refCode,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function insertCard(
  userId: string,
  category: 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE',
  refCode: string,
  rarity: Rarity = 'RARE',
  score: number = EDITION_SCORE[rarity],
): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCode,
      rarity,
      score,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `${prefix}-${crypto.randomUUID().slice(0, 5)}`;
  const email = `monuments-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password: 'motdepasse-123', name: 'Spec', pseudo }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function signInGuest(): Promise<Player> {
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
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

function jsonBody(body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function setConfig(key: string, value: unknown): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value, updated_at: new Date() })
    .where('key', '=', key)
    .execute();
}

async function setFragments(userId: string, fragments: number): Promise<void> {
  await sql`
    insert into user_patrimoine (user_id, fragments, updated_at)
    values (${userId}, ${fragments}, now())
    on conflict (user_id) do update
    set fragments = ${fragments}, updated_at = now()
  `.execute(db);
}

async function fragmentsOf(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_patrimoine')
    .select('fragments')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.fragments ?? 0;
}

async function monumentCardCount(userId: string): Promise<number> {
  const row = await db
    .selectFrom('user_cards')
    .select(db.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .where('category', '=', 'MONUMENT')
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

beforeAll(async () => {
  await runMigrations(db);
  // Rejoue 0042 : la base de test a pu enregistrer la migration avant l'ajout
  // de `source = 'BASE'` au CHECK ; `up` est idempotent.
  await migrationUp(db);
  setChallengeClock(() => new Date(FIXED_NOW.getTime()));
});

afterAll(async () => {
  setChallengeClock(null);
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('P1.5 — contrat partagé des monuments', () => {
  it('CATEGORY reste les quatre catégories de jeu, sans MONUMENT', () => {
    expect([...CATEGORY]).toEqual(['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE']);
    expect(CATEGORY).not.toContain('MONUMENT');
    expect(isMonument('MONUMENT')).toBe(true);
    expect(isMonument('REGION')).toBe(false);
    expect(isMonument(undefined)).toBe(false);
  });

  it('expose le coût d’ouverture et les sources de fragments, sans barème de monument', () => {
    expect(MONUMENTS_DRAW_FRAGMENTS_DEFAULT).toBe(5);
    expect([...PATRIMOINE_FRAGMENT_SOURCES]).toEqual(['QUESTS', 'THEME']);
  });

  it('weightedCategory ne retourne jamais MONUMENT', () => {
    const rng = createRng(417);
    for (let index = 0; index < 500; index += 1) {
      const category = weightedCategory(rng);
      expect(CATEGORY).toContain(category);
      expect(category).not.toBe('MONUMENT');
    }
  });

  it('Tableau, thème et Atelier refusent MONUMENT', () => {
    for (const slot of TABLEAU_SLOTS) {
      expect(slotMatchesCategory(slot, 'MONUMENT')).toBe(false);
    }
    expect(slotMatchesCategory('REGION', 'REGION')).toBe(true);
    expect(isTableauCategory('MONUMENT')).toBe(false);
    expect(isTableauCategory('COMMUNE')).toBe(true);
    expect(isPalmaresThemeSlot('MONUMENT')).toBe(false);
    expect(palmaresThemeSlotOf('MONUMENT')).toBeNull();
    expect(palmaresThemeSlotOf('COMMUNE')).toBe('COMMUNE');
    expect(isCraftableCategory('MONUMENT')).toBe(false);
    expect(isCraftableCategory('RUE')).toBe(true);
  });

  it('isMonumentAvailable applique des bornes incluses et null = toujours actif', () => {
    const permanent: MonumentAvailability = { available_from: null, available_to: null };
    expect(isMonumentAvailable(permanent, new Date('1900-01-01T00:00:00Z'))).toBe(true);
    expect(isMonumentAvailable(permanent, new Date('2100-01-01T00:00:00Z'))).toBe(true);

    const edition: MonumentAvailability = {
      available_from: new Date('2026-01-01T00:00:00Z'),
      available_to: new Date('2027-01-01T00:00:00Z'),
    };
    expect(isMonumentAvailable(edition, new Date('2025-12-31T23:59:59.999Z'))).toBe(false);
    expect(isMonumentAvailable(edition, new Date('2026-01-01T00:00:00.000Z'))).toBe(true);
    expect(isMonumentAvailable(edition, new Date('2026-06-15T12:00:00Z'))).toBe(true);
    expect(isMonumentAvailable(edition, new Date('2027-01-01T00:00:00.000Z'))).toBe(true);
    expect(isMonumentAvailable(edition, new Date('2027-01-01T00:00:00.001Z'))).toBe(false);

    expect(
      isMonumentAvailable(
        { available_from: new Date('2026-01-01T00:00:00Z'), available_to: null },
        new Date('2025-12-31T23:59:59Z'),
      ),
    ).toBe(false);
    expect(
      isMonumentAvailable(
        { available_from: null, available_to: new Date('2026-01-01T00:00:00Z') },
        new Date('2026-01-01T00:00:00Z'),
      ),
    ).toBe(true);
  });

  it('fragmentsAfterDraw retire le coût sans jamais passer sous zéro', () => {
    expect(fragmentsAfterDraw(5, 5)).toBe(0);
    expect(fragmentsAfterDraw(7, 5)).toBe(2);
    expect(fragmentsAfterDraw(4, 5)).toBe(0);
    expect(fragmentsAfterDraw(0, 5)).toBe(0);
  });
});

describe('P1.5 — semis des 24 monuments', () => {
  it('contient exactement 24 codes uniques couvrant les 18 régions', () => {
    expect(MONUMENTS_SEED).toHaveLength(24);
    expect(new Set(MONUMENTS_SEED.map((row) => row.code)).size).toBe(24);

    const regions = [...new Set(MONUMENTS_SEED.map((row) => row.code_region))].sort();
    expect(regions).toEqual([...FRENCH_REGION_CODES].sort());
    expect(regions).toHaveLength(18);
  });

  it('marque exactement quatre éditions 2026 avec la même fenêtre', () => {
    const editions = MONUMENTS_SEED.filter((row) => row.edition !== null);
    expect(editions.map((row) => row.code).sort()).toEqual([
      'basilique-fourviere',
      'mont-saint-michel',
      'pont-du-gard',
      'tour-eiffel',
    ]);
    for (const row of MONUMENTS_SEED) {
      if (row.edition === null) {
        expect(row.available_from).toBeNull();
        expect(row.available_to).toBeNull();
        continue;
      }
      expect(row.edition).toBe('Édition 2026');
      expect(row.available_from?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
      expect(row.available_to?.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    }
  });

  it('respecte les codes officiels et ne porte ni rareté ni score', () => {
    const departmentCode = /^(0[1-9]|[1-8][0-9]|9[0-5]|2A|2B|97[1-6])$/;
    for (const row of MONUMENTS_SEED) {
      expect('rarete' in row).toBe(false);
      expect('score_base' in row).toBe(false);
      expect(FRENCH_REGION_CODES as readonly string[]).toContain(row.code_region);
      expect(row.code_departement).toMatch(departmentCode);
      expect(row.image_url).toBeNull();
      expect(row.image_credit).toBeNull();
    }
  });
});

describe('P1.5 — migration 0042, intégrité et contraintes', () => {
  it('est rejouable deux fois et sème les tables, le référentiel et la configuration', async () => {
    await migrationUp(db);
    await migrationUp(db);
    await migration0044Up(db);
    await migration0044Up(db);

    const columns = await sql<{ column_name: string }>`
      select column_name from information_schema.columns
      where table_name = 'ref_monuments' and column_name in ('rarete', 'score_base')
    `.execute(db);
    expect(columns.rows).toEqual([]);

    const monuments = await db.selectFrom('ref_monuments').select(['code']).execute();
    expect(monuments).toHaveLength(24);
    expect(new Set(monuments.map((row) => row.code))).toEqual(
      new Set(MONUMENTS_SEED.map((row) => row.code)),
    );

    const config = await db
      .selectFrom('game_config')
      .select(['key', 'value'])
      .where('key', 'in', ['MONUMENTS_ENABLED', 'MONUMENTS_DRAW_FRAGMENTS'])
      .execute();
    const values = new Map(config.map((row) => [row.key, row.value]));
    expect(values.get('MONUMENTS_ENABLED')).toBe(true);
    expect(values.get('MONUMENTS_DRAW_FRAGMENTS')).toBe(5);
  });

  it('accepte une carte MONUMENT et refuse toujours une catégorie inconnue', async () => {
    const userId = await insertUser('check');
    const cardId = await insertMonumentCard(userId, 'tour-eiffel');
    expect(cardId).toBeTruthy();

    let code: string | undefined;
    try {
      await db.transaction().execute(async (trx) => {
        await sql`
          insert into user_cards (user_id, category, ref_code, rarity, score)
          values (${userId}, 'CATEGORIE_INCONNUE', 'x', 'RARE', 750)
        `.execute(trx);
      });
    } catch (error) {
      code = (error as { code?: string }).code;
    }
    expect(code).toBe('23514');
  });

  it('refuse un MONUMENT avec rareté ou score et une carte de jeu sans eux', async () => {
    const userId = await insertUser('contraintes');

    const rejects = async (query: Promise<unknown>): Promise<string | undefined> => {
      try {
        await query;
      } catch (error) {
        return (error as { code?: string }).code;
      }
      return undefined;
    };

    const rarityOnMonument = await rejects(
      sql`
        insert into user_cards (user_id, category, ref_code, rarity, score)
        values (${userId}, 'MONUMENT', 'tour-eiffel', 'RARE', 750)
      `.execute(db),
    );
    expect(rarityOnMonument).toBe('23514');

    const scoreOnlyMonument = await rejects(
      sql`
        insert into user_cards (user_id, category, ref_code, rarity, score)
        values (${userId}, 'MONUMENT', 'tour-eiffel', null, 750)
      `.execute(db),
    );
    expect(scoreOnlyMonument).toBe('23514');

    const rarityOnlyMonument = await rejects(
      sql`
        insert into user_cards (user_id, category, ref_code, rarity, score)
        values (${userId}, 'MONUMENT', 'tour-eiffel', 'RARE', null)
      `.execute(db),
    );
    expect(rarityOnlyMonument).toBe('23514');

    const jeuWithoutRarity = await rejects(
      sql`
        insert into user_cards (user_id, category, ref_code, rarity, score)
        values (${userId}, 'REGION', '11', null, 200)
      `.execute(db),
    );
    expect(jeuWithoutRarity).toBe('23514');

    const jeuWithoutScore = await rejects(
      sql`
        insert into user_cards (user_id, category, ref_code, rarity, score)
        values (${userId}, 'REGION', '11', 'RARE', null)
      `.execute(db),
    );
    expect(jeuWithoutScore).toBe('23514');
  });

  it('signale une carte MONUMENT orpheline et accepte une citation valide', async () => {
    const userId = await insertUser('orpheline');
    const validId = await insertMonumentCard(userId, 'tour-eiffel');
    const orphanCode = `${prefix}-MONUMENT-ABSENT`;
    const orphanId = await insertMonumentCard(userId, orphanCode);

    const orphans = await orphanUserCards(db);
    expect(orphans.some((row) => row.id === validId)).toBe(false);
    const found = orphans.find((row) => row.id === orphanId);
    expect(found?.category).toBe('MONUMENT');
    expect(found?.ref_code).toBe(orphanCode);
  });

  it('protège ref_monuments d’un TRUNCATE tant qu’une carte le cite', async () => {
    const userId = await insertUser('truncate');
    await insertMonumentCard(userId, 'tour-eiffel');

    let code: string | undefined;
    try {
      await db.transaction().execute(async (trx) => {
        await sql`truncate table ref_monuments`.execute(trx);
        throw new Error('VIDAGE_ACCEPTE');
      });
    } catch (error) {
      code = (error as { code?: string }).code;
    }
    expect(code).toBe('23503');

    const remaining = await db
      .selectFrom('ref_monuments')
      .select((eb) => eb.fn.countAll().as('total'))
      .executeTakeFirstOrThrow();
    expect(Number(remaining.total)).toBe(24);
  });

  it('conserve l’intégrité historique des cartes REGION', async () => {
    const userId = await insertUser('historique');
    const orphanCode = `${prefix}-R-ABSENTE`;
    const card = await db
      .insertInto('user_cards')
      .values({
        user_id: userId,
        category: 'REGION',
        ref_code: orphanCode,
        rarity: 'RARE',
        score: 750,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    const orphans = await orphanUserCards(db);
    expect(orphans.some((row) => row.id === card.id && row.category === 'REGION')).toBe(true);
  });
});

describe('P1.5 — API Monuments / Patrimoine', () => {
  it('GET /monuments rend le catalogue complet, les fragments et le coût', async () => {
    const player = await signUp('catalogue');
    const res = await authFetch('/api/v1/monuments', {}, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as MonumentsStateBody;
    expect(body.enabled).toBe(true);
    expect(body.fragments).toBe(0);
    expect(body.drawCost).toBe(5);
    expect(body.monuments).toHaveLength(24);

    for (const monument of body.monuments) {
      expect(typeof monument.code).toBe('string');
      expect(typeof monument.nom).toBe('string');
      expect(typeof monument.codeDepartement).toBe('string');
      expect(typeof monument.codeRegion).toBe('string');
      expect(typeof monument.description).toBe('string');
      expect(monument).not.toHaveProperty('rarete');
      expect(monument).not.toHaveProperty('scoreBase');
      expect(monument).toHaveProperty('edition');
      expect(monument).toHaveProperty('availableFrom');
      expect(monument).toHaveProperty('availableTo');
      expect(monument.owned).toBe(false);
    }

    const rows = await db.selectFrom('ref_monuments').select(['code', 'code_region']).execute();
    expect(rows).toHaveLength(24);
    expect(new Set(rows.map((row) => row.code_region)).size).toBe(18);
  });

  it('sources QUESTS et THEME : un fragment par source et par clé, rappels idempotents', async () => {
    const player = await signUp('grants');
    // Compte établi (au-delà de la première semaine, E44) et carte REGION :
    // les cinq quêtes sont disponibles, dont SAVE_ONE_TABLEAU.
    await db
      .updateTable('user')
      .set({ createdAt: new Date('2026-11-01T12:00:00Z') })
      .where('id', '=', player.userId)
      .execute();
    await insertCard(player.userId, 'REGION', `${prefix}-grants-region`);

    for (const key of DAILY_QUEST_KEYS) {
      const target = dailyQuestTarget(key, DAY);
      await recordQuestEvent(db, player.userId, key, target, FIXED_NOW);
    }
    for (const key of DAILY_QUEST_KEYS) {
      await db.transaction().execute((trx) => claimDailyQuest(trx, player.userId, key, FIXED_NOW));
    }

    const grants = await db
      .selectFrom('user_patrimoine_grants')
      .select('source')
      .where('user_id', '=', player.userId)
      .where('day', '=', DAY)
      .orderBy('source', 'asc')
      .execute();
    expect(grants.map((row) => row.source)).toEqual(['QUESTS']);
    expect(await fragmentsOf(player.userId)).toBe(1);

    // Rejeu direct de QUESTS : aucun second fragment.
    expect(await grantPatrimoineFragment(db, player.userId, 'QUESTS', FIXED_NOW)).toBe(false);
    expect(await fragmentsOf(player.userId)).toBe(1);

    // THEME est idempotent par clé de règlement (le lundi de la semaine), pas
    // par jour calendaire : deux semaines réglées le même jour créditent deux
    // fragments distincts.
    const themeDay = '2096-03-09';
    expect(await grantPatrimoineFragment(db, player.userId, 'THEME', FIXED_NOW, themeDay)).toBe(
      true,
    );
    expect(await grantPatrimoineFragment(db, player.userId, 'THEME', FIXED_NOW, themeDay)).toBe(
      false,
    );
    expect(await grantPatrimoineFragment(db, player.userId, 'THEME', FIXED_NOW, '2096-03-16')).toBe(
      true,
    );
    expect(await fragmentsOf(player.userId)).toBe(3);
  });

  it('grant concurrent : un seul insert gagne pour une même clé et une même source', async () => {
    const player = await signUp('grant-concurrent');
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        grantPatrimoineFragment(db, player.userId, 'THEME', FIXED_NOW, '2096-04-06'),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await fragmentsOf(player.userId)).toBe(1);
    const grants = await db
      .selectFrom('user_patrimoine_grants')
      .select('source')
      .where('user_id', '=', player.userId)
      .execute();
    expect(grants).toHaveLength(1);
  });

  it('migration 0049 préserve les lignes CHALLENGE et accepte THEME sans toucher aux fragments', async () => {
    const userId = await insertUser('migration-0049');
    const rollback = new Error('ROLLBACK_MIGRATION_0049');
    const runMigration = migration0049.up as unknown as (exec: typeof db) => Promise<void>;
    const rollbackMigration = migration0049.down as unknown as (exec: typeof db) => Promise<void>;

    let caught: unknown;
    try {
      await db.transaction().execute(async (trx) => {
        await sql`
          insert into user_patrimoine (user_id, fragments, updated_at)
          values (${userId}, 2, now())
        `.execute(trx);
        await sql`
          insert into user_patrimoine_grants (user_id, day, source)
          values (${userId}, '2026-12-14', 'CHALLENGE')
        `.execute(trx);

        await runMigration(trx as unknown as typeof db);
        await runMigration(trx as unknown as typeof db);

        const suspended = await sql<{ value: boolean }>`
          select value from game_config where key = 'GEO_CHALLENGES_ENABLED'
        `.execute(trx);
        expect(suspended.rows[0]?.value).toBe(false);

        const preserved = await sql<{ source: string; day: string }>`
          select source, day::text as day from user_patrimoine_grants where user_id = ${userId}
        `.execute(trx);
        expect(preserved.rows).toEqual([{ source: 'CHALLENGE', day: '2026-12-14' }]);

        const fragments = await sql<{ fragments: number }>`
          select fragments from user_patrimoine where user_id = ${userId}
        `.execute(trx);
        expect(fragments.rows[0]?.fragments).toBe(2);

        await sql`
          insert into user_patrimoine_grants (user_id, day, source)
          values (${userId}, '2026-12-15', 'THEME')
        `.execute(trx);

        await sql`savepoint migration_0049_unknown`.execute(trx);
        let unknownCode: string | undefined;
        try {
          await sql`
            insert into user_patrimoine_grants (user_id, day, source)
            values (${userId}, '2026-12-16', 'INCONNUE')
          `.execute(trx);
        } catch (error) {
          unknownCode = (error as { code?: string }).code;
        }
        await sql`rollback to savepoint migration_0049_unknown`.execute(trx);
        await sql`release savepoint migration_0049_unknown`.execute(trx);
        expect(unknownCode).toBe('23514');

        // `down` restaure l'ancien contrat en retirant les seules lignes THEME ;
        // les fragments restent acquis et CHALLENGE survit.
        await rollbackMigration(trx as unknown as typeof db);
        const afterDown = await sql<{ source: string }>`
          select source from user_patrimoine_grants where user_id = ${userId} order by source
        `.execute(trx);
        expect(afterDown.rows.map((row) => row.source)).toEqual(['CHALLENGE']);
        const fragmentsAfterDown = await sql<{ fragments: number }>`
          select fragments from user_patrimoine where user_id = ${userId}
        `.execute(trx);
        expect(fragmentsAfterDown.rows[0]?.fragments).toBe(2);
        const resumed = await sql<{ value: boolean }>`
          select value from game_config where key = 'GEO_CHALLENGES_ENABLED'
        `.execute(trx);
        expect(resumed.rows[0]?.value).toBe(true);

        throw rollback;
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBe(rollback);
  });

  it('happy path tirage : 5 fragments, un monument actif inséré en BASE, puis 409', async () => {
    const player = await signUp('draw');
    await setFragments(player.userId, 5);

    const res = await authFetch('/api/v1/monuments/draw', { method: 'POST' }, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as DrawResultBody;
    expect(body.fragments).toBe(0);
    expect(body.monument.owned).toBe(true);
    expect(body.cardId).toBeTruthy();
    expect(await fragmentsOf(player.userId)).toBe(0);

    const card = await db
      .selectFrom('user_cards')
      .select(['category', 'ref_code', 'rarity', 'score', 'kind', 'source'])
      .where('id', '=', body.cardId)
      .executeTakeFirstOrThrow();
    expect(card.category).toBe('MONUMENT');
    expect(card.ref_code).toBe(body.monument.code);
    expect(card.rarity).toBeNull();
    expect(card.score).toBeNull();
    expect(card.kind).toBe('BASE');
    expect(card.source).toBe('BASE');

    const stateRes = await authFetch('/api/v1/monuments', {}, player.cookie);
    const state = (await stateRes.json()) as MonumentsStateBody;
    expect(state.fragments).toBe(0);
    expect(state.monuments.find((entry) => entry.code === body.monument.code)?.owned).toBe(true);

    const second = await authFetch('/api/v1/monuments/draw', { method: 'POST' }, player.cookie);
    expect(second.status).toBe(409);
    expect(((await second.json()) as { code: string }).code).toBe('MONUMENTS_NOT_ENOUGH_FRAGMENTS');
    expect(await fragmentsOf(player.userId)).toBe(0);
    expect(await monumentCardCount(player.userId)).toBe(1);
  });

  it('RNG fixe : ne choisit qu’un monument actif non possédé et jamais deux fois le même', async () => {
    const player = await signUp('rng');
    await setFragments(player.userId, 10);

    const first = await drawMonument(db, player.userId, () => 0, FIXED_NOW);
    const second = await drawMonument(db, player.userId, () => 0, FIXED_NOW);
    expect(first.monument.code).not.toBe(second.monument.code);
    expect(first.fragments).toBe(5);
    expect(second.fragments).toBe(0);
    expect(await fragmentsOf(player.userId)).toBe(0);

    const active = await loadActiveMonuments(db, FIXED_NOW);
    const activeCodes = new Set(active.map((row) => row.code));
    expect(activeCodes.has(first.monument.code)).toBe(true);
    expect(activeCodes.has(second.monument.code)).toBe(true);

    const cards = await db
      .selectFrom('user_cards')
      .select('ref_code')
      .where('user_id', '=', player.userId)
      .where('category', '=', 'MONUMENT')
      .execute();
    expect(cards).toHaveLength(2);
    expect(new Set(cards.map((row) => row.ref_code)).size).toBe(2);
  });

  it('4 fragments : 409 MONUMENTS_NOT_ENOUGH_FRAGMENTS sans rien perdre', async () => {
    const player = await signUp('not-enough');
    await setFragments(player.userId, 4);

    const res = await authFetch('/api/v1/monuments/draw', { method: 'POST' }, player.cookie);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('MONUMENTS_NOT_ENOUGH_FRAGMENTS');
    expect(await fragmentsOf(player.userId)).toBe(4);
    expect(await monumentCardCount(player.userId)).toBe(0);
  });

  it('tous les monuments actifs possédés : 409 MONUMENTS_COMPLETE sans perdre de fragment', async () => {
    const player = await signUp('complete');
    const active = await loadActiveMonuments(db, FIXED_NOW);
    expect(active.length).toBeGreaterThan(0);
    await db
      .insertInto('user_cards')
      .values(
        active.map((monument) => ({
          user_id: player.userId,
          category: 'MONUMENT' as const,
          ref_code: monument.code,
          kind: 'BASE' as const,
          source: 'BASE' as const,
        })),
      )
      .execute();
    await setFragments(player.userId, 5);

    const res = await authFetch('/api/v1/monuments/draw', { method: 'POST' }, player.cookie);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('MONUMENTS_COMPLETE');
    expect(await fragmentsOf(player.userId)).toBe(5);
    expect(await monumentCardCount(player.userId)).toBe(active.length);
  });

  it('MONUMENTS_ENABLED=false : GET projette le catalogue, POST 503 sans perte', async () => {
    const player = await signUp('disabled');
    await setFragments(player.userId, 5);
    await setConfig('MONUMENTS_ENABLED', false);
    try {
      const getRes = await authFetch('/api/v1/monuments', {}, player.cookie);
      expect(getRes.status).toBe(200);
      const state = (await getRes.json()) as MonumentsStateBody;
      expect(state.enabled).toBe(false);
      expect(state.fragments).toBe(5);
      expect(state.drawCost).toBe(5);
      expect(state.monuments).toHaveLength(24);
      expect(state.monuments.every((monument) => !monument.owned)).toBe(true);

      const drawRes = await authFetch('/api/v1/monuments/draw', { method: 'POST' }, player.cookie);
      expect(drawRes.status).toBe(503);
      expect(((await drawRes.json()) as { code: string }).code).toBe('MONUMENTS_DISABLED');
      expect(await fragmentsOf(player.userId)).toBe(5);
      expect(await monumentCardCount(player.userId)).toBe(0);
    } finally {
      await setConfig('MONUMENTS_ENABLED', true);
    }
  });

  it('fenêtre de disponibilité : visible si possédé mais jamais choisi hors fenêtre', async () => {
    const owner = await signUp('window-owner');
    const drawer = await signUp('window-drawer');
    const code = 'abbaye-aux-hommes';
    try {
      await db
        .updateTable('ref_monuments')
        .set({
          available_from: new Date('2027-06-01T00:00:00Z'),
          available_to: new Date('2027-07-01T00:00:00Z'),
        })
        .where('code', '=', code)
        .execute();

      await insertMonumentCard(owner.userId, code);
      const stateRes = await authFetch('/api/v1/monuments', {}, owner.cookie);
      const state = (await stateRes.json()) as MonumentsStateBody;
      const entry = state.monuments.find((monument) => monument.code === code);
      expect(entry?.owned).toBe(true);
      const edition = state.monuments.find((monument) => monument.code === 'tour-eiffel');
      expect(edition?.edition).toBe('Édition 2026');
      expect(edition?.availableFrom).toBe('2026-01-01T00:00:00.000Z');
      expect(edition?.availableTo).toBe('2027-01-01T00:00:00.000Z');

      const active = await loadActiveMonuments(db, FIXED_NOW);
      expect(active.some((monument) => monument.code === code)).toBe(false);
      await db
        .insertInto('user_cards')
        .values(
          active.map((monument) => ({
            user_id: drawer.userId,
            category: 'MONUMENT' as const,
            ref_code: monument.code,
            kind: 'BASE' as const,
            source: 'BASE' as const,
          })),
        )
        .execute();
      await setFragments(drawer.userId, 5);

      const drawRes = await authFetch('/api/v1/monuments/draw', { method: 'POST' }, drawer.cookie);
      expect(drawRes.status).toBe(409);
      expect(((await drawRes.json()) as { code: string }).code).toBe('MONUMENTS_COMPLETE');
      expect(await fragmentsOf(drawer.userId)).toBe(5);
    } finally {
      await db
        .updateTable('ref_monuments')
        .set({ available_from: null, available_to: null })
        .where('code', '=', code)
        .execute();
    }
  });

  it('marché, enchère, troc, Atelier, fusion et Tableau refusent MONUMENT', async () => {
    const owner = await signUp('excluded-owner');
    const other = await signUp('excluded-other');
    const meltPlayer = await signUp('excluded-melt');

    const monumentId = await insertMonumentCard(owner.userId, 'tour-eiffel');
    const normal1 = await insertCard(owner.userId, 'COMMUNE', `${prefix}-n1`);
    const normal2 = await insertCard(owner.userId, 'COMMUNE', `${prefix}-n2`);
    const normal3 = await insertCard(owner.userId, 'COMMUNE', `${prefix}-n3`);
    const otherCard = await insertCard(other.userId, 'COMMUNE', `${prefix}-n4`);

    await db
      .insertInto('friendships')
      .values({
        requester_id: owner.userId,
        addressee_id: other.userId,
        status: 'ACCEPTED',
        responded_at: FIXED_NOW,
      })
      .execute();

    const marketRes = await authFetch(
      '/api/v1/market/listings',
      jsonBody({ userCardId: monumentId, price: 100 }),
      owner.cookie,
    );
    expect(marketRes.status).toBe(409);
    expect(((await marketRes.json()) as { code: string }).code).toBe('MONUMENT_NOT_TRADEABLE');

    const auctionRes = await authFetch(
      '/api/v1/market/auctions',
      jsonBody({
        userCardId: monumentId,
        startPrice: 10,
        minIncrement: 5,
        durationHours: 24,
      }),
      owner.cookie,
    );
    expect(auctionRes.status).toBe(409);
    expect(((await auctionRes.json()) as { code: string }).code).toBe('MONUMENT_NOT_TRADEABLE');

    const tradeRes = await authFetch(
      '/api/v1/trades',
      jsonBody({ offeredCardId: monumentId, requestedCardId: otherCard }),
      owner.cookie,
    );
    expect(tradeRes.status).toBe(409);
    expect(((await tradeRes.json()) as { code: string }).code).toBe('MONUMENT_NOT_TRADEABLE');

    const craftRes = await authFetch(
      '/api/v1/atelier/craft',
      jsonBody({ category: 'MONUMENT', refCode: 'tour-eiffel', rarity: 'RARE' }),
      owner.cookie,
    );
    expect(craftRes.status).toBe(409);
    const craftBody = (await craftRes.json()) as { code: string; message: string };
    expect(craftBody.code).toBe('MONUMENT_NOT_CRAFTABLE');
    expect(craftBody.message).toContain('monument');
    expect(craftBody.message).toContain('Région, Département, Commune ou Rue');

    for (let index = 0; index < 10; index += 1) {
      await insertMonumentCard(meltPlayer.userId, 'citadelle-besancon');
    }
    const meltRes = await authFetch(
      '/api/v1/atelier/melt',
      jsonBody({ rarity: 'RARE' }),
      meltPlayer.cookie,
    );
    expect(meltRes.status).toBe(409);
    expect(((await meltRes.json()) as { code: string }).code).toBe('MELT_NOT_ENOUGH');
    expect(await monumentCardCount(meltPlayer.userId)).toBe(10);

    const tableauRes = await authFetch(
      '/api/v1/tableaux',
      jsonBody({
        name: 'Tableau interdit',
        regionCardId: monumentId,
        departementCardId: normal1,
        communeCardId: normal2,
        rueCardId: normal3,
      }),
      owner.cookie,
    );
    expect(tableauRes.status).toBe(400);
    expect(((await tableauRes.json()) as { code: string }).code).toBe('INVALID_CARD_SET');

    const card = await db
      .selectFrom('user_cards')
      .select(['user_id', 'locked'])
      .where('id', '=', monumentId)
      .executeTakeFirstOrThrow();
    expect(card.user_id).toBe(owner.userId);
    expect(card.locked).toBe(false);

    const [listings, auctions, offers, tableaux] = await Promise.all([
      db
        .selectFrom('market_listings')
        .select('id')
        .where('user_card_id', '=', monumentId)
        .execute(),
      db
        .selectFrom('market_auctions')
        .select('id')
        .where('user_card_id', '=', monumentId)
        .execute(),
      db
        .selectFrom('trade_offers')
        .select('id')
        .where('offered_card_id', '=', monumentId)
        .execute(),
      db.selectFrom('tableaux').select('id').where('user_id', '=', owner.userId).execute(),
    ]);
    expect(listings).toHaveLength(0);
    expect(auctions).toHaveLength(0);
    expect(offers).toHaveLength(0);
    expect(tableaux).toHaveLength(0);
  });

  it('drawCard refuse MONUMENT et le ticket standard ne produit jamais MONUMENT', async () => {
    let caught: unknown;
    try {
      await drawCard(db, 'MONUMENT', 'RARE', createRng(1));
    } catch (error) {
      caught = error;
    }
    expect((caught as { status?: number; code?: string } | undefined)?.status).toBe(422);
    expect((caught as { status?: number; code?: string } | undefined)?.code).toBe(
      'MONUMENT_NOT_DRAWABLE',
    );

    const rng = createRng(999);
    for (let index = 0; index < 300; index += 1) {
      expect(weightedCategory(rng)).not.toBe('MONUMENT');
    }
  });

  it('fiche et collection d’un monument possédé', async () => {
    const player = await signUp('detail');
    const cardId = await insertMonumentCard(player.userId, 'pont-du-gard');

    const detailRes = await authFetch(`/api/v1/cards/${cardId}`, {}, player.cookie);
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as {
      card: {
        category: string;
        refCode: string;
        nom: string;
        rarity: string | null;
        score: number | null;
        detail: {
          codeDepartement: string | null;
          codeRegion: string | null;
          description: string | null;
          edition: string | null;
        };
      };
    };
    expect(detailBody.card.category).toBe('MONUMENT');
    expect(detailBody.card.refCode).toBe('pont-du-gard');
    expect(detailBody.card.nom).toBe('Pont du Gard');
    expect(detailBody.card.rarity).toBeNull();
    expect(detailBody.card.score).toBeNull();
    expect(detailBody.card.detail.codeDepartement).toBe('30');
    expect(detailBody.card.detail.codeRegion).toBe('76');
    expect(detailBody.card.detail.description).toContain('Aqueduc romain');
    expect(detailBody.card.detail.edition).toBe('Édition 2026');

    const collectionRes = await authFetch(
      '/api/v1/cards?category=MONUMENT&limit=100',
      {},
      player.cookie,
    );
    expect(collectionRes.status).toBe(200);
    const collection = (await collectionRes.json()) as {
      items: Array<{
        id: string;
        category: string;
        refCode: string;
        nom: string;
        source: string;
        rarity: string | null;
        score: number | null;
      }>;
      total: number;
    };
    expect(collection.total).toBe(1);
    expect(collection.items[0]?.id).toBe(cardId);
    expect(collection.items[0]?.category).toBe('MONUMENT');
    expect(collection.items[0]?.refCode).toBe('pont-du-gard');
    expect(collection.items[0]?.nom).toBe('Pont du Gard');
    expect(collection.items[0]?.rarity).toBeNull();
    expect(collection.items[0]?.score).toBeNull();

    const statsRes = await authFetch('/api/v1/collection/stats', {}, player.cookie);
    expect(statsRes.status).toBe(200);
    const stats = (await statsRes.json()) as {
      total: number;
      byRarity: Array<{ rarity: string; count: number }>;
      byCategory: Array<{ category: string; count: number }>;
    };
    expect(stats.total).toBe(1);
    expect(stats.byRarity.reduce((sum, row) => sum + row.count, 0)).toBe(0);
    expect(stats.byCategory.reduce((sum, row) => sum + row.count, 0)).toBe(0);

    const rarityFiltered = await authFetch('/api/v1/cards?rarity=RARE', {}, player.cookie);
    expect(rarityFiltered.status).toBe(200);
    expect(((await rarityFiltered.json()) as { total: number }).total).toBe(0);
  });

  it('invité et anonyme : 403 GUEST_REGISTRATION_REQUIRED, 401 UNAUTHORIZED', async () => {
    for (const [path, method] of [
      ['/api/v1/monuments', 'GET'],
      ['/api/v1/monuments/draw', 'POST'],
    ] as const) {
      const anonymous = await authFetch(path, { method });
      expect(anonymous.status).toBe(401);
      expect(((await anonymous.json()) as { code: string }).code).toBe('UNAUTHORIZED');

      const guest = await signInGuest();
      const res = await authFetch(path, { method }, guest.cookie);
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code: string }).code).toBe('GUEST_REGISTRATION_REQUIRED');
    }
  });

  it('deux tirages concurrents avec 5 fragments : un seul gagne, une seule carte', async () => {
    const player = await signUp('draw-concurrent');
    await setFragments(player.userId, 5);

    const [first, second] = await Promise.all([
      authFetch('/api/v1/monuments/draw', { method: 'POST' }, player.cookie),
      authFetch('/api/v1/monuments/draw', { method: 'POST' }, player.cookie),
    ]);
    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    const loser = first.status === 409 ? first : second;
    expect(((await loser.json()) as { code: string }).code).toBe('MONUMENTS_NOT_ENOUGH_FRAGMENTS');
    expect(await fragmentsOf(player.userId)).toBe(0);
    expect(await monumentCardCount(player.userId)).toBe(1);
  });
});
