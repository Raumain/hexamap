import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import { badgePeriodLabel, CATEGORY, type Category, RARITY, type Rarity } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

// --- état du seed (préfixe unique par exécution pour ne jamais entrer en collision) ---
const prefix = crypto.randomUUID().slice(0, 8);
const seeded = {
  regionCode: `${prefix}-84`,
  departementCode: `${prefix}-69`,
  communeCode: `${prefix}-69123`,
  odonymeId: '',
  communePopulation: 10_000,
  communeLatitude: 45.764043,
  communeLongitude: 4.835659,
  departementPopulation: 1_000_000,
  nbCommunes: 3,
  regionNom: `Région ${prefix}`,
  departementNom: `Département ${prefix}`,
  communeNom: `Commune ${prefix}`,
  rueNom: `Rue ${prefix}`,
  sampleOdonymeId: '',
};

const sampleRegionCode = `${prefix}-76`;
const sampleRegionNom = `Région échantillon ${prefix}`;
const sampleDepartementCode = `${prefix}-31`;
const sampleDepartementNom = `Département échantillon ${prefix}`;

/**
 * Huit communes réparties sur deux départements, insérées dans un ordre qui
 * n'est pas celui des codes INSEE : la borne de six et le tri doivent être
 * vérifiés sur ce qui sort de la requête, pas sur l'ordre d'insertion.
 */
const sampleCommunes = [
  { code: `${prefix}-69501`, dept: seeded.departementCode, region: seeded.regionCode },
  { code: `${prefix}-31403`, dept: sampleDepartementCode, region: sampleRegionCode },
  { code: `${prefix}-69202`, dept: seeded.departementCode, region: seeded.regionCode },
  { code: `${prefix}-31101`, dept: sampleDepartementCode, region: sampleRegionCode },
  { code: `${prefix}-69803`, dept: seeded.departementCode, region: seeded.regionCode },
  { code: `${prefix}-31504`, dept: sampleDepartementCode, region: sampleRegionCode },
  { code: `${prefix}-31302`, dept: sampleDepartementCode, region: sampleRegionCode },
  { code: `${prefix}-69604`, dept: seeded.departementCode, region: seeded.regionCode },
].map((commune) => ({
  ...commune,
  nom: `Commune ${commune.code} ${prefix}`,
}));
const createdUserIds: string[] = [];

interface RueCommuneBody {
  codeInsee: string;
  nom: string;
  codeDepartement: string;
  nomDepartement: string;
  codeRegion: string;
  nomRegion: string;
}

interface CardDetailBody {
  population: number | null;
  nbCommunes: number | null;
  latitude: number | null;
  longitude: number | null;
  codeDepartement: string | null;
  nomDepartement: string | null;
  codeRegion: string | null;
  nomRegion: string | null;
  communes: RueCommuneBody[] | null;
}

interface CardBody {
  id: string;
  category: string;
  refCode: string;
  nom: string;
  rarity: string;
  score: number;
  acquiredAt: string;
  source: string;
  kind: string;
  locked: boolean;
  blasonUrl: string | null;
  blasonCredit: string | null;
  owner: { id: string; pseudo: string | null };
  detail: CardDetailBody;
  listing: { id: string; price: number; status: string; createdAt: string } | null;
  badge: CardBadgeBody | null;
  badges: CardBadgeBody[];
}

interface CardBadgeBody {
  key: 'OR' | 'ARGENT' | 'BRONZE';
  periodKind: 'WEEK' | 'DAY';
  periodLabel: string;
  label: string;
}

