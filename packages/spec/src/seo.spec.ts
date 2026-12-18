import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { env } from '@hexamap/api/env';
import { resetSeoBodyCache } from '@hexamap/api/lib/seo-body';
import {
  geoSeoPage,
  resetGeoSeoCache,
  setGeoSeoLimit,
  setGeoSeoSource,
} from '@hexamap/api/services/geo-seo';
import { createDb, runMigrations } from '@hexamap/db';
import { SEO_COMMUNE_LIMIT } from '@hexamap/shared';

// Le sitemap est construit depuis le contenu public **réel** : il faut donc une
// base, trois comptes et leurs réglages de vitrine. Même patron que
// `profile.spec.ts` — `DATABASE_URL` désigne la base de test posée par
// `ci:check`.
const db = createDb(process.env.DATABASE_URL ?? '');

const prefix = crypto.randomUUID().slice(0, 8);

// Trois états de vitrine, et le troisième est le plus important : c'est celui de
// la quasi-totalité des joueurs. §2.9 — « la vitrine est publique par défaut » —
// donc l'absence de ligne `user_profiles` vaut public. Une jointure interne
// l'aurait exclu, et le sitemap de production ne listait alors aucune vitrine.
const publicId = `${prefix}-public`;
const privateId = `${prefix}-private`;
const defaultId = `${prefix}-default`;
// Deux vitrines vides, et c'est le prédicat « a du contenu » qu'elles éprouvent :
// `emptyId` n'a ni carte ni bio (elle sort du plan), `bioId` n'a qu'une bio.
const emptyId = `${prefix}-empty`;
const bioId = `${prefix}-bio`;
const createdUserIds = [publicId, privateId, defaultId, emptyId, bioId];

// Fixtures géographiques de la phase 4 : préfixe `96` propre à ce fichier pour
// ne jamais croiser les fixtures des specs voisines qui tournent en parallèle.
const COMMUNE_REGION = '96';
const COMMUNE_DEPARTEMENT = '96';
const COMMUNE_CODES = ['96001', '96002', '96003'];

// L'origine canonique vient de `PUBLIC_ORIGIN` : la spécification ne la réécrit
// jamais, sans quoi elle prouverait une valeur que la production n'utilise pas.
const origin = env.PUBLIC_ORIGIN;

const request = (path: string) => app.handle(new Request(`http://localhost${path}`));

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

/** Une vitrine explicitement publique, une explicitement privée, une bio seule. La `defaultId` n'a aucune ligne. */
async function seedProfiles(): Promise<void> {
  await db
    .insertInto('user_profiles')
    .values([
      { user_id: publicId, bio: null, profile_public: true },
      { user_id: privateId, bio: null, profile_public: false },
      { user_id: bioId, bio: 'Cartographe des chemins creux.', profile_public: true },
    ])
    .execute();
}

/**
 * Une carte suffit à annoncer une vitrine (§2.9). `publicId` en reçoit une, et
 * `defaultId` aussi : c'est ce qui prouve que le sitemap retient une vitrine
 * pour son **contenu**, pas pour la présence d'une ligne de réglages — la
 * `defaultId` n'en a jamais eu.
 */
async function seedCards(): Promise<void> {
  await db
    .insertInto('user_cards')
    .values([
      {
        user_id: publicId,
        category: 'COMMUNE',
        ref_code: `${prefix}-C1`,
        rarity: 'COMMUNE',
        score: 400,
      },
      {
        user_id: defaultId,
        category: 'COMMUNE',
        ref_code: `${prefix}-C2`,
        rarity: 'COMMUNE',
        score: 400,
      },
    ])
    .execute();
}

/** Trois communes du sitemap, préfixées `96`, avec des populations décroissantes. */
async function seedCommunes(): Promise<void> {
  await db.deleteFrom('ref_communes').where('code_insee', 'in', COMMUNE_CODES).execute();
  await db.deleteFrom('ref_departements').where('code', '=', COMMUNE_DEPARTEMENT).execute();
  await db.deleteFrom('ref_regions').where('code', '=', COMMUNE_REGION).execute();

  await db
    .insertInto('ref_regions')
    .values({ code: COMMUNE_REGION, nom: 'Région Sitemap' })
    .execute();
  await db
    .insertInto('ref_departements')
    .values({
      code: COMMUNE_DEPARTEMENT,
      nom: 'Département Sitemap',
      code_region: COMMUNE_REGION,
      population: 4_500,
    })
    .execute();
  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: '96001',
        nom: 'Commune Sitemap Un',
        code_departement: COMMUNE_DEPARTEMENT,
        code_region: COMMUNE_REGION,
        population: 3_000,
        rarete: 'RARE',
        score_base: 1_600,
      },
      {
        code_insee: '96002',
        nom: 'Commune Sitemap Deux',
        code_departement: COMMUNE_DEPARTEMENT,
        code_region: COMMUNE_REGION,
        population: 1_000,
        rarete: 'COMMUNE',
        score_base: 1_000,
      },
      {
        code_insee: '96003',
        nom: 'Commune Sitemap Trois',
        code_departement: COMMUNE_DEPARTEMENT,
        code_region: COMMUNE_REGION,
        population: 500,
        rarete: 'COMMUNE',
        score_base: 900,
      },
    ])
    .execute();
  resetSeoBodyCache();
  resetGeoSeoCache();
}

