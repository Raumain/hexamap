import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';

/**
 * Les archives du Palmarès sont lues par une route **publique**, et elles lisent
 * le règlement gelé. Deux choses se prouvent ici, qu'aucune spécification pure
 * ne peut voir : le score affiché est celui du règlement même si le tableau a
 * bougé depuis, et une période non réglée n'a pas d'URL.
 */
const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);

/** Une semaine qui ne peut pas appartenir à un autre fichier de spec. */
const LABEL = '2999-W49';
const UNSETTLED = '2999-W48';

let userId = '';
let tableauId = '';
const createdUserIds: string[] = [];

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<string> {
  const email = `archive-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-ar-${crypto.randomUUID().slice(0, 6)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  expect(extractSessionCookie(res)).toContain('session');
  return body.user.id;
}

async function get(path: string): Promise<Response> {
  return app.handle(new Request(`${baseUrl}${path}`, { headers: { origin } }));
}

beforeAll(async () => {
  await runMigrations(db);
  userId = await signUp();

  const cards = await db
    .insertInto('user_cards')
    .values([
      {
        user_id: userId,
        category: 'REGION',
        ref_code: `${prefix}-R1`,
        rarity: 'RARE',
        score: 750,
      },
      {
        user_id: userId,
        category: 'DEPARTEMENT',
        ref_code: `${prefix}-D1`,
        rarity: 'EPIQUE',
        score: 1250,
      },
      {
        user_id: userId,
        category: 'COMMUNE',
        ref_code: `${prefix}-C1`,
        rarity: 'LEGENDAIRE',
        score: 2000,
      },
      {
        user_id: userId,
        category: 'RUE',
        ref_code: '900000001',
        rarity: 'MYTHIQUE',
        score: 3000,
      },
    ])
    .returning(['id', 'category'])
    .execute();

  const byCategory = new Map(cards.map((card) => [card.category, card.id]));

  tableauId = (
    await db
      .insertInto('tableaux')
      .values({
        user_id: userId,
        name: `Archive ${prefix}`,
        region_card_id: byCategory.get('REGION') ?? null,
        departement_card_id: byCategory.get('DEPARTEMENT') ?? null,
        commune_card_id: byCategory.get('COMMUNE') ?? null,
        rue_card_id: byCategory.get('RUE') ?? null,
        // Volontairement différent du score réglé : la colonne peut bouger, le
        // règlement ne bouge plus.
        score: 9_999,
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;

  await db
    .insertInto('palmares_settlements')
    .values({
      period_kind: 'WEEK',
      period_label: LABEL,
      winners: [{ rank: 1, userId, tableauId, score: 4_321 }],
    })
    .execute();
});

afterAll(async () => {
  await db
    .deleteFrom('palmares_settlements')
    .where('period_label', 'in', [LABEL, UNSETTLED])
    .execute();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Palmarès archives §B — une archive lit le règlement gelé', () => {
  it('sert le podium sans session', async () => {
    const response = await get(`/api/v1/archives/palmares/${LABEL}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      kind: string;
      label: string;
      settledAt: string;
      winners: Array<{
        rank: number;
        score: number;
        tableauId: string | null;
        player: { id: string; pseudo: string; profilePublic: boolean };
        cards: Array<{ category: string; score: number }>;
      }>;
    };

    expect(body.kind).toBe('WEEK');
    expect(body.label).toBe(LABEL);
    expect(body.winners).toHaveLength(1);
    expect(body.winners[0]?.rank).toBe(1);
    expect(body.winners[0]?.player.id).toBe(userId);
    expect(body.winners[0]?.player.pseudo.length).toBeGreaterThan(0);
    expect(body.winners[0]?.cards.map((card) => card.category)).toEqual([
      'REGION',
      'DEPARTEMENT',
      'COMMUNE',
      'RUE',
    ]);
  });

  it('affiche le score réglé, jamais un recalcul', async () => {
    const response = await get(`/api/v1/archives/palmares/${LABEL}`);
    const body = (await response.json()) as { winners: Array<{ score: number }> };
    expect(body.winners[0]?.score).toBe(4_321);
  });

  it('une période non réglée n’a pas d’archive', async () => {
    const response = await get(`/api/v1/archives/palmares/${UNSETTLED}`);
    expect(response.status).toBe(404);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe('ARCHIVE_NOT_FOUND');
  });

  it('un libellé mal formé est refusé avant toute lecture', async () => {
    const response = await get('/api/v1/archives/palmares/2999-W54');
    expect(response.status).toBe(400);
    const body = (await response.json()) as { code: string };
    expect(body.code).toBe('PALMARES_INVALID_LABEL');
  });

  it('l’index des archives liste la semaine réglée', async () => {
    const response = await get('/api/v1/archives/palmares');
    expect(response.status).toBe(200);
    const body = (await response.json()) as { weeks: Array<{ label: string; settledAt: string }> };
    const week = body.weeks.find((entry) => entry.label === LABEL);
    expect(week).toBeDefined();
    expect(week?.settledAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('un tableau supprimé laisse le gagnant, sans planche', async () => {
    await db.deleteFrom('tableaux').where('id', '=', tableauId).execute();

    const response = await get(`/api/v1/archives/palmares/${LABEL}`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      winners: Array<{ rank: number; score: number; cards: unknown[] }>;
    };
    expect(body.winners[0]?.score).toBe(4_321);
    expect(body.winners[0]?.cards).toEqual([]);
  });
});
