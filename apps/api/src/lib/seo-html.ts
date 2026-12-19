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

// Un `</script>` accidentel fermerait le bloc JSON-LD : `<` est échappé en
// séquence Unicode, que le parseur JSON résout sans changer la donnée.
const escapeJsonForHtml = (value: string): string => value.replaceAll('<', '\\u003c');

const OG_IMAGE_ALT = 'Le cabinet de cartographie Hexamap';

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
}

/** Le graphe JSON-LD : `WebSite` partout, `VideoGame` sur la racine, fil d'Ariane sur /rarete. */
function jsonLd(pathname: string, origin: string): string {
  const graph: Record<string, unknown>[] = [
    { '@type': 'WebSite', name: SITE_NAME, url: `${origin}/`, inLanguage: 'fr' },
  ];

  if (pathname === '/') {
    graph.push({
      '@type': 'VideoGame',
      name: SITE_NAME,
      url: `${origin}/`,
      applicationCategory: 'Game',
      inLanguage: 'fr',
      // Le jeu est gratuit : c'est vrai, et c'est un signal d'éligibilité riche.
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    });
  }

  if (pathname === '/rarete') {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Rareté', item: `${origin}/rarete` },
      ],
    });
  }

  const payload = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
  return `<script type="application/ld+json">${escapeJsonForHtml(payload)}</script>`;
}

interface SeoHeadFields {
  title: string;
  description: string;
  indexable: boolean;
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
  // Une page `noindex` ne porte pas de canonique : les deux directives se
  // contredisent, et un moteur peut alors ignorer la seconde. Une salle privée
  // n'a aucune URL canonique à déclarer.
  const canonical = indexable ? pageUrl : null;
  const ogImage = `${options.origin}${DEFAULT_OG_IMAGE_PATH}`;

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
    `<meta property="og:image:alt" content="${escapeHtml(OG_IMAGE_ALT)}">`,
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

  tags.push(jsonLd(pathname, options.origin));

  return tags.join('\n    ');
}

// Le document du build porte un titre et une description statiques : ils
// restent le repli du fichier, mais le document **servi** ne doit en porter
// qu'un, sinon le robot lit deux titres et choisit le premier.
const TITLE_RE = /<title\b[^>]*>[\s\S]*?<\/title>/gi;
const DESCRIPTION_RE = /<meta\b[^>]*\bname=["']description["'][^>]*>/gi;
const CANONICAL_RE = /<link\b[^>]*\brel=["']canonical["'][^>]*>/gi;

/**
 * Retire les balises statiques en double, puis insère le bloc avant `</head>`.
 * Si le document n'a pas de `</head>` (fixture minimale), le bloc est préfixé.
 */
export function injectSeoHead(html: string, pathname: string, options: SeoHeadOptions): string {
  const stripped = html.replace(TITLE_RE, '').replace(DESCRIPTION_RE, '').replace(CANONICAL_RE, '');
  const block = buildSeoHead(pathname, options);

  if (/<\/head>/i.test(stripped)) {
    return stripped.replace(/<\/head>/i, () => `${block}\n  </head>`);
  }
  return `${block}\n${stripped}`;
}
