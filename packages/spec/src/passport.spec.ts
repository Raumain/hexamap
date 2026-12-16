import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  computePassportStats,
  isValidIsoDate,
  normalizePassportNote,
  PASSPORT_MAX_ENTRIES,
  PASSPORT_NOTE_MAX,
  parisDateString,
  passportDateProblem,
} from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const createdUserIds: string[] = [];

const REGION_CODE = '99';
const DEPARTEMENT_CODE = '99';
const COMMUNE_A = '99001';
const COMMUNE_B = '99002';
const COMMUNE_C = '99003';

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `PP-${crypto.randomUUID().slice(0, 6)}`;
  const email = `spec-passport-${label}-${crypto.randomUUID()}@hexamap.test`;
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
  return { cookie: extractSessionCookie(res), userId: body.user.id, pseudo };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

function postEntry(
  player: Player,
  body: { codeInsee: string; visitedOn: string; note?: string | null },
): Promise<Response> {
  return authFetch(
    '/api/v1/passport/entries',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    player.cookie,
  );
}

function putCommuneCoeur(player: Player, codeInsee: string | null): Promise<Response> {
  return authFetch(
    '/api/v1/profile/commune-coeur',
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ codeInsee }),
    },
    player.cookie,
  );
}

async function insertFixtures(): Promise<void> {
  await db
    .deleteFrom('ref_communes')
    .where('code_insee', 'in', [COMMUNE_A, COMMUNE_B, COMMUNE_C])
    .execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT_CODE).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION_CODE).execute();

  await db
    .insertInto('ref_regions')
    .values({ code: REGION_CODE, nom: 'Région Passeport' })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT_CODE,
      nom: 'Département Passeport',
      code_region: REGION_CODE,
      population: 100_000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: COMMUNE_A,
        nom: 'Commune Passeport Un',
        code_departement: DEPARTEMENT_CODE,
        code_region: REGION_CODE,
        population: 10_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
      {
        code_insee: COMMUNE_B,
        nom: 'Commune Passeport Deux',
        code_departement: DEPARTEMENT_CODE,
        code_region: REGION_CODE,
        population: 5_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
      {
        code_insee: COMMUNE_C,
        nom: 'Commune Passeport Trois',
        code_departement: DEPARTEMENT_CODE,
        code_region: REGION_CODE,
        population: 2_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
    ])
    .execute();
}

async function cleanupFixtures(): Promise<void> {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db
    .deleteFrom('ref_communes')
    .where('code_insee', 'in', [COMMUNE_A, COMMUNE_B, COMMUNE_C])
    .execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT_CODE).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION_CODE).execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await insertFixtures();
});

afterAll(async () => {
  await cleanupFixtures();
  await db.destroy();
});

