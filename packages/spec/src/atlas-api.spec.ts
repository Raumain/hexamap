import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
  loadAtlasDepartement,
  loadAtlasShare,
  loadAtlasSummary,
} from '@hexamap/api/services/atlas';
import { createDb, runMigrations } from '@hexamap/db';
import { ATLAS_VIEWBOX, type AtlasDepartementDetail, type AtlasShare } from '@hexamap/shared';
import { createAtlasHarness } from './atlas-fixture';

const databaseUrl = process.env.DATABASE_URL ?? '';
const db = createDb(databaseUrl);

// --- état du seed (préfixe unique par exécution pour ne jamais entrer en collision) ---
const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];
const { seeded, signUp, authFetch, insertCommuneCard, readSummary, seedReference } =
  createAtlasHarness(prefix, db, createdUserIds);

interface ErrorBody {
  code: string;
  message: string;
}

type ShareCardCategory = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE';

async function insertCard(
  userId: string,
  category: ShareCardCategory,
  refCode: string,
): Promise<void> {
  await db
    .insertInto('user_cards')
    .values({ user_id: userId, category, ref_code: refCode, rarity: 'RARE', score: 500 })
    .execute();
}

async function readShare(cookie: string): Promise<AtlasShare> {
  const res = await authFetch('/api/v1/atlas/share', {}, cookie);
  expect(res.status).toBe(200);
  return (await res.json()) as AtlasShare;
}

beforeAll(async () => {
  await runMigrations(db);
  await seedReference();
});

afterAll(async () => {
  await db.deleteFrom('ref_communes').where('code_insee', 'like', `${prefix}%`).execute();
  await db.deleteFrom('ref_departements').where('code', 'like', `${prefix}%`).execute();
  await db.deleteFrom('ref_regions').where('code', 'like', `${prefix}%`).execute();
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Archi §4.1 — les routes de l’atlas sont fermées par défaut', () => {
  it('rend 401 UNAUTHORIZED sur le résumé sans session', async () => {
    const res = await authFetch('/api/v1/atlas/summary');
    expect(res.status).toBe(401);
    expect(((await res.json()) as ErrorBody).code).toBe('UNAUTHORIZED');
  });

  it('rend 401 UNAUTHORIZED sur le détail sans session', async () => {
    const res = await authFetch(`/api/v1/atlas/departements/${seeded.departementCode}`);
    expect(res.status).toBe(401);
    expect(((await res.json()) as ErrorBody).code).toBe('UNAUTHORIZED');
  });
});

describe('Roadmap v2 §4 — le détail d’un département', () => {
  it('rend 404 DEPARTEMENT_NOT_FOUND sur un code inconnu', async () => {
    const { cookie } = await signUp();
    const res = await authFetch('/api/v1/atlas/departements/ZZZ-404', {}, cookie);
    expect(res.status).toBe(404);
    const body = (await res.json()) as ErrorBody;
    expect(body.code).toBe('DEPARTEMENT_NOT_FOUND');
    expect(body.message).toBe('Ce département est introuvable ou hors de la carte.');
  });

  it('rend 404 DEPARTEMENT_NOT_FOUND sur un département sans path_d', async () => {
    const { cookie } = await signUp();
    const res = await authFetch(
      `/api/v1/atlas/departements/${seeded.departementOverseasCode}`,
      {},
      cookie,
    );
    expect(res.status).toBe(404);
    expect(((await res.json()) as ErrorBody).code).toBe('DEPARTEMENT_NOT_FOUND');
  });

  it('rend 200 sur un département tracé, sans aucune carte possédée', async () => {
    const { cookie } = await signUp();
    const res = await authFetch(`/api/v1/atlas/departements/${seeded.departementCode}`, {}, cookie);
    expect(res.status).toBe(200);
    const detail = (await res.json()) as AtlasDepartementDetail;

    expect(detail.viewBox).toBe(ATLAS_VIEWBOX);
    expect(detail.code).toBe(seeded.departementCode);
    expect(detail.communesOwned).toBe(0);
    expect(detail.communesTotal).toBe(seeded.communeCodes.length);
    expect(detail.communes).toHaveLength(seeded.communeCodes.length);
    for (const commune of detail.communes) {
      expect(seeded.communeCodes).toContain(commune.codeInsee);
      expect(commune.ownedCards).toBe(0);
      expect(commune.hasCommuneCard).toBe(false);
      expect(typeof commune.pathD).toBe('string');
    }
  });

  it('compte les exemplaires et les communes distinctes séparément', async () => {
    const { cookie, userId } = await signUp();
    const target = seeded.communeCodes[0] ?? '';
    await insertCommuneCard(userId, target);
    await insertCommuneCard(userId, target);
    await insertCommuneCard(userId, target);

    const res = await authFetch(`/api/v1/atlas/departements/${seeded.departementCode}`, {}, cookie);
    expect(res.status).toBe(200);
    const detail = (await res.json()) as AtlasDepartementDetail;

    expect(detail.communesOwned).toBe(1);
    expect(detail.communesTotal).toBe(seeded.communeCodes.length);
    const owned = detail.communes.filter((commune) => commune.codeInsee === target);
    expect(owned).toHaveLength(1);
    expect(owned[0]?.ownedCards).toBe(3);
    expect(owned[0]?.hasCommuneCard).toBe(true);

    const summary = await readSummary(cookie);
    const departement = summary.departements.find((entry) => entry.code === seeded.departementCode);
    expect(departement?.communesOwned).toBe(1);
    expect(departement?.communesTotal).toBe(seeded.communeCodes.length);

    const region = summary.regions.find((entry) => entry.code === seeded.regionCode);
    expect(region?.communesOwned).toBe(1);
  });
});

