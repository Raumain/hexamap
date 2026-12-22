import { communePagePath, palmaresArchivePath, sitemapPaths } from '@hexamap/shared';
import { Elysia } from 'elysia';
import { env } from '../env';
import { listCommunePageCodes, listGeoIndex } from '../services/geo';
import { loadArchiveWeeks } from '../services/palmares-archive';
import { countPublicShowcases, loadPublicShowcases } from '../services/seo';

/**
 * `robots.txt`, `sitemap.xml`, `sitemap-index.xml` et les partitions sont des
 * **routes**, pas des fichiers de `WEB_DIST_DIR`. Un fichier statique serait
 * faux dès la première nouvelle vitrine ou commune, et le build l'écraserait :
 * `static.ts` refuse d'ailleurs toute extension hors de sa liste blanche, où
 * `xml` ne figure pas.
 *
 * Aucune URL absolue n'est écrite en dur : l'origine vient de `PUBLIC_ORIGIN`.
 */

/**
 * Les pages publiques fixes viennent de la table partagée
 * (`packages/shared/src/seo-meta.ts`) : l'API et le web ne peuvent pas
 * diverger sur ce qui s'indexe. Une vitrine privée n'y entre jamais.
 */

/**
 * Limites du protocole sitemaps : 50 000 URL par fichier. Les vitrines et les
 * communes sont en plus découpées par lots plus petits pour que chaque réponse
 * reste légère et qu'aucune borne ne tronque le plan en silence. L'index
 * (`/sitemap-index.xml`) énumère toutes les partitions ; `/sitemap.xml` reste
 * l'alias historique, plafonné à la limite du protocole.
 */
const MAX_URLS_PER_SITEMAP = 50_000;
const PUBLIC_SHOWCASES_PARTITION_SIZE = 5_000;
const COMMUNES_PARTITION_SIZE = 5_000;

const SITEMAP_PARTITION_PREFIX = '/sitemaps/';

const CACHE_CONTROL = 'public, max-age=3600';

/**
 * Les salles derrière session ne sont **pas** listées en `Disallow` : un moteur
 * qui ne peut pas lire une page ne peut pas non plus lire son `noindex`, et la
 * page resterait indexable par ses liens entrants. Le refus d'indexation est
 * donc porté par la balise `robots` des routes, pas par ce fichier. Seules les
 * ressources qui ne sont pas des pages sont
 * écartées ici.
 *
 * `/api/` reste **explorable** : Googlebot doit pouvoir lire les réponses JSON
 * (pages géographiques, session) pour rendre le SPA. Ces réponses portent
 * `X-Robots-Tag: noindex` côté API et ne sont donc jamais indexées comme pages.
 */
function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    '# Images de blasons : jamais des pages.',
    'Disallow: /blasons/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    `Sitemap: ${origin}/sitemap-index.xml`,
    '',
  ].join('\n');
}

/** Échappement XML des cinq entités : une URL peut porter `&`. */
function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Le `lastmod` du protocole est une date W3C. `toISOString().slice(0, 10)`
 * donne `YYYY-MM-DD` en UTC, sans dépendre du fuseau du serveur.
 */
function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

interface SitemapEntry {
  loc: string;
  lastmod: string | null;
}

function fixedEntries(origin: string): SitemapEntry[] {
  return sitemapPaths().map((path) => ({ loc: `${origin}${path}`, lastmod: null }));
}

/**
 * Les pages géographiques : 18 régions et 101 départements. `lastmod` est omis
 * — `ref_*` ne porte aucun horodatage, et on n'invente pas une date.
 */
async function geoEntries(origin: string): Promise<SitemapEntry[]> {
  try {
    const { regions, departements } = await listGeoIndex();
    return [
      ...regions.map((row) => ({ loc: `${origin}/regions/${row.code}`, lastmod: null })),
      ...departements.map((row) => ({
        loc: `${origin}/departements/${row.code}`,
        lastmod: null,
      })),
    ];
  } catch (error) {
    console.warn('[seo] sitemap sans les pages géographiques', error);
    return [];
  }
}