interface ListedCardBody {
  id: string;
  badge: {
    key: string;
    periodKind: string;
    periodLabel: string;
    label: string;
  } | null;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<{ cookie: string; userId: string }> {
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-spec-${crypto.randomUUID().slice(0, 6)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  const cookie = extractSessionCookie(res);
  createdUserIds.push(body.user.id);
  return { cookie, userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

/** Référentiel cohérent pour que `resolveCardNoms` et `resolveCardDetail` répondent. */
async function seedReference(): Promise<void> {
  await db
    .insertInto('ref_regions')
    .values({ code: seeded.regionCode, nom: seeded.regionNom })
    .execute();

  await db
    .insertInto('ref_departements')
    .values({
      code: seeded.departementCode,
      nom: seeded.departementNom,
      code_region: seeded.regionCode,
      population: seeded.departementPopulation,
    })
    .execute();

  await db
    .insertInto('ref_communes')
    .values({
      code_insee: seeded.communeCode,
      nom: seeded.communeNom,
      code_departement: seeded.departementCode,
      code_region: seeded.regionCode,
      population: seeded.communePopulation,
      latitude: seeded.communeLatitude,
      longitude: seeded.communeLongitude,
      rarete: 'COMMUNE',
      score_base: 100,
    })
    .execute();

  const odonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-rue-42`.toLowerCase(),
      nom_affichage: seeded.rueNom,
      nb_communes: seeded.nbCommunes,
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

  await db
    .insertInto('ref_regions')
    .values({ code: sampleRegionCode, nom: sampleRegionNom })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: sampleDepartementCode,
      nom: sampleDepartementNom,
      code_region: sampleRegionCode,
      population: 500,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values(
      sampleCommunes.map((commune) => ({
        code_insee: commune.code,
        nom: commune.nom,
        code_departement: commune.dept,
        code_region: commune.region,
        population: 500,
        rarete: 'COMMUNE' as const,
        score_base: 100,
      })),
    )
    .execute();

  const sampleOdonyme = await db
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `${prefix}-rue-echantillon`.toLowerCase(),
      nom_affichage: `Rue échantillon ${prefix}`,
      nb_communes: sampleCommunes.length,
      rarete: 'COMMUNE',
      score_base: 100,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  seeded.sampleOdonymeId = String(sampleOdonyme.id);

  await db
    .insertInto('commune_odonymes')
    .values(
      sampleCommunes.map((commune) => ({
        code_insee: commune.code,
        odonyme_id: seeded.sampleOdonymeId,
      })),
    )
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

async function insertCard(
  userId: string,
  category: Category,
  score: number,
  rarity: 'COMMUNE' | 'INHABITUELLE' | 'RARE' | 'EPIQUE' | 'LEGENDAIRE' | 'MYTHIQUE' = 'COMMUNE',
  refCode: string = refCodeFor(category),
  acquiredAt?: Date,
): Promise<string> {
  const row = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category,
      ref_code: refCode,
      rarity,
      score,
      locked: false,
      ...(acquiredAt === undefined ? {} : { acquired_at: acquiredAt }),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function signInGuest(): Promise<string> {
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
  return extractSessionCookie(res);
}

async function insertOpenListing(sellerId: string, cardId: string, price: number): Promise<string> {
  const row = await db
    .insertInto('market_listings')
    .values({ seller_id: sellerId, user_card_id: cardId, price })
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

async function insertBadge(
  userId: string,
  cardId: string,
  badgeKey: 'OR' | 'ARGENT' | 'BRONZE',
  periodKind: 'WEEK' | 'DAY',
  periodLabel: string,
  earnedAt?: Date,
): Promise<void> {
  await db
    .insertInto('user_badges')
    .values({
      user_id: userId,
      period_kind: periodKind,
      period_label: periodLabel,
      badge_key: badgeKey,
      source_card_id: cardId,
      ...(earnedAt === undefined ? {} : { earned_at: earnedAt }),
    })
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);
  await seedReference();
});

afterAll(async () => {
  if (seeded.sampleOdonymeId !== '') {
    await db
      .deleteFrom('commune_odonymes')
      .where('odonyme_id', '=', seeded.sampleOdonymeId)
      .execute();
    await db.deleteFrom('ref_odonymes').where('id', '=', seeded.sampleOdonymeId).execute();
  }
  await db
    .deleteFrom('ref_communes')
    .where(
      'code_insee',
      'in',
      sampleCommunes.map((commune) => commune.code),
    )
    .execute();
  await db.deleteFrom('ref_departements').where('code', '=', sampleDepartementCode).execute();
  await db.deleteFrom('ref_regions').where('code', '=', sampleRegionCode).execute();
  if (seeded.odonymeId !== '') {
    await db.deleteFrom('commune_odonymes').where('odonyme_id', '=', seeded.odonymeId).execute();
    await db.deleteFrom('ref_odonymes').where('id', '=', seeded.odonymeId).execute();
  }
  await db.deleteFrom('ref_communes').where('code_insee', '=', seeded.communeCode).execute();
  await db.deleteFrom('ref_departements').where('code', '=', seeded.departementCode).execute();
  await db.deleteFrom('ref_regions').where('code', '=', seeded.regionCode).execute();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Phase 15 — fiche de carte (GDD §2.1 / Archi §4.2)', () => {
  it('Archi §4.2 — GET /cards/:id sans cookie renvoie 401 UNAUTHORIZED', async () => {
    const res = await authFetch(`/api/v1/cards/${crypto.randomUUID()}`);
    expect(res.status).toBe(401);
    expect(((await res.json()) as { code: string }).code).toBe('UNAUTHORIZED');
  });

  it('GDD §2.1 — un identifiant inconnu renvoie 404 CARD_NOT_FOUND', async () => {
    const { cookie } = await signUp();
    const res = await authFetch(`/api/v1/cards/${crypto.randomUUID()}`, {}, cookie);
    expect(res.status).toBe(404);
    expect(((await res.json()) as { code: string }).code).toBe('CARD_NOT_FOUND');
  });

  it('GDD §2.2 — la fiche d’une commune expose population, coordonnées et parents', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'COMMUNE', 1_600);

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.id).toBe(cardId);
    expect(card.category).toBe('COMMUNE');
    expect(card.refCode).toBe(seeded.communeCode);
    expect(card.nom).toBe(seeded.communeNom);
    expect(card.score).toBe(1_600);
    expect(card.rarity).toBe('COMMUNE');
    expect(card.kind).toBe('BASE');
    expect(typeof card.acquiredAt).toBe('string');
    expect(card.locked).toBe(false);
    expect(card.listing).toBeNull();
    expect(card.owner.id).toBe(userId);

    expect(card.detail.population).toBe(seeded.communePopulation);
    expect(card.detail.codeDepartement).toBe(seeded.departementCode);
    expect(card.detail.nomDepartement).toBe(seeded.departementNom);
    expect(card.detail.codeRegion).toBe(seeded.regionCode);
    expect(card.detail.nomRegion).toBe(seeded.regionNom);
    expect(card.detail.latitude).toBe(seeded.communeLatitude);
    expect(card.detail.longitude).toBe(seeded.communeLongitude);
    expect(card.detail.nbCommunes).toBeNull();
    expect(card.detail.communes).toBeNull();
  });

  it('GDD §2.7 — la fiche d’une rue expose le nombre de communes, un échantillon et aucun parent', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'RUE', 3_000);

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.nom).toBe(seeded.rueNom);
    expect(card.refCode).toBe(seeded.odonymeId);
    expect(card.detail.nbCommunes).toBe(seeded.nbCommunes);
    expect(card.detail.population).toBeNull();
    expect(card.detail.latitude).toBeNull();
    expect(card.detail.longitude).toBeNull();
    expect(card.detail.codeDepartement).toBeNull();
    expect(card.detail.nomDepartement).toBeNull();
    expect(card.detail.codeRegion).toBeNull();
    expect(card.detail.nomRegion).toBeNull();
    expect(card.detail.communes).toEqual([
      {
        codeInsee: seeded.communeCode,
        nom: seeded.communeNom,
        codeDepartement: seeded.departementCode,
        nomDepartement: seeded.departementNom,
        codeRegion: seeded.regionCode,
        nomRegion: seeded.regionNom,
      },
    ]);
  });

  it('GDD §2.7 — une rue lie au plus six communes, triées par code INSEE, sans tronquer nbCommunes', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'RUE', 3_000, 'COMMUNE', seeded.sampleOdonymeId);

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.detail.nbCommunes).toBe(sampleCommunes.length);
    const communes = card.detail.communes;
    expect(communes).not.toBeNull();
    expect(communes?.length).toBe(6);

    const expectedCodes = sampleCommunes
      .map((commune) => commune.code)
      .sort()
      .slice(0, 6);
    expect(communes?.map((commune) => commune.codeInsee)).toEqual(expectedCodes);

    const byCode = new Map(sampleCommunes.map((commune) => [commune.code, commune]));
    for (const commune of communes ?? []) {
      const expected = byCode.get(commune.codeInsee);
      if (expected === undefined) {
        throw new Error(`Commune inattendue dans l'échantillon : ${commune.codeInsee}`);
      }
      const departementNom =
        expected.dept === sampleDepartementCode ? sampleDepartementNom : seeded.departementNom;
      const regionNom = expected.region === sampleRegionCode ? sampleRegionNom : seeded.regionNom;
      expect(commune).toEqual({
        codeInsee: expected.code,
        nom: expected.nom,
        codeDepartement: expected.dept,
        nomDepartement: departementNom,
        codeRegion: expected.region,
        nomRegion: regionNom,
      });
    }

    // L'échantillon couvre bien les deux départements et régions liés.
    expect(new Set(communes?.map((commune) => commune.codeDepartement))).toEqual(
      new Set([sampleDepartementCode, seeded.departementCode]),
    );
  });

