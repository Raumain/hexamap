import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '@hexamap/api/app';
import { resetOgImageCache } from '@hexamap/api/services/og-image';
import { createDb, runMigrations } from '@hexamap/db';

const app = createApp({
  webDistDir: fileURLToPath(new URL('../fixtures/web-dist', import.meta.url)),
  serveWeb: true,
  blasonsDir: fileURLToPath(new URL('../fixtures/blasons', import.meta.url)),
});

const db = createDb(process.env.DATABASE_URL ?? '');
const REGION_CODE = '96';

const request = (path: string) => app.handle(new Request(`http://localhost${path}`));

async function cleanup(): Promise<void> {
  await db.deleteFrom('ref_regions').where('code', '=', REGION_CODE).execute();
}

describe('OG — cache restrictif des 404', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await cleanup();
    await db
      .insertInto('ref_regions')
      .values({
        code: REGION_CODE,
        nom: 'Région cache 404',
        blason_url: '/blasons/commune-small.svg',
        blason_credit: 'Fixture OG 404',
      })
      .execute();
    resetOgImageCache();
  });

  afterAll(async () => {
    await cleanup();
    resetOgImageCache();
    await db.destroy();
  });

  it('interdit le stockage d’un 404 OG (carte inconnue, région invalide, vitrine inconnue)', async () => {
    for (const path of [
      '/api/v1/og/cartes/pas-un-uuid',
      '/api/v1/og/regions/ZZ',
      '/api/v1/og/joueurs/inconnu-og-404',
    ]) {
      const response = await request(path);
      expect(response.status, path).toBe(404);
      const cacheControl = response.headers.get('cache-control') ?? '';
      expect(cacheControl, path).toContain('private');
      expect(cacheControl, path).toContain('no-store');
      expect(cacheControl, path).not.toContain('public');
      expect(cacheControl, path).not.toContain('max-age');
      expect(response.headers.get('x-robots-tag'), path).toBe('noindex');
      expect(await response.json()).toMatchObject({
        code: 'OG_IMAGE_NOT_FOUND',
        message: 'Image de partage introuvable.',
      });
    }
  });

  it('conserve la politique de cache publique sur un 200 géo', async () => {
    const response = await request(`/api/v1/og/regions/${REGION_CODE}`);
    expect(response.status).toBe(200);
    const cacheControl = response.headers.get('cache-control') ?? '';
    expect(cacheControl).toContain('public');
    expect(cacheControl).toContain('max-age=86400');
    expect(cacheControl).toContain('immutable');
    expect(cacheControl).not.toContain('no-store');
  });
});
