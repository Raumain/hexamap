import { PALMARES_ARCHIVES_PATH } from '@hexamap/shared';
import { useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import { applySeoHead, currentOrigin, type SeoDescriptor, seoForPath } from '../lib/seo';

/**
 * Applique un descripteur au `document.head` au montage et à chaque changement
 * de valeur. `null` ne fait rien : la vitrine publie son propre descripteur une
 * fois le profil chargé, et la racine ne doit pas le lui disputer.
 */
export function useSeoHead(descriptor: SeoDescriptor | null): void {
  const title = descriptor?.title ?? null;
  const description = descriptor?.description ?? null;
  const canonical = descriptor?.canonical ?? null;
  const robots = descriptor?.robots ?? null;
  const url = descriptor?.url ?? null;
  const ogImage = descriptor?.ogImage ?? null;
  const ogImageAlt = descriptor?.ogImageAlt ?? null;

  useEffect(() => {
    if (
      title === null ||
      description === null ||
      robots === null ||
      url === null ||
      ogImage === null ||
      ogImageAlt === null
    ) {
      return;
    }
    applySeoHead({ title, description, canonical, robots, url, ogImage, ogImageAlt });
  }, [title, description, canonical, robots, url, ogImage, ogImageAlt]);
}

/**
 * Les métadonnées de la route courante, montées **une seule fois** par la
 * racine. Les titres et les directives d'indexation vivent dans `lib/seo.ts` :
 * une route n'a rien à déclarer, et une salle oubliée ne peut pas hériter d'un
 * `index` par accident — la table est explicite, et le repli est `noindex`.
 *
 * Rend `null` : ce composant n'ajoute aucun nœud au document.
 */
export function RouteSeoHead() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Une archive nomme sa période seulement après validation côté API : sa page
  // pose elle-même le descripteur (`indexable` si réglée, `noindex` sinon) une
  // fois la réponse connue, sans laisser la table décider à sa place. Une page
  // partagée de carte écrit aussi son titre après chargement (`seoForPath`
  // rend `null`).
  const descriptor = pathname.startsWith(`${PALMARES_ARCHIVES_PATH}/`)
    ? null
    : seoForPath(pathname, currentOrigin());
  useSeoHead(descriptor);
  return null;
}