describe('I-005 — le fond SEO servi par l’API', () => {
  beforeAll(async () => {
    await runMigrations(db);
    await seedUser(publicId, `Vitrine${prefix}`);
    await seedUser(privateId, `Privee${prefix}`);
    await seedUser(defaultId, `Defaut${prefix}`);
    await seedUser(emptyId, `Vide${prefix}`);
    await seedUser(bioId, `Bio${prefix}`);
    await seedProfiles();
    await seedCards();
    await seedCommunes();
  });

  afterAll(async () => {
    // Les cartes d'abord : elles citent les comptes, et même si la clé étrangère
    // est en cascade, l'ordre explicite garde le nettoyage lisible.
    await db.deleteFrom('user_cards').where('user_id', 'in', createdUserIds).execute();
    // Les profils avant les comptes : la clé étrangère est en cascade, mais
    // l'ordre explicite garde le nettoyage lisible.
    await db.deleteFrom('user_profiles').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
    await db.deleteFrom('ref_communes').where('code_insee', 'in', COMMUNE_CODES).execute();
    await db.deleteFrom('ref_departements').where('code', '=', COMMUNE_DEPARTEMENT).execute();
    await db.deleteFrom('ref_regions').where('code', '=', COMMUNE_REGION).execute();
    resetSeoBodyCache();
    resetGeoSeoCache();
  });

  it('sert un robots.txt qui renvoie au sitemap absolu', async () => {
    const response = await request('/robots.txt');
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(response.headers.get('cache-control')).toContain('public');
    expect(response.headers.get('cache-control')).toContain('max-age=3600');

    const sitemapLine = body
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.startsWith('Sitemap:'));

    expect(sitemapLine, 'robots.txt doit porter une ligne Sitemap:').toBeDefined();
    // Une ligne `Sitemap:` relative n'est lue par aucun moteur : elle doit être
    // une URL absolue sur l'origine publique.
    expect(sitemapLine).toBe(`Sitemap: ${origin}/sitemap.xml`);
    expect(sitemapLine).toStartWith('Sitemap: http');

    // `/api/` reste explorable : Googlebot doit pouvoir appeler l'API pour
    // rendre le SPA (sinon les pages géographiques affichent « introuvable »).
    expect(body).not.toMatch(/^Disallow:\s*\/api\/\s*$/m);
    expect(body).toMatch(/^Disallow:\s*\/blasons\/\s*$/m);
  });

  it('marque les réponses de l’API `X-Robots-Tag: noindex`', async () => {
    const response = await request('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('marque aussi les réponses Better Auth montées `X-Robots-Tag: noindex`', async () => {
    const response = await request('/api/auth/get-session');
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('ne marque pas les ressources hors API `X-Robots-Tag: noindex`', async () => {
    const response = await request('/robots.txt');
    expect(response.status).toBe(200);
    expect(response.headers.get('x-robots-tag')).toBeNull();
  });

  it('sert un sitemap.xml qui liste la racine et les vitrines publiques', async () => {
    const response = await request('/sitemap.xml');
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/xml');
    expect(response.headers.get('cache-control')).toContain('max-age=3600');

    expect(body).toStartWith('<?xml version="1.0" encoding="UTF-8"?>');
    expect(body).toContain('<urlset');
    expect(body).toContain('http://www.sitemaps.org/schemas/sitemap/0.9');

    // La racine et les pages publiques fixes.
    expect(body).toContain(`<loc>${origin}/</loc>`);
    expect(body).toContain(`<loc>${origin}/decouverte</loc>`);
    expect(body).toContain(`<loc>${origin}/regles</loc>`);
    expect(body).toContain(`<loc>${origin}/rarete</loc>`);
    expect(body).toContain(`<loc>${origin}/mentions-legales</loc>`);
    expect(body).toContain(`<loc>${origin}/confidentialite</loc>`);

    // Depuis la bascule des routes, `/` est la présentation **indexable** : elle
    // est annoncée, et les salles derrière session ne le sont jamais.
    expect(body).toContain(`<loc>${origin}/register</loc>`);
    expect(body).not.toContain(`<loc>${origin}/login</loc>`);
    expect(body).not.toContain(`<loc>${origin}/releve</loc>`);
    expect(body).not.toContain(`<loc>${origin}/home</loc>`);

    // La vitrine est le vrai gisement : elle vient de la base, pas d'une liste
    // écrite à la main. Les deux états publics comptent — la ligne explicite
    // **et** l'absence de ligne, qui est le défaut du contrat.
    expect(body).toContain(`<loc>${origin}/players/${publicId}</loc>`);
    expect(body).toContain(`<loc>${origin}/players/${defaultId}</loc>`);
  });

  it('I-005 — une vitrine privée n’entre jamais dans le sitemap', async () => {
    const response = await request('/sitemap.xml');
    const body = await response.text();

    // §2.9 : une vitrine privée répond 404, donc l'annoncer dans le sitemap
    // serait promettre une page que le serveur refuse.
    expect(body).not.toContain(privateId);
  });

  it('une vitrine publique sans carte et sans bio n’entre pas dans le sitemap', async () => {
    // Le compte existe bel et bien — l'absence ci-dessous ne vient donc pas d'une
    // graine manquante, mais du prédicat « a du contenu ».
    const row = await db
      .selectFrom('user')
      .select('user.id')
      .where('user.id', '=', emptyId)
      .executeTakeFirst();
    expect(row, 'la vitrine vide doit être semée').toBeDefined();

    const response = await request('/sitemap.xml');
    const body = await response.text();

    // Une page creuse au titre générique ne s'annonce pas : elle reste
    // atteignable, elle n'est pas promue (§2.9).
    expect(body).not.toContain(`<loc>${origin}/players/${emptyId}</loc>`);
    // La vitrine qui a une carte reste annoncée : le prédicat n'exclut pas tout.
    expect(body).toContain(`<loc>${origin}/players/${publicId}</loc>`);
  });

  it('une vitrine sans carte mais avec une bio entre dans le sitemap', async () => {
    const response = await request('/sitemap.xml');
    const body = await response.text();

    // Le second volet du prédicat : une bio écrite (et non des espaces) suffit.
    // La `bioId` n'a aucune carte — c'est sa bio seule qui la fait annoncer.
    const cards = await db
      .selectFrom('user_cards')
      .select('user_cards.id')
      .where('user_cards.user_id', '=', bioId)
      .execute();
    expect(cards, 'la vitrine à bio seule ne doit porter aucune carte').toHaveLength(0);

    expect(body).toContain(`<loc>${origin}/players/${bioId}</loc>`);
  });

  it('I-005 — le sitemap n’expose aucune URL d’API', async () => {
    const response = await request('/sitemap.xml');
    const body = await response.text();

    // Le sitemap décrit des pages, pas des ressources : `/api/` n'y a rien à
    // faire, et une entrée de ce type ferait crawler des réponses JSON.
    expect(body).not.toContain('/api/');
    expect(body).not.toContain('/blasons/');
  });

  it('ajoute les communes éligibles au sitemap', async () => {
    const body = await (await request('/sitemap.xml')).text();

    for (const code of COMMUNE_CODES) {
      expect(body).toContain(`<loc>${origin}/communes/${code}</loc>`);
    }
    expect(body).not.toMatch(/\/communes\/\d+<\/loc><lastmod>/);
  });

  it('n’expose que l’échantillon de communes reconnu, jamais une hors échantillon', async () => {
    resetGeoSeoCache();
    const restore = setGeoSeoSource({
      listCommuneSeo: async () => [
        {
          code: '96001',
          nom: 'Commune Sitemap Un',
          population: 3_000,
          rarity: 'RARE',
          codeDepartement: COMMUNE_DEPARTEMENT,
          nomDepartement: 'Département Sitemap',
          codeRegion: COMMUNE_REGION,
          nomRegion: 'Région Sitemap',
        },
      ],
    });

    try {
      const body = await (await request('/sitemap.xml')).text();

      expect(body).toContain(`<loc>${origin}/communes/96001</loc>`);
      expect(body).not.toContain(`<loc>${origin}/communes/96002</loc>`);
      expect(body).not.toContain(`<loc>${origin}/communes/96003</loc>`);
      // Les pages géographiques existantes restent annoncées.
      expect(body).toContain(`<loc>${origin}/regions/${COMMUNE_REGION}</loc>`);
      expect(body).toContain(`<loc>${origin}/departements/${COMMUNE_DEPARTEMENT}</loc>`);
    } finally {
      restore();
      resetGeoSeoCache();
    }
  });

  it('borne l’appel des communes à SEO_COMMUNE_LIMIT et permet une limite réduite', async () => {
    resetGeoSeoCache();
    const seen: number[] = [];
    const restore = setGeoSeoSource({
      listCommuneSeo: async (_exec, limit) => {
        seen.push(limit ?? -1);
        return [];
      },
    });
    const restoreLimit = setGeoSeoLimit(1);

    try {
      await geoSeoPage('/communes/96001');
      expect(seen).toContain(1);

      restoreLimit();
      resetGeoSeoCache();
      seen.length = 0;
      await geoSeoPage('/communes/96001');
      expect(seen).toContain(SEO_COMMUNE_LIMIT);
    } finally {
      restoreLimit();
      restore();
      resetGeoSeoCache();
    }
  });

  it('dégrade le sitemap sans les communes quand leur lecture échoue', async () => {
    resetGeoSeoCache();
    const restore = setGeoSeoSource({
      listCommuneSeo: async () => {
        throw new Error('lecture des communes simulée');
      },
    });
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(' '));
    };

    try {
      const response = await request('/sitemap.xml');
      expect(response.status).toBe(200);
      const body = await response.text();

      expect(body).toContain(`<loc>${origin}/</loc>`);
      expect(body).toContain(`<loc>${origin}/regions/${COMMUNE_REGION}</loc>`);
      expect(body).not.toContain(`<loc>${origin}/communes/96001</loc>`);
      expect(body.trimEnd()).toEndWith('</urlset>');
      expect(warnings.some((message) => message.includes('sitemap sans les pages communes'))).toBe(
        true,
      );
    } finally {
      console.warn = originalWarn;
      restore();
      resetGeoSeoCache();
    }
  });

  it('borne le sitemap à 50 000 URL', async () => {
    const body = await (await request('/sitemap.xml')).text();
    const count = body.match(/<url>/g)?.length ?? 0;

    expect(count).toBeLessThanOrEqual(50_000);
    expect(body.trimEnd()).toEndWith('</urlset>');
  });

  it('n’expose aucune salle privée ni route inconnue dans le sitemap', async () => {
    const body = await (await request('/sitemap.xml')).text();

    for (const path of ['/tableaux', '/market/mine', '/guichet', '/route-inconnue']) {
      expect(body, path).not.toContain(`<loc>${origin}${path}</loc>`);
    }
  });

  it('I-005 — toutes les vitrines fermées : le sitemap reste valide', async () => {
    // Le cas est produit par la donnée : tout le monde passe en privé explicite,
    // y compris le compte sans ligne de réglages. La base de test est partagée
    // par les fichiers de spec qui tournent en parallèle, donc l'assertion porte
    // sur **mes** identifiants — pas sur l'absence globale de vitrines.
    await db
      .updateTable('user_profiles')
      .set({ profile_public: false })
      .where('user_id', 'in', createdUserIds)
      .execute();
    await db
      .insertInto('user_profiles')
      .values({ user_id: defaultId, bio: null, profile_public: false })
      .execute();

    try {
      const response = await request('/sitemap.xml');
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain(`<loc>${origin}/</loc>`);
      for (const id of createdUserIds) {
        expect(body).not.toContain(`<loc>${origin}/players/${id}</loc>`);
      }
      // Le document reste refermé : une dégradation n'est pas une troncature.
      expect(body.trimEnd()).toEndWith('</urlset>');
    } finally {
      await db.deleteFrom('user_profiles').where('user_id', 'in', createdUserIds).execute();
      await seedProfiles();
    }
  });

  // Le JSON-LD est un fichier statique : le parseur du moteur le lit avant toute
  // exécution, donc le cas lit le fichier lui-même plutôt que le DOM.
  it('I-005 — index.html porte un JSON-LD Organization/WebSite valide', async () => {
    const html = await Bun.file(new URL('../../../apps/web/index.html', import.meta.url)).text();

    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(match, 'index.html doit porter un script application/ld+json').not.toBeNull();

    const graph = JSON.parse(match?.[1] ?? 'null') as {
      '@context'?: string;
      '@graph'?: { '@type'?: string; name?: string }[];
    };

    expect(graph['@context']).toBe('https://schema.org');
    const nodes = graph['@graph'] ?? [];
    expect(nodes.length).toBeGreaterThanOrEqual(2);

    const types = nodes.map((node) => node['@type']);
    expect(types).toContain('Organization');
    expect(types).toContain('WebSite');
    // La marque s'écrit de façon constante : I-005 en fait un point d'identité.
    for (const node of nodes) {
      expect(node.name).toBe('Hexamap');
    }
  });
});
