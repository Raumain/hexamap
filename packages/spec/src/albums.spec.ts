import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import {
  ALBUM_CATEGORIES,
  ALBUM_MAX_COUNT,
  ALBUM_MAX_ENTRIES,
  ALBUM_NAME_MAX,
  isAlbumCategory,
  isFrameUnlocked,
  isKnownFrame,
  normalizeAlbumName,
  PROFILE_FRAMES,
  unlockedFrames,
} from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);

const createdUserIds: string[] = [];

const REGION = `${prefix}-R`;
const DEPARTEMENT = `${prefix}-D`;
const COMMUNE_A = `${prefix}-C1`;
const COMMUNE_B = `${prefix}-C2`;
const COMMUNE_C = `${prefix}-C3`;
const MONUMENT = `${prefix}-M1`;
let odonymeId = '';

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface AlbumEntryBody {
  category: string;
  refCode: string;
  nom: string;
  owned: boolean;
}

interface AlbumBody {
  id: string;
  name: string;
  entries: AlbumEntryBody[];
}

interface AlbumSummaryBody {
  id: string;
  name: string;
  entryCount: number;
  updatedAt: string;
}

interface PinBody {
  position: number;
  userCardId: string;
  category: string;
  refCode: string;
  rarity: string;
  nom: string;
  score: number;
  blasonUrl: string | null;
  blasonCredit: string | null;
}

interface ProfileBody {
  profile: {
    pseudo: string | null;
    bio: string | null;
    profilePublic: boolean;
    title: string | null;
    communeCoeur: { codeInsee: string; nom: string } | null;
    pins: PinBody[];
    frame: string | null;
  };
}

interface PublicPlayerBody {
  player: {
    id: string;
    pseudo: string;
    bio: string | null;
    communeCoeur: { codeInsee: string; nom: string } | null;
    pins: PinBody[];
    frame: string | null;
    cardsOwned: number;
  };
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  const pseudo = `AL-${crypto.randomUUID().slice(0, 6)}`;
  const email = `spec-albums-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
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
  return {
    cookie: extractSessionCookie(res),
    userId: body.user.id,
    pseudo: `guest-${crypto.randomUUID().slice(0, 6)}`,
  };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function insertCard(
  userId: string,
  category: 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE' | 'MONUMENT',
  refCode: string,
  rarity: 'COMMUNE' | 'INHABITUELLE' | 'RARE' | 'EPIQUE' | 'LEGENDAIRE' | 'MYTHIQUE' = 'RARE',
  score = 750,
): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({ user_id: userId, category, ref_code: refCode, rarity, score })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

function createAlbumRequest(player: Player, name: string): Promise<Response> {
  return authFetch('/api/v1/albums', jsonInit('POST', { name }), player.cookie);
}

function addEntryRequest(
  player: Player,
  albumId: string,
  category: string,
  refCode: string,
): Promise<Response> {
  return authFetch(
    `/api/v1/albums/${albumId}/entries`,
    jsonInit('POST', { category, refCode }),
    player.cookie,
  );
}

function setPinsRequest(player: Player, userCardIds: string[]): Promise<Response> {
  return authFetch('/api/v1/profile/pins', jsonInit('PUT', { userCardIds }), player.cookie);
}

function setFrameRequest(player: Player, frame: string | null): Promise<Response> {
  return authFetch('/api/v1/profile/frame', jsonInit('PUT', { frame }), player.cookie);
}

async function insertFixtures(): Promise<void> {
  await db.insertInto('ref_regions').values({ code: REGION, nom: 'Région Album' }).execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT,
      nom: 'Département Album',
      code_region: REGION,
      population: 100_000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: COMMUNE_A,
        nom: 'Commune Album Un',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 10_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
      {
        code_insee: COMMUNE_B,
        nom: 'Commune Album Deux',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 5_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
      {
        code_insee: COMMUNE_C,
        nom: 'Commune Album Trois',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 2_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
    ])
    .execute();

  const odonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-rue-album`,
      nom_affichage: 'Rue Album',
      nb_communes: 2,
      rarete: 'RARE',
      score_base: 750,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  odonymeId = odonyme.id;

  await db
    .insertInto('ref_monuments')
    .values({
      code: MONUMENT,
      nom: 'Monument Album',
      code_departement: DEPARTEMENT,
      code_region: REGION,
      description: 'Monument de spécimen des albums.',
      rarete: 'RARE',
      score_base: 750,
    })
    .execute();
}

