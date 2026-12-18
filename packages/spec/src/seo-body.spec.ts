import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createApp } from '@hexamap/api/app';
import { env } from '@hexamap/api/env';
import {
  injectSeoBody,
  resetSeoBodyCache,
  resolveSeoBody,
  setGeoSeoSource,
} from '@hexamap/api/lib/seo-body';
import { resetGeoSeoCache, setGeoSeoLimit } from '@hexamap/api/services/geo-seo';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  communeSeoBody,
  DEFAULT_OG_IMAGE_PATH,
  departementSeoBody,
  GEO_STATS_TITLE,
  geoStatsSentence,
  RARITY,
  RARITY_LABELS,
  RARITY_WEIGHTS,
  regionSeoBody,
  renderSeoBody,
  staticSeoBody,
} from '@hexamap/shared';
import { DECOUVERTE } from '../../../apps/web/src/content/decouverte';
import { GEO } from '../../../apps/web/src/content/geo';
import { REGLES } from '../../../apps/web/src/content/regles';

// Même montage que `static.spec.ts` : l'application est construite une fois
// pour toute la suite, sur les fixtures `web-dist` d'un build Vite minimal.
const app = createApp({
  webDistDir: fileURLToPath(new URL('../fixtures/web-dist', import.meta.url)),
  serveWeb: true,
});

const request = (path: string, headers?: Record<string, string>) =>
  app.handle(new Request(`http://localhost${path}`, { headers }));

const h1Count = (body: string) => body.match(/<h1\b/gi)?.length ?? 0;

// Même décompression que `compression.spec.ts` : la réponse peut être gzip, br
// ou identité selon ce que le serveur négocie.
const readBody = async (response: Response): Promise<string> => {
  const bytes = new Uint8Array(await response.arrayBuffer());
  const encoding = response.headers.get('content-encoding');
  if (encoding === 'gzip') return new TextDecoder().decode(gunzipSync(bytes));
  if (encoding === 'br') return new TextDecoder().decode(brotliDecompressSync(bytes));
  return new TextDecoder().decode(bytes);
};

