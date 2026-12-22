import { treaty } from '@elysia/eden';
import type { App } from '@hexamap/api/type';

// Origine de la page : les requêtes partent vers `<origine>/api/...`, donc toujours
// sur le même host et le même port que le front. En dev, Vite relaie `/api` vers l'API.
// Ne jamais passer une chaîne vide : Eden la préfixe par `https://`.
const apiBaseUrl = import.meta.env.VITE_API_URL || window.location.origin;

export const api = treaty<App>(apiBaseUrl, {
  fetch: { credentials: 'include' },
  // Le contrat déclare des chaînes ISO (`tableaux.score`, `palmares.day`…).
  // Eden les convertirait sinon en `Date` au décodage, et `day` — « 2026-12-03 » —
  // est une **date sans heure** : une `Date` rendue telle quelle casse le rendu
  // et `badgePeriodLabel` ne reconnaît plus son libellé. Le client garde donc les
  // chaînes du contrat, et `new Date(...)` aux points qui en ont besoin.
  parseDate: false,
});