describe('Roadmap v2 §4 — le résumé national', () => {
  it('rend le viewBox et les deux listes plates', async () => {
    const { cookie } = await signUp();
    const summary = await readSummary(cookie);

    expect(summary.viewBox).toBe(ATLAS_VIEWBOX);
    expect(Array.isArray(summary.regions)).toBe(true);
    expect(Array.isArray(summary.departements)).toBe(true);

    const departement = summary.departements.find((entry) => entry.code === seeded.departementCode);
    expect(departement?.codeRegion).toBe(seeded.regionCode);
    expect(departement?.nom).toBe(`Département ${prefix}`);
    expect(departement?.hasDepartementCard).toBe(false);
    expect(departement?.pathD).toBe('M100 100L200 200L100 300Z');
  });

  it('rend pathD null pour une région sans tracé', async () => {
    const { cookie } = await signUp();
    const summary = await readSummary(cookie);

    const region = summary.regions.find((entry) => entry.code === seeded.regionPathCode);
    expect(region).toBeDefined();
    expect(region?.pathD).toBeNull();
  });

  it('marque la possession des cartes de région et de département pour le seul compte demandeur', async () => {
    const owner = await signUp();
    const stranger = await signUp();
    await db
      .insertInto('user_cards')
      .values([
        {
          user_id: owner.userId,
          category: 'REGION',
          ref_code: seeded.regionCode,
          rarity: 'RARE',
          score: 500,
        },
        {
          user_id: owner.userId,
          category: 'DEPARTEMENT',
          ref_code: seeded.departementCode,
          rarity: 'RARE',
          score: 500,
        },
      ])
      .execute();

    const owned = await readSummary(owner.cookie);
    expect(owned.regions.find((entry) => entry.code === seeded.regionCode)?.hasRegionCard).toBe(
      true,
    );
    expect(
      owned.departements.find((entry) => entry.code === seeded.departementCode)?.hasDepartementCard,
    ).toBe(true);

    const other = await readSummary(stranger.cookie);
    expect(
      other.departements.find((entry) => entry.code === seeded.departementCode)?.hasDepartementCard,
    ).toBe(false);
    expect(other.regions.every((entry) => entry.hasRegionCard)).toBe(false);
  });

  it('n’expose aucune donnée privée', async () => {
    const { cookie, userId } = await signUp();
    await insertCommuneCard(userId, seeded.communeCodes[0] ?? '');

    const summaryRes = await authFetch('/api/v1/atlas/summary', {}, cookie);
    expect(summaryRes.status).toBe(200);
    const summaryText = await summaryRes.text();
    for (const forbidden of ['locked', 'currency', 'email', 'session', 'password', 'RUE']) {
      expect(summaryText).not.toContain(forbidden);
    }

    const detailRes = await authFetch(
      `/api/v1/atlas/departements/${seeded.departementCode}`,
      {},
      cookie,
    );
    expect(detailRes.status).toBe(200);
    const detailText = await detailRes.text();
    for (const forbidden of ['locked', 'currency', 'email', 'session', 'password', 'RUE']) {
      expect(detailText).not.toContain(forbidden);
    }
  });
});