async function cleanupFixtures(): Promise<void> {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  if (odonymeId !== '') {
    await db.deleteFrom('ref_odonymes').where('id', '=', odonymeId).execute();
  }
  await db.deleteFrom('ref_monuments').where('code', '=', MONUMENT).execute();
  await db
    .deleteFrom('ref_communes')
    .where('code_insee', 'in', [COMMUNE_A, COMMUNE_B, COMMUNE_C])
    .execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION).execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await insertFixtures();
});

afterAll(async () => {
  await cleanupFixtures();
  await db.destroy();
});

describe('Albums et cadres — règles pures', () => {
  it('les limites d’album sont celles du contrat', () => {
    expect(ALBUM_MAX_COUNT).toBe(5);
    expect(ALBUM_MAX_ENTRIES).toBe(50);
    expect(ALBUM_NAME_MAX).toBe(60);
  });

  it('normalise le nom : trim, refus du vide et de plus de 60 caractères', () => {
    expect(normalizeAlbumName('  Mon voyage  ')).toEqual({ ok: true, name: 'Mon voyage' });
    expect(normalizeAlbumName('a'.repeat(60))).toEqual({ ok: true, name: 'a'.repeat(60) });
    expect(normalizeAlbumName('')).toEqual({ ok: false, reason: 'EMPTY' });
    expect(normalizeAlbumName('   \t')).toEqual({ ok: false, reason: 'EMPTY' });
    expect(normalizeAlbumName('a'.repeat(61))).toEqual({ ok: false, reason: 'TOO_LONG' });
  });

  it('les catégories d’album sont les cinq catégories d’affichage', () => {
    expect(ALBUM_CATEGORIES).toEqual(['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE', 'MONUMENT']);
    for (const category of ALBUM_CATEGORIES) {
      expect(isAlbumCategory(category)).toBe(true);
    }
    expect(isAlbumCategory('INCONNUE')).toBe(false);
    expect(isAlbumCategory('RUE ')).toBe(false);
  });

  it('les cadres sont gagnables uniquement, sans achat ni prix', () => {
    expect(PROFILE_FRAMES).toEqual([
      { key: 'CUIVRE', label: 'Cuivre', threshold: 100 },
      { key: 'ARGENT', label: 'Argent', threshold: 1000 },
      { key: 'OR', label: 'Or', threshold: 5000 },
    ]);
    for (const frame of PROFILE_FRAMES) {
      expect(Object.keys(frame).sort()).toEqual(['key', 'label', 'threshold']);
      expect(Object.hasOwn(frame, 'price')).toBe(false);
      expect(Object.hasOwn(frame, 'purchasable')).toBe(false);
    }
  });

  it('reconnaît les trois cadres et ignore les clés inconnues', () => {
    expect(isKnownFrame('CUIVRE')).toBe(true);
    expect(isKnownFrame('ARGENT')).toBe(true);
    expect(isKnownFrame('OR')).toBe(true);
    expect(isKnownFrame('cuivre')).toBe(false);
    expect(isKnownFrame('PLATINE')).toBe(false);
  });

  it('débloque un cadre au seuil exact de cartes distinctes', () => {
    expect(isFrameUnlocked('CUIVRE', 99)).toBe(false);
    expect(isFrameUnlocked('CUIVRE', 100)).toBe(true);
    expect(isFrameUnlocked('ARGENT', 999)).toBe(false);
    expect(isFrameUnlocked('ARGENT', 1000)).toBe(true);
    expect(isFrameUnlocked('OR', 4999)).toBe(false);
    expect(isFrameUnlocked('OR', 5000)).toBe(true);
    expect(isFrameUnlocked('PLATINE', 10_000)).toBe(false);

    expect(unlockedFrames(0).map((frame) => frame.key)).toEqual([]);
    expect(unlockedFrames(100).map((frame) => frame.key)).toEqual(['CUIVRE']);
    expect(unlockedFrames(1000).map((frame) => frame.key)).toEqual(['CUIVRE', 'ARGENT']);
    expect(unlockedFrames(5000).map((frame) => frame.key)).toEqual(['CUIVRE', 'ARGENT', 'OR']);
  });
});

