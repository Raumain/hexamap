/**
 * Les routes clientes du SPA — l'unique liste que le serveur consulte pour
 * distinguer une vraie salle d'une URL inconnue.
 *
 * Module **pur** : aucune entrée-sortie. La liste reprend les chemins déclarés
 * par `apps/web/src/routes/*` (et donc `routeTree.gen.ts`, généré) ; toute
 * nouvelle route cliente doit être ajoutée ici, sinon l'API la servirait en 404
 * au lieu de laisser le routeur l'afficher.
 */

import { CIRCLES_ENABLED } from './circles';

/** Chemins exacts, y compris les variantes avec barre finale des routes d'index. */
const EXACT_CLIENT_ROUTES: ReadonlySet<string> = new Set([
  '/',
  '/achievements',
  '/archives/palmares',
  '/assemblage',
  '/atelier',
  '/atlas',
  '/boutique',
  '/boutique/',
  '/boutique/succes',
  ...(CIRCLES_ENABLED ? ['/cercles'] : []),
  '/collection',
  '/compte',
  '/confidentialite',
  '/decouverte',
  '/dictionnaire',
  '/dictionnaire/',
  '/friends',
  '/guichet',
  '/home',
  '/login',
  '/market',
  '/market/',
  '/market/mine',
  '/mentions-legales',
  '/mot-de-passe-oublie',
  '/palmares',
  '/patrimoine',
  '/quetes',
  '/rarete',
  '/regions',
  '/register',
  '/regles',
  '/reinitialisation',
  '/releve',
  '/souhaits',
  '/tableau',
  '/tableaux',
]);

/** Routes à un ou plusieurs segments dynamiques, chacune sur un segment non vide. */
const PARAM_CLIENT_ROUTES: readonly RegExp[] = [
  /^\/archives\/palmares\/[^/]+$/,
  /^\/card\/[^/]+$/,
  /^\/communes\/[^/]+$/,
  /^\/departements\/[^/]+$/,
  /^\/dictionnaire\/[^/]+\/[^/]+$/,
  /^\/partage\/carte\/[^/]+$/,
  /^\/players\/[^/]+$/,
  /^\/regions\/[^/]+$/,
  /^\/tickets\/[^/]+$/,
];

/** Vrai si le chemin correspond à une route cliente déclarée par le routeur. */
export function isClientRoute(pathname: string): boolean {
  return (
    EXACT_CLIENT_ROUTES.has(pathname) ||
    PARAM_CLIENT_ROUTES.some((pattern) => pattern.test(pathname))
  );
}