describe('Archi §4.2 — une instruction par service', () => {
  it('loadAtlasSummary n’émet qu’une requête', async () => {
    const { userId } = await signUp();
    const statements: string[] = [];
    const counted = createDb(databaseUrl, {
      log: (event) => {
        if (event.level === 'query') statements.push(event.query.sql);
      },
    });

    try {
      await loadAtlasSummary(counted, userId);
      expect(statements).toHaveLength(1);
    } finally {
      await counted.destroy();
    }
  });

  it('loadAtlasDepartement n’émet qu’une requête et rend null hors carte', async () => {
    const { userId } = await signUp();
    const statements: string[] = [];
    const counted = createDb(databaseUrl, {
      log: (event) => {
        if (event.level === 'query') statements.push(event.query.sql);
      },
    });

    try {
      const detail = await loadAtlasDepartement(counted, seeded.departementCode, userId);
      expect(detail).not.toBeNull();
      expect(statements).toHaveLength(1);

      const missing = await loadAtlasDepartement(counted, 'ZZZ-404', userId);
      expect(missing).toBeNull();
      expect(statements).toHaveLength(2);
    } finally {
      await counted.destroy();
    }
  });

  it('loadAtlasShare n’émet qu’une requête', async () => {
    const { userId } = await signUp();
    const statements: string[] = [];
    const counted = createDb(databaseUrl, {
      log: (event) => {
        if (event.level === 'query') statements.push(event.query.sql);
      },
    });

    try {
      const share = await loadAtlasShare(counted, userId);
      expect(share.counts.region.owned).toBe(0);
      expect(statements).toHaveLength(1);
    } finally {
      await counted.destroy();
    }
  });
});

