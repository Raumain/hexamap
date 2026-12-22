import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '@hexamap/api/app';
import { env } from '@hexamap/api/env';
import { invalidatePlayerSeoCache, resetSeoBodyCache } from '@hexamap/api/lib/seo-body-loader';
import { ogImageCacheStats, resetOgImageCache } from '@hexamap/api/services/og-image';
import { createDb, runMigrations } from '@hexamap/db';
import {
  cardOgImagePath,
  DEFAULT_OG_IMAGE_PATH,
  isClientRoute,
  RARITY_LABELS,
  SHARE_CARD_PAGE_PATH,
  shareCardMeta,
  shareCardUnavailableMeta,
} from '@hexamap/shared';

const app = createApp({
  webDistDir: fileURLToPath(new URL('../fixtures/web-dist', import.meta.url)),
  serveWeb: true,
  blasonsDir: fileURLToPath(new URL('../fixtures/blasons', import.meta.url)),
});

const db = createDb(process.env.DATABASE_URL ?? '');
const origin = env.PUBLIC_ORIGIN;
const prefix = crypto.randomUUID().slice(0, 8);

const REGION_CODE = '97';
const OTHER_REGION_CODE = '98';
const DEPARTEMENT_CODE = '97';
const COMMUNE_CODE = `C31-${prefix}`;
const REGION_NOM = `Région ${prefix}`;
const OTHER_REGION_NOM = `Autre ${prefix}`;
const DEPARTEMENT_NOM = `Département ${prefix}`;
const COMMUNE_NOM = `Commune ${prefix}`;
const PUBLIC_PSEUDO = `OGPub-${prefix}`;
const PRIVATE_PSEUDO = `OGPriv-${prefix}`;
const PUBLIC_ID = `c31-pub-${prefix}`;
const PRIVATE_ID = `c31-priv-${prefix}`;

let publicCardId = '';
let privateCardId = '';

const request = (path: string, headers?: Record<string, string>) =>
  app.handle(new Request(`http://localhost${path}`, { headers }));

const h1Count = (body: string) => body.match(/<h1\b/gi)?.length ?? 0;

function jpegBytes(buffer: ArrayBuffer): Uint8Array {
  return new Uint8Array(buffer);
}

function expectJpeg(bytes: Uint8Array, label: string): void {
  expect(bytes[0], `${label} : octet SOI`).toBe(0xff);
  expect(bytes[1], `${label} : octet SOI`).toBe(0xd8);
}

async function seedUser(id: string, pseudo: string): Promise<void> {
  const now = new Date();
  await db
    .insertInto('user')
    .values({
      id,
      name: pseudo,
      email: `${id}@hexamap.test`,
      emailVerified: false,
      image: null,
      createdAt: now,
      updatedAt: now,
      pseudo,
      currency: null,
    })
    .execute();
}

async function cleanup(): Promise<void> {
  await db.deleteFrom('user_cards').where('user_id', 'in', [PUBLIC_ID, PRIVATE_ID]).execute();
  await db.deleteFrom('user_profiles').where('user_id', 'in', [PUBLIC_ID, PRIVATE_ID]).execute();
  await db.deleteFrom('user').where('id', 'in', [PUBLIC_ID, PRIVATE_ID]).execute();
  await db.deleteFrom('ref_communes').where('code_insee', '=', COMMUNE_CODE).execute();
  await db
    .deleteFrom('ref_departements')
    .where('code', 'in', [DEPARTEMENT_CODE, OTHER_REGION_CODE])
    .execute();
  await db
    .deleteFrom('ref_regions')
    .where('code', 'in', [REGION_CODE, OTHER_REGION_CODE])
    .execute();
}

