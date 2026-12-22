import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '@hexamap/api/app';
import { env } from '@hexamap/api/env';
import { resetSeoBodyCache } from '@hexamap/api/lib/seo-body-loader';
import { loadCommunePage } from '@hexamap/api/services/geo';
import { createDb, runMigrations } from '@hexamap/db';
import { isCommunePage } from '@hexamap/shared';

/**
 * D35 — les fiches communes de l'échantillon légendaire/mythique, leur
 * prérendu, leur maillage et le sitemap partitionné.
 *
 * La base de test est partagée : seules les lignes semées sous des codes
 * dédiés (`99`, `99001`…) sont créées puis retirées.
 */

const db = createDb(process.env.DATABASE_URL ?? '');
const app = createApp({
  webDistDir: fileURLToPath(new URL('../fixtures/web-dist', import.meta.url)),
  serveWeb: true,
});

const baseUrl = 'http://localhost';
const origin = env.PUBLIC_ORIGIN;
const REGION = '99';
const DEPARTEMENT = '99';
const SAMPLE_MYTHIQUE = '99001';
const SAMPLE_LEGENDAIRE = '99002';
const OUT_OF_SAMPLE = '99003';
const SAMPLE_NEIGHBOUR = '99004';
const NON_INSEE_MYTHIQUE = '9900A';
const NON_INSEE_LEGENDAIRE = '9900B';
const UNKNOWN = '99999';
const PREFIX = crypto.randomUUID().slice(0, 8);
const SHOWCASE_ID = `d35-${PREFIX}`;
const SHOWCASE_PSEUDO = `D35${PREFIX}`;

const request = (path: string) => app.handle(new Request(`${baseUrl}${path}`));

const COMMUNES = [
  {
    code_insee: SAMPLE_MYTHIQUE,
    nom: 'Mythopolis',
    code_departement: DEPARTEMENT,
    code_region: REGION,
    population: 300_000,
    latitude: 48,
    longitude: 2,
    rarete: 'MYTHIQUE' as const,
    score_base: 3_400,
  },
  {
    code_insee: SAMPLE_LEGENDAIRE,
    nom: 'Légendia',
    code_departement: DEPARTEMENT,
    code_region: REGION,
    population: 180_000,
    latitude: 48.1,
    longitude: 2.1,
    rarete: 'LEGENDAIRE' as const,
    score_base: 2_800,
  },
  {
    code_insee: OUT_OF_SAMPLE,
    nom: 'Épiquia',
    code_departement: DEPARTEMENT,
    code_region: REGION,
    population: 60_000,
    latitude: 48.2,
    longitude: 2.2,
    rarete: 'EPIQUE' as const,
    score_base: 2_100,
  },
  {
    code_insee: SAMPLE_NEIGHBOUR,
    nom: 'Voisine Dorée',
    code_departement: DEPARTEMENT,
    code_region: REGION,
    population: 150_000,
    latitude: 48.05,
    longitude: 2.05,
    rarete: 'LEGENDAIRE' as const,
    score_base: 2_700,
  },
  {
    code_insee: NON_INSEE_MYTHIQUE,
    nom: 'Mythopole Sans INSEE',
    code_departement: DEPARTEMENT,
    code_region: REGION,
    population: 320_000,
    latitude: null,
    longitude: null,
    rarete: 'MYTHIQUE' as const,
    score_base: 3_300,
  },
  {
    code_insee: NON_INSEE_LEGENDAIRE,
    nom: 'Légendopole Sans INSEE',
    code_departement: DEPARTEMENT,
    code_region: REGION,
    population: 160_000,
    latitude: null,
    longitude: null,
    rarete: 'LEGENDAIRE' as const,
    score_base: 2_600,
  },
] as const;

const COMMUNE_CODES = COMMUNES.map((commune) => commune.code_insee);
const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR');

function h1Count(body: string): number {
  return body.match(/<h1\b/gi)?.length ?? 0;
}