  it('GDD §2.1 — la fiche d’une région n’a aucun détail', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'REGION', 750);

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.nom).toBe(seeded.regionNom);
    expect(card.detail).toEqual({
      population: null,
      nbCommunes: null,
      latitude: null,
      longitude: null,
      codeDepartement: null,
      nomDepartement: null,
      codeRegion: null,
      nomRegion: null,
      communes: null,
    });
  });

  it('Archi §4.2 — la carte d’un autre sans annonce ouverte renvoie 403 CARD_NOT_VISIBLE', async () => {
    const owner = await signUp();
    const intruder = await signUp();
    const cardId = await insertCard(owner.userId, 'COMMUNE', 1_600);

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, intruder.cookie);
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe('CARD_NOT_VISIBLE');
  });

  it('Archi §4.2 — la carte d’un autre en vente reste consultable avec son annonce', async () => {
    const owner = await signUp();
    const visitor = await signUp();
    const cardId = await insertCard(owner.userId, 'COMMUNE', 1_600);
    const listingId = await insertOpenListing(owner.userId, cardId, 250);

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, visitor.cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.owner.id).toBe(owner.userId);
    expect(card.listing).not.toBeNull();
    expect(card.listing?.id).toBe(listingId);
    expect(card.listing?.price).toBe(250);
    expect(card.listing?.status).toBe('OPEN');
    expect(typeof card.listing?.createdAt).toBe('string');
    expect(card.detail.population).toBe(seeded.communePopulation);
  });

  it('Archi §2.5 — GET /cards rend le badge d’une carte badgée et null sans badge', async () => {
    const { cookie, userId } = await signUp();
    const badgedCardId = await insertCard(userId, 'COMMUNE', 1_600);
    const plainCardId = await insertCard(userId, 'RUE', 3_000);
    await insertBadge(userId, badgedCardId, 'OR', 'WEEK', '2026-W49');

    const res = await authFetch('/api/v1/cards', {}, cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: ListedCardBody[] };
    const byId = new Map(body.items.map((item) => [item.id, item]));

    const badged = byId.get(badgedCardId);
    expect(badged?.badge?.key).toBe('OR');
    expect(badged?.badge?.periodKind).toBe('WEEK');
    expect(badged?.badge?.periodLabel).toBe('2026-W49');
    expect(badged?.badge?.label).toBe('S49 2026');
    expect(byId.get(plainCardId)?.badge).toBeNull();
  });

  it('Archi §2.5 — une carte à plusieurs badges n’en rend qu’un, le plus prestigieux', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'COMMUNE', 1_600);
    // L'OR est plus ancien que le BRONZE : la prestance l'emporte sur la date.
    await insertBadge(userId, cardId, 'OR', 'WEEK', '2026-W49', new Date('2026-12-01T00:00:00Z'));
    await insertBadge(
      userId,
      cardId,
      'BRONZE',
      'DAY',
      '2026-12-03',
      new Date('2026-12-03T00:00:00Z'),
    );

    const res = await authFetch('/api/v1/cards', {}, cookie);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: ListedCardBody[] };
    const item = body.items.find((entry) => entry.id === cardId);
    expect(item?.badge).toEqual({
      key: 'OR',
      periodKind: 'WEEK',
      periodLabel: '2026-W49',
      label: 'S49 2026',
    });
  });

  it('Archi §2.5 — GET /cards/:id rend tous les badges, la prestance avant la date', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'COMMUNE', 1_600);
    // L'OR est le plus ancien : il doit néanmoins passer devant l'ARGENT et le BRONZE.
    await insertBadge(userId, cardId, 'OR', 'WEEK', '2026-W49', new Date('2026-11-01T00:00:00Z'));
    await insertBadge(
      userId,
      cardId,
      'ARGENT',
      'WEEK',
      '2026-W50',
      new Date('2026-12-01T00:00:00Z'),
    );
    await insertBadge(
      userId,
      cardId,
      'BRONZE',
      'DAY',
      '2026-12-03',
      new Date('2026-12-03T00:00:00Z'),
    );

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.badges.map((badge) => badge.key)).toEqual(['OR', 'ARGENT', 'BRONZE']);
    expect(card.badges.map((badge) => badge.periodLabel)).toEqual([
      '2026-W49',
      '2026-W50',
      '2026-12-03',
    ]);
    expect(card.badges.map((badge) => badge.label)).toEqual([
      badgePeriodLabel('WEEK', '2026-W49'),
      badgePeriodLabel('WEEK', '2026-W50'),
      badgePeriodLabel('DAY', '2026-12-03'),
    ]);
    // `badge` reste le premier de la liste, à l'identique.
    expect(card.badge).toEqual(card.badges[0] ?? null);
    expect(card.badge?.key).toBe('OR');
  });

  it('Archi §2.5 — une carte sans badge rend une liste vide, jamais null', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'RUE', 3_000);

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.badges).toEqual([]);
    expect(card.badge).toBeNull();
  });

  it('Archi §2.5 — deux fois le même métal rend les deux, la plus récente d’abord', async () => {
    const { cookie, userId } = await signUp();
    const cardId = await insertCard(userId, 'COMMUNE', 1_600);
    await insertBadge(
      userId,
      cardId,
      'ARGENT',
      'WEEK',
      '2026-W47',
      new Date('2026-11-18T00:00:00Z'),
    );
    await insertBadge(
      userId,
      cardId,
      'ARGENT',
      'WEEK',
      '2026-W50',
      new Date('2026-12-09T00:00:00Z'),
    );

    const res = await authFetch(`/api/v1/cards/${cardId}`, {}, cookie);
    expect(res.status).toBe(200);
    const { card } = (await res.json()) as { card: CardBody };

    expect(card.badges.map((badge) => badge.key)).toEqual(['ARGENT', 'ARGENT']);
    expect(card.badges.map((badge) => badge.periodLabel)).toEqual(['2026-W50', '2026-W47']);
    expect(card.badge).toEqual(card.badges[0] ?? null);
  });
});

