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
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveDescription,
  palmaresArchiveTitle,
  palmaresArchiveUnavailableMeta,
  seoPageForPath,
} from '@hexamap/shared';

// La table vit dans `packages/shared` (module pur) : le web et l'API lisent la
// même.

const INDEX = 'index, follow';
const NOINDEX = 'noindex, nofollow';

export interface SeoDescriptor {
  title: string;
  description: string;
  /** URL absolue, ou `null` quand la page ne désigne aucune originale. */
  canonical: string | null;
  /** Contenu de `meta[name=robots]`. */
  robots: string;
}

/** L'origine servie, lue au rendu : jamais une constante de build à maintenir. */
export function currentOrigin(): string {
  return typeof window === 'undefined' ? '' : window.location.origin;
}

/**
 * Une page publique : titre, description, canonique absolue et `index, follow`.
 * `path` est le chemin seul (`/rarete`) ; l'origine est concaténée ici, en un
 * seul endroit.
 */
export function publicHead(input: {
  title: string;
  description: string;
  path: string;
  origin: string;
}): SeoDescriptor {
  return {
    title: input.title,
    description: input.description,
    canonical: `${input.origin}${input.path}`,
    robots: INDEX,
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
}): SeoDescriptor {
  return {
    title: input.title,
    description: input.description ?? BRAND_DESCRIPTION,
    canonical: input.canonical ?? null,
    robots: NOINDEX,
  };
}

/**
 * Le descripteur d'un chemin, lu dans la table partagée. `null` pour
 * `/players/*` : la vitrine nomme le joueur via `playerShowcaseMeta` (partagé
 * avec le prérendu serveur), donc elle écrit son titre une fois le profil
 * chargé. Un chemin inconnu porte `noindex` — une page introuvable ne s'indexe
 * pas.
 */
export function seoForPath(pathname: string, origin: string): SeoDescriptor | null {
  if (pathname === '/players' || pathname.startsWith('/players/')) {
    return null;
  }

  // Une page géographique nomme sa région ou son département : seule la page
  // chargée peut écrire ce titre, une fois la donnée là.
  if (pathname.startsWith('/regions/') || pathname.startsWith('/departements/')) {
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
    });
  }

  const page = seoPageForPath(pathname);
  if (page === null) {
    return noindexHead({ title: 'Page introuvable — Hexamap' });
  }

  return page.indexable
    ? publicHead({
        title: page.title,
        description: page.description,
        path: pathname,
        origin,
      })
    : noindexHead({ title: page.title, description: page.description });
}

function upsertMeta(name: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (element === null) {
    element = document.createElement('meta');
    element.setAttribute('name', name);
    document.head.append(element);
  }
  element.setAttribute('content', content);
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
}