describe('Albums — API privée', () => {
  it('Setup — la liste d’un compte neuf est vide avec les trois cartes de fixture', async () => {
    const player = await signUp('setup');
    await insertCard(player.userId, 'COMMUNE', COMMUNE_A);
    await insertCard(player.userId, 'COMMUNE', COMMUNE_B);
    await insertCard(player.userId, 'MONUMENT', MONUMENT);

    const res = await authFetch('/api/v1/albums', {}, player.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ albums: [], maxAlbums: 5 });
  });

  it('Happy path — créer, ajouter, possession réelle, renommer, retirer, supprimer', async () => {
    const owner = await signUp('happy');
    await insertCard(owner.userId, 'COMMUNE', COMMUNE_A);
    await insertCard(owner.userId, 'COMMUNE', COMMUNE_B);

    const create = await createAlbumRequest(owner, '  Mon voyage  ');
    expect(create.status).toBe(201);
    const created = (await create.json()) as { album: AlbumBody };
    expect(created.album.name).toBe('Mon voyage');
    expect(created.album.entries).toEqual([]);
    expect(typeof created.album.id).toBe('string');
    const albumId = created.album.id;

    const addOwned = await addEntryRequest(owner, albumId, 'COMMUNE', COMMUNE_A);
    expect(addOwned.status).toBe(200);
    const addUnowned = await addEntryRequest(owner, albumId, 'COMMUNE', COMMUNE_C);
    expect(addUnowned.status).toBe(200);

    // Doublon idempotent : la même référence ne crée pas une seconde ligne.
    const duplicate = await addEntryRequest(owner, albumId, 'COMMUNE', COMMUNE_A);
    expect(duplicate.status).toBe(200);
    expect(((await duplicate.json()) as { album: AlbumBody }).album.entries).toHaveLength(2);

    const get = await authFetch(`/api/v1/albums/${albumId}`, {}, owner.cookie);
    expect(get.status).toBe(200);
    const detail = (await get.json()) as { album: AlbumBody; maxEntries: number };
    expect(detail.maxEntries).toBe(50);
    expect(detail.album.id).toBe(albumId);
    expect(detail.album.name).toBe('Mon voyage');
    expect(detail.album.entries).toHaveLength(2);

    const entryA = detail.album.entries.find((entry) => entry.refCode === COMMUNE_A);
    expect(entryA).toEqual({
      category: 'COMMUNE',
      refCode: COMMUNE_A,
      nom: 'Commune Album Un',
      owned: true,
    });
    const entryC = detail.album.entries.find((entry) => entry.refCode === COMMUNE_C);
    expect(entryC).toEqual({
      category: 'COMMUNE',
      refCode: COMMUNE_C,
      nom: 'Commune Album Trois',
      owned: false,
    });

    // La possession est recalculée à chaque lecture, jamais figée à l'ajout.
    await insertCard(owner.userId, 'COMMUNE', COMMUNE_C);
    const getAfterOwned = await authFetch(`/api/v1/albums/${albumId}`, {}, owner.cookie);
    expect(getAfterOwned.status).toBe(200);
    const afterOwned = (await getAfterOwned.json()) as { album: AlbumBody };
    expect(afterOwned.album.entries.find((entry) => entry.refCode === COMMUNE_C)?.owned).toBe(true);

    const rename = await authFetch(
      `/api/v1/albums/${albumId}`,
      jsonInit('PATCH', { name: 'Mon nouveau voyage' }),
      owner.cookie,
    );
    expect(rename.status).toBe(200);
    const renamed = (await rename.json()) as { album: AlbumBody };
    expect(renamed.album.name).toBe('Mon nouveau voyage');
    expect(renamed.album.entries).toHaveLength(2);

    const list = await authFetch('/api/v1/albums', {}, owner.cookie);
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as { albums: AlbumSummaryBody[]; maxAlbums: number };
    expect(listBody.maxAlbums).toBe(5);
    expect(listBody.albums).toHaveLength(1);
    const summary = listBody.albums[0];
    expect(summary?.id).toBe(albumId);
    expect(summary?.name).toBe('Mon nouveau voyage');
    expect(summary?.entryCount).toBe(2);
    expect(typeof summary?.updatedAt).toBe('string');

    const remove = await authFetch(
      `/api/v1/albums/${albumId}/entries/COMMUNE/${encodeURIComponent(COMMUNE_A)}`,
      { method: 'DELETE' },
      owner.cookie,
    );
    expect(remove.status).toBe(200);
    const removed = (await remove.json()) as { album: AlbumBody };
    expect(removed.album.entries.map((entry) => entry.refCode)).toEqual([COMMUNE_C]);

    const del = await authFetch(`/api/v1/albums/${albumId}`, { method: 'DELETE' }, owner.cookie);
    expect(del.status).toBe(200);
    expect(await del.json()).toEqual({ deleted: true });

    const orphanEntries = await db
      .selectFrom('user_album_entries')
      .selectAll()
      .where('album_id', '=', albumId)
      .execute();
    expect(orphanEntries).toHaveLength(0);

    const missing = await authFetch(`/api/v1/albums/${albumId}`, {}, owner.cookie);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as ErrorBody).code).toBe('ALBUM_NOT_FOUND');
  });

  it('Happy path — les cinq catégories de référentiel sont acceptées', async () => {
    const owner = await signUp('refs');
    const create = await createAlbumRequest(owner, 'Toutes les planches');
    expect(create.status).toBe(201);
    const albumId = ((await create.json()) as { album: AlbumBody }).album.id;

    const cases: Array<[string, string, string]> = [
      ['REGION', REGION, 'Région Album'],
      ['DEPARTEMENT', DEPARTEMENT, 'Département Album'],
      ['COMMUNE', COMMUNE_A, 'Commune Album Un'],
      ['RUE', odonymeId, 'Rue Album'],
      ['MONUMENT', MONUMENT, 'Monument Album'],
    ];

    for (const [category, refCode, nom] of cases) {
      const res = await addEntryRequest(owner, albumId, category, refCode);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { album: AlbumBody };
      const entry = body.album.entries.find(
        (candidate) => candidate.category === category && candidate.refCode === refCode,
      );
      expect(entry?.nom).toBe(nom);
      expect(entry?.owned).toBe(false);
    }

    const get = await authFetch(`/api/v1/albums/${albumId}`, {}, owner.cookie);
    expect(get.status).toBe(200);
    expect(((await get.json()) as { album: AlbumBody }).album.entries).toHaveLength(5);
  });

  it('Edge — le sixième album est refusé (409 ALBUM_LIMIT_REACHED)', async () => {
    const owner = await signUp('limit');
    for (let index = 1; index <= 5; index += 1) {
      const res = await createAlbumRequest(owner, `Album ${index}`);
      expect(res.status).toBe(201);
    }

    const sixth = await createAlbumRequest(owner, 'Album 6');
    expect(sixth.status).toBe(409);
    expect(((await sixth.json()) as ErrorBody).code).toBe('ALBUM_LIMIT_REACHED');

    const list = await authFetch('/api/v1/albums', {}, owner.cookie);
    const body = (await list.json()) as { albums: AlbumSummaryBody[] };
    expect(body.albums).toHaveLength(5);
  });

  it('Edge — la 51e entrée est refusée sans écriture partielle', async () => {
    const owner = await signUp('entries-limit');
    const create = await createAlbumRequest(owner, 'Album plein');
    expect(create.status).toBe(201);
    const albumId = ((await create.json()) as { album: AlbumBody }).album.id;

    await db
      .insertInto('user_album_entries')
      .values(
        Array.from({ length: 50 }, (_, index) => ({
          album_id: albumId,
          category: 'COMMUNE' as const,
          ref_code: `${prefix}-seed-${index}`,
        })),
      )
      .execute();

    const overflow = await addEntryRequest(owner, albumId, 'COMMUNE', COMMUNE_A);
    expect(overflow.status).toBe(409);
    expect(((await overflow.json()) as ErrorBody).code).toBe('ALBUM_ENTRY_LIMIT_REACHED');

    const count = await db
      .selectFrom('user_album_entries')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('album_id', '=', albumId)
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(50);
  });

  it('Edge — nom vide ou trop long 422, doublon de nom 409', async () => {
    const owner = await signUp('names');

    for (const name of ['', '   ', 'a'.repeat(61)]) {
      const res = await createAlbumRequest(owner, name);
      expect(res.status).toBe(422);
      expect(((await res.json()) as ErrorBody).code).toBe('ALBUM_INVALID_NAME');
    }

    const first = await createAlbumRequest(owner, 'Doublon');
    expect(first.status).toBe(201);
    const duplicate = await createAlbumRequest(owner, '  Doublon  ');
    expect(duplicate.status).toBe(409);
    expect(((await duplicate.json()) as ErrorBody).code).toBe('ALBUM_NAME_TAKEN');

    const second = await createAlbumRequest(owner, 'Autre');
    expect(second.status).toBe(201);
    const secondId = ((await second.json()) as { album: AlbumBody }).album.id;

    const renameDuplicate = await authFetch(
      `/api/v1/albums/${secondId}`,
      jsonInit('PATCH', { name: 'Doublon' }),
      owner.cookie,
    );
    expect(renameDuplicate.status).toBe(409);
    expect(((await renameDuplicate.json()) as ErrorBody).code).toBe('ALBUM_NAME_TAKEN');

    const renameInvalid = await authFetch(
      `/api/v1/albums/${secondId}`,
      jsonInit('PATCH', { name: '   ' }),
      owner.cookie,
    );
    expect(renameInvalid.status).toBe(422);
    expect(((await renameInvalid.json()) as ErrorBody).code).toBe('ALBUM_INVALID_NAME');

    const list = await authFetch('/api/v1/albums', {}, owner.cookie);
    const body = (await list.json()) as { albums: AlbumSummaryBody[] };
    expect(body.albums).toHaveLength(2);
    expect(body.albums.find((album) => album.id === secondId)?.name).toBe('Autre');
  });

  it('Edge — référence inexistante 404 et album d’un autre joueur 404', async () => {
    const owner = await signUp('refs-missing');
    const other = await signUp('other');
    const create = await createAlbumRequest(owner, 'Album privé');
    expect(create.status).toBe(201);
    const albumId = ((await create.json()) as { album: AlbumBody }).album.id;

    for (const [category, refCode] of [
      ['COMMUNE', `${prefix}-INEXISTANTE`],
      ['REGION', `${prefix}-R-NOPE`],
      ['DEPARTEMENT', `${prefix}-D-NOPE`],
      ['RUE', 'pas-un-nombre'],
      ['MONUMENT', `${prefix}-M-NOPE`],
    ] as const) {
      const res = await addEntryRequest(owner, albumId, category, refCode);
      expect(res.status).toBe(404);
      expect(((await res.json()) as ErrorBody).code).toBe('ALBUM_REFERENCE_NOT_FOUND');
    }

    const entries = await db
      .selectFrom('user_album_entries')
      .selectAll()
      .where('album_id', '=', albumId)
      .execute();
    expect(entries).toHaveLength(0);

    const foreignGet = await authFetch(`/api/v1/albums/${albumId}`, {}, other.cookie);
    expect(foreignGet.status).toBe(404);
    expect(((await foreignGet.json()) as ErrorBody).code).toBe('ALBUM_NOT_FOUND');

    const foreignPatch = await authFetch(
      `/api/v1/albums/${albumId}`,
      jsonInit('PATCH', { name: 'Volé' }),
      other.cookie,
    );
    expect(foreignPatch.status).toBe(404);
    expect(((await foreignPatch.json()) as ErrorBody).code).toBe('ALBUM_NOT_FOUND');

    const foreignDelete = await authFetch(
      `/api/v1/albums/${albumId}`,
      { method: 'DELETE' },
      other.cookie,
    );
    expect(foreignDelete.status).toBe(404);

    const foreignAdd = await addEntryRequest(other, albumId, 'COMMUNE', COMMUNE_A);
    expect(foreignAdd.status).toBe(404);
    expect(((await foreignAdd.json()) as ErrorBody).code).toBe('ALBUM_NOT_FOUND');

    const foreignRemove = await authFetch(
      `/api/v1/albums/${albumId}/entries/COMMUNE/${encodeURIComponent(COMMUNE_A)}`,
      { method: 'DELETE' },
      other.cookie,
    );
    expect(foreignRemove.status).toBe(404);

    const nonNumeric = await authFetch('/api/v1/albums/pas-un-nombre', {}, owner.cookie);
    expect(nonNumeric.status).toBe(404);
    expect(((await nonNumeric.json()) as ErrorBody).code).toBe('ALBUM_NOT_FOUND');

    const stillThere = await authFetch(`/api/v1/albums/${albumId}`, {}, owner.cookie);
    expect(stillThere.status).toBe(200);
    const detail = (await stillThere.json()) as { album: AlbumBody };
    expect(detail.album.name).toBe('Album privé');
    expect(detail.album.entries).toHaveLength(0);
  });
});