describe('L’Atlas — le partage (GET /api/v1/atlas/share)', () => {
  it('rend 401 UNAUTHORIZED sans session', async () => {
    const res = await authFetch('/api/v1/atlas/share');
    expect(res.status).toBe(401);
    const body = (await res.json()) as ErrorBody;
    expect(body.code).toBe('UNAUTHORIZED');
    expect(body.message).toBe('Non authentifié');
  });

  it('rend un compte neuf à zéro avec son pseudo et ses régions', async () => {
    const { cookie, userId } = await signUp();
    const share = await readShare(cookie);
    const stored = await db
      .selectFrom('user')
      .select('pseudo')
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();

    expect(share.pseudo).toBe(stored.pseudo);
    for (const key of ['region', 'departement', 'commune', 'rue'] as const) {
      expect(share.counts[key].owned).toBe(0);
      expect(share.counts[key].total).toBeGreaterThanOrEqual(0);
    }
    expect(share.regions.length).toBeGreaterThan(0);
  });

  it('ne compte pas les doublons', async () => {
    const { cookie, userId } = await signUp();
    const target = seeded.communeCodes[0] ?? '';
    const other = seeded.communeCodes[1] ?? '';
    await insertCard(userId, 'COMMUNE', target);
    await insertCard(userId, 'COMMUNE', target);
    await insertCard(userId, 'COMMUNE', other);

    const share = await readShare(cookie);
    expect(share.counts.commune.owned).toBe(2);
  });

  it('compte les quatre catégories séparément', async () => {
    const { cookie, userId } = await signUp();
    await insertCard(userId, 'REGION', seeded.regionCode);
    await insertCard(userId, 'DEPARTEMENT', seeded.departementCode);
    await insertCard(userId, 'COMMUNE', seeded.communeCodes[2] ?? '');
    // Une rue hors référentiel compte comme possédée : `owned` ne joint rien.
    await insertCard(userId, 'RUE', '900000001');

    const share = await readShare(cookie);
    expect(share.counts.region.owned).toBe(1);
    expect(share.counts.departement.owned).toBe(1);
    expect(share.counts.commune.owned).toBe(1);
    expect(share.counts.rue.owned).toBe(1);
  });

  it('lit les totaux dans le référentiel', async () => {
    const { cookie } = await signUp();

    // `bun test` exécute les fichiers en parallèle : d'autres specs sèment et
    // suppriment des lignes de `ref_*`. On encadre donc l'appel de deux lectures
    // et on borne le total rendu entre les deux, plutôt que de l'épingler à une
    // valeur qui peut bouger pendant la requête.
    const readTotals = async () => {
      const [regions, departements, communes, odonymes] = await Promise.all([
        db
          .selectFrom('ref_regions')
          .select((eb) => eb.fn.countAll().as('n'))
          .executeTakeFirstOrThrow(),
        db
          .selectFrom('ref_departements')
          .select((eb) => eb.fn.countAll().as('n'))
          .executeTakeFirstOrThrow(),
        db
          .selectFrom('ref_communes')
          .select((eb) => eb.fn.countAll().as('n'))
          .executeTakeFirstOrThrow(),
        db
          .selectFrom('ref_odonymes')
          .select((eb) => eb.fn.countAll().as('n'))
          .executeTakeFirstOrThrow(),
      ]);
      return {
        region: Number(regions.n),
        departement: Number(departements.n),
        commune: Number(communes.n),
        rue: Number(odonymes.n),
      };
    };

    const before = await readTotals();
    const share = await readShare(cookie);
    const after = await readTotals();

    for (const key of ['region', 'departement', 'commune', 'rue'] as const) {
      const count = share.counts[key];
      const lower = Math.min(before[key], after[key]);
      const upper = Math.max(before[key], after[key]);

      expect(count.total).toBeGreaterThanOrEqual(0);
      expect(count.total).toBeGreaterThanOrEqual(lower);
      expect(count.total).toBeLessThanOrEqual(upper);
      // Un compte neuf ne possède aucune carte : `owned <= total` tient ici.
      expect(count.owned).toBeLessThanOrEqual(count.total);
    }
  });

  it('marque la possession par région et par département', async () => {
    const { cookie, userId } = await signUp();
    await insertCard(userId, 'REGION', seeded.regionCode);
    await insertCard(userId, 'DEPARTEMENT', seeded.departementCode);
    await insertCard(userId, 'COMMUNE', seeded.communeCodes[0] ?? '');

    const share = await readShare(cookie);

    const region = share.regions.find((entry) => entry.code === seeded.regionCode);
    expect(region?.nom).toBe(`Région ${prefix}`);
    expect(region?.hasRegionCard).toBe(true);
    expect(region?.departementsOwned).toBe(1);
    expect(region?.departementsTotal).toBe(3);
    expect(region?.communesOwned).toBe(1);
    expect(region?.communesTotal).toBeGreaterThanOrEqual(seeded.communeCodes.length);

    const other = share.regions.find((entry) => entry.code === seeded.regionPathCode);
    expect(other?.hasRegionCard).toBe(false);
    expect(other?.departementsOwned).toBe(0);
    expect(other?.communesOwned).toBe(0);
  });

  it('ne fuit aucune donnée privée', async () => {
    const { cookie, userId } = await signUp();
    await insertCard(userId, 'COMMUNE', seeded.communeCodes[0] ?? '');

    const res = await authFetch('/api/v1/atlas/share', {}, cookie);
    expect(res.status).toBe(200);
    const text = await res.text();
    const body = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(['pseudo', 'counts', 'regions']);
    for (const forbidden of [
      'email',
      'currency',
      'grid',
      'treasure_index',
      'locked',
      'password',
      'session',
    ]) {
      expect(text).not.toContain(forbidden);
    }
  });

  it('ne compte que les cartes du lecteur', async () => {
    const owner = await signUp();
    const stranger = await signUp();
    await insertCard(owner.userId, 'REGION', seeded.regionCode);
    await insertCard(owner.userId, 'COMMUNE', seeded.communeCodes[0] ?? '');

    const mine = await readShare(owner.cookie);
    expect(mine.counts.region.owned).toBe(1);
    expect(mine.counts.commune.owned).toBe(1);
    expect(mine.regions.find((entry) => entry.code === seeded.regionCode)?.hasRegionCard).toBe(
      true,
    );

    const other = await readShare(stranger.cookie);
    expect(other.counts.region.owned).toBe(0);
    expect(other.counts.commune.owned).toBe(0);
    expect(other.regions.find((entry) => entry.code === seeded.regionCode)?.hasRegionCard).toBe(
      false,
    );
  });
});
