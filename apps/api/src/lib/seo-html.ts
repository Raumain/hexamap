import type { SeoPageMeta } from '@hexamap/shared';
import {
  BRAND_DESCRIPTION,
  BRAND_TITLE,
  DEFAULT_OG_IMAGE_PATH,
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveDescription,
  palmaresArchiveTitle,
  palmaresArchiveUnavailableMeta,
  SITE_NAME,
  seoPageForPath,
} from '@hexamap/shared';

/**
 * Le bloc `<head>` injecté au service du repli SPA.
 *
 * Le document `index.html` du build ne connaît pas la route demandée : un robot
 * qui n'exécute pas le JavaScript n'y lirait que la marque. Ce module construit
 * donc un en-tête par chemin, à partir de la table partagée
 * (`packages/shared/src/seo-meta.ts`), et l'assemble dans le HTML servi. Il est
 * **pur** : aucune entrée-sortie, aucun `process.env` — l'origine et les clés de
 * vérification sont passées par l'appelant.
 */

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

// Un `</script>` accidentel fermerait le bloc JSON-LD : `<`, `>` et `&` sont
// échappés en séquences Unicode, que le parseur JSON résout sans changer la
// donnée. Les séparateurs de ligne U+2028/U+2029 sont échappés de même, car un
// vieux moteur JavaScript les traite comme des fins de ligne dans un littéral.
const escapeJsonForHtml = (value: string): string =>
  value
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');

const OG_IMAGE_ALT = 'Le cabinet de cartographie Hexamap';

/** Un élément ordonné d'une page de collection (`/regions`, `/archives/palmares`). */
export interface SeoCollectionItem {
  /** Libellé humain de l'élément (nom de région, titre de semaine). */
  name: string;
  /** Chemin relatif à l'origine (`/regions/53`). */
  path: string;
}

export interface SeoHeadOptions {
  /**
   * Descripteur déjà résolu par l'appelant, pour un chemin dont le titre dépend
   * de la base (une région, un département). `undefined` laisse la table
   * partagée décider ; `null` est traité comme « inconnu ».
   */
  page?: SeoPageMeta | null;
  /** Origine canonique nue (sans barre finale), lue de `PUBLIC_ORIGIN`. */
  origin: string;
  /** Jeton Search Console, s'il est configuré. */
  googleVerification?: string;
  /** Jeton Bing Webmaster Tools, s'il est configuré. */
  bingVerification?: string;
  /** Éléments ordonnés d'une page de collection (`/regions`, `/archives/palmares`). */
  collectionItems?: readonly SeoCollectionItem[];
}

const GEO_DETAIL_PATH = /^\/(?:regions|departements)\/[^/]+$/;
const COMMUNE_DETAIL_PATH = /^\/communes\/[^/]+$/;

/** Les éléments du fil d'Ariane d'une archive datée, ou `null` si non indexable. */
function archiveDetailBreadcrumb(
  pathname: string,
  origin: string,
  page: SeoPageMeta | null,
): { name: string; url: string }[] | null {
  if (page === null || page.indexable !== true) return null;
  const label = pathname.slice(PALMARES_ARCHIVES_PATH.length + 1);
  const archiveTitle = palmaresArchiveTitle(label);
  if (archiveTitle === null) return null;
  return [
    { name: 'Accueil', url: `${origin}/` },
    { name: 'Archives du Palmarès', url: `${origin}${PALMARES_ARCHIVES_PATH}` },
    {
      name: archiveTitle.replace(/^Le Palmarès — /, ''),
      url: `${origin}${pathname}`,
    },
  ];
}

/** Les éléments du fil d'Ariane d'une page géographique, ou `null` si non indexable. */
function geoDetailBreadcrumb(
  pathname: string,
  origin: string,
  page: SeoPageMeta | null,
): { name: string; url: string }[] | null {
  if (page === null || page.indexable !== true) return null;
  const home = { name: 'Accueil', url: `${origin}/` };
  const current = { name: page.breadcrumb ?? page.title, url: `${origin}${pathname}` };
  if (pathname.startsWith('/departements/')) {
    return [home, current];
  }
  return [home, { name: 'Régions', url: `${origin}/regions` }, current];
}

/** Les étapes après l'accueil pour une fiche commune (régions → région → département → commune). */
function communeDetailBreadcrumb(
  pathname: string,
  origin: string,
  page: SeoPageMeta | null,
): { name: string; url: string }[] | null {
  if (page === null || page.indexable !== true) return null;
  return [
    ...(page.breadcrumbTrail ?? []).map((step) => ({
      name: step.name,
      url: `${origin}${step.path}`,
    })),
    { name: page.breadcrumb ?? page.title, url: `${origin}${pathname}` },
  ];
}

