import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';
import {
  getDepartementOgImage,
  getRegionOgImage,
  invalidateOgEntityCaches,
  ogImageCacheStats,
  resetOgImageCache,
} from '@hexamap/api/services/og-image';
import { createDb, runMigrations } from '@hexamap/db';

const blasonsDir = fileURLToPath(new URL('../fixtures/blasons', import.meta.url));
const db = createDb(process.env.DATABASE_URL ?? '');
const prefix = crypto.randomUUID().slice(0, 8);

const REGION_CODE = '96';
const DEPARTEMENT_CODE = '96';
const REGION_NOM = `Région OG ${prefix}`;
const DEPARTEMENT_NOM = `Département OG ${prefix}`;

async function cleanup(): Promise<void> {
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT_CODE).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION_CODE).execute();
}

async function seedReference(): Promise<void> {
  await db
    .insertInto('ref_regions')
    .values({
      code: REGION_CODE,
      nom: REGION_NOM,
      blason_url: '/blasons/commune-small.svg',
      blason_credit: null,
    })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT_CODE,
      nom: DEPARTEMENT_NOM,
      code_region: REGION_CODE,
      population: 1_000,
      blason_url: '/blasons/commune-big.svg',
    })
    .execute();
}

describe('C31 — cache des images OG géographiques sans lecture DB sur hit', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await cleanup();
    await seedReference();
    resetOgImageCache();
  });

  afterAll(async () => {
    await cleanup();
    resetOgImageCache();
    await db.destroy();
  });

  it('sert un département depuis les caches sans requête DB, même après invalidation des entités dynamiques', async () => {
    resetOgImageCache();

    const cold = await getDepartementOgImage(DEPARTEMENT_CODE, blasonsDir);
    expect(cold).not.toBeNull();
    const afterCold = ogImageCacheStats();
    expect(afterCold.misses).toBe(1);
    expect(afterCold.hits).toBe(0);

    // La ligne disparaît : seul un cache de scène consulté avant la DB permet
    // encore de servir l'image.
    await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT_CODE).execute();
    invalidateOgEntityCaches();

    const hot = await getDepartementOgImage(DEPARTEMENT_CODE, blasonsDir);
    expect(hot).not.toBeNull();
    expect(Buffer.from(hot ?? []).equals(Buffer.from(cold ?? []))).toBe(true);
    const afterHot = ogImageCacheStats();
    expect(afterHot.hits).toBe(afterCold.hits + 1);
    expect(afterHot.misses).toBe(afterCold.misses);

    resetOgImageCache();
    expect(await getDepartementOgImage(DEPARTEMENT_CODE, blasonsDir)).toBeNull();
  });

  it('sert une région depuis les caches sans requête DB, puis relit la DB après reset', async () => {
    resetOgImageCache();

    const cold = await getRegionOgImage(REGION_CODE, blasonsDir);
    expect(cold).not.toBeNull();
    const afterCold = ogImageCacheStats();
    expect(afterCold.misses).toBe(1);
    expect(afterCold.hits).toBe(0);

    await db.deleteFrom('ref_regions').where('code', '=', REGION_CODE).execute();
    const hot = await getRegionOgImage(REGION_CODE, blasonsDir);
    expect(hot).not.toBeNull();
    expect(Buffer.from(hot ?? []).equals(Buffer.from(cold ?? []))).toBe(true);
    const afterHot = ogImageCacheStats();
    expect(afterHot.hits).toBe(afterCold.hits + 1);
    expect(afterHot.misses).toBe(afterCold.misses);

    resetOgImageCache();
    const afterReset = await getRegionOgImage(REGION_CODE, blasonsDir);
    expect(afterReset).toBeNull();
  });

  it('ne met en cache ni ne lit la DB pour un code invalide', async () => {
    resetOgImageCache();
    expect(await getRegionOgImage('ZZ', blasonsDir)).toBeNull();
    expect(await getDepartementOgImage('2C', blasonsDir)).toBeNull();
    expect(ogImageCacheStats()).toEqual({ hits: 0, misses: 0, entries: 0, maxEntries: 256 });
  });
});