/** Les fiches communes de l'échantillon : `lastmod` omis, aucune date en base. */
async function communeCodes(): Promise<string[]> {
  try {
    return await listCommunePageCodes();
  } catch (error) {
    console.warn('[seo] sitemap sans les pages communes', error);
    return [];
  }
}

function communeEntries(origin: string, codes: readonly string[]): SitemapEntry[] {
  return codes.map((code) => ({
    loc: `${origin}${communePagePath(code)}`,
    lastmod: null,
  }));
}

/** Les archives du Palmarès : une URL par semaine **réglée**, jamais la semaine en cours. */
async function archiveEntries(origin: string): Promise<SitemapEntry[]> {
  try {
    return (await loadArchiveWeeks()).map((week) => ({
      loc: `${origin}${palmaresArchivePath(week.label)}`,
      lastmod: dateOnly(week.settledAt),
    }));
  } catch (error) {
    console.warn('[seo] sitemap sans les archives du Palmarès', error);
    return [];
  }
}

async function showcaseEntries(
  origin: string,
  offset: number,
  limit: number,
): Promise<SitemapEntry[]> {
  try {
    return (await loadPublicShowcases(offset, limit)).map((row) => ({
      loc: `${origin}/players/${row.id}`,
      lastmod: row.updatedAt ? dateOnly(row.updatedAt) : null,
    }));
  } catch (error) {
    console.warn('[seo] sitemap sans les vitrines publiques', error);
    return [];
  }
}

