import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import { isFrameUnlocked, isKnownFrame, PROFILE_FRAMES, unlockedFrames } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const prefix = crypto.randomUUID().slice(0, 8);

const createdUserIds: string[] = [];

const REGION = `${prefix}-R`;
const DEPARTEMENT = `${prefix}-D`;
const COMMUNE_A = `${prefix}-C1`;
const COMMUNE_B = `${prefix}-C2`;
const MONUMENT = `${prefix}-M1`;

interface Player {
  cookie: string;
  userId: string;
  pseudo: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface PinBody {
  position: number;
  userCardId: string;
  category: string;
  refCode: string;
  rarity: string | null;
  nom: string;
  score: number | null;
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
  const pseudo = `VI-${crypto.randomUUID().slice(0, 6)}`;
  const email = `spec-showcase-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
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
    .values(
      category === 'MONUMENT'
        ? { user_id: userId, category, ref_code: refCode, rarity: null, score: null }
        : { user_id: userId, category, ref_code: refCode, rarity, score },
    )
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

function setPinsRequest(player: Player, userCardIds: string[]): Promise<Response> {
  return authFetch('/api/v1/profile/pins', jsonInit('PUT', { userCardIds }), player.cookie);
}

function setFrameRequest(player: Player, frame: string | null): Promise<Response> {
  return authFetch('/api/v1/profile/frame', jsonInit('PUT', { frame }), player.cookie);
}

async function insertFixtures(): Promise<void> {
  await db.insertInto('ref_regions').values({ code: REGION, nom: 'Région Vitrine' }).execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT,
      nom: 'Département Vitrine',
      code_region: REGION,
      population: 100_000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: COMMUNE_A,
        nom: 'Commune Vitrine Un',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 10_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
      {
        code_insee: COMMUNE_B,
        nom: 'Commune Vitrine Deux',
        code_departement: DEPARTEMENT,
        code_region: REGION,
        population: 5_000,
        rarete: 'COMMUNE',
        score_base: 100,
      },
    ])
    .execute();
  await db
    .insertInto('ref_monuments')
    .values({
      code: MONUMENT,
      nom: 'Monument Vitrine',
      code_departement: DEPARTEMENT,
      code_region: REGION,
      description: 'Monument de spécimen de la vitrine.',
    })
    .execute();
}

async function cleanupFixtures(): Promise<void> {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.deleteFrom('ref_monuments').where('code', '=', MONUMENT).execute();
  await db.deleteFrom('ref_communes').where('code_insee', 'in', [COMMUNE_A, COMMUNE_B]).execute();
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

describe('Cadres — règles pures', () => {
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
        nom: 'Commune Vitrine Deux',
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
        nom: 'Commune Vitrine Un',
        score: 750,
        blasonUrl: null,
        blasonCredit: null,
      },
      {
        position: 3,
        userCardId: cardM,
        category: 'MONUMENT',
        refCode: MONUMENT,
        rarity: null,
        nom: 'Monument Vitrine',
        score: null,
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
    expect(publicBody.player.pins[0]?.nom).toBe('Commune Vitrine Un');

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

  it('Edge — supprimer le compte emporte épingles et profil par cascade', async () => {
    process.env.ACCOUNT_DELETION_ENABLED = 'true';
    try {
      const account = await signUp('delete');
      const card = await insertCard(account.userId, 'COMMUNE', COMMUNE_A);
      expect((await setPinsRequest(account, [card])).status).toBe(200);
      await db
        .insertInto('user_profiles')
        .values({ user_id: account.userId, frame: 'CUIVRE' })
        .execute();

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
