/**
 * Métadonnées de page — le propriétaire unique des titres, descriptions,
 * canoniques et directives d'indexation (I-005, `.docs/09-idees.md`).
 *
 * **Pourquoi pas `head()` de TanStack Router.** Le routeur ne monte aucun
 * `<HeadContent />` (`apps/web/src/main.tsx` ne rend que `RouterProvider`), donc
 * une option `head` n'aurait aucun effet. En monter un ferait hoister un second
 * `<title>` à côté de celui d'`index.html`, que le brief exige comme repli — et
 * `document.title` lit le premier `<title>` du document, donc le repli
 * l'emporterait. L'application est écrite ici, une fois, contre `document.head` :
 * déterministe, sans dépendre de l'ordre de fusion d'une bibliothèque.
 *
 * Aucune URL absolue n'est écrite en dur : l'origine arrive en paramètre —
 * `window.location.origin` au rendu (`currentOrigin`), et `PUBLIC_ORIGIN` côté
 * API pour `robots.txt` et `sitemap.xml`. Ce module n'importe rien : il est
 * lisible par le banc E2E, qui vérifie la table sans navigateur.
 */

import {
  BRAND_DESCRIPTION,
  DEFAULT_OG_IMAGE_PATH,
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveDescription,
  palmaresArchiveTitle,
  palmaresArchiveUnavailableMeta,
  SHARE_CARD_PATH_PREFIX,
  seoPageForPath,
} from '@hexamap/shared';

// La table vit dans `packages/shared` (module pur) : le web et l'API lisent la
// même.

const INDEX = 'index, follow';
const NOINDEX = 'noindex, nofollow';
const DEFAULT_OG_IMAGE_ALT = 'Le cabinet de cartographie Hexamap';
const ABSOLUTE_URL = /^https?:\/\//i;

export interface SeoDescriptor {
  title: string;
  description: string;
  /** URL absolue, ou `null` quand la page ne désigne aucune originale. */
  canonical: string | null;
  /** Contenu de `meta[name=robots]`. */
  robots: string;
  /** URL absolue de la page, pour `og:url`. */
  url: string;
  /** URL absolue de l'image Open Graph et Twitter. */
  ogImage: string;
  /** Texte alternatif de l'image Open Graph et Twitter. */
  ogImageAlt: string;
}

/** L'origine servie, lue au rendu : jamais une constante de build à maintenir. */
export function currentOrigin(): string {
  return typeof window === 'undefined' ? '' : window.location.origin;
}

/** Le chemin courant du navigateur, vide hors navigateur. */
function currentPathname(): string {
  return typeof window === 'undefined' ? '' : window.location.pathname;
}

/** Accepte une URL absolue ou un chemin relatif à l'origine. */
function absoluteFromOrigin(value: string, origin: string): string {
  return ABSOLUTE_URL.test(value) ? value : `${origin}${value}`;
}

/**
 * Une page publique : titre, description, canonique absolue et `index, follow`.
 * `path` est le chemin seul (`/rarete`) ; l'origine est concaténée ici, en un
 * seul endroit. `ogImage` est un chemin relatif (par défaut l'image de marque)
 * ou une URL absolue.
 */
export function publicHead(input: {
  title: string;
  description: string;
  path: string;
  origin: string;
  ogImage?: string;
  ogImageAlt?: string;
}): SeoDescriptor {
  const url = `${input.origin}${input.path}`;
  return {
    title: input.title,
    description: input.description,
    canonical: url,
    robots: INDEX,
    url,
    ogImage: absoluteFromOrigin(input.ogImage ?? DEFAULT_OG_IMAGE_PATH, input.origin),
    ogImageAlt: input.ogImageAlt ?? DEFAULT_OG_IMAGE_ALT,
  };
}

/**
 * Une page qui ne doit pas être indexée. `canonical` reste possible, mais une
 * salle derrière session ne désigne aucune originale.
 */
export function noindexHead(input: {
  title: string;
  description?: string;
  canonical?: string;
  url?: string;
  /** Chemin de la page (`/login`) : concaténé à l'origine pour `og:url`. */
  path?: string;
  /** Origine servie ; `currentOrigin()` par défaut. */
  origin?: string;
  ogImage?: string;
  ogImageAlt?: string;
}): SeoDescriptor {
  const origin = input.origin ?? currentOrigin();
  // `og:url` désigne la page courante : le chemin fourni, sinon celui du
  // navigateur ; l'origine seule ne reste qu'en dernier repli.
  const path = input.path ?? currentPathname();
  return {
    title: input.title,
    description: input.description ?? BRAND_DESCRIPTION,
    canonical: input.canonical ?? null,
    robots: NOINDEX,
    url: input.url ?? input.canonical ?? absoluteFromOrigin(path, origin),
    ogImage: absoluteFromOrigin(input.ogImage ?? DEFAULT_OG_IMAGE_PATH, origin),
    ogImageAlt: input.ogImageAlt ?? DEFAULT_OG_IMAGE_ALT,
  };
}

