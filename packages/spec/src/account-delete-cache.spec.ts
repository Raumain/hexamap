import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import {
  invalidatePlayerSeoCache,
  resolvePlayerSeoPage,
  resolveSeoBody,
} from '@hexamap/api/lib/seo-body-loader';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  await db.destroy();
});

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';
const password = 'motdepasse-123';

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

describe('Suppression de compte — invalidation des caches SEO', () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    if (createdIds.length > 0) {
      await db.deleteFrom('user_profiles').where('user_id', 'in', createdIds).execute();
      await db.deleteFrom('user').where('id', 'in', createdIds).execute();
    }
    invalidatePlayerSeoCache();
  });

  it('POST /api/auth/delete-user vide le cache de la vitrine préchargée', async () => {
    const previousSwitch = process.env.ACCOUNT_DELETION_ENABLED;
    process.env.ACCOUNT_DELETION_ENABLED = 'true';

    try {
      const email = `spec-${crypto.randomUUID()}@hexamap.test`;
      const pseudo = `spec-del-${crypto.randomUUID().slice(0, 8)}`;

      const signUp = await app.handle(
        new Request(`${baseUrl}/api/auth/sign-up/email`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin },
          body: JSON.stringify({ email, password, name: 'Spec', pseudo }),
        }),
      );
      expect(signUp.status).toBeGreaterThanOrEqual(200);
      expect(signUp.status).toBeLessThan(300);
      const body = (await signUp.json()) as { user: { id: string } };
      const userId = body.user.id;
      createdIds.push(userId);
      const cookie = extractSessionCookie(signUp);
      expect(cookie.length).toBeGreaterThan(0);

      // Vitrine publique : le chemin `/players/:id` est résolu et mis en cache.
      await db.deleteFrom('user_profiles').where('user_id', '=', userId).execute();
      await db
        .insertInto('user_profiles')
        .values({ user_id: userId, profile_public: true, bio: 'Vitrine avant suppression' })
        .execute();
      invalidatePlayerSeoCache();

      const path = `/players/${encodeURIComponent(userId)}`;
      const cachedBody = await resolveSeoBody(path);
      expect(cachedBody).not.toBeNull();
      expect(cachedBody ?? '').toContain(pseudo);
      expect((await resolvePlayerSeoPage(path))?.indexable).toBe(true);

      // Suppression par le endpoint direct Better Auth, hors route métier.
      const deletion = await app.handle(
        new Request(`${baseUrl}/api/auth/delete-user`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin, cookie },
          body: JSON.stringify({ password }),
        }),
      );
      expect(deletion.status).toBeGreaterThanOrEqual(200);
      expect(deletion.status).toBeLessThan(300);

      const gone = await db
        .selectFrom('user')
        .select('id')
        .where('id', '=', userId)
        .executeTakeFirst();
      expect(gone).toBeUndefined();

      // Le cache a été vidé par le hook : la vitrine n'est plus servie.
      expect(await resolveSeoBody(path)).toBeNull();
      expect((await resolvePlayerSeoPage(path))?.indexable).toBe(false);
    } finally {
      if (previousSwitch === undefined) {
        delete process.env.ACCOUNT_DELETION_ENABLED;
      } else {
        process.env.ACCOUNT_DELETION_ENABLED = previousSwitch;
      }
    }
  });
});