describe('SEO — corps de page composé par le serveur', () => {
  it('sert un corps non vide sur / et ne laisse pas #root vide', async () => {
    const body = await (await request('/')).text();

    expect(body).toContain('<main data-seo-body>');
    expect(body).not.toContain('<div id="root"></div>');
    expect(body).toContain('<div id="root"><main data-seo-body>');
  });

  it('ne rend qu’un seul <h1> dans le document servi', async () => {
    const body = await (await request('/')).text();

    expect(h1Count(body), 'Un document à deux <h1> dilue le sujet de la page').toBe(1);
  });

  it('sert un corps et un seul <h1> sur chaque page publique de la phase 1', async () => {
    for (const path of [
      '/',
      '/decouverte',
      '/regles',
      '/rarete',
      '/mentions-legales',
      '/confidentialite',
      '/register',
    ]) {
      const body = await (await request(path)).text();

      expect(body, path).toContain('<main data-seo-body>');
      expect(h1Count(body), path).toBe(1);
    }
  });

  it('reprend sur /regles les textes visibles de content/regles.ts', () => {
    const model = staticSeoBody('/regles');
    if (model === null) throw new Error('/regles doit porter un corps prérendu');

    expect(model.h1).toBe(REGLES.title);
    expect(model.chapeau).toBe(REGLES.subtitle);
    expect(
      model.sections.map((section) => ({
        title: section.title,
        paragraphs: section.paragraphs ?? [],
        items: section.items ?? [],
      })),
    ).toEqual(
      REGLES.sections.map((section) => ({
        title: section.title,
        paragraphs: [...section.paragraphs],
        items: 'items' in section ? [...section.items] : [],
      })),
    );

    const rendered = renderSeoBody(model);
    expect(rendered).toContain(REGLES.title);
    expect(rendered).toContain('16 cases');
    expect(rendered).toContain('|L1 - L2| + |C1 - C2|');
    expect(rendered).toContain('×5,0');
    expect(rendered).toContain('L’Atelier : la fonte des doublons');
    expect(rendered).toContain('quelle que soit sa catégorie');
    expect(rendered).toContain('On ne fond que jusqu’à Légendaire');
    expect(rendered).toContain('round(20 × log₁₀(max(P, 10)))');
    expect(rendered).not.toContain('médailles, Palmarès');
  });

  it('reprend sur /decouverte les textes visibles de content/decouverte.ts', () => {
    // `entryHighlights` est rendu sur `/decouverte` (`DiscoveryHighlights`) :
    // le corps servi décrit exactement ce que la page affiche.
    const model = staticSeoBody('/decouverte');
    if (model === null) throw new Error('/decouverte doit porter un corps prérendu');

    expect(model.h1).toBe(DECOUVERTE.title);
    expect(model.chapeau).toBe(DECOUVERTE.intro);
    expect(
      model.sections.map((section) => ({
        title: section.title,
        paragraphs: section.paragraphs ?? [],
      })),
    ).toEqual(
      DECOUVERTE.entryHighlights.map((highlight) => ({
        title: highlight.title,
        paragraphs: [highlight.body],
      })),
    );

    const rendered = renderSeoBody(model);
    expect(rendered).toContain(DECOUVERTE.title);
    expect(rendered).toContain('Deux tickets d’essai à gratter');
  });

  it('laisse le <head> intact : titre, description et canonique', async () => {
    const body = await (await request('/')).text();
    const title = body.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';

    expect(title.trim().length).toBeGreaterThan(0);
    expect(body).toContain('<meta name="description" content="');
    expect(body).toContain(`<link rel="canonical" href="${env.PUBLIC_ORIGIN}/">`);
  });

  // Une salle derrière session n'a aucune valeur SEO : lui prêter un corps
  // serait un signal confus, et le plan la veut strictement inchangée.
  it('sert exactement le corps d’avant sur une page noindex', async () => {
    const body = await (await request('/releve')).text();

    expect(body).toContain('<div id="root"></div>');
    expect(body).not.toContain('<main data-seo-body>');
  });

  // Aucun cloaking : le contenu est identique pour le robot et pour l'humain.
  it('ne fait aucune différence selon l’agent qui demande', async () => {
    const googlebot = await (
      await request('/', { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/3.1)' })
    ).text();
    const firefox = await (
      await request('/', { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0)' })
    ).text();

    expect(googlebot).toBe(firefox);
  });

  it('échappe tout texte venu du modèle', () => {
    const rendered = renderSeoBody({
      h1: '<script>alert("x")</script>',
      chapeau: 'A & B',
      sections: [{ title: 'Cadre "légal"', items: ['<b>gras</b>'] }],
      links: [{ href: '/x?a=1&b=2', label: "l'été" }],
    });

    expect(rendered).not.toContain('<script>');
    expect(rendered).not.toContain('</script>');
    expect(rendered).not.toContain('<b>');
    expect(rendered).not.toContain('A & B');
    expect(rendered).not.toContain('Cadre "légal"');
    expect(rendered).toContain('A &amp; B');
    expect(rendered).toContain('&quot;');
    expect(rendered).toContain('&#39;');
    expect(rendered).toContain('href="/x?a=1&amp;b=2"');
  });

  it('garde le document servi sous 60 Ko non compressé', async () => {
    const body = await (await request('/')).text();

    expect(Buffer.byteLength(body, 'utf8')).toBeLessThan(60 * 1024);
  });

  it('ne rend aucun corps hors des pages publiques de cette phase', () => {
    expect(staticSeoBody('/collection')).toBeNull();
  });

  it('décrit sur / le Palmarès, l’Atelier et les compteurs exacts', () => {
    const model = staticSeoBody('/');
    if (model === null) throw new Error('/ doit porter un corps prérendu');
    const rendered = renderSeoBody(model);

    expect(rendered).toContain('Le Palmarès en trois onglets');
    expect(rendered).toContain('L’Atelier : la fonte des doublons');
    expect(rendered).toContain('Autour du cabinet');
    expect(rendered).toContain('34 869 communes');
    expect(rendered).not.toContain('34 900');
    expect(rendered.toLowerCase()).not.toContain('boutique');
    expect(rendered).not.toContain('UTC');
    expect(rendered).not.toContain('ISO');
    expect(rendered).toContain('1 h du matin');
    expect(rendered).toContain('par mois calendaire');
    // Les charges bonus ne viennent pas des médailles (qui ne versent que des
    // écus) : la phrase de `/` et celle du guide nomment les vraies sources.
    expect(rendered).toContain('cadeau d’accueil');
    expect(rendered).not.toContain('médailles, palmarès');
  });

  // Source : `packages/shared/src/rarity.ts` (`RARITY_WEIGHTS`). Les six poids
  // affichés sur `/rarete` sont lus dans cette constante ; ce test le prouve en
  // confrontant le HTML servi aux constantes, si bien qu'un changement de poids
  // casse la spec au lieu de périmer silencieusement une page indexable.
  it('affiche sur /rarete les poids exacts de RARITY_WEIGHTS', () => {
    const model = staticSeoBody('/rarete');
    if (model === null) throw new Error('/rarete doit porter un corps prérendu');

    const rendered = renderSeoBody(model);
    const affiches = [...rendered.matchAll(/([^<>]+) : (\d+,\d) % des tirages\./g)].map(
      ([, label, value]) => [label, Number((value as string).replace(',', '.'))] as const,
    );
    const attendus = RARITY.map(
      (rarity) => [RARITY_LABELS[rarity], RARITY_WEIGHTS[rarity]] as const,
    );

    expect(affiches).toEqual(attendus);
  });

  it('laisse le HTML inchangé quand aucun corps n’est résolu', () => {
    const html = '<html><body><div id="root"></div></body></html>';

    expect(injectSeoBody(html, null)).toBe(html);
  });
});

describe('SEO — le modèle de page commune', () => {
  const base = {
    code: '99001',
    nom: 'Bourg <Test>',
    population: 3000,
    rarete: 'RARE' as const,
    codeDepartement: '99',
    nomDepartement: 'Département 99',
    codeRegion: '99',
    nomRegion: 'Région 99',
  };

  const chronique = {
    resume: 'Une chronique de test <sûre>.',
    faits: [{ label: 'Superficie', valeur: '12 km²' }],
    sourceTitre: 'Commune de test',
    sourceUrl: 'https://fr.wikipedia.org/wiki/Commune_de_test',
    licence: 'CC BY-SA 4.0',
  };

  it('compose le modèle avec chronique, données et liens internes', () => {
    const model = communeSeoBody({ ...base, chronique });
    const html = renderSeoBody(model);

    expect(model.h1).toBe('Bourg <Test>');
    expect(model.chapeau).toContain('3 000 habitants');
    expect(model.chapeau).toContain('Département 99');
    expect(model.chapeau).toContain('Région 99');

    expect(model.sections.some((section) => section.title === 'La chronique du lieu')).toBe(true);
    expect(html).toContain('La chronique du lieu');
    expect(html).toContain(chronique.resume.replace('<', '&lt;').replace('>', '&gt;'));
    expect(html).toContain('CC BY-SA 4.0');
    expect(html).toContain('href="https://fr.wikipedia.org/wiki/Commune_de_test"');

    expect(html).toContain('Population : 3 000 habitants');
    expect(html).toContain('Département : Département 99 (99)');
    expect(html).toContain('Région : Région 99 (99)');
    expect(html).toContain(`Rareté : ${RARITY_LABELS.RARE}`);
    expect(html).toContain('Code INSEE : 99001');

    for (const href of ['/departements/99', '/regions/99', '/dictionnaire', '/atlas', '/']) {
      expect(html, href).toContain(`href="${href}"`);
    }
  });

  it('échappe le nom et reste complet sans chronique ni population', () => {
    const model = communeSeoBody({ ...base, population: 0, chronique: null });
    const html = renderSeoBody(model);

    expect(html).not.toContain('<Test>');
    expect(html).not.toContain('<sûre>');
    expect(html).toContain('Bourg &lt;Test&gt;');
    expect(html).toContain('Population : non renseignée');
    expect(html).not.toContain('La chronique du lieu');
    expect(html).not.toContain('licence');
    expect(html).not.toContain('href="https://fr.wikipedia.org');
    expect(model.sections).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------------- *
 * Phase 2 — les pages géographiques, sur une base réelle.
 *
 * Le référentiel de cette suite est semé ici puis retiré, comme
 * `geo-api.spec.ts` : les codes sont ceux de l'URL publique (`84`, `75`, `2A`,
 * `2B`), les noms sont les vrais, et seules les lignes créées par cette suite
 * sont supprimées — une base déjà importée n'est pas abîmée.
 * ------------------------------------------------------------------------- */

const db = createDb(process.env.DATABASE_URL ?? '');

const REGIONS = [
  { code: '84', nom: 'Auvergne-Rhône-Alpes' },
  { code: '11', nom: 'Île-de-France' },
  { code: '94', nom: 'Corse' },
  { code: '99', nom: 'Région Test' },
] as const;

const DEPARTEMENTS = [
  { code: '69', nom: 'Rhône', code_region: '84', population: 1_900_000 },
  { code: '38', nom: 'Isère', code_region: '84', population: 1_280_000 },
  { code: '75', nom: 'Paris', code_region: '11', population: 2_100_000 },
  { code: '92', nom: 'Hauts-de-Seine', code_region: '11', population: 1_620_000 },
  { code: '2A', nom: 'Corse-du-Sud', code_region: '94', population: 160_000 },
  { code: '2B', nom: 'Haute-Corse', code_region: '94', population: 180_000 },
  { code: '99', nom: 'Département Test', code_region: '99', population: 4_500 },
] as const;

const COMMUNES = [
  {
    code_insee: '69123',
    nom: 'Lyon',
    code_departement: '69',
    code_region: '84',
    population: 522_250,
    rarete: 'MYTHIQUE',
    score_base: 3_500,
  },
  {
    code_insee: '38185',
    nom: 'Grenoble',
    code_departement: '38',
    code_region: '84',
    population: 158_000,
    rarete: 'EPIQUE',
    score_base: 2_400,
  },
  {
    code_insee: '75056',
    nom: 'Paris',
    code_departement: '75',
    code_region: '11',
    population: 2_102_650,
    rarete: 'MYTHIQUE',
    score_base: 4_100,
  },
  {
    code_insee: '92050',
    nom: 'Nanterre',
    code_departement: '92',
    code_region: '11',
    population: 96_000,
    rarete: 'RARE',
    score_base: 1_601,
  },
  {
    code_insee: '2A004',
    nom: 'Ajaccio',
    code_departement: '2A',
    code_region: '94',
    population: 71_000,
    rarete: 'RARE',
    score_base: 1_500,
  },
  {
    code_insee: '2B033',
    nom: 'Bastia',
    code_departement: '2B',
    code_region: '94',
    population: 48_000,
    rarete: 'INHABITUELLE',
    score_base: 1_200,
  },
  {
    code_insee: '99001',
    nom: 'Bourg-Neuf',
    code_departement: '99',
    code_region: '99',
    population: 3_000,
    rarete: 'RARE',
    score_base: 1_600,
  },
  {
    code_insee: '99002',
    nom: 'Petit-Village',
    code_departement: '99',
    code_region: '99',
    population: 1_000,
    rarete: 'COMMUNE',
    score_base: 1_000,
  },
  {
    code_insee: '99003',
    nom: 'Hameau',
    code_departement: '99',
    code_region: '99',
    population: 500,
    rarete: 'COMMUNE',
    score_base: 900,
  },
] as const;

/** La chronique de commune de la phase 4. */
const CHRONIQUE_COMMUNE = {
  refCode: '99001',
  resume: 'Bourg-Neuf s’est bâti autour d’un pont de pierre, là où la rivière quitte les collines.',
  faits: [{ label: 'Fondation', valeur: 'XIIe siècle' }],
  sourceTitre: 'Bourg-Neuf',
  sourceUrl: 'https://fr.wikipedia.org/wiki/Bourg-Neuf',
  licence: 'CC BY-SA 4.0',
};

/** Le seul département de la suite qui porte une chronique. */
const CHRONIQUE = {
  refCode: '2B',
  resume:
    'La Haute-Corse occupe le nord de l’île, du cap Corse aux aiguilles de Popolasca. Son relief tombe presque partout dans la mer.',
  faits: [
    { label: 'Superficie', valeur: '4 666 km²' },
    { label: 'Altitude moyenne', valeur: '569 m' },
  ],
  sourceTitre: 'Haute-Corse',
  sourceUrl: 'https://fr.wikipedia.org/wiki/Haute-Corse',
  licence: 'CC BY-SA 4.0',
};

let createdRegions: string[] = [];
let createdDepartements: string[] = [];
let createdCommunes: string[] = [];
let chroniqueWasAbsent = false;
let chroniqueCommuneWasAbsent = false;

beforeAll(async () => {
  await runMigrations(db);
  resetSeoBodyCache();

  const regionCodes = REGIONS.map((region) => region.code);
  const existingRegions = new Set(
    (
      await db.selectFrom('ref_regions').select('code').where('code', 'in', regionCodes).execute()
    ).map((row) => row.code),
  );
  createdRegions = regionCodes.filter((code) => !existingRegions.has(code));
  if (createdRegions.length > 0) {
    await db
      .insertInto('ref_regions')
      .values(REGIONS.filter((region) => createdRegions.includes(region.code)))
      .execute();
  }

  const departementCodes = DEPARTEMENTS.map((departement) => departement.code);
  const existingDepartements = new Set(
    (
      await db
        .selectFrom('ref_departements')
        .select('code')
        .where('code', 'in', departementCodes)
        .execute()
    ).map((row) => row.code),
  );
  createdDepartements = departementCodes.filter((code) => !existingDepartements.has(code));
  if (createdDepartements.length > 0) {
    await db
      .insertInto('ref_departements')
      .values(DEPARTEMENTS.filter((departement) => createdDepartements.includes(departement.code)))
      .execute();
  }

  const communeCodes = COMMUNES.map((commune) => commune.code_insee);
  const existingCommunes = new Set(
    (
      await db
        .selectFrom('ref_communes')
        .select('code_insee')
        .where('code_insee', 'in', communeCodes)
        .execute()
    ).map((row) => row.code_insee),
  );
  createdCommunes = communeCodes.filter((code) => !existingCommunes.has(code));
  if (createdCommunes.length > 0) {
    await db
      .insertInto('ref_communes')
      .values(COMMUNES.filter((commune) => createdCommunes.includes(commune.code_insee)))
      .execute();
  }

  // Le texte vient de Wikipédia FR : la fixture porte donc licence, titre et
  // URL, comme l'import réel (`scripts/import/src/chroniques.ts`).
  const existingChronique = await db
    .selectFrom('ref_chroniques')
    .select('ref_code')
    .where('ref_type', '=', 'DEPARTEMENT')
    .where('ref_code', '=', CHRONIQUE.refCode)
    .executeTakeFirst();
  chroniqueWasAbsent = existingChronique === undefined;
  await db
    .deleteFrom('ref_chroniques')
    .where('ref_type', '=', 'DEPARTEMENT')
    .where('ref_code', '=', CHRONIQUE.refCode)
    .execute();
  await sql`
    insert into ref_chroniques (ref_type, ref_code, resume, faits, source_titre, source_url, licence)
    values ('DEPARTEMENT', ${CHRONIQUE.refCode}, ${CHRONIQUE.resume},
            ${JSON.stringify(CHRONIQUE.faits)}::jsonb, ${CHRONIQUE.sourceTitre},
            ${CHRONIQUE.sourceUrl}, ${CHRONIQUE.licence})
  `.execute(db);

  const existingChroniqueCommune = await db
    .selectFrom('ref_chroniques')
    .select('ref_code')
    .where('ref_type', '=', 'COMMUNE')
    .where('ref_code', '=', CHRONIQUE_COMMUNE.refCode)
    .executeTakeFirst();
  chroniqueCommuneWasAbsent = existingChroniqueCommune === undefined;
  await db
    .deleteFrom('ref_chroniques')
    .where('ref_type', '=', 'COMMUNE')
    .where('ref_code', '=', CHRONIQUE_COMMUNE.refCode)
    .execute();
  await sql`
    insert into ref_chroniques (ref_type, ref_code, resume, faits, source_titre, source_url, licence)
    values ('COMMUNE', ${CHRONIQUE_COMMUNE.refCode}, ${CHRONIQUE_COMMUNE.resume},
            ${JSON.stringify(CHRONIQUE_COMMUNE.faits)}::jsonb, ${CHRONIQUE_COMMUNE.sourceTitre},
            ${CHRONIQUE_COMMUNE.sourceUrl}, ${CHRONIQUE_COMMUNE.licence})
  `.execute(db);
  resetGeoSeoCache();
});

afterAll(async () => {
  if (createdCommunes.length > 0) {
    await db.deleteFrom('ref_communes').where('code_insee', 'in', createdCommunes).execute();
  }
  if (createdDepartements.length > 0) {
    await db.deleteFrom('ref_departements').where('code', 'in', createdDepartements).execute();
  }
  if (createdRegions.length > 0) {
    await db.deleteFrom('ref_regions').where('code', 'in', createdRegions).execute();
  }
  if (chroniqueWasAbsent) {
    await db
      .deleteFrom('ref_chroniques')
      .where('ref_type', '=', 'DEPARTEMENT')
      .where('ref_code', '=', CHRONIQUE.refCode)
      .execute();
  }
  if (chroniqueCommuneWasAbsent) {
    await db
      .deleteFrom('ref_chroniques')
      .where('ref_type', '=', 'COMMUNE')
      .where('ref_code', '=', CHRONIQUE_COMMUNE.refCode)
      .execute();
  }
  resetSeoBodyCache();
  resetGeoSeoCache();
  await db.destroy();
});

describe('SEO — pages géographiques (phase 2)', () => {
  it('sert /regions/84 avec le nom de la région et un lien vers un département', async () => {
    const body = await (await request('/regions/84')).text();

    expect(body).toContain('<main data-seo-body>');
    // Parité avec le `<h1>` de `regions_.$code.tsx`.
    expect(body).toContain('<h1>Auvergne-Rhône-Alpes</h1>');
    expect(body).toContain('href="/departements/69"');
    // Le compte vient du `group by`, jamais d'une lecture par commune.
    expect(body).toContain('2 départements · 2 communes');
  });

  it('sert /departements/75 avec Paris, sa région et un voisin, tous liés', async () => {
    const body = await (await request('/departements/75')).text();

    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain('<h1>Paris</h1>');
    expect(body).toContain('href="/regions/11"');
    expect(body).toContain('href="/departements/92"');
    expect(body).toContain('1 commune · région Île-de-France');
  });

  it('liste /regions : chaque région du référentiel y est liée', async () => {
    const body = await (await request('/regions')).text();
    const linked = [...body.matchAll(/href="\/regions\/([^"/]+)"/g)].map((match) => match[1]);
    const expected = (
      await db.selectFrom('ref_regions').select('code').orderBy('code', 'asc').execute()
    ).map((row) => row.code);

    expect(body).toContain('<main data-seo-body>');
    expect(linked.length).toBeGreaterThan(0);
    expect([...new Set(linked)].sort()).toEqual([...expected].sort());
  });

  it('accepte les codes 2A et 2B', async () => {
    for (const path of ['/departements/2A', '/departements/2B']) {
      const body = await (await request(path)).text();

      expect(body, path).toContain('<main data-seo-body>');
      expect(h1Count(body), path).toBe(1);
    }
  });

  it('ne rend aucun corps et ne répond pas 500 sur un code absent ou mal formé', async () => {
    for (const path of ['/departements/97', '/regions/abc', '/regions/999']) {
      const response = await request(path);

      expect(response.status, path).toBe(200);
      const body = await response.text();
      expect(body, path).toContain('<div id="root"></div>');
      expect(body, path).not.toContain('<main data-seo-body>');
    }
  });

  it('n’affiche ni chronique ni licence vide sur un département sans chronique', async () => {
    const body = await (await request('/departements/92')).text();

    expect(body).toContain('<h1>Hauts-de-Seine</h1>');
    expect(body).not.toContain('La chronique du lieu');
    expect(body).not.toContain('CC BY-SA');
    expect(body).not.toContain('licence');
  });

  it('porte licence, titre de source et lien sourceUrl sur un département qui a une chronique', async () => {
    const body = await (await request('/departements/2B')).text();

    expect(body).toContain('La chronique du lieu');
    expect(body).toContain(CHRONIQUE.licence);
    expect(body).toContain(CHRONIQUE.sourceTitre);
    expect(body).toContain(`href="${CHRONIQUE.sourceUrl}"`);
    // Les repères Wikidata suivent le résumé, sans inventer de section.
    expect(body).toContain('Superficie : 4 666 km²');
  });

  // Depuis la phase 2, le document servi dépend de la base. Les validateurs
  // doivent donc porter une empreinte du contenu : sans elle, une revalidation
  // répondrait 304 sur un corps périmé et `cachedCompression` ressertirait
  // l'ancien octet compressé. Ce test le prouve de bout en bout.
  it('change d’ETag, refuse le 304 et sert le nouveau corps quand la chronique change', async () => {
    const path = '/departements/2B';
    const nouveauResume =
      'La Haute-Corse, île de relief et de maquis, regarde le continent depuis le cap Corse.';

    resetSeoBodyCache();
    try {
      const avant = await request(path, { 'accept-encoding': 'gzip' });
      const etagAvant = avant.headers.get('etag') ?? '';

      expect(etagAvant).toBeTruthy();
      // Le corps compressé part bien par le cache de compression : c'est lui
      // que la clé doit invalider.
      expect(avant.headers.get('content-encoding')).toBe('gzip');
      expect(await readBody(avant)).toContain(CHRONIQUE.resume);

      await sql`
        update ref_chroniques set resume = ${nouveauResume}
        where ref_type = 'DEPARTEMENT' and ref_code = ${CHRONIQUE.refCode}
      `.execute(db);
      resetSeoBodyCache();

      const apres = await request(path, { 'accept-encoding': 'gzip' });
      const etagApres = apres.headers.get('etag') ?? '';

      // Taille et mtime de `index.html` n'ont pas bougé : seule l'empreinte du
      // document peut expliquer un validateur différent.
      expect(etagApres).not.toBe(etagAvant);
      expect(apres.headers.get('content-encoding')).toBe('gzip');
      const corpsApres = await readBody(apres);
      expect(corpsApres).toContain(nouveauResume);
      expect(corpsApres).not.toContain(CHRONIQUE.resume);

      // Un client qui revalide avec l'ancien validateur doit recevoir le nouveau
      // document, jamais un 304.
      const revalidation = await request(path, {
        'accept-encoding': 'gzip',
        'if-none-match': etagAvant,
      });

      expect(revalidation.status).toBe(200);
      expect(await readBody(revalidation)).toContain(nouveauResume);
    } finally {
      await sql`
        update ref_chroniques set resume = ${CHRONIQUE.resume}
        where ref_type = 'DEPARTEMENT' and ref_code = ${CHRONIQUE.refCode}
      `.execute(db);
      resetSeoBodyCache();
    }
  });

  it('ne rend qu’un seul <h1> sur les trois pages géographiques', async () => {
    for (const path of ['/regions', '/regions/84', '/departements/75']) {
      const body = await (await request(path)).text();

      expect(h1Count(body), path).toBe(1);
    }
  });

  it('ne fait aucune différence selon l’agent sur /departements/75', async () => {
    const googlebot = await (
      await request('/departements/75', {
        'user-agent': 'Mozilla/5.0 (compatible; Googlebot/3.1)',
      })
    ).text();
    const firefox = await (
      await request('/departements/75', {
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0)',
      })
    ).text();

    expect(googlebot).toBe(firefox);
  });

  it('rend null, sans lever, quand la couche de données échoue', async () => {
    resetSeoBodyCache();
    const restore = setGeoSeoSource({
      loadRegion: async () => {
        throw new Error('base indisponible (simulation)');
      },
    });

    try {
      await expect(resolveSeoBody('/regions/84')).resolves.toBeNull();
    } finally {
      restore();
      resetSeoBodyCache();
    }
  });

  it('garde le document de /departements/75 sous 60 Ko non compressé', async () => {
    const body = await (await request('/departements/75')).text();

    expect(Buffer.byteLength(body, 'utf8')).toBeLessThan(60 * 1024);
  });
});

describe('SEO — pages communes (phase 4)', () => {
  const origin = env.PUBLIC_ORIGIN;
  const title = 'Bourg-Neuf — Département Test — Hexamap';
  const description =
    'La commune de Bourg-Neuf : 3 000 habitants, département Département Test, région Région Test.';

  it('sert /communes/99001 avec titre, description, canonique, OG et corps SSR', async () => {
    const response = await request('/communes/99001');
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body.match(/<title>/g)?.length).toBe(1);
    expect(body).toContain(`<title>${title}</title>`);
    expect(body).toContain(`<meta name="description" content="${description}">`);
    expect(body).toContain(`<link rel="canonical" href="${origin}/communes/99001">`);
    expect(body.match(/property="og:title"/g)?.length).toBe(1);
    expect(body).toContain(`<meta property="og:title" content="${title}">`);
    expect(body).toContain(`<meta property="og:description" content="${description}">`);
    expect(body).toContain(`<meta property="og:url" content="${origin}/communes/99001">`);
    expect(body).toContain(
      `<meta property="og:image" content="${origin}${DEFAULT_OG_IMAGE_PATH}">`,
    );
    expect(body).toContain('<meta name="robots" content="index, follow">');

    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain('<h1>Bourg-Neuf</h1>');
    expect(h1Count(body)).toBe(1);
    expect(body).toContain('3 000 habitants');
    expect(body).toContain('Département : Département Test (99)');
    expect(body).toContain('Région : Région Test (99)');
    expect(body).toContain(CHRONIQUE_COMMUNE.resume);
    expect(body).toContain(CHRONIQUE_COMMUNE.sourceTitre);
    expect(body).toContain(CHRONIQUE_COMMUNE.licence);
    expect(body).toContain(`href="${CHRONIQUE_COMMUNE.sourceUrl}"`);
    for (const href of ['/departements/99', '/regions/99', '/dictionnaire', '/atlas', '/']) {
      expect(body, href).toContain(`href="${href}"`);
    }
  });

  it('sert une commune sans chronique sans bloc vide ni licence', async () => {
    const body = await (await request('/communes/99002')).text();

    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain('<h1>Petit-Village</h1>');
    expect(body).toContain('1 000 habitants');
    expect(body).not.toContain('La chronique du lieu');
    expect(body).not.toContain('licence');
  });

  it('rend le repli SPA, sans corps ni 500, pour une commune inconnue', async () => {
    const response = await request('/communes/99999');
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain('<div id="root"></div>');
    expect(body).not.toContain('<main data-seo-body>');
    expect(body).not.toContain('<h1>');
    expect(body).toContain('<meta name="robots" content="index, follow">');
  });

  it('ne reconnaît pas une commune hors de l’échantillon (limite injectée à 1)', async () => {
    resetSeoBodyCache();
    resetGeoSeoCache();
    const restoreLimit = setGeoSeoLimit(1);

    try {
      const top = await request('/communes/75056');
      expect(top.status).toBe(200);
      expect(await top.text()).toContain('<h1>Paris</h1>');

      const hors = await request('/communes/99003');
      expect(hors.status).toBe(200);
      const horsBody = await hors.text();
      expect(horsBody).toContain('<div id="root"></div>');
      expect(horsBody).not.toContain('<main data-seo-body>');
      expect(horsBody).not.toContain('Hameau');
    } finally {
      restoreLimit();
      resetSeoBodyCache();
      resetGeoSeoCache();
    }
  });

  it('change d’ETag et de corps quand la chronique de la commune change', async () => {
    const path = '/communes/99001';
    const nouveauResume = 'Un nouveau récit pour Bourg-Neuf, entre pont et collines.';

    resetSeoBodyCache();
    try {
      const avant = await request(path, { 'accept-encoding': 'gzip' });
      const etagAvant = avant.headers.get('etag') ?? '';

      expect(etagAvant).toBeTruthy();
      expect(avant.headers.get('content-encoding')).toBe('gzip');
      expect(await readBody(avant)).toContain(CHRONIQUE_COMMUNE.resume);

      await sql`
        update ref_chroniques set resume = ${nouveauResume}
        where ref_type = 'COMMUNE' and ref_code = ${CHRONIQUE_COMMUNE.refCode}
      `.execute(db);
      resetSeoBodyCache();

      const apres = await request(path, { 'accept-encoding': 'gzip' });
      expect(apres.headers.get('etag')).not.toBe(etagAvant);
      expect(apres.headers.get('content-encoding')).toBe('gzip');
      expect(await readBody(apres)).toContain(nouveauResume);
    } finally {
      await sql`
        update ref_chroniques set resume = ${CHRONIQUE_COMMUNE.resume}
        where ref_type = 'COMMUNE' and ref_code = ${CHRONIQUE_COMMUNE.refCode}
      `.execute(db);
      resetSeoBodyCache();
    }
  });

  it('rend null, sans lever, quand la lecture d’une commune échoue', async () => {
    resetSeoBodyCache();
    resetGeoSeoCache();
    const restore = setGeoSeoSource({
      loadCommuneSeo: async () => {
        throw new Error('base indisponible (simulation)');
      },
    });

    try {
      await expect(resolveSeoBody('/communes/99001')).resolves.toBeNull();
    } finally {
      restore();
      resetSeoBodyCache();
      resetGeoSeoCache();
    }
  });

  it('garde les salles privées et les routes inconnues noindex et hors sitemap', async () => {
    const sitemap = await (await request('/sitemap.xml')).text();

    for (const path of ['/tableaux', '/market/mine', '/guichet']) {
      const body = await (await request(path)).text();
      expect(body, path).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(sitemap, path).not.toContain(`<loc>${origin}${path}</loc>`);
    }

    const inconnue = await (await request('/route-inconnue')).text();
    expect(inconnue).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(sitemap).not.toContain('/route-inconnue');
  });

  it('ajoute les trois communes éligibles au sitemap', async () => {
    const body = await (await request('/sitemap.xml')).text();

    for (const code of ['99001', '99002', '99003']) {
      expect(body).toContain(`<loc>${origin}/communes/${code}</loc>`);
    }
    expect(body).not.toMatch(/\/communes\/\d+<\/loc><lastmod>/);
  });
});

describe('SEO — statistiques de découverte des pages géographiques', () => {
  it('partage le titre et la phrase entre le corps prérendu et le web', () => {
    expect(GEO.statsTitle).toBe(GEO_STATS_TITLE);
    expect(geoStatsSentence({ players: 123, communesDiscovered: 45 }, 300, 'departement')).toBe(
      'Déjà 123 joueurs ont découvert 45 des 300 communes de ce département.',
    );
    expect(geoStatsSentence({ players: 1, communesDiscovered: 1 }, 1, 'departement')).toBe(
      'Déjà 1 joueur a découvert l’unique commune de ce département.',
    );
    expect(geoStatsSentence({ players: 0, communesDiscovered: 0 }, 2, 'region')).toBe(
      'Aucun joueur n’a encore découvert de commune de cette région.',
    );
    expect(geoStatsSentence({ players: 1, communesDiscovered: 2 }, 5, 'region')).toBe(
      'Déjà 1 joueur a découvert 2 des 5 communes de cette région.',
    );
  });

  it('formate les milliers en fr-FR et accorde le singulier', () => {
    const format = new Intl.NumberFormat('fr-FR');
    const rendered = renderSeoBody(
      regionSeoBody({
        code: '84',
        nom: 'Auvergne-Rhône-Alpes',
        departments: [],
        communes: 5_000,
        topCommunes: [],
        stats: { players: 1_234, communesDiscovered: 1_234 },
      }),
    );

    expect(rendered).toContain(
      `Déjà ${format.format(1_234)} joueurs ont découvert ${format.format(1_234)} des ${format.format(5_000)} communes de cette région.`,
    );
    expect(geoStatsSentence({ players: 1, communesDiscovered: 2 }, 5, 'departement')).toBe(
      'Déjà 1 joueur a découvert 2 des 5 communes de ce département.',
    );
  });

  it('ajoute la phrase stats aux corps région et département', () => {
    const region = renderSeoBody(
      regionSeoBody({
        code: '84',
        nom: 'Auvergne-Rhône-Alpes',
        departments: [{ code: '69', nom: 'Rhône', communes: 2 }],
        communes: 2,
        topCommunes: [],
        stats: { players: 123, communesDiscovered: 2 },
      }),
    );
    const departement = renderSeoBody(
      departementSeoBody({
        code: '69',
        nom: 'Rhône',
        communes: 2,
        region: { code: '84', nom: 'Auvergne-Rhône-Alpes' },
        topCommunes: [],
        neighbours: [],
        stats: { players: 1, communesDiscovered: 1 },
      }),
    );

    expect(region).toContain(GEO_STATS_TITLE);
    expect(region).toContain('Déjà 123 joueurs ont découvert 2 des 2 communes de cette région.');
    expect(departement).toContain(GEO_STATS_TITLE);
    expect(departement).toContain('Déjà 1 joueur a découvert 1 des 2 communes de ce département.');
    expect(h1Count(region)).toBe(1);
    expect(h1Count(departement)).toBe(1);
  });

  it('n’ajoute aucune phrase quand stats est null ou absent', () => {
    for (const stats of [null, undefined]) {
      const region = renderSeoBody(
        regionSeoBody({
          code: '84',
          nom: 'Auvergne-Rhône-Alpes',
          departments: [],
          communes: 0,
          topCommunes: [],
          stats,
        }),
      );
      const departement = renderSeoBody(
        departementSeoBody({
          code: '69',
          nom: 'Rhône',
          communes: 0,
          region: { code: '84', nom: 'Auvergne-Rhône-Alpes' },
          topCommunes: [],
          neighbours: [],
          stats,
        }),
      );

      expect(region).not.toContain(GEO_STATS_TITLE);
      expect(departement).not.toContain(GEO_STATS_TITLE);
    }
  });

  it('transmet les stats du service au corps servi', async () => {
    resetSeoBodyCache();
    const restore = setGeoSeoSource({
      loadDepartment: async (code) => ({
        code,
        nom: 'Paris',
        population: 2_100_000,
        region: { code: '11', nom: 'Île-de-France' },
        byRarity: [{ rarity: 'MYTHIQUE', count: 1 }],
        topCommunes: [
          { code: '75056', nom: 'Paris', population: 2_102_650, rarity: 'MYTHIQUE', score: 4_100 },
        ],
        neighbours: [],
        stats: { players: 42, communesDiscovered: 1 },
      }),
    });

    try {
      const body = await (await request('/departements/75')).text();
      expect(body).toContain(GEO_STATS_TITLE);
      expect(body).toContain('Déjà 42 joueurs ont découvert l’unique commune de ce département.');
    } finally {
      restore();
      resetSeoBodyCache();
    }
  });
});