/**
 * Le descripteur d'un chemin, lu dans la table partagée. `null` pour
 * `/players/*` : la vitrine nomme le joueur via `playerShowcaseMeta` (partagé
 * avec le prérendu serveur), donc elle écrit son titre une fois le profil
 * chargé. `null` aussi pour `/partage/carte/*` : la carte partagée nomme son
 * lieu une fois la réponse de l'API connue. Un chemin inconnu porte `noindex`
 * — une page introuvable ne s'indexe pas.
 */
export function seoForPath(pathname: string, origin: string): SeoDescriptor | null {
  if (pathname === '/players' || pathname.startsWith('/players/')) {
    return null;
  }

  // Une carte partagée porte son propre titre, sa description et son image
  // Open Graph une fois la carte chargée (`shareCardMeta`).
  if (pathname.startsWith(SHARE_CARD_PATH_PREFIX)) {
    return null;
  }

  // Une page géographique nomme sa région, son département ou sa commune :
  // seule la page chargée peut écrire ce titre, une fois la donnée là.
  if (
    pathname.startsWith('/regions/') ||
    pathname.startsWith('/departements/') ||
    pathname.startsWith('/communes/')
  ) {
    return null;
  }

  // Une archive nomme sa période : le titre se dérive du libellé, sans requête.
  // Un libellé mal formé porte le même descripteur `noindex` que le serveur ;
  // l'existence de la période est vérifiée par la page elle-même une fois la
  // réponse du serveur connue.
  if (pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)) {
    const label = pathname.slice(PALMARES_ARCHIVES_PATH.length + 1);
    const title = palmaresArchiveTitle(label);
    const description = palmaresArchiveDescription(label);
    if (title !== null && description !== null) {
      return publicHead({ title, description, path: pathname, origin });
    }
    const unavailable = palmaresArchiveUnavailableMeta();
    return noindexHead({
      title: unavailable.title,
      description: unavailable.description,
      path: pathname,
      origin,
    });
  }

  const page = seoPageForPath(pathname);
  if (page === null) {
    return noindexHead({ title: 'Page introuvable — Hexamap', path: pathname, origin });
  }

  return descriptorForPage(page, pathname, origin);
}

/** Traduit un descripteur de la table partagée en descripteur de page. */
function descriptorForPage(
  page: NonNullable<ReturnType<typeof seoPageForPath>>,
  pathname: string,
  origin: string,
): SeoDescriptor {
  const ogFields = {
    ...(page.ogImage === undefined ? {} : { ogImage: page.ogImage }),
    ...(page.ogImageAlt === undefined ? {} : { ogImageAlt: page.ogImageAlt }),
  };

  return page.indexable
    ? publicHead({
        title: page.title,
        description: page.description,
        path: pathname,
        origin,
        ...ogFields,
      })
    : noindexHead({
        title: page.title,
        description: page.description,
        path: pathname,
        origin,
        ...ogFields,
      });
}

function upsertMetaBy(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (element === null) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.setAttribute('content', content);
}

function upsertMeta(name: string, content: string): void {
  upsertMetaBy('name', name, content);
}

function setCanonical(href: string | null): void {
  const existing = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (href === null) {
    existing?.remove();
    return;
  }

  if (existing === null) {
    const link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    link.setAttribute('href', href);
    document.head.append(link);
    return;
  }

  existing.setAttribute('href', href);
}

/**
 * Écrit le descripteur dans `document.head`. Les éléments existants sont
 * réutilisés : `index.html` porte déjà une `meta[name=description]`, qui devient
 * celle de la page au lieu de s'ajouter à elle. Appel idempotent — deux
 * applications du même descripteur laissent un seul jeu de balises.
 */
export function applySeoHead(descriptor: SeoDescriptor): void {
  if (typeof document === 'undefined') {
    return;
  }

  document.title = descriptor.title;
  upsertMeta('description', descriptor.description);
  upsertMeta('robots', descriptor.robots);
  setCanonical(descriptor.canonical);

  upsertMetaBy('property', 'og:title', descriptor.title);
  upsertMetaBy('property', 'og:description', descriptor.description);
  upsertMetaBy('property', 'og:url', descriptor.url);
  upsertMetaBy('property', 'og:image', descriptor.ogImage);
  upsertMetaBy('property', 'og:image:alt', descriptor.ogImageAlt);
  upsertMetaBy('name', 'twitter:title', descriptor.title);
  upsertMetaBy('name', 'twitter:description', descriptor.description);
  upsertMetaBy('name', 'twitter:image', descriptor.ogImage);
  upsertMetaBy('name', 'twitter:image:alt', descriptor.ogImageAlt);
}
