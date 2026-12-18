import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';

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
  const pseudo = `CC-${crypto.randomUUID().slice(0, 6)}`;
  const email = `spec-commune-coeur-${label}-${crypto.randomUUID()}@hexamap.test`;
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

  await db.insertInto('ref_regions').values({ code: REGION_CODE, nom: 'Région Cœur' }).execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT_CODE,
      nom: 'Département Cœur',
      code_region: REGION_CODE,
      population: 100_000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: COMMUNE_A,
        nom: 'Commune Cœur Un',
        code_departement: DEPARTEMENT_CODE,
        code_region: REGION_CODE,
        population: 10_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
      {
        code_insee: COMMUNE_B,
        nom: 'Commune Cœur Deux',
        code_departement: DEPARTEMENT_CODE,
        code_region: REGION_CODE,
        population: 5_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
      {
        code_insee: COMMUNE_C,
        nom: 'Commune Cœur Trois',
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

describe('Commune de cœur — API', () => {
  it('un compte neuf expose une commune de cœur nulle', async () => {
    const player = await signUp('empty');

    const profileRes = await authFetch('/api/v1/profile', {}, player.cookie);
    expect(profileRes.status).toBe(200);
    const profileBody = (await profileRes.json()) as {
      profile: { communeCoeur: unknown };
    };
    expect(profileBody.profile.communeCoeur).toBeNull();

    const publicRes = await authFetch(`/api/v1/players/${player.userId}`, {}, player.cookie);
    expect(publicRes.status).toBe(200);
    const publicBody = (await publicRes.json()) as {
      player: { communeCoeur: unknown };
    };
    expect(publicBody.player.communeCoeur).toBeNull();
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
      communeCoeur: { codeInsee: COMMUNE_A, nom: 'Commune Cœur Un' },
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
      nom: 'Commune Cœur Un',
    });

    const publicRes = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(publicRes.status).toBe(200);
    const publicBody = (await publicRes.json()) as {
      player: {
        communeCoeur: { codeInsee: string; nom: string } | null;
        [key: string]: unknown;
      };
    };
    expect(publicBody.player.communeCoeur).toEqual({
      codeInsee: COMMUNE_A,
      nom: 'Commune Cœur Un',
    });
    expect(Object.hasOwn(publicBody.player, 'travelEntries')).toBe(false);
    expect(Object.hasOwn(publicBody.player, 'entries')).toBe(false);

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
    expect(hiddenRaw).not.toContain('Commune Cœur Trois');

    const self = await authFetch(`/api/v1/players/${owner.userId}`, {}, owner.cookie);
    expect(self.status).toBe(200);
    expect(
      ((await self.json()) as { player: { communeCoeur: { nom: string } | null } }).player
        .communeCoeur?.nom,
    ).toBe('Commune Cœur Trois');
  });

  it('la suppression du compte emporte la commune de cœur', async () => {
    const player = await signUp('delete');
    expect((await putCommuneCoeur(player, COMMUNE_B)).status).toBe(200);

    await db.deleteFrom('user').where('id', '=', player.userId).execute();

    const orphanProfiles = await db
      .selectFrom('user_profiles')
      .select('user_id')
      .where('user_id', '=', player.userId)
      .execute();
    expect(orphanProfiles).toHaveLength(0);
  });

  it('réutilise la recherche communale existante sans modifier sa route', async () => {
    const player = await signUp('search');
    const res = await authFetch('/api/v1/ref/communes?q=Cœur&limit=10', {}, player.cookie);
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

  it('refuse un corps inconnu ou une propriété supplémentaire sur la commune de cœur', async () => {
    const player = await signUp('schema');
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
