import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';

const databaseUrl = process.env.DATABASE_URL ?? '';
const db = createDb(databaseUrl);

const suffix = crypto.randomUUID().slice(0, 8);
const userId = crypto.randomUUID();
const cardId = crypto.randomUUID();
const missingCardId = crypto.randomUUID();
const ownerPseudo = `Pseudo${suffix}`;

const seedUser = async (): Promise<void> => {
  const now = new Date();
  await db
    .insertInto('user')
    .values({
      id: userId,
      name: ownerPseudo,
      email: `cache-${suffix}@hexamap.test`,
      emailVerified: false,
      image: null,
      createdAt: now,
      updatedAt: now,
      pseudo: ownerPseudo,
      currency: null,
    })
    .execute();
  await db
    .insertInto('user_profiles')
    .values({ user_id: userId, bio: null, profile_public: true })
    .execute();
  await db
    .insertInto('user_cards')
    .values({
      id: cardId,
      user_id: userId,
      category: 'REGION',
      ref_code: `CACHE-${suffix}`,
      rarity: 'EPIQUE',
      score: 1_234,
    })
    .execute();
};

const cleanup = async (): Promise<void> => {
  await db.deleteFrom('user_cards').where('user_id', '=', userId).execute();
  await db.deleteFrom('user_profiles').where('user_id', '=', userId).execute();
  await db.deleteFrom('user').where('id', '=', userId).execute();
};

const request = (id: string) =>
  app.handle(new Request(`http://localhost/api/v1/share/cards/${id}`));

describe('GET /api/v1/share/cards/:cardId — Cache-Control', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await cleanup();
    await seedUser();
  });

  afterAll(async () => {
    await cleanup();
    await db.destroy();
  });

  it('marque la réponse 200 contenant le pseudo comme privée et non cacheable sans revalidation', async () => {
    const response = await request(cardId);
    expect(response.status).toBe(200);

    const cacheControl = response.headers.get('cache-control') ?? '';
    const directives = cacheControl.split(',').map((value) => value.trim());
    expect(directives).toContain('private');
    expect(directives.some((value) => value === 'no-cache' || value === 'no-store')).toBe(true);

    const payload = (await response.json()) as { card: { ownerPseudo: string | null } };
    expect(payload.card.ownerPseudo).toBe(ownerPseudo);
  });

  it('conserve le 404 et son corps sans carte trouvée', async () => {
    const response = await request(missingCardId);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      code: 'SHARE_CARD_NOT_FOUND',
      message: 'Cette carte partagée est introuvable.',
    });
  });
});