describe('Passeport — règles pures', () => {
  it('la journée de référence suit Europe/Paris, pas UTC', () => {
    expect(parisDateString(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-16');
    expect(parisDateString(new Date('2026-12-15T22:30:00Z'))).toBe('2026-12-15');
    expect(parisDateString(new Date('2026-07-15T22:30:00Z'))).toBe('2026-07-16');
  });

  it('reconnaît une date ISO réelle et refuse les dates inventées', () => {
    expect(isValidIsoDate('2026-12-16')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2026-04-31')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-00-10')).toBe(false);
    expect(isValidIsoDate('2026-1-1')).toBe(false);
    expect(isValidIsoDate('demain')).toBe(false);
  });

  it('refuse une date future par rapport au jour de Paris', () => {
    const now = new Date('2026-12-16T10:00:00Z');
    expect(passportDateProblem('2026-12-16', now)).toBeNull();
    expect(passportDateProblem('2026-12-15', now)).toBeNull();
    expect(passportDateProblem('2026-12-17', now)).toBe('FUTURE');
    expect(passportDateProblem('2026-02-30', now)).toBe('INVALID');
    expect(passportDateProblem('pas-une-date', now)).toBe('INVALID');
  });

  it('normalise la note, vide devient nulle et 281 caractères est invalide', () => {
    expect(normalizePassportNote(undefined)).toEqual({ ok: true, note: null });
    expect(normalizePassportNote(null)).toEqual({ ok: true, note: null });
    expect(normalizePassportNote('   ')).toEqual({ ok: true, note: null });
    expect(normalizePassportNote('  Balade au bord de l’eau  ')).toEqual({
      ok: true,
      note: 'Balade au bord de l’eau',
    });
    expect(normalizePassportNote('a'.repeat(PASSPORT_NOTE_MAX))).toEqual({
      ok: true,
      note: 'a'.repeat(PASSPORT_NOTE_MAX),
    });
    expect(normalizePassportNote('a'.repeat(PASSPORT_NOTE_MAX + 1))).toEqual({
      ok: false,
      reason: 'TOO_LONG',
    });
  });

  it('compte les communes, départements et régions distincts', () => {
    expect(
      computePassportStats([
        { codeInsee: '1', codeDepartement: 'A', codeRegion: 'R1' },
        { codeInsee: '2', codeDepartement: 'A', codeRegion: 'R1' },
        { codeInsee: '3', codeDepartement: 'B', codeRegion: 'R1' },
        { codeInsee: '4', codeDepartement: 'C', codeRegion: 'R2' },
      ]),
    ).toEqual({ communes: 4, departements: 3, regions: 2 });
    expect(computePassportStats([])).toEqual({ communes: 0, departements: 0, regions: 0 });
  });
});

describe('Passeport — API', () => {
  it('un compte neuf lit un passeport vide et les limites du contrat', async () => {
    const anonymous = await authFetch('/api/v1/passport');
    expect(anonymous.status).toBe(401);
    expect(((await anonymous.json()) as ErrorBody).code).toBe('UNAUTHORIZED');

    const player = await signUp('empty');
    const res = await authFetch('/api/v1/passport', {}, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      entries: unknown[];
      stats: { communes: number; departements: number; regions: number };
      maxEntries: number;
    };
    expect(body).toEqual({
      entries: [],
      stats: { communes: 0, departements: 0, regions: 0 },
      maxEntries: PASSPORT_MAX_ENTRIES,
    });
    expect(body.maxEntries).toBe(200);
  });

  it('ajoute une étape puis met à jour la même commune sans doublon', async () => {
    const player = await signUp('upsert');

    const created = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: '2026-12-01',
      note: 'Balade au marché',
    });
    expect(created.status).toBe(200);
    const createdBody = (await created.json()) as {
      entry: {
        codeInsee: string;
        nom: string;
        codeDepartement: string;
        departementNom: string;
        codeRegion: string;
        regionNom: string;
        visitedOn: string;
        note: string | null;
      };
      stats: { communes: number; departements: number; regions: number };
    };
    expect(createdBody.entry).toEqual({
      codeInsee: COMMUNE_A,
      nom: 'Commune Passeport Un',
      codeDepartement: DEPARTEMENT_CODE,
      departementNom: 'Département Passeport',
      codeRegion: REGION_CODE,
      regionNom: 'Région Passeport',
      visitedOn: '2026-12-01',
      note: 'Balade au marché',
    });
    expect(createdBody.stats).toEqual({ communes: 1, departements: 1, regions: 1 });

    const updated = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: '2026-12-02',
      note: '  Autre souvenir  ',
    });
    expect(updated.status).toBe(200);
    const updatedBody = (await updated.json()) as typeof createdBody;
    expect(updatedBody.entry.visitedOn).toBe('2026-12-02');
    expect(updatedBody.entry.note).toBe('Autre souvenir');
    expect(updatedBody.stats).toEqual({ communes: 1, departements: 1, regions: 1 });

    const rowCount = await db
      .selectFrom('travel_entries')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('user_id', '=', player.userId)
      .executeTakeFirst();
    expect(Number(rowCount?.count)).toBe(1);

    const second = await postEntry(player, {
      codeInsee: COMMUNE_B,
      visitedOn: '2026-11-30',
      note: '',
    });
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as typeof createdBody;
    expect(secondBody.entry.note).toBeNull();
    expect(secondBody.stats).toEqual({ communes: 2, departements: 1, regions: 1 });

    const list = await authFetch('/api/v1/passport', {}, player.cookie);
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      entries: Array<{ codeInsee: string; visitedOn: string; note: string | null }>;
      stats: { communes: number; departements: number; regions: number };
      maxEntries: number;
    };
    expect(listBody.entries.map((entry) => entry.codeInsee)).toEqual([COMMUNE_A, COMMUNE_B]);
    expect(listBody.entries[0]?.visitedOn).toBe('2026-12-02');
    expect(listBody.entries[0]?.note).toBe('Autre souvenir');
    expect(listBody.stats).toEqual({ communes: 2, departements: 1, regions: 1 });
  });

  it('refuse commune inconnue, note trop longue et date invalide sans rien écrire', async () => {
    const player = await signUp('invalid');

    const missing = await postEntry(player, {
      codeInsee: '99999',
      visitedOn: '2026-12-01',
    });
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as ErrorBody).code).toBe('PASSPORT_COMMUNE_NOT_FOUND');

    const longNote = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: '2026-12-01',
      note: 'x'.repeat(PASSPORT_NOTE_MAX + 1),
    });
    expect(longNote.status).toBe(422);
    expect(((await longNote.json()) as ErrorBody).code).toBe('PASSPORT_INVALID_NOTE');

    const future = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: '2999-01-01',
    });
    expect(future.status).toBe(422);
    expect(((await future.json()) as ErrorBody).code).toBe('PASSPORT_INVALID_DATE');

    const malformed = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: '2026-02-30',
    });
    expect(malformed.status).toBe(422);
    expect(((await malformed.json()) as ErrorBody).code).toBe('PASSPORT_INVALID_DATE');

    const nonIso = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: 'demain',
    });
    expect(nonIso.status).toBe(422);
    expect(((await nonIso.json()) as ErrorBody).code).toBe('PASSPORT_INVALID_DATE');

    const rows = await db
      .selectFrom('travel_entries')
      .select('code_insee')
      .where('user_id', '=', player.userId)
      .execute();
    expect(rows).toHaveLength(0);
  });

  it('plafonne à 200 étapes sans bloquer la mise à jour d’une commune existante', async () => {
    const player = await signUp('limit');
    const first = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: '2026-12-01',
    });
    expect(first.status).toBe(200);

    await sql`
      insert into travel_entries (user_id, code_insee, visited_on)
      select ${player.userId}, '99F-' || lpad(g::text, 3, '0'), '2026-01-01'::date
      from generate_series(1, ${PASSPORT_MAX_ENTRIES - 1}) as g
    `.execute(db);

    const overflow = await postEntry(player, {
      codeInsee: COMMUNE_B,
      visitedOn: '2026-12-01',
    });
    expect(overflow.status).toBe(409);
    expect(((await overflow.json()) as ErrorBody).code).toBe('PASSPORT_LIMIT_REACHED');

    const update = await postEntry(player, {
      codeInsee: COMMUNE_A,
      visitedOn: '2026-12-03',
    });
    expect(update.status).toBe(200);

    const countRow = await db
      .selectFrom('travel_entries')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('user_id', '=', player.userId)
      .executeTakeFirst();
    expect(Number(countRow?.count)).toBe(PASSPORT_MAX_ENTRIES);
  });

  it('choisit, expose sur la vitrine publique et retire la commune de cœur', async () => {
    const owner = await signUp('coeur');
    const viewer = await signUp('coeur-viewer');

    const patch = await authFetch(
      '/api/v1/profile',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ bio: 'Cartographe', profilePublic: true }),
      },
      owner.cookie,
    );
    expect(patch.status).toBe(200);

    const chosen = await putCommuneCoeur(owner, COMMUNE_A);
    expect(chosen.status).toBe(200);
    expect(await chosen.json()).toEqual({
      communeCoeur: { codeInsee: COMMUNE_A, nom: 'Commune Passeport Un' },
    });

    const profileRes = await authFetch('/api/v1/profile', {}, owner.cookie);
    expect(profileRes.status).toBe(200);
    const profileBody = (await profileRes.json()) as {
      profile: {
        pseudo: string | null;
        bio: string | null;
        profilePublic: boolean;
        title: string | null;
        communeCoeur: { codeInsee: string; nom: string } | null;
      };
    };
    expect(Object.keys(profileBody.profile).sort()).toEqual([
      'bio',
      'communeCoeur',
      'frame',
      'pins',
      'profilePublic',
      'pseudo',
      'title',
    ]);
    expect(profileBody.profile.bio).toBe('Cartographe');
    expect(profileBody.profile.communeCoeur).toEqual({
      codeInsee: COMMUNE_A,
      nom: 'Commune Passeport Un',
    });

    const secret = await postEntry(owner, {
      codeInsee: COMMUNE_B,
      visitedOn: '2026-12-01',
      note: 'Souvenir privé du Passeport',
    });
    expect(secret.status).toBe(200);

    const publicRes = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(publicRes.status).toBe(200);
    const publicRaw = await publicRes.text();
    const publicBody = JSON.parse(publicRaw) as {
      player: {
        communeCoeur: { codeInsee: string; nom: string } | null;
        [key: string]: unknown;
      };
    };
    expect(publicBody.player.communeCoeur).toEqual({
      codeInsee: COMMUNE_A,
      nom: 'Commune Passeport Un',
    });
    expect(Object.hasOwn(publicBody.player, 'travelEntries')).toBe(false);
    expect(Object.hasOwn(publicBody.player, 'entries')).toBe(false);
    expect(publicRaw).not.toContain('Souvenir privé du Passeport');
    expect(publicRaw).not.toContain('Commune Passeport Deux');

    const missing = await putCommuneCoeur(owner, '99999');
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as ErrorBody).code).toBe('PASSPORT_COMMUNE_NOT_FOUND');

    const removed = await putCommuneCoeur(owner, null);
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ communeCoeur: null });

    const afterRemove = await authFetch('/api/v1/profile', {}, owner.cookie);
    expect(afterRemove.status).toBe(200);
    expect(
      ((await afterRemove.json()) as { profile: { communeCoeur: unknown } }).profile.communeCoeur,
    ).toBeNull();

    const publicAfter = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(publicAfter.status).toBe(200);
    expect(
      ((await publicAfter.json()) as { player: { communeCoeur: unknown } }).player.communeCoeur,
    ).toBeNull();
  });

  it('ne expose la commune de cœur que si la vitrine est publique', async () => {
    const owner = await signUp('private');
    const viewer = await signUp('private-viewer');

    expect((await putCommuneCoeur(owner, COMMUNE_C)).status).toBe(200);
    const patch = await authFetch(
      '/api/v1/profile',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ profilePublic: false }),
      },
      owner.cookie,
    );
    expect(patch.status).toBe(200);

    const hidden = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(hidden.status).toBe(404);
    const hiddenRaw = await hidden.text();
    expect((JSON.parse(hiddenRaw) as ErrorBody).code).toBe('PLAYER_NOT_FOUND');
    expect(hiddenRaw).not.toContain('Commune Passeport Trois');

    const self = await authFetch(`/api/v1/players/${owner.userId}`, {}, owner.cookie);
    expect(self.status).toBe(200);
    expect(
      ((await self.json()) as { player: { communeCoeur: { nom: string } | null } }).player
        .communeCoeur?.nom,
    ).toBe('Commune Passeport Trois');
  });

  it('supprime une étape, répond false si absente, et la suppression du compte nettoie tout', async () => {
    const player = await signUp('delete');
    const other = await signUp('delete-other');

    expect(
      (await postEntry(player, { codeInsee: COMMUNE_A, visitedOn: '2026-12-01' })).status,
    ).toBe(200);
    expect(
      (await postEntry(player, { codeInsee: COMMUNE_B, visitedOn: '2026-12-01' })).status,
    ).toBe(200);
    expect((await postEntry(other, { codeInsee: COMMUNE_C, visitedOn: '2026-12-01' })).status).toBe(
      200,
    );

    const removed = await authFetch(
      `/api/v1/passport/entries/${COMMUNE_A}`,
      { method: 'DELETE' },
      player.cookie,
    );
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({
      deleted: true,
      stats: { communes: 1, departements: 1, regions: 1 },
    });

    const absent = await authFetch(
      `/api/v1/passport/entries/${COMMUNE_A}`,
      { method: 'DELETE' },
      player.cookie,
    );
    expect(absent.status).toBe(200);
    expect(await absent.json()).toEqual({
      deleted: false,
      stats: { communes: 1, departements: 1, regions: 1 },
    });

    expect((await putCommuneCoeur(player, COMMUNE_B)).status).toBe(200);
    await db.deleteFrom('user').where('id', '=', player.userId).execute();

    const orphanEntries = await db
      .selectFrom('travel_entries')
      .select('code_insee')
      .where('user_id', '=', player.userId)
      .execute();
    expect(orphanEntries).toHaveLength(0);
    const orphanProfiles = await db
      .selectFrom('user_profiles')
      .select('user_id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(orphanProfiles).toHaveLength(0);

    const otherEntries = await db
      .selectFrom('travel_entries')
      .select('code_insee')
      .where('user_id', '=', other.userId)
      .execute();
    expect(otherEntries).toHaveLength(1);
  });

  it('réutilise la recherche communale existante sans modifier sa route', async () => {
    const player = await signUp('search');
    const res = await authFetch('/api/v1/ref/communes?q=Passeport&limit=10', {}, player.cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: Array<{ codeInsee: string; nom: string; codeDepartement: string }>;
    };
    expect(body.items.map((item) => item.codeInsee).sort()).toEqual([
      COMMUNE_A,
      COMMUNE_B,
      COMMUNE_C,
    ]);
    expect(body.items.every((item) => item.codeDepartement === DEPARTEMENT_CODE)).toBe(true);
  });

  it('refuse un corps inconnu ou une propriété supplémentaire sur les routes du Passeport', async () => {
    const player = await signUp('schema');
    const extraBody = await authFetch(
      '/api/v1/passport/entries',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          codeInsee: COMMUNE_A,
          visitedOn: '2026-12-01',
          extra: true,
        }),
      },
      player.cookie,
    );
    expect(extraBody.status).toBeGreaterThanOrEqual(400);
    expect(extraBody.status).toBeLessThan(500);

    const extraProfile = await authFetch(
      '/api/v1/profile/commune-coeur',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ codeInsee: COMMUNE_A, extra: true }),
      },
      player.cookie,
    );
    expect(extraProfile.status).toBeGreaterThanOrEqual(400);
    expect(extraProfile.status).toBeLessThan(500);

    const profileRes = await authFetch('/api/v1/profile', {}, player.cookie);
    const profileBody = (await profileRes.json()) as { profile: Record<string, unknown> };
    expect(Object.keys(profileBody.profile).sort()).toEqual([
      'bio',
      'communeCoeur',
      'frame',
      'pins',
      'profilePublic',
      'pseudo',
      'title',
    ]);
  });
});