function renderSitemap(entries: SitemapEntry[]): string {
  const urls = entries.map((entry) => {
    const lastmod = entry.lastmod === null ? '' : `<lastmod>${entry.lastmod}</lastmod>`;
    return `  <url><loc>${escapeXml(entry.loc)}</loc>${lastmod}</url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

function renderSitemapIndex(children: Array<{ loc: string; lastmod: string }>): string {
  const entries = children.map(
    (child) =>
      `  <sitemap><loc>${escapeXml(child.loc)}</loc><lastmod>${child.lastmod}</lastmod></sitemap>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</sitemapindex>',
    '',
  ].join('\n');
}

function partitionCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

/**
 * Les enfants de l'index : pages fixes et géo, communes (lots de 5 000),
 * archives, vitrines (lots de 5 000). Le `lastmod` d'un sitemap enfant est la
 * date de génération du fichier en UTC ; les dates réelles restent portées par
 * les entrées qui en ont une (archives, vitrines).
 */
async function sitemapIndexChildren(
  origin: string,
): Promise<Array<{ loc: string; lastmod: string }>> {
  const today = dateOnly(new Date());
  const codes = await communeCodes();
  let showcaseCount = 0;
  try {
    showcaseCount = await countPublicShowcases();
  } catch (error) {
    console.warn('[seo] index des sitemaps sans le compte des vitrines', error);
  }

  const children: Array<{ loc: string; lastmod: string }> = [
    { loc: `${origin}${SITEMAP_PARTITION_PREFIX}pages.xml`, lastmod: today },
  ];
  for (let page = 1; page <= partitionCount(codes.length, COMMUNES_PARTITION_SIZE); page += 1) {
    children.push({
      loc: `${origin}${SITEMAP_PARTITION_PREFIX}communes-${page}.xml`,
      lastmod: today,
    });
  }
  children.push({ loc: `${origin}${SITEMAP_PARTITION_PREFIX}archives.xml`, lastmod: today });
  for (
    let page = 1;
    page <= partitionCount(showcaseCount, PUBLIC_SHOWCASES_PARTITION_SIZE);
    page += 1
  ) {
    children.push({
      loc: `${origin}${SITEMAP_PARTITION_PREFIX}showcases-${page}.xml`,
      lastmod: today,
    });
  }
  return children;
}

/**
 * `/sitemap.xml` : l'alias historique, un seul `<urlset>` complet tant qu'il
 * tient sous la limite du protocole. Au-delà, l'index et ses partitions sont
 * la source complète ; l'alias ne dépasse jamais 50 000 URL. Si les URL hors
 * vitrines atteignaient un jour cette borne, la troncature est journalisée
 * plutôt que silencieuse.
 */
async function legacySitemap(origin: string): Promise<string> {
  const codes = await communeCodes();
  const base = [
    ...fixedEntries(origin),
    ...(await geoEntries(origin)),
    ...communeEntries(origin, codes),
    ...(await archiveEntries(origin)),
  ];
  const boundedBase = base.slice(0, MAX_URLS_PER_SITEMAP);
  if (base.length > MAX_URLS_PER_SITEMAP) {
    console.warn(
      `[seo] /sitemap.xml tronqué à ${MAX_URLS_PER_SITEMAP} URL : ` +
        `${base.length} URL hors vitrines dépassent la limite ; ` +
        '/sitemap-index.xml porte le plan complet',
    );
  }
  const remaining = MAX_URLS_PER_SITEMAP - boundedBase.length;
  const showcases = remaining > 0 ? await showcaseEntries(origin, 0, remaining) : [];
  return renderSitemap([...boundedBase, ...showcases]);
}

type PartitionResult = { kind: 'found'; entries: SitemapEntry[] } | { kind: 'not-found' };

async function partitionEntries(origin: string, file: string): Promise<PartitionResult> {
  if (file === 'pages.xml') {
    return {
      kind: 'found',
      entries: [...fixedEntries(origin), ...(await geoEntries(origin))],
    };
  }
  if (file === 'archives.xml') {
    return { kind: 'found', entries: await archiveEntries(origin) };
  }

  const communes = /^communes-([1-9]\d*)\.xml$/.exec(file);
  if (communes !== null) {
    const page = Number(communes[1]);
    const codes = await communeCodes();
    if (page > partitionCount(codes.length, COMMUNES_PARTITION_SIZE)) {
      return { kind: 'not-found' };
    }
    const start = (page - 1) * COMMUNES_PARTITION_SIZE;
    return {
      kind: 'found',
      entries: communeEntries(origin, codes.slice(start, start + COMMUNES_PARTITION_SIZE)),
    };
  }

  const showcases = /^showcases-([1-9]\d*)\.xml$/.exec(file);
  if (showcases !== null) {
    const page = Number(showcases[1]);
    let total = 0;
    try {
      total = await countPublicShowcases();
    } catch (error) {
      console.warn('[seo] partition des vitrines indisponible', error);
    }
    const pages = partitionCount(total, PUBLIC_SHOWCASES_PARTITION_SIZE);
    if (page > pages) return { kind: 'not-found' };
    const offset = (page - 1) * PUBLIC_SHOWCASES_PARTITION_SIZE;
    return {
      kind: 'found',
      entries: await showcaseEntries(origin, offset, PUBLIC_SHOWCASES_PARTITION_SIZE),
    };
  }

  return { kind: 'not-found' };
}

export const seoRoutes = (origin: string = env.PUBLIC_ORIGIN) =>
  new Elysia({ name: 'routes.seo' })
    .get('/robots.txt', ({ set }) => {
      set.headers['Content-Type'] = 'text/plain; charset=utf-8';
      set.headers['Cache-Control'] = CACHE_CONTROL;
      return robotsTxt(origin);
    })
    .get('/sitemap.xml', async ({ set }) => {
      // Une panne de lecture ne casse pas la route : un sitemap réduit aux pages
      // fixes reste valide, et un moteur préfère un plan partiel à un `500`.
      set.headers['Content-Type'] = 'application/xml; charset=utf-8';
      set.headers['Cache-Control'] = CACHE_CONTROL;
      return legacySitemap(origin);
    })
    .get('/sitemap-index.xml', async ({ set }) => {
      set.headers['Content-Type'] = 'application/xml; charset=utf-8';
      set.headers['Cache-Control'] = CACHE_CONTROL;
      return renderSitemapIndex(await sitemapIndexChildren(origin));
    })
    .get('/sitemaps/:file', async ({ params, set }) => {
      const result = await partitionEntries(origin, params.file);
      if (result.kind === 'not-found') {
        set.status = 404;
        return { code: 'ROUTE_NOT_FOUND', message: 'Ressource introuvable.' };
      }
      set.headers['Content-Type'] = 'application/xml; charset=utf-8';
      set.headers['Cache-Control'] = CACHE_CONTROL;
      return renderSitemap(result.entries);
    });