/** Le fil d'Ariane d'un chemin, ou `null` s'il n'en a pas (ou page non indexable). */
function breadcrumbFor(
  pathname: string,
  origin: string,
  page: SeoPageMeta | null,
): Record<string, unknown> | null {
  const home = { name: 'Accueil', url: `${origin}/` };
  const archives = { name: 'Archives du Palmarès', url: `${origin}${PALMARES_ARCHIVES_PATH}` };
  let items: { name: string; url: string }[];

  if (pathname === '/rarete') {
    items = [home, { name: 'Rareté', url: `${origin}/rarete` }];
  } else if (pathname === '/regions') {
    items = [home, { name: 'Régions', url: `${origin}/regions` }];
  } else if (GEO_DETAIL_PATH.test(pathname)) {
    const geoItems = geoDetailBreadcrumb(pathname, origin, page);
    if (geoItems === null) return null;
    items = geoItems;
  } else if (COMMUNE_DETAIL_PATH.test(pathname)) {
    const communeItems = communeDetailBreadcrumb(pathname, origin, page);
    if (communeItems === null) return null;
    items = [home, ...communeItems];
  } else if (pathname === PALMARES_ARCHIVES_PATH) {
    items = [home, archives];
  } else if (pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)) {
    const archiveItems = archiveDetailBreadcrumb(pathname, origin, page);
    if (archiveItems === null) return null;
    items = archiveItems;
  } else {
    return null;
  }

  return {
    '@type': 'BreadcrumbList',
    '@id': `${origin}${pathname}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

interface SeoHeadFields {
  title: string;
  description: string;
  indexable: boolean;
}

/**
 * Le graphe JSON-LD unique : `Organization` et un seul `WebSite` partout,
 * `VideoGame` sur la racine, fil d'Ariane selon le chemin, et
 * `CollectionPage`/`ItemList` sur les pages de collection.
 */
function jsonLd(
  pathname: string,
  origin: string,
  fields: SeoHeadFields,
  page: SeoPageMeta | null,
  collectionItems: readonly SeoCollectionItem[],
): string {
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Organization',
      '@id': `${origin}/#organization`,
      name: SITE_NAME,
      url: `${origin}/`,
      logo: `${origin}/icons/pwa-512x512.png`,
      description: 'Le cabinet de cartographie : un jeu de collection de lieux réels de France.',
    },
    {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      name: SITE_NAME,
      url: `${origin}/`,
      inLanguage: 'fr',
      description: 'Collectionnez les régions, départements, communes et rues de France.',
      publisher: { '@id': `${origin}/#organization` },
    },
  ];

  if (pathname === '/') {
    graph.push({
      '@type': 'VideoGame',
      '@id': `${origin}/#game`,
      name: SITE_NAME,
      url: `${origin}/`,
      applicationCategory: 'Game',
      inLanguage: 'fr',
      publisher: { '@id': `${origin}/#organization` },
      // Le jeu est gratuit : c'est vrai, et c'est un signal d'éligibilité riche.
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    });
  }

  const breadcrumb = breadcrumbFor(pathname, origin, page);
  if (breadcrumb !== null) graph.push(breadcrumb);

  if (pathname === '/regions' || pathname === PALMARES_ARCHIVES_PATH) {
    graph.push({
      '@type': 'CollectionPage',
      '@id': `${origin}${pathname}#collection`,
      url: `${origin}${pathname}`,
      name: fields.title,
      description: fields.description,
      isPartOf: { '@id': `${origin}/#website` },
      mainEntity: {
        '@type': 'ItemList',
        '@id': `${origin}${pathname}#list`,
        numberOfItems: collectionItems.length,
        itemListElement: collectionItems.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.name,
          url: `${origin}${item.path}`,
        })),
      },
    });
  }

  const payload = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
  return `<script type="application/ld+json">${escapeJsonForHtml(payload)}</script>`;
}

/**
 * Le titre, la description et l'indexabilité d'un chemin. Une archive du
 * Palmarès nomme sa période à partir du libellé ; un libellé invalide ou une
 * période signalée absente (`page` `noindex`) retombe sur le descripteur
 * « Archive introuvable », jamais sur un titre indexable.
 */
