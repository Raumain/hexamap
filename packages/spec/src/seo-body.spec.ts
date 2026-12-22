import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createApp } from '@hexamap/api/app';
import { env } from '@hexamap/api/env';
import {
  invalidatePlayerSeoCache,
  resetSeoBodyCache,
  resolvePlayerSeoPage,
  resolveSeoBody,
  setGeoSeoSource,
} from '@hexamap/api/lib/seo-body-loader';
import { injectSeoBody } from '@hexamap/api/lib/seo-html';
import { createDb, runMigrations, sql } from '@hexamap/db';
import {
  CARD_RARITIES,
  departementSeoBody,
  FRANCE_COMMUNE_COUNT_LABEL,
  GEO_STATS_TITLE,
  geoStatsSentence,
  palmaresArchiveSeoBody,
  palmaresArchivesIndexSeoBody,
  playerShowcaseSeoBody,
  RARITY,
  RARITY_LABELS,
  RARITY_WEIGHTS,
  type Rarity,
  rarityDistributionItems,
  rarityShares,
  regionSeoBody,
  renderSeoBody,
  staticSeoBody,
  TREASURE_RARITIES,
  TWIN_RARITIES,
} from '@hexamap/shared';
import { DECOUVERTE } from '../../../apps/web/src/content/decouverte';
import { GEO } from '../../../apps/web/src/content/geo';
import { HOME_PAGE } from '../../../apps/web/src/content/home';
import { RARETE } from '../../../apps/web/src/content/rarete';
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
    expect(rendered).toContain('L’Atelier : la fusion des copies');
    expect(rendered).toContain('quelle que soit sa catégorie');
    expect(rendered).toContain('On ne fusionne que jusqu’à Légendaire');
    expect(rendered).toContain('round(20 × log₁₀(max(P, 10)))');
    expect(rendered).not.toContain('médailles, Palmarès');
  });

  it('nuance la promesse de grille sur /, /regles et la vitrine', () => {
    const accueil = staticSeoBody('/');
    const regles = staticSeoBody('/regles');
    if (accueil === null || regles === null) {
      throw new Error('/ et /regles doivent porter un corps prérendu');
    }

    const texteAccueil =
      accueil.sections.find((section) => section.title === 'Le Relevé Topographique')
        ?.paragraphs?.[0] ?? '';
    const texteRegles =
      regles.sections.find((section) => section.title === 'Le ticket à gratter')?.paragraphs?.[0] ??
      '';
    const texteVitrine =
      HOME_PAGE.gestureSteps.find((step) => step.title === 'Quatre coups de grattoir')?.body ?? '';

    for (const [source, texte] of [
      ['/', texteAccueil],
      ['/regles', texteRegles],
      ['home.ts', texteVitrine],
    ] as const) {
      expect(texte, source).not.toContain('sans aucun trou');
      expect(texte, source).not.toContain('sans case vide');
      expect(texte, source).toContain('4 × 4');
      expect(texte, source).toMatch(/seize cases|16 cases/);
      expect(texte, source).toContain('huit cases sur seize');
      expect(texte, source).toContain('Station-service');
      expect(texte, source).toContain('Belvédère');
      expect(texte, source).toContain('premier ticket');
      expect(texte, source).toContain('abandonnées');
    }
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
    expect(rendered).toContain('Aucune session n’est créée avant votre clic');
    expect(model.links).toContainEqual({ href: '/login', label: 'Se connecter' });
  });

  it('ne dépose aucun cookie ni ne crée de session au chargement de /decouverte', async () => {
    const sessionCount = async (): Promise<number> => {
      const result = await sql<{ count: number }>`
        select count(*)::int as count from "session"
      `.execute(db);
      return result.rows[0]?.count ?? 0;
    };

    const before = await sessionCount();
    const response = await request('/decouverte');
    const body = await readBody(response);

    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(body).toContain('<main data-seo-body>');
    expect(await sessionCount()).toBe(before);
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
    expect(rendered).toContain('L’Atelier : la fusion des copies');
    expect(rendered).toContain('Autour du cabinet');
    expect(rendered).toContain(`${FRANCE_COMMUNE_COUNT_LABEL} communes`);
    expect(rendered).not.toContain('34 900');
    expect(rendered.toLowerCase()).not.toContain('boutique');
    expect(rendered).toContain('minuit UTC');
    expect(rendered).toContain('heure de Paris');
    expect(rendered).not.toContain('ISO');
    expect(rendered).toContain('1 h du matin');
    expect(rendered).not.toContain('se partagent le tirage');
    expect(rendered).toContain('par mois calendaire');
    // Les charges bonus ne viennent pas des médailles (qui ne versent que des
    // écus) : la phrase de `/` et celle du guide nomment les vraies sources.
    expect(rendered).toContain('cadeau d’accueil');
    expect(rendered).not.toContain('médailles, palmarès');
  });

  // Source : `packages/shared/src/rarity.ts` (`RARITY_WEIGHTS` et les
  // sous-ensembles autorisés). Les poids de base affichés sur `/rarete` sont lus
  // dans cette constante et la répartition réelle est renormalisée par type de
  // case, exactement comme `weightedRarity` au tirage.
  it('affiche sur /rarete les poids de base et la répartition réelle par type de case', () => {
    const model = staticSeoBody('/rarete');
    if (model === null) throw new Error('/rarete doit porter un corps prérendu');

    const rendered = renderSeoBody(model);
    const affiches = [...rendered.matchAll(/([^<>]+) : poids de base (\d+,\d)\./g)].map(
      ([, label, value]) => [label, Number((value as string).replace(',', '.'))] as const,
    );
    const attendus = RARITY.map(
      (rarity) => [RARITY_LABELS[rarity], RARITY_WEIGHTS[rarity]] as const,
    );

    expect(affiches).toEqual(attendus);
    expect(rendered).not.toContain('% des tirages');
    expect(rendered).not.toContain('six poids se partagent le tirage');

    const formatShare = (percent: number): string => {
      const rounded = Math.round(percent * 100) / 100;
      const fixed = rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
      return fixed.replace('.', ',');
    };
    const distributions: ReadonlyArray<readonly [string, readonly Rarity[]]> = [
      ['Pépite (Rare ou mieux)', TREASURE_RARITIES],
      ['Lieux jumelés', TWIN_RARITIES],
      ['Cartes communes ou rues', CARD_RARITIES],
    ];
    const expectedLines = distributions.map(([label, allowed]) => {
      const shares = rarityShares(allowed)
        .map((share) => `${RARITY_LABELS[share.rarity]} ${formatShare(share.percent)} %`)
        .join(', ');
      return `${label} : ${shares}.`;
    });

    expect(rarityDistributionItems()).toEqual(expectedLines);
    for (const line of expectedLines) {
      expect(rendered).toContain(line);
    }
    expect(rendered).toContain(
      'Pépite (Rare ou mieux) : Rare 65 %, Épique 25 %, Légendaire 9 %, Mythique 1 %.',
    );
    expect(rendered).toContain('Lieux jumelés : Peu commune 65,79 %, Rare 34,21 %.');
    expect(rendered).toContain('Cartes communes ou rues : Commune 68,75 %, Peu commune 31,25 %.');

    const paliers = model.sections.find((section) => section.title === 'Les six paliers');
    expect(paliers?.paragraphs?.[0]).toBe(RARETE.tiers.intro);
  });

  it('laisse le HTML inchangé quand aucun corps n’est résolu', () => {
    const html = '<html><body><div id="root"></div></body></html>';

    expect(injectSeoBody(html, null)).toBe(html);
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
] as const;

const DEPARTEMENTS = [
  { code: '69', nom: 'Rhône', code_region: '84', population: 1_900_000 },
  { code: '38', nom: 'Isère', code_region: '84', population: 1_280_000 },
  { code: '75', nom: 'Paris', code_region: '11', population: 2_100_000 },
  { code: '92', nom: 'Hauts-de-Seine', code_region: '11', population: 1_620_000 },
  { code: '2A', nom: 'Corse-du-Sud', code_region: '94', population: 160_000 },
  { code: '2B', nom: 'Haute-Corse', code_region: '94', population: 180_000 },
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
] as const;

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
  resetSeoBodyCache();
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

  it('répond 404 en noindex, sans corps ni canonique, sur un code absent ou mal formé', async () => {
    for (const path of ['/departements/99', '/regions/abc', '/regions/999', '/regions/ZZ']) {
      const response = await request(path);

      expect(response.status, path).toBe(404);
      const body = await response.text();
      expect(body, path).toContain('<div id="root"></div>');
      expect(body, path).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(body, path).not.toContain('rel="canonical"');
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

/* ------------------------------------------------------------------------- *
 * Phase C28 — les vitrines joueurs ouvertes aux anonymes.
 *
 * Le modèle pur est éprouvé sans base ; l'intégration sème son propre compte
 * (pseudo unique, bio piégée), sert `/players/<id>` via le repli SPA et vérifie
 * le `<head>` comme le corps prérendu. Seules nos lignes sont retirées.
 * ------------------------------------------------------------------------- */

const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR');

describe('SEO — vitrines joueurs (phase C28)', () => {
  const prefix = crypto.randomUUID().slice(0, 8);
  const showcaseId = `${prefix}-showcase`;
  const showcasePseudo = `C28${prefix}`;
  const showcaseBio = 'Bio <script>alert("x")</script> & <b>gras</b>';
  const showcaseIds = [showcaseId];

  beforeAll(async () => {
    const now = new Date();
    await db
      .insertInto('user')
      .values({
        id: showcaseId,
        name: showcasePseudo,
        email: `${showcaseId}@hexamap.test`,
        emailVerified: false,
        image: null,
        createdAt: now,
        updatedAt: now,
        pseudo: showcasePseudo,
        currency: null,
      })
      .execute();
    await db
      .insertInto('user_profiles')
      .values({ user_id: showcaseId, bio: showcaseBio, profile_public: true })
      .execute();
    await db
      .insertInto('user_cards')
      .values([
        {
          user_id: showcaseId,
          category: 'REGION',
          ref_code: `${prefix}-R`,
          rarity: 'RARE',
          score: 750,
        },
        {
          user_id: showcaseId,
          category: 'DEPARTEMENT',
          ref_code: `${prefix}-D`,
          rarity: 'EPIQUE',
          score: 1_250,
        },
      ])
      .execute();
    resetSeoBodyCache();
  });

  afterAll(async () => {
    await db.deleteFrom('user_cards').where('user_id', 'in', showcaseIds).execute();
    await db.deleteFrom('user_profiles').where('user_id', 'in', showcaseIds).execute();
    await db.deleteFrom('user').where('id', 'in', showcaseIds).execute();
    resetSeoBodyCache();
  });

  it('compose le corps d’une vitrine en échappant les champs utilisateur', () => {
    const model = playerShowcaseSeoBody({
      displayName: 'Camille <test>',
      bio: 'Bio <script>alert("x")</script> & <b>gras</b>',
      memberSince: '2026-01-15T00:00:00.000Z',
      cardsOwned: 1_234,
      completeness: [
        { category: 'REGION', owned: 2, total: 18 },
        { category: 'DEPARTEMENT', owned: 101, total: 101 },
        { category: 'COMMUNE', owned: 0, total: 300 },
        { category: 'RUE', owned: 0, total: 400 },
      ],
      openListings: 2,
      friendCount: 3,
      bestTableau: {
        name: 'Tour de France <b>',
        score: 12_345,
        multiplier: 2.5,
        links: 2,
        slots: [
          { category: 'REGION', rarity: 'MYTHIQUE', nom: 'Bretagne', score: 3_500 },
          null,
          { category: 'COMMUNE', rarity: 'RARE', nom: 'Lyon <x>', score: 900 },
          null,
        ],
      },
      achievements: ['PREMIER_TICKET'],
      badges: [{ key: 'OR', label: 'S12 2027' }],
    });
    const rendered = renderSeoBody(model);

    expect(model.h1).toBe('Camille <test>');
    expect(model.chapeau).toBe('Bio <script>alert("x")</script> & <b>gras</b>');
    expect(rendered).toContain('<h1>Camille &lt;test&gt;</h1>');
    expect(rendered).toContain(
      'Bio &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &lt;b&gt;gras&lt;/b&gt;',
    );
    expect(rendered).not.toContain('<script>');
    expect(rendered).not.toContain('<b>gras');
    expect(rendered).toContain(`Cartes possédées : ${NUMBER_FORMAT.format(1_234)}`);
    expect(rendered).toContain('Région : 2 / 18');
    expect(rendered).toContain('Département : 101 / 101');
    expect(rendered).toContain('Annonces ouvertes : 2');
    expect(rendered).toContain('Amis : 3');
    expect(rendered).toContain(
      `Tour de France &lt;b&gt; — ${NUMBER_FORMAT.format(12_345)} pts · ×2,5`,
    );
    expect(rendered).toContain('2 liens d’alignement');
    expect(rendered).toContain('Région : Bretagne · Mythique');
    expect(rendered).toContain('Département : Emplacement vide');
    expect(rendered).toContain('Commune : Lyon &lt;x&gt; · Rare');
    expect(rendered).toContain('Rue : Emplacement vide');
    expect(rendered).toContain('Médailles');
    expect(rendered).toContain('PREMIER_TICKET');
    expect(rendered).toContain('Badges de concours');
    expect(rendered).toContain('Or · S12 2027');
    expect(rendered).toContain('href="/regions"');
  });

  it('replie sans bio et sans tableau sur les phrases publiques', () => {
    const model = playerShowcaseSeoBody({
      displayName: 'Camille',
      bio: '   ',
      cardsOwned: 0,
      completeness: [
        { category: 'REGION', owned: 0, total: 18 },
        { category: 'DEPARTEMENT', owned: 0, total: 101 },
        { category: 'COMMUNE', owned: 0, total: 300 },
        { category: 'RUE', owned: 0, total: 400 },
      ],
      openListings: 0,
      friendCount: 0,
      bestTableau: null,
    });
    const rendered = renderSeoBody(model);

    expect(model.chapeau).toBe('La vitrine publique de Camille sur Hexamap.');
    expect(rendered).toContain('Aucun tableau composé.');
    expect(rendered).not.toContain('Médailles');
    expect(rendered).not.toContain('Badges de concours');
  });

  it('sert la vitrine publique avec titre, head personnalisé et corps échappé', async () => {
    const response = await request(`/players/${showcaseId}`);
    expect(response.status).toBe(200);
    const body = await readBody(response);

    expect(body).toContain(`<title>La collection de ${showcasePseudo} — Hexamap</title>`);
    expect(body).toContain('<meta name="robots" content="index, follow">');
    expect(body).toContain(
      `<link rel="canonical" href="${env.PUBLIC_ORIGIN}/players/${showcaseId}">`,
    );
    expect(body).toContain(
      `<meta property="og:title" content="La collection de ${showcasePseudo} — Hexamap">`,
    );
    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain(`<h1>${showcasePseudo}</h1>`);
    expect(body).toContain(
      'Bio &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &lt;b&gt;gras&lt;/b&gt;',
    );
    expect(body).not.toContain('<script>alert("x")');
    expect(body).not.toContain('<b>gras</b>');
    expect(body).toContain('Cartes possédées : 2');
    expect(body).toContain('Région : 1 / 18');
    expect(body).toContain('Département : 1 / 101');
    expect(body).toContain('Annonces ouvertes : 0');
    expect(body).toContain('Amis : 0');
    expect(body).toContain('Aucun tableau composé.');
    expect(h1Count(body)).toBe(1);
  });

  it('sert GET /api/v1/players/:id sans cookie pour une vitrine publique', async () => {
    const response = await request(`/api/v1/players/${showcaseId}`);
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { player: { id: string; pseudo: string } };
    expect(payload.player.id).toBe(showcaseId);
    expect(payload.player.pseudo).toBe(showcasePseudo);
  });

  it('sert une vitrine privée en noindex, sans canonique ni corps, sans fuite', async () => {
    await db
      .updateTable('user_profiles')
      .set({ profile_public: false })
      .where('user_id', '=', showcaseId)
      .execute();
    invalidatePlayerSeoCache();
    resetSeoBodyCache();

    try {
      const response = await request(`/players/${showcaseId}`);
      expect(response.status).toBe(200);
      const body = await readBody(response);

      expect(body).toContain('<title>La Vitrine — Hexamap</title>');
      expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(body).not.toContain('<link rel="canonical"');
      expect(body).not.toContain('<main data-seo-body>');
      expect(body).not.toContain(showcasePseudo);
      expect(body).not.toContain('Bio &lt;script');
      expect(body).not.toContain('alert(&quot;x&quot;)');
    } finally {
      await db
        .updateTable('user_profiles')
        .set({ profile_public: true })
        .where('user_id', '=', showcaseId)
        .execute();
      invalidatePlayerSeoCache();
      resetSeoBodyCache();
    }
  });

  it('sert un compte inconnu en noindex, sans canonique ni corps', async () => {
    resetSeoBodyCache();
    const response = await request(`/players/inconnu-${prefix}`);
    expect(response.status).toBe(200);
    const body = await readBody(response);

    expect(body).toContain('<title>La Vitrine — Hexamap</title>');
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).not.toContain('<link rel="canonical"');
    expect(body).not.toContain('<main data-seo-body>');
  });

  it('sert /players et un chemin invalide en 404 strict, et laisse les autres au partage', async () => {
    for (const path of [
      '/players',
      '/players/',
      '/players/a/',
      '/players/a/b',
      '/players/abc',
      `/players/${'a'.repeat(65)}`,
    ]) {
      const response = await request(path);
      expect(response.status, path).toBe(404);
      const body = await readBody(response);
      expect(body, path).toContain('<meta name="robots" content="noindex, nofollow">');
      expect(body, path).not.toContain('<link rel="canonical"');
      expect(body, path).not.toContain('<main data-seo-body>');
    }

    expect(await resolvePlayerSeoPage('/')).toBeNull();
    expect(await resolvePlayerSeoPage('/regions')).toBeNull();
    expect((await resolvePlayerSeoPage('/players'))?.indexable).toBe(false);
    expect((await resolvePlayerSeoPage('/players/a/b'))?.indexable).toBe(false);
  });
});

/* ------------------------------------------------------------------------- *
 * Phase C29 — les archives du Palmarès prérendues et validées.
 *
 * Le modèle pur est éprouvé sans base ; l'intégration sème une semaine réglée
 * et vérifie l'index, le podium, l'absence de période et un libellé mal formé.
 * ------------------------------------------------------------------------- */

describe('SEO — archives du Palmarès (phase C29)', () => {
  const WEEK_LABEL = '2996-W49';
  const WEEK_UNSET = '2996-W48';
  const WEEK_PATH = `/archives/palmares/${WEEK_LABEL}`;

  beforeAll(async () => {
    await db
      .insertInto('palmares_settlements')
      .values({
        period_kind: 'WEEK',
        period_label: WEEK_LABEL,
        winners: [
          { rank: 1, userId: 'absent-c29-or', score: 4_321 },
          { rank: 2, userId: 'absent-c29-argent', score: 2_100 },
        ],
      })
      .execute();
  });

  afterAll(async () => {
    await db
      .deleteFrom('palmares_settlements')
      .where('period_label', 'in', [WEEK_LABEL, WEEK_UNSET])
      .execute();
  });

  it('compose l’index des archives avec la liste et les liens des semaines', () => {
    const rendered = renderSeoBody(
      palmaresArchivesIndexSeoBody([{ label: WEEK_LABEL, settledAt: '2026-12-07T00:00:00.000Z' }]),
    );

    expect(rendered).toContain('<h1>Les archives du Palmarès</h1>');
    expect(rendered).toContain(`href="${WEEK_PATH}"`);
    expect(rendered).toContain('Semaine 49 de 2996');
    expect(rendered).toContain('href="/palmares"');
  });

  it('compose le podium d’une archive avec rangs, scores, cartes et liens', () => {
    const rendered = renderSeoBody(
      palmaresArchiveSeoBody({
        kind: 'WEEK',
        label: WEEK_LABEL,
        settledAt: '2026-12-07T00:00:00.000Z',
        winners: [
          {
            rank: 1,
            score: 4_321,
            player: { pseudo: 'Camille' },
            cards: [{ nom: 'Lyon', rarity: 'MYTHIQUE' }],
          },
        ],
      }),
    );

    expect(rendered).toContain('<h1>Le Palmarès — semaine 49 de 2996</h1>');
    expect(rendered).toContain('Camille');
    expect(rendered).toContain(NUMBER_FORMAT.format(4_321));
    expect(rendered).toContain('Lyon (Mythique)');
    expect(rendered).toContain('href="/archives/palmares"');
    expect(rendered).toContain('href="/palmares"');
  });

  it('sert /archives/palmares avec un corps <main> prérendu et la semaine listée', async () => {
    const response = await request('/archives/palmares');
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain('<h1>Les archives du Palmarès</h1>');
    expect(body).toContain(`href="${WEEK_PATH}"`);
    expect(body).toContain('<meta name="robots" content="index, follow">');
    expect(body).toContain(`<link rel="canonical" href="${env.PUBLIC_ORIGIN}/archives/palmares">`);
    expect(h1Count(body)).toBe(1);
  });

  it('sert une semaine valide avec son podium prérendu, son titre et sa canonique', async () => {
    const response = await request(WEEK_PATH);
    expect(response.status).toBe(200);
    const body = await response.text();

    expect(body).toContain('<main data-seo-body>');
    expect(body).toContain('<h1>Le Palmarès — semaine 49 de 2996</h1>');
    expect(body).toContain(`#1 Joueur — ${NUMBER_FORMAT.format(4_321)} pts`);
    expect(body).toContain(`#2 Joueur — ${NUMBER_FORMAT.format(2_100)} pts`);
    expect(body).toContain('Réglée le');
    expect(body).toContain('href="/archives/palmares"');
    expect(body).toContain('<meta name="robots" content="index, follow">');
    expect(body).toContain(`<link rel="canonical" href="${env.PUBLIC_ORIGIN}${WEEK_PATH}">`);
    expect(h1Count(body)).toBe(1);
  });

  it('répond 404 en noindex pour une semaine valide mais non réglée', async () => {
    const response = await request(`/archives/palmares/${WEEK_UNSET}`);
    expect(response.status).toBe(404);
    const body = await response.text();

    expect(body).toContain('id="root"');
    expect(body).toContain('<title>Archive introuvable — Hexamap</title>');
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).not.toContain('rel="canonical"');
    expect(body).not.toContain('<main data-seo-body>');
  });

  it('répond 404 en noindex pour un libellé d’archive mal formé', async () => {
    const response = await request('/archives/palmares/2996-W54');
    expect(response.status).toBe(404);
    const body = await response.text();

    expect(body).toContain('<title>Archive introuvable — Hexamap</title>');
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).not.toContain('rel="canonical"');
    expect(body).not.toContain('<main data-seo-body>');
  });
});
