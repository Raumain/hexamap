import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { loadAchievements } from '@hexamap/api/services/achievements';
import { loadPlayerProfile } from '@hexamap/api/services/profile';
import { detachCardsFromTableaux } from '@hexamap/api/services/tableau-score';
import { createDb, runMigrations } from '@hexamap/db';
import { evaluateTableau } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

let odonymeId = '';

const codes = {
  region: `${prefix}-R1`,
  departement: `${prefix}-D1`,
  commune: `${prefix}-C1`,
};

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<{ cookie: string; userId: string }> {
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email: `tableau-score-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-${label}-${crypto.randomUUID().slice(0, 6)}`,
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

async function insertCard(
  userId: string,
  category: 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE',
  refCode: string,
  score: number,
): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCode,
      rarity: 'RARE',
      score,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

beforeAll(async () => {
  await runMigrations(db);

  await db
    .insertInto('ref_regions')
    .values({ code: codes.region, nom: 'Région Score Figé' })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: codes.departement,
      nom: 'Département Score Figé',
      code_region: codes.region,
      population: 1000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values({
      code_insee: codes.commune,
      nom: 'Commune Score Figé',
      code_departement: codes.departement,
      code_region: codes.region,
      population: 5000,
      rarete: 'RARE',
      score_base: 900,
    })
    .execute();
  const odonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-rue-score-fige`,
      nom_affichage: 'Rue Score Figé',
      nb_communes: 1,
      rarete: 'EPIQUE',
      score_base: 1000,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  odonymeId = odonyme.id;
  await db
    .insertInto('commune_odonymes')
    .values({ code_insee: codes.commune, odonyme_id: odonymeId })
    .execute();
});

afterAll(async () => {
  await db.deleteFrom('commune_odonymes').where('code_insee', '=', codes.commune).execute();
  await db
    .deleteFrom('ref_odonymes')
    .where('nom_normalise', '=', `${prefix}-rue-score-fige`)
    .execute();
  await db.deleteFrom('ref_communes').where('code_insee', '=', codes.commune).execute();
  await db.deleteFrom('ref_departements').where('code', '=', codes.departement).execute();
  await db.deleteFrom('ref_regions').where('code', '=', codes.region).execute();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('P0.1 — le score d’un tableau est figé à l’écriture', () => {
  const KNOWN_SCORE = 4321;
  let player: { cookie: string; userId: string };
  let tableauId: string;
  let cardIds: string[];

  beforeAll(async () => {
    player = await signUp('joueur');
    const regionCardId = await insertCard(player.userId, 'REGION', codes.region, 200);
    const departementCardId = await insertCard(
      player.userId,
      'DEPARTEMENT',
      codes.departement,
      400,
    );
    const communeCardId = await insertCard(player.userId, 'COMMUNE', codes.commune, 900);
    const rueCardId = await insertCard(player.userId, 'RUE', odonymeId, 1000);
    cardIds = [regionCardId, departementCardId, communeCardId, rueCardId];

    const tableau = await db
      .insertInto('tableaux')
      .values({
        user_id: player.userId,
        name: 'Tableau figé',
        region_card_id: regionCardId,
        departement_card_id: departementCardId,
        commune_card_id: communeCardId,
        rue_card_id: rueCardId,
        score: KNOWN_SCORE,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    tableauId = tableau.id;

    // La mutation des cartes après l'écriture ne doit plus bouger le score.
    await db.updateTable('user_cards').set({ score: 9_999 }).where('id', '=', rueCardId).execute();
  });

  it('GET /tableaux renvoie le score persisté, pas la somme recalculée', async () => {
    const res = await authFetch('/api/v1/tableaux', {}, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<{ id: string; total: number; alignment: { multiplier: number } }>;
    };
    const item = body.items.find((entry) => entry.id === tableauId);
    expect(item).toBeDefined();
    expect(item?.total).toBe(KNOWN_SCORE);
    // L'alignement reste évalué depuis les références des quatre cartes.
    expect(item?.alignment.multiplier).toBe(5);
  });

  it('la vitrine lit le score persisté pour son meilleur tableau', async () => {
    const profile = await loadPlayerProfile(db, player.userId, player.userId);
    expect(profile?.bestTableau?.id).toBe(tableauId);
    expect(profile?.bestTableau?.score).toBe(KNOWN_SCORE);
    expect(profile?.bestTableau?.multiplier).toBe(5);
  });

  it('les métriques d’achèvements lisent le score persisté', async () => {
    const view = await loadAchievements(db, player.userId);
    const scoreAchievement = view.achievements.find((entry) => entry.key === 'TABLEAU_SCORE_5000');
    const multiplierAchievement = view.achievements.find(
      (entry) => entry.key === 'TABLEAU_MULTIPLIER_50',
    );
    expect(scoreAchievement?.progress).toBe(KNOWN_SCORE);
    expect(multiplierAchievement?.progress).toBe(50);
  });

  it('la préview évalue toujours la composition courante non persistée', async () => {
    const query = new URLSearchParams({
      regionCardId: cardIds[0] ?? '',
      departementCardId: cardIds[1] ?? '',
      communeCardId: cardIds[2] ?? '',
      rueCardId: cardIds[3] ?? '',
    });
    const res = await authFetch(`/api/v1/tableaux/preview?${query}`, {}, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { total: number | null; complete: boolean };
    expect(body.complete).toBe(true);
    // (200 + 400 + 900 + 9 999) × 5 = 57 495 : la carte mutée est bien prise en compte.
    expect(body.total).toBe(57_495);
  });
});

describe('detachCardsFromTableaux — mise à jour groupée de plusieurs tableaux', () => {
  it('détache la carte cédée et recalcule le score de chaque tableau affecté', async () => {
    const player = await signUp('detach');
    const regionCardId = await insertCard(player.userId, 'REGION', codes.region, 200);
    const departementCardId = await insertCard(
      player.userId,
      'DEPARTEMENT',
      codes.departement,
      400,
    );
    const communeCardId = await insertCard(player.userId, 'COMMUNE', codes.commune, 900);
    const rueCardId = await insertCard(player.userId, 'RUE', odonymeId, 1000);

    const tableauIds: string[] = [];
    for (const [label, score] of [
      ['Premier tableau', 111],
      ['Second tableau', 222],
    ] as const) {
      const tableau = await db
        .insertInto('tableaux')
        .values({
          user_id: player.userId,
          name: label,
          region_card_id: regionCardId,
          departement_card_id: departementCardId,
          commune_card_id: communeCardId,
          rue_card_id: rueCardId,
          score,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      tableauIds.push(tableau.id);
    }

    const touched = await detachCardsFromTableaux(db, [rueCardId]);
    expect([...touched].sort()).toEqual([...tableauIds].sort());

    const rows = await db
      .selectFrom('tableaux')
      .select([
        'id',
        'region_card_id',
        'departement_card_id',
        'commune_card_id',
        'rue_card_id',
        'score',
      ])
      .where('id', 'in', tableauIds)
      .execute();
    expect(rows).toHaveLength(2);

    const expected = evaluateTableau(
      { region: 200, departement: 400, commune: 900, rue: 0 },
      {
        regionCode: codes.region,
        departementCode: codes.departement,
        departementRegionCode: codes.region,
        communeInsee: codes.commune,
        communeDepartementCode: codes.departement,
        rueOdonymeId: null,
        rueInCommune: false,
      },
    );
    expect(expected.total).toBeGreaterThan(0);

    for (const row of rows) {
      expect(row.region_card_id).toBe(regionCardId);
      expect(row.departement_card_id).toBe(departementCardId);
      expect(row.commune_card_id).toBe(communeCardId);
      expect(row.rue_card_id).toBeNull();
      expect(row.score).toBe(expected.total);
    }
  });
});