interface CollectionCardItemBody {
  id: string;
  category: string;
  refCode: string;
  nom: string;
  rarity: string | null;
  score: number | null;
  exemplaireCount: number;
  acquiredAt: string;
}

interface CollectionCardsBody {
  items: CollectionCardItemBody[];
  total: number;
  nextOffset: number | null;
  sort: string;
  totalCards: number;
  byCategory: Array<{ category: string; count: number }>;
}

async function collectionFetch(
  path: string,
  cookie?: string,
): Promise<{ status: number; body: CollectionCardsBody }> {
  const res = await authFetch(`/api/v1/collection/cards${path}`, {}, cookie);
  const body = (await res.json()) as CollectionCardsBody;
  return { status: res.status, body };
}

describe('Cadastre paginé — GET /api/v1/collection/cards', () => {
  it('sans cookie renvoie 401 UNAUTHORIZED', async () => {
    const res = await authFetch('/api/v1/collection/cards');
    expect(res.status).toBe(401);
    expect(((await res.json()) as { code: string }).code).toBe('UNAUTHORIZED');
  });

  it('une collection vide rend un résumé à zéro et quatre catégories', async () => {
    const { cookie } = await signUp();
    const { status, body } = await collectionFetch('', cookie);

    expect(status).toBe(200);
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
    expect(body.totalCards).toBe(0);
    expect(body.nextOffset).toBeNull();
    expect(body.sort).toBe('');
    expect(body.byCategory).toEqual(CATEGORY.map((category) => ({ category, count: 0 })));
  });

  it('un invité autorisé lit sa collection comme GET /cards', async () => {
    const cookie = await signInGuest();
    const { status, body } = await collectionFetch('', cookie);
    expect(status).toBe(200);
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
  });

  it('regroupe les exemplaires identiques et sépare les raretés', async () => {
    const { cookie, userId } = await signUp();
    await insertCard(userId, 'COMMUNE', 100, 'COMMUNE');
    await insertCard(userId, 'COMMUNE', 500, 'COMMUNE');
    await insertCard(userId, 'COMMUNE', 300, 'COMMUNE');
    await insertCard(userId, 'COMMUNE', 700, 'RARE');

    const { status, body } = await collectionFetch('', cookie);
    expect(status).toBe(200);
    expect(body.totalCards).toBe(4);
    expect(body.total).toBe(2);
    expect(body.items).toHaveLength(2);

    const communeGroup = body.items.find((item) => item.rarity === 'COMMUNE');
    const rareGroup = body.items.find((item) => item.rarity === 'RARE');
    expect(communeGroup?.exemplaireCount).toBe(3);
    expect(communeGroup?.score).toBe(500);
    expect(rareGroup?.exemplaireCount).toBe(1);
    expect(rareGroup?.score).toBe(700);
    expect(body.byCategory.find((entry) => entry.category === 'COMMUNE')?.count).toBe(4);
  });

  it('filtre par catégorie et rareté, et recherche nom ou code INSEE sans accent ni casse', async () => {
    const { cookie, userId } = await signUp();
    await insertCard(userId, 'COMMUNE', 100, 'COMMUNE');
    await insertCard(userId, 'REGION', 200, 'RARE');
    await insertCard(userId, 'RUE', 300, 'RARE');

    const byCategory = await collectionFetch(
      `?categorie=COMMUNE&q=${encodeURIComponent(seeded.communeCode)}`,
      cookie,
    );
    expect(byCategory.body.total).toBe(1);
    expect(byCategory.body.items[0]?.category).toBe('COMMUNE');

    const twoCategories = await collectionFetch('?categorie=REGION,RUE', cookie);
    expect(twoCategories.body.items.map((item) => item.category).sort()).toEqual(['REGION', 'RUE']);

    const byRarity = await collectionFetch('?rarete=RARE', cookie);
    expect(byRarity.body.total).toBe(2);
    expect(byRarity.body.items.every((item) => item.rarity === 'RARE')).toBe(true);

    const both = await collectionFetch('?categorie=RUE&rarete=RARE', cookie);
    expect(both.body.total).toBe(1);
    expect(both.body.items[0]?.category).toBe('RUE');

    const accentless = await collectionFetch(
      `?q=${encodeURIComponent(`REGION ${prefix}`)}`,
      cookie,
    );
    expect(accentless.body.total).toBe(1);
    expect(accentless.body.items[0]?.refCode).toBe(seeded.regionCode);

    const rueByName = await collectionFetch(`?q=${encodeURIComponent(`Rue ${prefix}`)}`, cookie);
    expect(rueByName.body.total).toBe(1);
    expect(rueByName.body.items[0]?.category).toBe('RUE');
  });

  it('q ne cherche pas l’identifiant interne d’une rue', async () => {
    const { cookie, userId } = await signUp();
    const odonyme = await db
      .insertInto('ref_odonymes')
      .values({
        nom_normalise: `${prefix}-rue-interne`,
        nom_affichage: 'Rue sans chiffre',
        nb_communes: 1,
        rarete: 'RARE',
        score_base: 100,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const internalId = String(odonyme.id);
    try {
      await insertCard(userId, 'RUE', 300, 'RARE', internalId);
      const byInternalId = await collectionFetch(`?q=${encodeURIComponent(internalId)}`, cookie);
      expect(byInternalId.body.total).toBe(0);
      expect(byInternalId.body.items).toEqual([]);
    } finally {
      await db.deleteFrom('ref_odonymes').where('id', '=', internalId).execute();
    }
  });

  it('regroupe les monuments sans les compter dans les quatre catégories de jeu', async () => {
    const { cookie, userId } = await signUp();
    await db
      .insertInto('user_cards')
      .values([
        {
          user_id: userId,
          category: 'MONUMENT',
          ref_code: 'tour-eiffel',
          rarity: null,
          score: null,
          source: 'BASE',
          locked: false,
        },
        {
          user_id: userId,
          category: 'MONUMENT',
          ref_code: 'tour-eiffel',
          rarity: null,
          score: null,
          source: 'BASE',
          locked: false,
        },
      ])
      .execute();

    const { status, body } = await collectionFetch('?categorie=MONUMENT', cookie);
    expect(status).toBe(200);
    expect(body.totalCards).toBe(2);
    expect(body.total).toBe(1);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.category).toBe('MONUMENT');
    expect(body.items[0]?.refCode).toBe('tour-eiffel');
    expect(body.items[0]?.exemplaireCount).toBe(2);
    expect(body.items[0]?.rarity).toBeNull();
    expect(body.items[0]?.score).toBeNull();
    expect(body.byCategory).toEqual(CATEGORY.map((category) => ({ category, count: 0 })));

    const byName = await collectionFetch('?q=tour', cookie);
    expect(byName.body.total).toBe(1);
    expect(byName.body.items[0]?.nom).toBe('Tour Eiffel');
  });

  it('trie côté serveur et retombe sur l’ordre d’origine pour un tri inconnu', async () => {
    const { cookie, userId } = await signUp();
    const oldDate = new Date('2026-01-01T00:00:00Z');
    const midDate = new Date('2026-01-02T00:00:00Z');
    const newDate = new Date('2026-01-03T00:00:00Z');
    await insertCard(userId, 'REGION', 10, 'COMMUNE', seeded.regionCode, oldDate);
    await insertCard(userId, 'REGION', 10, 'COMMUNE', seeded.regionCode, oldDate);
    await insertCard(userId, 'REGION', 10, 'COMMUNE', seeded.regionCode, oldDate);
    await insertCard(userId, 'COMMUNE', 20, 'COMMUNE', seeded.communeCode, midDate);
    await insertCard(userId, 'COMMUNE', 20, 'COMMUNE', seeded.communeCode, midDate);
    await insertCard(userId, 'DEPARTEMENT', 100, 'COMMUNE', seeded.departementCode, newDate);

    const categoriesOf = (body: CollectionCardsBody) =>
      body.items.map((item) => `${item.category}:${item.refCode}`);

    const defaultOrder = await collectionFetch('', cookie);
    expect(categoriesOf(defaultOrder.body)).toEqual([
      `DEPARTEMENT:${seeded.departementCode}`,
      `COMMUNE:${seeded.communeCode}`,
      `REGION:${seeded.regionCode}`,
    ]);

    const byCount = await collectionFetch('?sort=exemplaireCount:desc', cookie);
    expect(byCount.body.sort).toBe('exemplaireCount:desc');
    expect(categoriesOf(byCount.body)).toEqual([
      `REGION:${seeded.regionCode}`,
      `COMMUNE:${seeded.communeCode}`,
      `DEPARTEMENT:${seeded.departementCode}`,
    ]);

    const byScore = await collectionFetch('?sort=score:desc', cookie);
    expect(byScore.body.sort).toBe('score:desc');
    expect(categoriesOf(byScore.body)).toEqual([
      `DEPARTEMENT:${seeded.departementCode}`,
      `COMMUNE:${seeded.communeCode}`,
      `REGION:${seeded.regionCode}`,
    ]);

    const byName = await collectionFetch('?sort=nom:asc', cookie);
    expect(byName.body.sort).toBe('nom:asc');
    expect(categoriesOf(byName.body)).toEqual([
      `COMMUNE:${seeded.communeCode}`,
      `DEPARTEMENT:${seeded.departementCode}`,
      `REGION:${seeded.regionCode}`,
    ]);

    const byRecent = await collectionFetch('?sort=acquiredAt:desc', cookie);
    expect(byRecent.body.sort).toBe('acquiredAt:desc');
    expect(categoriesOf(byRecent.body)).toEqual(categoriesOf(defaultOrder.body));

    const sortColumns = [
      'nom',
      'category',
      'rarity',
      'score',
      'codePostal',
      'exemplaireCount',
      'acquiredAt',
    ] as const;
    for (const column of sortColumns) {
      for (const direction of ['asc', 'desc'] as const) {
        const value = `${column}:${direction}`;
        const sorted = await collectionFetch(`?sort=${value}`, cookie);
        expect(sorted.status).toBe(200);
        expect(sorted.body.sort).toBe(value);
        expect(sorted.body.items).toHaveLength(3);
      }
    }

    const unknownSort = await collectionFetch('?sort=inconnu:desc', cookie);
    expect(unknownSort.body.sort).toBe('');
    expect(categoriesOf(unknownSort.body)).toEqual(categoriesOf(defaultOrder.body));
  });

  it('pagine par offset de façon stable et refuse un limit au-delà de 200', async () => {
    const { cookie, userId } = await signUp();
    const inserted = new Set<string>();
    for (const commune of sampleCommunes.slice(0, 5)) {
      inserted.add(await insertCard(userId, 'COMMUNE', 100, 'COMMUNE', commune.code));
    }

    const first = await collectionFetch('?limit=2&offset=0&sort=nom:asc', cookie);
    const second = await collectionFetch('?limit=2&offset=2&sort=nom:asc', cookie);
    const third = await collectionFetch('?limit=2&offset=4&sort=nom:asc', cookie);
    expect(first.body.total).toBe(5);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.nextOffset).toBe(2);
    expect(second.body.nextOffset).toBe(4);
    expect(third.body.items).toHaveLength(1);
    expect(third.body.nextOffset).toBeNull();

    const allIds = [...first.body.items, ...second.body.items, ...third.body.items].map(
      (item) => item.id,
    );
    expect(allIds).toHaveLength(5);
    expect(new Set(allIds).size).toBe(5);
    expect(new Set(allIds)).toEqual(inserted);

    const firstAgain = await collectionFetch('?limit=2&offset=0&sort=nom:asc', cookie);
    expect(firstAgain.body.items.map((item) => item.id)).toEqual(
      first.body.items.map((item) => item.id),
    );

    const invalid = await collectionFetch('?limit=201', cookie);
    expect(invalid.status).toBe(422);
  });
});