function resolveSeoHeadFields(pathname: string, page: SeoHeadOptions['page']): SeoHeadFields {
  const archiveLabel = pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)
    ? pathname.slice(PALMARES_ARCHIVES_PATH.length + 1)
    : null;
  const archiveTitle = archiveLabel === null ? null : palmaresArchiveTitle(archiveLabel);
  const archiveDescription =
    archiveLabel === null ? null : palmaresArchiveDescription(archiveLabel);
  const unavailable =
    archiveLabel !== null &&
    (archiveTitle === null || archiveDescription === null || page?.indexable === false)
      ? palmaresArchiveUnavailableMeta()
      : null;
  if (unavailable !== null) {
    return {
      title: unavailable.title,
      description: unavailable.description,
      indexable: false,
    };
  }
  return {
    title: archiveTitle ?? page?.title ?? BRAND_TITLE,
    description: archiveDescription ?? page?.description ?? BRAND_DESCRIPTION,
    indexable: page?.indexable ?? false,
  };
}

/**
 * Le bloc complet, sans les balises `<head>`. Un chemin inconnu ou une salle
 * derrière session reçoit `noindex, nofollow` : on n'indexe jamais une salle
 * privée.
 */
export function buildSeoHead(pathname: string, options: SeoHeadOptions): string {
  const page = options.page === undefined ? seoPageForPath(pathname) : options.page;
  const { title, description, indexable } = resolveSeoHeadFields(pathname, page);
  const pageUrl = `${options.origin}${pathname}`;
  // Une page `noindex` ne porte pas de canonique par défaut : les deux
  // directives se contredisent, et un moteur peut alors ignorer la seconde.
  // Une page partageable non listée peut explicitement désigner son original
  // (`canonical: true`) tout en restant `noindex, nofollow`.
  const canonical = indexable || page?.canonical === true ? pageUrl : null;
  const ogImage = `${options.origin}${page?.ogImage ?? DEFAULT_OG_IMAGE_PATH}`;
  const ogImageAlt = page?.ogImageAlt ?? OG_IMAGE_ALT;

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    ...(canonical === null ? [] : [`<link rel="canonical" href="${escapeHtml(canonical)}">`]),
    `<meta name="robots" content="${indexable ? 'index, follow' : 'noindex, nofollow'}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">`,
    '<meta property="og:locale" content="fr_FR">',
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}">`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${escapeHtml(ogImageAlt)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}">`,
  ];

  if (options.googleVerification) {
    tags.push(
      `<meta name="google-site-verification" content="${escapeHtml(options.googleVerification)}">`,
    );
  }
  if (options.bingVerification) {
    tags.push(`<meta name="msvalidate.01" content="${escapeHtml(options.bingVerification)}">`);
  }

  tags.push(
    jsonLd(
      pathname,
      options.origin,
      { title, description, indexable },
      page ?? null,
      options.collectionItems ?? [],
    ),
  );

  return tags.join('\n    ');
}

// Le document du build porte un titre, une description et un JSON-LD statiques :
// le document **servi** ne doit en porter qu'un de chaque, sinon le robot lit
// deux titres — ou deux graphes — et choisit le premier.
const TITLE_RE = /<title\b[^>]*>[\s\S]*?<\/title>/gi;
const DESCRIPTION_RE = /<meta\b[^>]*\bname=["']description["'][^>]*>/gi;
const CANONICAL_RE = /<link\b[^>]*\brel=["']canonical["'][^>]*>/gi;
const JSON_LD_RE = /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi;

/**
 * Retire les balises statiques en double (dont les blocs JSON-LD), puis insère
 * le bloc avant `</head>`. Si le document n'a pas de `</head>` (fixture
 * minimale), le bloc est préfixé.
 */
export function injectSeoHead(html: string, pathname: string, options: SeoHeadOptions): string {
  const stripped = html
    .replace(TITLE_RE, '')
    .replace(DESCRIPTION_RE, '')
    .replace(CANONICAL_RE, '')
    .replace(JSON_LD_RE, '');
  const block = buildSeoHead(pathname, options);

  if (/<\/head>/i.test(stripped)) {
    return stripped.replace(/<\/head>/i, () => `${block}\n  </head>`);
  }
  return `${block}\n${stripped}`;
}

// La coquille du build porte `<div id="root"></div>` ; l'espacement est toléré
// pour qu'un changement de gabarit ne casse pas silencieusement l'injection.
const ROOT_PATTERN = /<div id="root">\s*<\/div>/i;

/**
 * Insère le fragment **à l'intérieur** de `#root`. React monte par
 * `createRoot`, pas `hydrateRoot` : il efface ce contenu au démarrage. C'est un
 * prérendu pour les robots, pas une hydratation.
 *
 * Un fragment absent ou un motif introuvable rend le HTML inchangé : le SEO
 * dégradé ne casse jamais la page.
 */
export function injectSeoBody(html: string, fragment: string | null): string {
  if (fragment === null || fragment.length === 0) return html;
  return html.replace(ROOT_PATTERN, `<div id="root">${fragment}</div>`);
}