async function seedReference(): Promise<void> {
  await db
    .insertInto('ref_regions')
    .values([
      {
        code: REGION_CODE,
        nom: REGION_NOM,
        blason_url: '/blasons/commune-small.svg',
        blason_credit: 'Fixture C31',
      },
      {
        code: OTHER_REGION_CODE,
        nom: OTHER_REGION_NOM,
        blason_url: null,
        blason_credit: null,
      },
    ])
    .execute();

  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT_CODE,
      nom: DEPARTEMENT_NOM,
      code_region: REGION_CODE,
      population: 500_000,
      blason_url: '/blasons/commune-big.svg',
    })
    .execute();

  await db
    .insertInto('ref_communes')
    .values({
      code_insee: COMMUNE_CODE,
      nom: COMMUNE_NOM,
      code_departement: DEPARTEMENT_CODE,
      code_region: REGION_CODE,
      population: 4_321,
      latitude: 48.1,
      longitude: 2.3,
      rarete: 'EPIQUE',
      score_base: 1_234,
      blason_url: '/blasons/commune-small.svg',
      contour_url: '/blasons/commune-big.svg',
      blason_credit: 'Fixture C31',
    })
    .execute();
}

async function seedPlayers(): Promise<void> {
  await seedUser(PUBLIC_ID, PUBLIC_PSEUDO);
  await seedUser(PRIVATE_ID, PRIVATE_PSEUDO);
  await db
    .insertInto('user_profiles')
    .values([
      { user_id: PUBLIC_ID, bio: null, profile_public: true },
      { user_id: PRIVATE_ID, bio: null, profile_public: false },
    ])
    .execute();
}