describe('Vitrine épinglée — API', () => {
  it('Happy path — épingles ordonnées, exposées sur /profile et la vitrine publique', async () => {
    const owner = await signUp('pins');
    const viewer = await signUp('pins-viewer');
    const cardA = await insertCard(owner.userId, 'COMMUNE', COMMUNE_A);
    const cardB = await insertCard(owner.userId, 'COMMUNE', COMMUNE_B, 'RARE', 980);
    const cardM = await insertCard(owner.userId, 'MONUMENT', MONUMENT);

    const res = await setPinsRequest(owner, [cardB, cardA, cardM]);
    expect(res.status).toBe(200);
    const pins = ((await res.json()) as { pins: PinBody[] }).pins;
    expect(pins).toEqual([
      {
        position: 1,
        userCardId: cardB,
        category: 'COMMUNE',
        refCode: COMMUNE_B,
        rarity: 'RARE',
        nom: 'Commune Album Deux',
        score: 980,
        blasonUrl: null,
        blasonCredit: null,
      },
      {
        position: 2,
        userCardId: cardA,
        category: 'COMMUNE',
        refCode: COMMUNE_A,
        rarity: 'RARE',
        nom: 'Commune Album Un',
        score: 750,
        blasonUrl: null,
        blasonCredit: null,
      },
      {
        position: 3,
        userCardId: cardM,
        category: 'MONUMENT',
        refCode: MONUMENT,
        rarity: 'RARE',
        nom: 'Monument Album',
        score: 750,
        blasonUrl: null,
        blasonCredit: null,
      },
    ]);
    expect(Object.keys(pins[0] as PinBody).sort()).toEqual([
      'blasonCredit',
      'blasonUrl',
      'category',
      'nom',
      'position',
      'rarity',
      'refCode',
      'score',
      'userCardId',
    ]);

    const profileRes = await authFetch('/api/v1/profile', {}, owner.cookie);
    expect(profileRes.status).toBe(200);
    const profileBody = (await profileRes.json()) as ProfileBody;
    expect(Object.keys(profileBody.profile).sort()).toEqual([
      'bio',
      'communeCoeur',
      'frame',
      'pins',
      'profilePublic',
      'pseudo',
      'title',
    ]);
    expect(profileBody.profile.pins).toEqual(pins);
    expect(profileBody.profile.frame).toBeNull();

    const publicRes = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(publicRes.status).toBe(200);
    const publicBody = (await publicRes.json()) as PublicPlayerBody;
    expect(publicBody.player.pins).toEqual(pins);
    expect(publicBody.player.frame).toBeNull();
    expect(Object.hasOwn(publicBody.player, 'communeCoeur')).toBe(true);

    const reordered = await setPinsRequest(owner, [cardM, cardA]);
    expect(reordered.status).toBe(200);
    const reorderedPins = ((await reordered.json()) as { pins: PinBody[] }).pins;
    expect(reorderedPins.map((pin) => pin.position)).toEqual([1, 2]);
    expect(reorderedPins.map((pin) => pin.userCardId)).toEqual([cardM, cardA]);

    const cleared = await setPinsRequest(owner, []);
    expect(cleared.status).toBe(200);
    expect(((await cleared.json()) as { pins: PinBody[] }).pins).toEqual([]);

    const rows = await db
      .selectFrom('user_pinned_cards')
      .selectAll()
      .where('user_id', '=', owner.userId)
      .execute();
    expect(rows).toHaveLength(0);
  });

  it('Edge — six épingles, doublon, carte d’autrui et cascade de carte supprimée', async () => {
    const owner = await signUp('pins-edge');
    const other = await signUp('pins-other');
    const cards: string[] = [];
    for (let index = 0; index < 6; index += 1) {
      cards.push(await insertCard(owner.userId, 'COMMUNE', `${prefix}-pin-${index}`));
    }
    const foreignCard = await insertCard(other.userId, 'COMMUNE', COMMUNE_A);

    const tooMany = await setPinsRequest(owner, cards);
    expect(tooMany.status).toBe(409);
    expect(((await tooMany.json()) as ErrorBody).code).toBe('PIN_LIMIT_REACHED');

    const duplicate = await setPinsRequest(owner, [cards[0] as string, cards[0] as string]);
    expect(duplicate.status).toBe(409);
    expect(((await duplicate.json()) as ErrorBody).code).toBe('PIN_DUPLICATE');

    const notOwned = await setPinsRequest(owner, [foreignCard]);
    expect(notOwned.status).toBe(409);
    expect(((await notOwned.json()) as ErrorBody).code).toBe('PIN_NOT_OWNED');

    const unknown = await setPinsRequest(owner, [crypto.randomUUID()]);
    expect(unknown.status).toBe(409);
    expect(((await unknown.json()) as ErrorBody).code).toBe('PIN_NOT_OWNED');

    const emptyRows = await db
      .selectFrom('user_pinned_cards')
      .selectAll()
      .where('user_id', '=', owner.userId)
      .execute();
    expect(emptyRows).toHaveLength(0);

    const pinnedCard = cards[0] as string;
    const valid = await setPinsRequest(owner, [pinnedCard]);
    expect(valid.status).toBe(200);
    expect(((await valid.json()) as { pins: PinBody[] }).pins).toHaveLength(1);

    await db.deleteFrom('user_cards').where('id', '=', pinnedCard).execute();
    const afterCardDeleted = await authFetch('/api/v1/profile', {}, owner.cookie);
    expect(afterCardDeleted.status).toBe(200);
    expect(((await afterCardDeleted.json()) as ProfileBody).profile.pins).toEqual([]);
  });

  it('Happy path — cadre débloqué à 100 cartes distinctes, public, puis retrait null', async () => {
    const owner = await signUp('frame');
    const viewer = await signUp('frame-viewer');

    const bulk = Array.from({ length: 99 }, (_, index) => ({
      user_id: owner.userId,
      category: 'COMMUNE' as const,
      ref_code: `${prefix}-F-${index}`,
      rarity: 'COMMUNE' as const,
      score: 200,
    }));
    // Cinq doublons d'une même carte : le seuil compte les cartes distinctes,
    // pas les lignes de `user_cards`.
    for (let index = 0; index < 5; index += 1) {
      bulk.push({
        user_id: owner.userId,
        category: 'COMMUNE' as const,
        ref_code: `${prefix}-F-0`,
        rarity: 'COMMUNE' as const,
        score: 200,
      });
    }
    await db.insertInto('user_cards').values(bulk).execute();

    const early = await setFrameRequest(owner, 'CUIVRE');
    expect(early.status).toBe(403);
    expect(((await early.json()) as ErrorBody).code).toBe('FRAME_NOT_UNLOCKED');

    const hundredth = await insertCard(owner.userId, 'COMMUNE', COMMUNE_A);
    const ok = await setFrameRequest(owner, 'CUIVRE');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ frame: 'CUIVRE' });

    for (const frame of ['ARGENT', 'OR']) {
      const locked = await setFrameRequest(owner, frame);
      expect(locked.status).toBe(403);
      expect(((await locked.json()) as ErrorBody).code).toBe('FRAME_NOT_UNLOCKED');
    }

    for (const frame of ['PLATINE', 'cuivre', '']) {
      const invalid = await setFrameRequest(owner, frame);
      expect(invalid.status).toBe(422);
      expect(((await invalid.json()) as ErrorBody).code).toBe('FRAME_INVALID');
    }

    const pinned = await setPinsRequest(owner, [hundredth]);
    expect(pinned.status).toBe(200);

    const profileRes = await authFetch('/api/v1/profile', {}, owner.cookie);
    const profileBody = (await profileRes.json()) as ProfileBody;
    expect(profileBody.profile.frame).toBe('CUIVRE');

    const publicRes = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(publicRes.status).toBe(200);
    const publicBody = (await publicRes.json()) as PublicPlayerBody;
    expect(publicBody.player.frame).toBe('CUIVRE');
    expect(publicBody.player.pins).toHaveLength(1);
    expect(publicBody.player.pins[0]?.nom).toBe('Commune Album Un');

    const cleared = await setFrameRequest(owner, null);
    expect(cleared.status).toBe(200);
    expect(await cleared.json()).toEqual({ frame: null });

    const afterClear = await authFetch('/api/v1/profile', {}, owner.cookie);
    expect(((await afterClear.json()) as ProfileBody).profile.frame).toBeNull();
    const publicAfterClear = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(((await publicAfterClear.json()) as PublicPlayerBody).player.frame).toBeNull();
  });

  it('Edge — vitrine privée, inconnue ou bloquée : toujours 404 sans fuite', async () => {
    const owner = await signUp('private');
    const viewer = await signUp('private-viewer');
    const card = await insertCard(owner.userId, 'COMMUNE', COMMUNE_A);
    expect((await setPinsRequest(owner, [card])).status).toBe(200);
    await db
      .insertInto('user_profiles')
      .values({ user_id: owner.userId, frame: 'CUIVRE' })
      .execute();

    const patch = await authFetch(
      '/api/v1/profile',
      jsonInit('PATCH', { profilePublic: false }),
      owner.cookie,
    );
    expect(patch.status).toBe(200);

    const hidden = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(hidden.status).toBe(404);
    const hiddenBody = (await hidden.json()) as ErrorBody;
    expect(hiddenBody.code).toBe('PLAYER_NOT_FOUND');
    expect(Object.keys(hiddenBody).sort()).toEqual(['code', 'message']);
    const hiddenText = JSON.stringify(hiddenBody);
    expect(hiddenText).not.toContain('CUIVRE');
    expect(hiddenText).not.toContain('pins');
    expect(hiddenText).not.toContain('userCardId');

    const unknown = await authFetch(`/api/v1/players/${crypto.randomUUID()}`, {}, viewer.cookie);
    expect(unknown.status).toBe(404);
    const unknownBody = (await unknown.json()) as ErrorBody;
    expect(unknownBody).toEqual(hiddenBody);

    // Le propriétaire voit toujours sa propre vitrine malgré le privé.
    const self = await authFetch(`/api/v1/players/${owner.userId}`, {}, owner.cookie);
    expect(self.status).toBe(200);
    const selfBody = (await self.json()) as PublicPlayerBody;
    expect(selfBody.player.frame).toBe('CUIVRE');
    expect(selfBody.player.pins).toHaveLength(1);

    // Vitrine publique rétablie puis bloquée : le blocage masque aussi tout.
    const publicAgain = await authFetch(
      '/api/v1/profile',
      jsonInit('PATCH', { profilePublic: true }),
      owner.cookie,
    );
    expect(publicAgain.status).toBe(200);
    await db
      .insertInto('blocks')
      .values({ blocker_id: owner.userId, blocked_id: viewer.userId })
      .execute();

    const blocked = await authFetch(`/api/v1/players/${owner.userId}`, {}, viewer.cookie);
    expect(blocked.status).toBe(404);
    const blockedBody = (await blocked.json()) as ErrorBody;
    expect(blockedBody).toEqual(hiddenBody);
    const blockedText = JSON.stringify(blockedBody);
    expect(blockedText).not.toContain('CUIVRE');
    expect(blockedText).not.toContain('pins');
  });

  it('Edge — invités et anonymes : 403 GUEST_REGISTRATION_REQUIRED, 401 UNAUTHORIZED', async () => {
    const routes: Array<[string, RequestInit]> = [
      ['/api/v1/albums', { method: 'GET' }],
      ['/api/v1/albums', jsonInit('POST', { name: 'Album invité' })],
      ['/api/v1/albums/1', { method: 'GET' }],
      ['/api/v1/albums/1', jsonInit('PATCH', { name: 'Album invité' })],
      ['/api/v1/albums/1', { method: 'DELETE' }],
      ['/api/v1/albums/1/entries', jsonInit('POST', { category: 'COMMUNE', refCode: COMMUNE_A })],
      [`/api/v1/albums/1/entries/COMMUNE/${encodeURIComponent(COMMUNE_A)}`, { method: 'DELETE' }],
      ['/api/v1/profile/pins', jsonInit('PUT', { userCardIds: [] })],
      ['/api/v1/profile/frame', jsonInit('PUT', { frame: null })],
    ];

    const guest = await signInGuest();
    for (const [path, init] of routes) {
      const anonymous = await authFetch(path, init);
      expect(anonymous.status).toBe(401);
      expect(((await anonymous.json()) as ErrorBody).code).toBe('UNAUTHORIZED');

      const res = await authFetch(path, init, guest.cookie);
      expect(res.status).toBe(403);
      expect(((await res.json()) as ErrorBody).code).toBe('GUEST_REGISTRATION_REQUIRED');
    }
  });

  it('Edge — supprimer le compte emporte albums, entrées et épingles par cascade', async () => {
    process.env.ACCOUNT_DELETION_ENABLED = 'true';
    try {
      const account = await signUp('delete');
      const card = await insertCard(account.userId, 'COMMUNE', COMMUNE_A);
      const create = await createAlbumRequest(account, 'Album à supprimer');
      expect(create.status).toBe(201);
      const albumId = ((await create.json()) as { album: AlbumBody }).album.id;
      expect((await addEntryRequest(account, albumId, 'COMMUNE', COMMUNE_A)).status).toBe(200);
      expect((await setPinsRequest(account, [card])).status).toBe(200);

      const del = await authFetch(
        '/api/v1/account',
        jsonInit('DELETE', { password: 'motdepasse-123', confirmation: account.pseudo }),
        account.cookie,
      );
      expect(del.status).toBe(200);
      expect(((await del.json()) as { deleted: boolean }).deleted).toBe(true);

      const users = await db
        .selectFrom('user')
        .select('id')
        .where('id', '=', account.userId)
        .execute();
      expect(users).toHaveLength(0);

      const albums = await db
        .selectFrom('user_albums')
        .select('id')
        .where('user_id', '=', account.userId)
        .execute();
      expect(albums).toHaveLength(0);

      const entries = await db
        .selectFrom('user_album_entries')
        .select('ref_code')
        .where('album_id', '=', albumId)
        .execute();
      expect(entries).toHaveLength(0);

      const pins = await db
        .selectFrom('user_pinned_cards')
        .select('position')
        .where('user_id', '=', account.userId)
        .execute();
      expect(pins).toHaveLength(0);

      const profiles = await db
        .selectFrom('user_profiles')
        .select('user_id')
        .where('user_id', '=', account.userId)
        .execute();
      expect(profiles).toHaveLength(0);
    } finally {
      process.env.ACCOUNT_DELETION_ENABLED = 'false';
    }
  });
});