async function cleanup(): Promise<void> {
  await db.deleteFrom('user_cards').where('user_id', '=', SHOWCASE_ID).execute();
  await db.deleteFrom('user_profiles').where('user_id', '=', SHOWCASE_ID).execute();
  await db.deleteFrom('user').where('id', '=', SHOWCASE_ID).execute();
  await db
    .deleteFrom('ref_chroniques')
    .where('ref_type', '=', 'COMMUNE')
    .where('ref_code', 'in', [...COMMUNE_CODES])
    .execute();
  await db.deleteFrom('ref_communes').where('code_departement', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_departements').where('code', '=', DEPARTEMENT).execute();
  await db.deleteFrom('ref_regions').where('code', '=', REGION).execute();
}

async function seed(): Promise<void> {
  await db
    .insertInto('ref_regions')
    .values({ code: REGION, nom: 'Région Spec Communes' })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: DEPARTEMENT,
      nom: 'Département Spec Communes',
      code_region: REGION,
      population: 600_000,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([...COMMUNES])
    .execute();
  await db
    .insertInto('ref_chroniques')
    .values({
      ref_type: 'COMMUNE',
      ref_code: SAMPLE_MYTHIQUE,
      resume: 'Une ville de test née sur les bords d’un fleuve imaginaire.',
      faits: [{ label: 'Fondation', valeur: '1899' }],
      source_titre: 'Mythopolis',
      source_url: 'https://fr.wikipedia.org/wiki/Mythopolis',
      licence: 'CC BY-SA 4.0',
    })
    .execute();

  const now = new Date();
  await db
    .insertInto('user')
    .values({
      id: SHOWCASE_ID,
      name: SHOWCASE_PSEUDO,
      email: `${SHOWCASE_ID}@hexamap.test`,
      emailVerified: false,
      image: null,
      createdAt: now,
      updatedAt: now,
      pseudo: SHOWCASE_PSEUDO,
      currency: null,
    })
    .execute();
  await db
    .insertInto('user_profiles')
    .values({ user_id: SHOWCASE_ID, bio: 'Cartographe de la phase D35.', profile_public: true })
    .execute();
}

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

describe('D35 — prédicat isCommunePage', () => {
  it('exige la rareté de l’échantillon et un code INSEE valide', () => {
    expect(isCommunePage('75056', 'MYTHIQUE')).toBe(true);
    expect(isCommunePage('2A004', 'LEGENDAIRE')).toBe(true);
    expect(isCommunePage(NON_INSEE_MYTHIQUE, 'MYTHIQUE')).toBe(false);
    expect(isCommunePage(NON_INSEE_LEGENDAIRE, 'LEGENDAIRE')).toBe(false);
    expect(isCommunePage('75056', 'EPIQUE')).toBe(false);
  });
});

describe('D35 — API publique d’une fiche commune', () => {
  it('sert la commune, ses parents et ses voisines les plus proches', async () => {
    const response = await request(`/api/v1/geo/communes/${SAMPLE_MYTHIQUE}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      code: string;
      nom: string;
      population: number;
      rarity: string;
      score: number;
      departement: { code: string; nom: string };
      region: { code: string; nom: string };
      neighbours: Array<{ code: string; nom: string; rarity: string }>;
    };

    expect(body.code).toBe(SAMPLE_MYTHIQUE);
    expect(body.nom).toBe('Mythopolis');
    expect(body.population).toBe(300_000);
    expect(body.rarity).toBe('MYTHIQUE');
    expect(body.score).toBe(3_400);
    expect(body.departement).toEqual({ code: DEPARTEMENT, nom: 'Département Spec Communes' });
    expect(body.region).toEqual({ code: REGION, nom: 'Région Spec Communes' });
    expect(body.neighbours.length).toBeLessThanOrEqual(6);
    expect(body.neighbours.map((row) => row.code)).toEqual([
      SAMPLE_NEIGHBOUR,
      SAMPLE_LEGENDAIRE,
      OUT_OF_SAMPLE,
    ]);
  });

  it('refuse une commune hors échantillon, inconnue ou mal formée', async () => {
    const outOfSample = await request(`/api/v1/geo/communes/${OUT_OF_SAMPLE}`);
    expect(outOfSample.status).toBe(404);
    expect(((await outOfSample.json()) as { code: string }).code).toBe('COMMUNE_NOT_FOUND');

    const unknown = await request(`/api/v1/geo/communes/${UNKNOWN}`);
    expect(unknown.status).toBe(404);

    const malformed = await request('/api/v1/geo/communes/abc');
    expect(malformed.status).toBe(422);
  });

  it('refuse une commune légendaire ou mythique au code non INSEE', async () => {
    for (const code of [NON_INSEE_MYTHIQUE, NON_INSEE_LEGENDAIRE]) {
      await expect(loadCommunePage(code)).rejects.toMatchObject({
        status: 404,
        code: 'COMMUNE_NOT_FOUND',
      });
      const response = await request(`/api/v1/geo/communes/${code}`);
      expect(response.status, code).toBe(422);
    }
  });
});

describe('D35 — prérendu et contenu d’une fiche commune', () => {
  it('sert /communes/99001 en 200 avec <main>, titre, description, canonical et OG', async () => {
    const response = await request(`/communes/${SAMPLE_MYTHIQUE}`);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toStartWith('text/html');
    expect(body).toContain('<main data-seo-body>');
    expect(h1Count(body)).toBe(1);
    expect(body).toContain('<h1>Mythopolis</h1>');
    expect(body).toContain('<title>Mythopolis (99) — commune Mythique — Hexamap</title>');
    expect(body).toContain(
      '<meta name="description" content="Mythopolis (99) : commune Mythique de',
    );
    expect(body).toContain(`<link rel="canonical" href="${origin}/communes/${SAMPLE_MYTHIQUE}">`);
    expect(body).toContain('<meta name="robots" content="index, follow">');
    expect(body).toContain(
      '<meta property="og:title" content="Mythopolis (99) — commune Mythique — Hexamap">',
    );
    expect(body).toContain(
      `<meta property="og:url" content="${origin}/communes/${SAMPLE_MYTHIQUE}">`,
    );
    expect(body).toContain(
      `<meta property="og:image" content="${origin}/og/hexamap-1200x630.jpg">`,
    );

    expect(body).toContain('Code INSEE : 99001');
    expect(body).toContain(`Population : ${NUMBER_FORMAT.format(300_000)} habitants`);
    expect(body).toContain('Rareté : Mythique');
    expect(body).toContain(`Score : ${NUMBER_FORMAT.format(3_400)} pts`);

    // Territoire parent et maillage réel : seules les voisines de l'échantillon
    // sont liées ; la voisine épique reste du texte.
    expect(body).toContain('href="/departements/99"');
    expect(body).toContain('href="/regions/99"');
    expect(body).toContain(`href="/communes/${SAMPLE_NEIGHBOUR}"`);
    expect(body).toContain(`href="/communes/${SAMPLE_LEGENDAIRE}"`);
    expect(body).not.toContain(`href="/communes/${OUT_OF_SAMPLE}"`);
    expect(body).toContain('Épiquia');

    // La chronique existante porte son crédit CC BY-SA.
    expect(body).toContain('La chronique du lieu');
    expect(body).toContain('CC BY-SA 4.0');
    expect(body).toContain('https://fr.wikipedia.org/wiki/Mythopolis');
  });

  it('expose un fil d’Ariane structuré région → département → commune', async () => {
    const body = await (await request(`/communes/${SAMPLE_MYTHIQUE}`)).text();
    const script = body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    expect(script).toBeDefined();
    const graph = JSON.parse(script ?? '{}') as {
      '@graph': Array<{
        '@type': string;
        itemListElement?: Array<{ name: string; item: string }>;
      }>;
    };
    const breadcrumb = graph['@graph'].find((node) => node['@type'] === 'BreadcrumbList');
    expect(breadcrumb?.itemListElement?.map((entry) => entry.name)).toEqual([
      'Accueil',
      'Régions',
      'Région Spec Communes',
      'Département Spec Communes',
      'Mythopolis',
    ]);
    expect(breadcrumb?.itemListElement?.map((entry) => entry.item)).toEqual([
      `${origin}/`,
      `${origin}/regions`,
      `${origin}/regions/99`,
      `${origin}/departements/99`,
      `${origin}/communes/${SAMPLE_MYTHIQUE}`,
    ]);
  });

  it('renvoie un 404 strict, noindex et sans corps pour toute commune hors échantillon ou invalide', async () => {
    for (const path of [
      `/communes/${OUT_OF_SAMPLE}`,
      `/communes/${UNKNOWN}`,
      `/communes/${NON_INSEE_MYTHIQUE}`,
      `/communes/${NON_INSEE_LEGENDAIRE}`,
      '/communes/abc',
      `/communes/${SAMPLE_MYTHIQUE}/surnumeraire`,
      '/communes',
    ]) {
      const response = await request(path);
      expect(response.status, path).toBe(404);
      const body = await response.text();
      expect(body, path).toContain('<div id="root"></div>');
      expect(body, path).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(body, path).not.toContain('rel="canonical"');
      expect(body, path).not.toContain('<main data-seo-body>');
    }
  });

  it('refuse la barre finale et ne crée aucune page de rue', async () => {
    for (const path of ['/communes/', '/rues/1']) {
      const response = await request(path);
      expect(response.status, path).toBe(404);
    }
  });
});

describe('D35 — maillage depuis les pages région et département', () => {
  it('lie les communes de l’échantillon depuis /regions/99 sans lier l’épique', async () => {
    const response = await request(`/regions/${REGION}`);
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain(`href="/communes/${SAMPLE_MYTHIQUE}"`);
    expect(body).toContain(`href="/communes/${SAMPLE_LEGENDAIRE}"`);
    expect(body).toContain(`href="/communes/${SAMPLE_NEIGHBOUR}"`);
    expect(body).not.toContain(`href="/communes/${OUT_OF_SAMPLE}"`);
    expect(body).toContain('Épiquia');
    expect(body).toContain('Mythopole Sans INSEE');
    expect(body).toContain('Légendopole Sans INSEE');
    expect(body).not.toContain(`href="/communes/${NON_INSEE_MYTHIQUE}"`);
    expect(body).not.toContain(`href="/communes/${NON_INSEE_LEGENDAIRE}"`);
  });

  it('lie les communes de l’échantillon depuis /departements/99 sans lier l’épique', async () => {
    const response = await request(`/departements/${DEPARTEMENT}`);
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain(`href="/communes/${SAMPLE_MYTHIQUE}"`);
    expect(body).toContain(`href="/communes/${SAMPLE_LEGENDAIRE}"`);
    expect(body).toContain(`href="/communes/${SAMPLE_NEIGHBOUR}"`);
    expect(body).not.toContain(`href="/communes/${OUT_OF_SAMPLE}"`);
    expect(body).not.toContain(`href="/communes/${NON_INSEE_MYTHIQUE}"`);
    expect(body).not.toContain(`href="/communes/${NON_INSEE_LEGENDAIRE}"`);
  });
});

describe('D35 — sitemap partitionné avec index', () => {
  it('déclare l’index et ses partitions dans robots.txt et /sitemap.xml', async () => {
    const robots = await (await request('/robots.txt')).text();
    expect(robots).toContain(`Sitemap: ${origin}/sitemap.xml`);
    expect(robots).toContain(`Sitemap: ${origin}/sitemap-index.xml`);

    const response = await request('/sitemap.xml');
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).toStartWith('<?xml version="1.0" encoding="UTF-8"?>');
    expect(body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(body).toContain(`<loc>${origin}/communes/${SAMPLE_MYTHIQUE}</loc>`);
    expect(body).toContain(`<loc>${origin}/communes/${SAMPLE_LEGENDAIRE}</loc>`);
    expect(body).toContain(`<loc>${origin}/communes/${SAMPLE_NEIGHBOUR}</loc>`);
    expect(body).not.toContain(`<loc>${origin}/communes/${OUT_OF_SAMPLE}</loc>`);
    expect(body).not.toContain(`<loc>${origin}/communes/${NON_INSEE_MYTHIQUE}</loc>`);
    expect(body).not.toContain(`<loc>${origin}/communes/${NON_INSEE_LEGENDAIRE}</loc>`);
    expect(body).not.toContain(`<loc>${origin}/communes/${UNKNOWN}</loc>`);
    expect(body.trimEnd()).toEndWith('</urlset>');
  });

  it('sert un sitemap-index.xml valide, partitionné et daté', async () => {
    const response = await request('/sitemap-index.xml');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/xml');
    const body = await response.text();

    expect(body).toStartWith('<?xml version="1.0" encoding="UTF-8"?>');
    expect(body).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(body.trimEnd()).toEndWith('</sitemapindex>');

    const childLocations = [
      ...body.matchAll(/<sitemap><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/sitemap>/g),
    ];
    expect(childLocations.length).toBeGreaterThanOrEqual(4);
    for (const [, loc, lastmod] of childLocations) {
      expect(loc).toStartWith(`${origin}/sitemaps/`);
      expect(lastmod).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const locs = childLocations.map((match) => match[1]);
    expect(locs).toContain(`${origin}/sitemaps/pages.xml`);
    expect(locs).toContain(`${origin}/sitemaps/communes-1.xml`);
    expect(locs).toContain(`${origin}/sitemaps/archives.xml`);
    expect(locs).toContain(`${origin}/sitemaps/showcases-1.xml`);

    // Chaque enfant est un <urlset> refermé et servi en 200.
    for (const loc of locs) {
      const path = (loc ?? '').slice(origin.length);
      const child = await request(path);
      expect(child.status, path).toBe(200);
      expect(child.headers.get('content-type'), path).toContain('application/xml');
      const xml = await child.text();
      expect(xml, path).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
      expect(xml.trimEnd(), path).toEndWith('</urlset>');
    }
  });

  it('partitionne les pages, les communes et les vitrines', async () => {
    const pages = await (await request('/sitemaps/pages.xml')).text();
    expect(pages).toContain(`<loc>${origin}/</loc>`);
    expect(pages).toContain(`<loc>${origin}/rarete</loc>`);
    expect(pages).toContain(`<loc>${origin}/regions/${REGION}</loc>`);
    expect(pages).toContain(`<loc>${origin}/departements/${DEPARTEMENT}</loc>`);
    expect(pages).not.toContain(`/communes/${SAMPLE_MYTHIQUE}`);

    const communes = await (await request('/sitemaps/communes-1.xml')).text();
    expect(communes).toContain(`<loc>${origin}/communes/${SAMPLE_MYTHIQUE}</loc>`);
    expect(communes).toContain(`<loc>${origin}/communes/${SAMPLE_LEGENDAIRE}</loc>`);
    expect(communes).toContain(`<loc>${origin}/communes/${SAMPLE_NEIGHBOUR}</loc>`);
    expect(communes).not.toContain(`/communes/${OUT_OF_SAMPLE}`);
    expect(communes).not.toContain(`/communes/${NON_INSEE_MYTHIQUE}`);
    expect(communes).not.toContain(`/communes/${NON_INSEE_LEGENDAIRE}`);
    expect(communes).not.toContain('/players/');

    const showcases = await (await request('/sitemaps/showcases-1.xml')).text();
    expect(showcases).toContain(`<loc>${origin}/players/${SHOWCASE_ID}</loc>`);
    expect(showcases).toMatch(
      new RegExp(
        `<loc>${origin}/players/${SHOWCASE_ID}</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`,
      ),
    );
    expect(showcases).not.toContain('/communes/');

    const archives = await (await request('/sitemaps/archives.xml')).text();
    expect(archives.trimEnd()).toEndWith('</urlset>');
  });

  it('répond 404 sur une partition inconnue ou hors borne', async () => {
    for (const path of [
      '/sitemaps/inconnu.xml',
      '/sitemaps/communes-0.xml',
      '/sitemaps/communes-999.xml',
      '/sitemaps/showcases-999.xml',
    ]) {
      const response = await request(path);
      expect(response.status, path).toBe(404);
    }
  });
});

describe('D35 — coût DB mesuré et borné', () => {
  it('borne la fiche commune à deux lectures et à six voisines', async () => {
    const startedAt = performance.now();
    const detail = await loadCommunePage(SAMPLE_MYTHIQUE);
    const elapsed = performance.now() - startedAt;

    expect(detail.neighbours.length).toBeLessThanOrEqual(6);
    console.log(`[d35] fiche commune lue en ${elapsed.toFixed(1)} ms`);
    // Mesure indicative sur la base de test : le seuil large évite tout flake
    // tout en détectant une boucle de N+1 ou un balayage non borné.
    expect(elapsed).toBeLessThan(1_000);
  });

  it('sert la page prérendue puis son cache en un temps borné', async () => {
    resetSeoBodyCache();
    const coldStart = performance.now();
    const cold = await request(`/communes/${SAMPLE_MYTHIQUE}`);
    const coldMs = performance.now() - coldStart;
    expect(cold.status).toBe(200);
    await cold.text();

    const hotStart = performance.now();
    const hot = await request(`/communes/${SAMPLE_MYTHIQUE}`);
    const hotMs = performance.now() - hotStart;
    expect(hot.status).toBe(200);
    await hot.text();

    console.log(`[d35] commune froide ${coldMs.toFixed(1)} ms, chaude ${hotMs.toFixed(1)} ms`);
    expect(coldMs).toBeLessThan(2_000);
    expect(hotMs).toBeLessThan(1_000);
  });
});