async function seedCards(): Promise<void> {
  const publicCard = await db
    .insertInto('user_cards')
    .values({
      user_id: PUBLIC_ID,
      category: 'COMMUNE',
      ref_code: COMMUNE_CODE,
      rarity: 'EPIQUE',
      score: 1_234,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  publicCardId = publicCard.id;

  const privateCard = await db
    .insertInto('user_cards')
    .values({
      user_id: PRIVATE_ID,
      category: 'COMMUNE',
      ref_code: COMMUNE_CODE,
      rarity: 'COMMUNE',
      score: 400,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  privateCardId = privateCard.id;
}

describe('C31 — images Open Graph et pages partagées', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await cleanup();
    await seedReference();
    await seedPlayers();
    await seedCards();
    resetSeoBodyCache();
    resetOgImageCache();
  });

  afterAll(async () => {
    await cleanup();
    resetSeoBodyCache();
    resetOgImageCache();
    await db.destroy();
  });

  it('C31 — la route partagée ne figure jamais dans le plan du sitemap', () => {
    expect(SHARE_CARD_PAGE_PATH).toBe('/partage/carte/:id');
  });

  it('C31 — les métadonnées partagées décrivent la carte et la route cliente', () => {
    const page = shareCardMeta({
      cardId: publicCardId,
      nom: COMMUNE_NOM,
      categoryLabel: 'Commune',
      rarityLabel: RARITY_LABELS.EPIQUE,
      score: 1_234,
      pseudo: PUBLIC_PSEUDO,
    });
    expect(page.path).toBe(SHARE_CARD_PAGE_PATH);
    expect(page.indexable).toBe(false);
    expect(page.canonical).toBe(true);
    expect(page.ogImage).toBe(cardOgImagePath(publicCardId));
    expect(page.title).toContain(COMMUNE_NOM);
    expect(page.description).toContain(PUBLIC_PSEUDO);
    expect(page.description).toContain(`${new Intl.NumberFormat('fr-FR').format(1_234)} pts`);

    const unavailable = shareCardUnavailableMeta();
    expect(unavailable.indexable).toBe(false);
    expect(unavailable.canonical).toBeUndefined();
    expect(unavailable.ogImage).toBeUndefined();
    expect(isClientRoute(`/partage/carte/${publicCardId}`)).toBe(true);
    expect(isClientRoute('/partage/carte/')).toBe(false);
  });

  it('garde l’image de marque sur / et sert des images OG dédiées pour géo et vitrine', async () => {
    const home = await (await request('/')).text();
    expect(home).toContain(
      `<meta property="og:image" content="${origin}${DEFAULT_OG_IMAGE_PATH}">`,
    );

    const regionResponse = await request(`/regions/${REGION_CODE}`);
    expect(regionResponse.status).toBe(200);
    const regionBody = await regionResponse.text();
    expect(regionBody).toContain(
      `<meta property="og:image" content="${origin}/api/v1/og/regions/${REGION_CODE}">`,
    );
    expect(regionBody).not.toContain(
      `<meta property="og:image" content="${origin}${DEFAULT_OG_IMAGE_PATH}">`,
    );
    expect(regionBody).toContain(`content="${origin}/api/v1/og/regions/${REGION_CODE}"`);

    const departementResponse = await request(`/departements/${DEPARTEMENT_CODE}`);
    expect(departementResponse.status).toBe(200);
    const departementBody = await departementResponse.text();
    expect(departementBody).toContain(
      `<meta property="og:image" content="${origin}/api/v1/og/departements/${DEPARTEMENT_CODE}">`,
    );

    const playerResponse = await request(`/players/${PUBLIC_ID}`);
    expect(playerResponse.status).toBe(200);
    const playerBody = await playerResponse.text();
    expect(playerBody).toContain(
      `<meta property="og:image" content="${origin}/api/v1/og/joueurs/${PUBLIC_ID}">`,
    );
    expect(playerBody).toContain('<meta name="robots" content="index, follow">');
  });

  it('sert l’image OG d’une région en JPEG, avec ETag fort, 304 et cache hit mesuré', async () => {
    resetOgImageCache();
    const initial = ogImageCacheStats();
    expect(initial).toEqual({ hits: 0, misses: 0, entries: 0, maxEntries: 256 });

    const coldStart = performance.now();
    const cold = await request(`/api/v1/og/regions/${REGION_CODE}`);
    const coldMs = performance.now() - coldStart;
    expect(cold.status).toBe(200);
    expect(cold.headers.get('content-type')).toBe('image/jpeg');
    expect(cold.headers.get('cache-control')).toContain('max-age=86400');
    expect(cold.headers.get('cache-control')).toContain('immutable');
    expect(cold.headers.get('x-robots-tag')).toBe('noindex');
    const etag = cold.headers.get('etag') ?? '';
    expect(etag.length).toBeGreaterThan(0);
    expect(etag.startsWith('W/')).toBe(false);
    const coldBytes = jpegBytes(await cold.arrayBuffer());
    expectJpeg(coldBytes, 'région');

    const afterCold = ogImageCacheStats();
    expect(afterCold.misses).toBe(initial.misses + 1);
    expect(afterCold.hits).toBe(initial.hits);
    expect(afterCold.entries).toBeGreaterThanOrEqual(1);
    expect(afterCold.entries).toBeLessThanOrEqual(afterCold.maxEntries);

    const hotStart = performance.now();
    const hot = await request(`/api/v1/og/regions/${REGION_CODE}`);
    const hotMs = performance.now() - hotStart;
    expect(hot.status).toBe(200);
    expectJpeg(jpegBytes(await hot.arrayBuffer()), 'région chaude');
    const afterHot = ogImageCacheStats();
    expect(afterHot.hits, 'la seconde requête doit être un cache hit').toBe(afterCold.hits + 1);
    expect(afterHot.misses).toBe(afterCold.misses);
    // Mesures indicatives (rendu froid vs cache chaud) : l'assertion porte sur
    // les compteurs, le temps ne doit simplement pas exploser côté chaud.
    expect(coldMs).toBeGreaterThanOrEqual(0);
    expect(hotMs).toBeLessThan(coldMs + 1_000);

    const notModified = await request(`/api/v1/og/regions/${REGION_CODE}`, {
      'if-none-match': etag,
    });
    expect(notModified.status).toBe(304);
    expect(notModified.headers.get('etag')).toBe(etag);
    expect((await notModified.arrayBuffer()).byteLength).toBe(0);

    const other = await request(`/api/v1/og/regions/${OTHER_REGION_CODE}`);
    expect(other.status).toBe(200);
    const otherBytes = jpegBytes(await other.arrayBuffer());
    expectJpeg(otherBytes, 'autre région');
    expect(Buffer.from(otherBytes).equals(Buffer.from(coldBytes))).toBe(false);
  });

  it('déduplique deux rendus concurrents de la même image', async () => {
    resetOgImageCache();
    const responses = await Promise.all([
      request(`/api/v1/og/departements/${DEPARTEMENT_CODE}`),
      request(`/api/v1/og/departements/${DEPARTEMENT_CODE}`),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(200);
      expectJpeg(jpegBytes(await response.arrayBuffer()), 'département');
    }
    const stats = ogImageCacheStats();
    expect(stats.misses).toBe(1);
    expect(stats.hits).toBe(1);
    expect(stats.entries).toBe(1);
  });

  it('sert les images de carte et de vitrine, et 404 sur une entité inconnue', async () => {
    const cardResponse = await request(`/api/v1/og/cartes/${publicCardId}`);
    expect(cardResponse.status).toBe(200);
    expect(cardResponse.headers.get('content-type')).toBe('image/jpeg');
    const cardCacheControl = cardResponse.headers.get('cache-control') ?? '';
    expect(cardCacheControl).toContain('private');
    expect(cardCacheControl).toContain('no-cache');
    expect(cardCacheControl).not.toContain('public');
    expect(cardCacheControl).not.toContain('immutable');
    expect(cardResponse.headers.get('x-robots-tag')).toBe('noindex');
    const cardEtag = cardResponse.headers.get('etag') ?? '';
    expect(cardEtag.startsWith('W/')).toBe(false);
    expectJpeg(jpegBytes(await cardResponse.arrayBuffer()), 'carte');

    const cardRevalidated = await request(`/api/v1/og/cartes/${publicCardId}`, {
      'if-none-match': cardEtag,
    });
    expect(cardRevalidated.status).toBe(304);
    expect(cardRevalidated.headers.get('etag')).toBe(cardEtag);

    const privateCardResponse = await request(`/api/v1/og/cartes/${privateCardId}`);
    expect(privateCardResponse.status).toBe(200);
    expectJpeg(jpegBytes(await privateCardResponse.arrayBuffer()), 'carte privée');

    const playerResponse = await request(`/api/v1/og/joueurs/${PUBLIC_ID}`);
    expect(playerResponse.status).toBe(200);
    expect(playerResponse.headers.get('content-type')).toBe('image/jpeg');
    const playerCacheControl = playerResponse.headers.get('cache-control') ?? '';
    expect(playerCacheControl).toContain('private');
    expect(playerCacheControl).toContain('no-cache');
    expect(playerCacheControl).not.toContain('public');
    expect(playerCacheControl).not.toContain('immutable');
    const playerEtag = playerResponse.headers.get('etag') ?? '';
    expect(playerEtag.startsWith('W/')).toBe(false);
    expectJpeg(jpegBytes(await playerResponse.arrayBuffer()), 'vitrine');

    const playerRevalidated = await request(`/api/v1/og/joueurs/${PUBLIC_ID}`, {
      'if-none-match': playerEtag,
    });
    expect(playerRevalidated.status).toBe(304);
    expect(playerRevalidated.headers.get('etag')).toBe(playerEtag);

    const privatePlayerResponse = await request(`/api/v1/og/joueurs/${PRIVATE_ID}`);
    expect(privatePlayerResponse.status).toBe(404);
    expect((await privatePlayerResponse.json()) as { code?: string }).toMatchObject({
      code: 'OG_IMAGE_NOT_FOUND',
      message: 'Image de partage introuvable.',
    });

    for (const path of [
      '/api/v1/og/regions/ZZ',
      `/api/v1/og/regions/${OTHER_REGION_CODE}7`,
      '/api/v1/og/departements/2C',
      '/api/v1/og/cartes/pas-un-uuid',
      `/api/v1/og/cartes/${crypto.randomUUID()}`,
      '/api/v1/og/joueurs/inconnu-c31',
    ]) {
      const response = await request(path);
      expect(response.status, path).toBe(404);
      expect(response.headers.get('content-type') ?? '').toContain('json');
      expect((await response.json()) as { code?: string }).toMatchObject({
        code: 'OG_IMAGE_NOT_FOUND',
        message: 'Image de partage introuvable.',
      });
    }
  });

  it('sert la page partagée d’une carte publique avec tête dédiée et corps prérendu', async () => {
    const path = `/partage/carte/${publicCardId}`;
    const response = await request(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type') ?? '').toStartWith('text/html');
    const body = await response.text();

    expect(body).toContain(`<title>${COMMUNE_NOM} — carte partagée sur Hexamap</title>`);
    expect(body).toContain(
      `<meta property="og:image" content="${origin}/api/v1/og/cartes/${publicCardId}">`,
    );
    expect(body).toContain(`<link rel="canonical" href="${origin}${path}">`);
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain(`<h1>${COMMUNE_NOM}</h1>`);
    expect(h1Count(body)).toBe(1);
    expect(body).toContain(PUBLIC_PSEUDO);
    expect(body).toContain(`href="/regions/${REGION_CODE}"`);
    expect(body).toContain(`La région ${REGION_NOM}`);
    expect(body).toContain(`href="/departements/${DEPARTEMENT_CODE}"`);
    expect(body).toContain(`Le département ${DEPARTEMENT_NOM}`);
    expect(body).toContain(RARITY_LABELS.EPIQUE);
    expect(body).toContain(new Intl.NumberFormat('fr-FR').format(1_234));
    expect(body).not.toContain('@hexamap.test');
    expect(body).not.toContain(PRIVATE_PSEUDO);
  });

  it('masque le propriétaire privé sur la page partagée et dans l’API', async () => {
    const response = await request(`/partage/carte/${privateCardId}`);
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain('joueur Hexamap');
    expect(body).not.toContain(PRIVATE_PSEUDO);
    expect(body).not.toContain('@hexamap.test');
    expect(body).toContain(
      `<link rel="canonical" href="${origin}/partage/carte/${privateCardId}">`,
    );
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).toContain('<main data-seo-body>');

    const api = await request(`/api/v1/share/cards/${privateCardId}`);
    expect(api.status).toBe(200);
    const payload = (await api.json()) as {
      card: { ownerPseudo: string | null; id: string };
    };
    expect(payload.card.id).toBe(privateCardId);
    expect(payload.card.ownerPseudo).toBeNull();
  });

  it('invalide la page partagée et les images OG en cache dès que la vitrine devient privée', async () => {
    const path = `/partage/carte/${publicCardId}`;
    const before = await (await request(path)).text();
    expect(before).toContain(PUBLIC_PSEUDO);

    const playerOgBefore = await request(`/api/v1/og/joueurs/${PUBLIC_ID}`);
    expect(playerOgBefore.status).toBe(200);
    expectJpeg(jpegBytes(await playerOgBefore.arrayBuffer()), 'vitrine publique');

    const cardOgBefore = await request(`/api/v1/og/cartes/${publicCardId}`);
    expect(cardOgBefore.status).toBe(200);
    const cardOgEtagBefore = cardOgBefore.headers.get('etag') ?? '';
    const cardOgBytesBefore = jpegBytes(await cardOgBefore.arrayBuffer());
    expectJpeg(cardOgBytesBefore, 'carte publique');

    await db
      .updateTable('user_profiles')
      .set({ profile_public: false })
      .where('user_id', '=', PUBLIC_ID)
      .execute();
    try {
      invalidatePlayerSeoCache();
      const after = await (await request(path)).text();
      expect(after).not.toContain(PUBLIC_PSEUDO);
      expect(after).toContain('joueur Hexamap');

      const playerPageBody = await (await request(`/players/${PUBLIC_ID}`)).text();
      expect(playerPageBody).not.toContain(PUBLIC_PSEUDO);
      expect(playerPageBody).not.toContain('<meta name="robots" content="index, follow">');

      const playerOgAfter = await request(`/api/v1/og/joueurs/${PUBLIC_ID}`);
      expect(playerOgAfter.status).toBe(404);

      const cardOgAfter = await request(`/api/v1/og/cartes/${publicCardId}`);
      expect(cardOgAfter.status).toBe(200);
      const cardOgEtagAfter = cardOgAfter.headers.get('etag') ?? '';
      const cardOgBytesAfter = jpegBytes(await cardOgAfter.arrayBuffer());
      expectJpeg(cardOgBytesAfter, 'carte devenue privée');
      expect(cardOgEtagAfter).not.toBe(cardOgEtagBefore);
      expect(Buffer.from(cardOgBytesAfter).equals(Buffer.from(cardOgBytesBefore))).toBe(false);
    } finally {
      await db
        .updateTable('user_profiles')
        .set({ profile_public: true })
        .where('user_id', '=', PUBLIC_ID)
        .execute();
      invalidatePlayerSeoCache();
    }

    // La vitrine redevenue publique ne doit pas être masquée par le cache négatif.
    const playerOgRestored = await request(`/api/v1/og/joueurs/${PUBLIC_ID}`);
    expect(playerOgRestored.status).toBe(200);
    expectJpeg(jpegBytes(await playerOgRestored.arrayBuffer()), 'vitrine redevenue publique');
  });

  it('répond 404 en noindex sans canonique ni corps pour une carte absente ou invalide', async () => {
    for (const path of [
      '/partage/carte/pas-un-uuid',
      `/partage/carte/${crypto.randomUUID()}`,
      '/partage/carte/',
    ]) {
      const response = await request(path);
      expect(response.status, path).toBe(404);
      const body = await response.text();
      expect(body, path).toContain('<title>Carte partagée introuvable — Hexamap</title>');
      expect(body, path).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(body, path).not.toContain('rel="canonical"');
      expect(body, path).not.toContain('<main data-seo-body>');
      expect(body, path).toContain('id="root"');
    }
  });

  it('n’inscrit jamais les pages partagées dans le sitemap', async () => {
    const response = await request('/sitemap.xml');
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toContain('/partage/carte/');
  });

  it('expose GET /api/v1/share/cards/:id en JSON public sans donnée privée', async () => {
    const response = await request(`/api/v1/share/cards/${publicCardId}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type') ?? '').toContain('json');
    const payload = (await response.json()) as {
      card: {
        id: string;
        category: string;
        categoryLabel: string;
        refCode: string;
        nom: string;
        rarity: string | null;
        rarityLabel: string | null;
        score: number | null;
        blasonUrl: string | null;
        blasonCredit: string | null;
        ownerPseudo: string | null;
        region: { code: string; nom: string } | null;
        departement: { code: string; nom: string } | null;
        detail: Record<string, unknown>;
      };
    };

    expect(payload.card.id).toBe(publicCardId);
    expect(payload.card.category).toBe('COMMUNE');
    expect(payload.card.categoryLabel).toBe('Commune');
    expect(payload.card.refCode).toBe(COMMUNE_CODE);
    expect(payload.card.nom).toBe(COMMUNE_NOM);
    expect(payload.card.rarity).toBe('EPIQUE');
    expect(payload.card.rarityLabel).toBe(RARITY_LABELS.EPIQUE);
    expect(payload.card.score).toBe(1_234);
    expect(payload.card.blasonUrl).toBe('/blasons/commune-small.svg');
    expect(payload.card.blasonCredit).toBe('Fixture C31');
    expect(payload.card.ownerPseudo).toBe(PUBLIC_PSEUDO);
    expect(payload.card.region).toEqual({ code: REGION_CODE, nom: REGION_NOM });
    expect(payload.card.departement).toEqual({
      code: DEPARTEMENT_CODE,
      nom: DEPARTEMENT_NOM,
    });
    expect(payload.card.detail).toMatchObject({
      population: 4_321,
      nbCommunes: null,
      codeDepartement: DEPARTEMENT_CODE,
      nomDepartement: DEPARTEMENT_NOM,
      codeRegion: REGION_CODE,
      nomRegion: REGION_NOM,
      description: null,
      edition: null,
      imageUrl: null,
      imageCredit: null,
    });

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('email');
    expect(serialized).not.toContain('@hexamap.test');
    expect(serialized).not.toContain('user_id');
    expect(serialized).not.toContain('userId');
    expect(serialized).not.toContain('currency');

    const unknown = await request(`/api/v1/share/cards/${crypto.randomUUID()}`);
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({
      code: 'SHARE_CARD_NOT_FOUND',
      message: 'Cette carte partagée est introuvable.',
    });

    const invalid = await request('/api/v1/share/cards/pas-un-uuid');
    expect(invalid.status).toBe(404);
    expect(await invalid.json()).toEqual({
      code: 'SHARE_CARD_NOT_FOUND',
      message: 'Cette carte partagée est introuvable.',
    });
  });
});
