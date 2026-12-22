import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import {
  invalidatePlayerSeoCache,
  resetSeoBodyCache,
  resolvePlayerSeoPage,
  resolveSeoBody,
  resolveShareCardSeo,
  setShowcaseSeoSource,
} from '@hexamap/api/lib/seo-body-loader';
import { loadPlayerProfile } from '@hexamap/api/services/profile';
import { loadSharedCard } from '@hexamap/api/services/share-card';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');
const prefix = crypto.randomUUID().slice(0, 8);

const REGION_CODE = '96';
const DEPARTEMENT_CODE = '96';
const COMMUNE_CODE = `C96-${prefix}`;
const PLAYER_ID = `race-${prefix}`;
const PSEUDO = `RacePseudo-${prefix}`;

let cardId = '';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function cleanup(): Promise<void> {
  await db.deleteFrom('user_cards').where('user_id', '=', PLAYER_ID).execute();
  await db.deleteFrom('user_profiles').where('user_id', '=', PLAYER_ID).execute();
  await db.deleteFrom('user').where('id', '=', PLAYER_ID).execute();
  await db.deleteFrom('ref_communes').where('code_insee', '=', COMMUNE_CODE).execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT_CODE).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION_CODE).execute();
}

async function seed(): Promise<void> {
  const now = new Date();
  await db
    .insertInto('ref_regions')
    .values({
      code: REGION_CODE,
      nom: `Région ${prefix}`,
      blason_url: null,
      blason_credit: null,
    })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT_CODE,
      nom: `Département ${prefix}`,
      code_region: REGION_CODE,
      population: 100_000,
      blason_url: null,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values({
      code_insee: COMMUNE_CODE,
      nom: `Commune ${prefix}`,
      code_departement: DEPARTEMENT_CODE,
      code_region: REGION_CODE,
      population: 1_000,
      latitude: 48.1,
      longitude: 2.3,
      rarete: 'RARE',
      score_base: 500,
      blason_url: null,
      contour_url: null,
      blason_credit: null,
    })
    .execute();
  await db
    .insertInto('user')
    .values({
      id: PLAYER_ID,
      name: PSEUDO,
      email: `${PLAYER_ID}@hexamap.test`,
      emailVerified: false,
      image: null,
      createdAt: now,
      updatedAt: now,
      pseudo: PSEUDO,
      currency: null,
    })
    .execute();
  await db
    .insertInto('user_profiles')
    .values({ user_id: PLAYER_ID, bio: null, profile_public: true })
    .execute();
  const card = await db
    .insertInto('user_cards')
    .values({
      user_id: PLAYER_ID,
      category: 'COMMUNE',
      ref_code: COMMUNE_CODE,
      rarity: 'RARE',
      score: 500,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  cardId = card.id;
}

async function setPublic(isPublic: boolean): Promise<void> {
  await db
    .updateTable('user_profiles')
    .set({ profile_public: isPublic })
    .where('user_id', '=', PLAYER_ID)
    .execute();
}

describe('SEO — une résolution en vol antérieure à une invalidation n’empoisonne pas le cache', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await cleanup();
    await seed();
    resetSeoBodyCache();
  });

  afterAll(async () => {
    await cleanup();
    resetSeoBodyCache();
    await db.destroy();
  });

  it('écarte l’écriture d’une vitrine lue publique avant une invalidation', async () => {
    resetSeoBodyCache();
    await setPublic(true);
    const staleProfile = await loadPlayerProfile(db, PLAYER_ID, null);
    expect(staleProfile).not.toBeNull();
    if (staleProfile === null) return;

    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const restore = setShowcaseSeoSource({
      loadPlayerProfile: async () => {
        await pending;
        return staleProfile;
      },
    });

    const path = `/players/${PLAYER_ID}`;
    try {
      const inflight = resolveSeoBody(path);
      await flush();

      // La vitrine devient privée pendant que la résolution est en vol.
      await setPublic(false);
      invalidatePlayerSeoCache();
      release();

      // La requête déjà partie peut terminer sur la lecture qu'elle a commencée,
      // mais son résultat périmé ne doit pas entrer dans le cache.
      expect(await inflight).toContain(PSEUDO);
      restore();

      const freshPage = await resolvePlayerSeoPage(path);
      expect(freshPage?.indexable).toBe(false);
      const freshBody = await resolveSeoBody(path);
      expect(freshBody).toBeNull();
    } finally {
      release();
      restore();
      await setPublic(true);
      invalidatePlayerSeoCache();
    }
  });

  it('écarte l’écriture d’une carte partagée lue publique avant une invalidation', async () => {
    resetSeoBodyCache();
    await setPublic(true);
    const staleCard = await loadSharedCard(db, cardId);
    expect(staleCard).not.toBeNull();
    if (staleCard === null) return;

    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    const restore = setShowcaseSeoSource({
      loadSharedCard: async () => {
        await pending;
        return staleCard;
      },
    });

    const path = `/partage/carte/${cardId}`;
    try {
      const inflight = resolveShareCardSeo(path);
      await flush();

      await setPublic(false);
      invalidatePlayerSeoCache();
      release();

      const staleResolution = await inflight;
      expect(staleResolution.kind).toBe('found');
      if (staleResolution.kind === 'found') {
        expect(staleResolution.bodyHtml).toContain(PSEUDO);
      }
      restore();

      const freshResolution = await resolveShareCardSeo(path);
      expect(freshResolution.kind).toBe('found');
      if (freshResolution.kind === 'found') {
        expect(freshResolution.bodyHtml).not.toContain(PSEUDO);
        expect(freshResolution.page.description).not.toContain(PSEUDO);
      }
    } finally {
      release();
      restore();
      await setPublic(true);
      invalidatePlayerSeoCache();
    }
  });
});
