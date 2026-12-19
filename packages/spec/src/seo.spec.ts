import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { env } from '@hexamap/api/env';
import { buildSeoHead } from '@hexamap/api/lib/seo-html';
import { createDb, runMigrations } from '@hexamap/db';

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
  });

  afterAll(async () => {
    // Les cartes d'abord : elles citent les comptes, et même si la clé étrangère
    // est en cascade, l'ordre explicite garde le nettoyage lisible.
    await db.deleteFrom('user_cards').where('user_id', 'in', createdUserIds).execute();
    // Les profils avant les comptes : la clé étrangère est en cascade, mais
    // l'ordre explicite garde le nettoyage lisible.
    await db.deleteFrom('user_profiles').where('user_id', 'in', createdUserIds).execute();
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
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

  // Le JSON-LD n'est plus un fichier statique : le graphe unique est injecté
  // côté serveur par `seo-html.ts`, avec l'origine canonique connue.
  it('I-005 — le graphe JSON-LD de la marque est émis côté serveur', async () => {
    const fileHtml = await Bun.file(
      new URL('../../../apps/web/index.html', import.meta.url),
    ).text();
    expect(fileHtml, 'index.html ne doit plus porter de JSON-LD statique').not.toContain(
      'application/ld+json',
    );

    const head = buildSeoHead('/', { origin });
    const scripts = [
      ...head.matchAll(
        /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
      ),
    ];
    expect(scripts, 'Un seul script JSON-LD doit être produit').toHaveLength(1);

    const graph = JSON.parse(scripts[0]?.[1] ?? 'null') as {
      '@context'?: string;
      '@graph'?: Array<Record<string, unknown>>;
    };
    expect(graph['@context']).toBe('https://schema.org');

    const nodes = graph['@graph'] ?? [];
    const organizations = nodes.filter((node) => node['@type'] === 'Organization');
    const websites = nodes.filter((node) => node['@type'] === 'WebSite');
    expect(organizations, 'Un seul Organization').toHaveLength(1);
    expect(websites, 'Un seul WebSite').toHaveLength(1);
    expect(organizations[0]).toMatchObject({
      '@id': `${origin}/#organization`,
      name: 'Hexamap',
      url: `${origin}/`,
      logo: `${origin}/icons/pwa-512x512.png`,
    });
    expect(nodes.some((node) => node['@type'] === 'VideoGame')).toBe(true);
  });
});