describe('Archi §4.2 — GET /collection/stats (agrégation SQL)', () => {
  interface StatsBody {
    total: number;
    byRarity: Array<{ rarity: string; count: number }>;
    byCategory: Array<{ category: string; count: number }>;
  }

  async function fetchStats(cookie: string): Promise<StatsBody> {
    const res = await authFetch('/api/v1/collection/stats', {}, cookie);
    expect(res.status).toBe(200);
    return (await res.json()) as StatsBody;
  }

  it('compte exactement les raretés et catégories, entrées à zéro comprises', async () => {
    const { cookie, userId } = await signUp();
    await insertCard(userId, 'COMMUNE', 1_600, 'COMMUNE');
    await insertCard(userId, 'COMMUNE', 1_700, 'COMMUNE');
    await insertCard(userId, 'REGION', 2_000, 'RARE');
    await insertCard(userId, 'DEPARTEMENT', 3_000, 'EPIQUE');
    await insertCard(userId, 'RUE', 4_000, 'MYTHIQUE');
    // Monument : catégorie hors `CATEGORY` et rareté NULL, compté dans `total` seul.
    await db
      .insertInto('user_cards')
      .values({ user_id: userId, category: 'MONUMENT', ref_code: 'tour-eiffel' })
      .execute();

    const stats = await fetchStats(cookie);
    expect(stats.total).toBe(6);
    const expectedRarity: Partial<Record<Rarity, number>> = {
      COMMUNE: 2,
      RARE: 1,
      EPIQUE: 1,
      MYTHIQUE: 1,
    };
    expect(stats.byRarity).toEqual(
      RARITY.map((rarity) => ({ rarity, count: expectedRarity[rarity] ?? 0 })),
    );
    const expectedCategory: Partial<Record<Category, number>> = {
      REGION: 1,
      DEPARTEMENT: 1,
      COMMUNE: 2,
      RUE: 1,
    };
    expect(stats.byCategory).toEqual(
      CATEGORY.map((category) => ({ category, count: expectedCategory[category] ?? 0 })),
    );
  });

  it('isole les compteurs entre joueurs et rend des zéros pour une collection vide', async () => {
    const empty = await signUp();
    const emptyStats = await fetchStats(empty.cookie);
    expect(emptyStats.total).toBe(0);
    expect(emptyStats.byRarity.map((r) => r.rarity)).toEqual([...RARITY]);
    expect(emptyStats.byRarity.every((r) => r.count === 0)).toBe(true);
    expect(emptyStats.byCategory.map((c) => c.category)).toEqual([...CATEGORY]);
    expect(emptyStats.byCategory.every((c) => c.count === 0)).toBe(true);

    const alice = await signUp();
    await insertCard(alice.userId, 'COMMUNE', 1_600, 'INHABITUELLE');
    await insertCard(alice.userId, 'COMMUNE', 1_700, 'INHABITUELLE');

    const bob = await signUp();
    await insertCard(bob.userId, 'RUE', 4_000, 'LEGENDAIRE');

    const aliceStats = await fetchStats(alice.cookie);
    expect(aliceStats.total).toBe(2);
    expect(aliceStats.byRarity.find((r) => r.rarity === 'INHABITUELLE')?.count).toBe(2);
    expect(aliceStats.byRarity.reduce((sum, r) => sum + r.count, 0)).toBe(2);
    expect(aliceStats.byCategory.find((c) => c.category === 'COMMUNE')?.count).toBe(2);
    expect(aliceStats.byCategory.reduce((sum, c) => sum + c.count, 0)).toBe(2);

    const bobStats = await fetchStats(bob.cookie);
    expect(bobStats.total).toBe(1);
    expect(bobStats.byRarity.find((r) => r.rarity === 'LEGENDAIRE')?.count).toBe(1);
    expect(bobStats.byRarity.find((r) => r.rarity === 'INHABITUELLE')?.count).toBe(0);
    expect(bobStats.byCategory.find((c) => c.category === 'RUE')?.count).toBe(1);
    expect(bobStats.byCategory.find((c) => c.category === 'COMMUNE')?.count).toBe(0);

    // Les statistiques d'Alice ne bougent pas après l'insertion chez Bob.
    expect(await fetchStats(alice.cookie)).toEqual(aliceStats);
  });
});
