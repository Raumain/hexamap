# Auth

Comment fonctionnent l'identité et l'accès : authentification et autorisation.

## Authentication

- Better Auth est la seule source d'identité : configuration dans `apps/api/src/auth.ts`, montage `app.mount(auth.handler)` sur `/api/auth`, stockage Kysely/PostgreSQL.
- Inscription et connexion par e-mail et mot de passe (`emailAndPassword`) ; aucun fournisseur OAuth n'est configuré. Le pseudo est un champ utilisateur supplémentaire, validé et unique sans tenir compte de la casse ; `currency` est un champ non saisissable.
- Côté web, `apps/web/src/lib/auth.ts` crée le client Better Auth React (`createAuthClient`) avec `inferAdditionalFields` et le plugin client `anonymous`.
- Découverte sans compte : le plugin `anonymous` crée un utilisateur `isAnonymous`, avec pseudo généré préfixé `Invite-` (préfixe refusé aux inscriptions normales) et suppression automatique désactivée ; `POST /api/v1/guest/claim` transfère les cartes vers un compte enregistré puis supprime l'invité. Un cookie de réclamation signé HMAC et HttpOnly (72 h) est posé par `/api/v1/guest/state` ; un ordonnanceur horaire purge les invités inactifs après 72 h.
- Le changement d'adresse passe par un lien signé envoyé par `lib/mailer.ts` ; les messages sont écrits dans un répertoire de sortie, sans envoi réseau.

## Authorization

- Pas de rôles applicatifs : l'autorisation repose sur la session, la propriété des ressources et le groupe de routes protégé `authPlugin` (`apps/api/src/middleware/auth.ts`).
- Le groupe protégé exige une session (`401 UNAUTHORIZED`) ; un invité reçoit `403 GUEST_REGISTRATION_REQUIRED` sauf sur `/api/v1/tickets/*`, `/api/v1/guest/*` et `GET /api/v1/cards`.
- Côté web, `useSessionState()` expose `anonymous`, `authenticated` (avec `isGuest`), `loading` et `unavailable` ; la coquille redirige les invités hors des salles classiques vers `/decouverte`.
- Les origines de confiance sont explicites (`FRONTEND_URL`, `APP_URL`, `BETTER_AUTH_URL`, `TRUSTED_ORIGINS`) et partagées avec CORS ; seules les routes publiques (santé, webhook, profils et géographie publics) sont hors du groupe protégé.

## Sessions

- Sessions Better Auth stockées en base et portées par cookie ; `Secure` forcé en production (dérogation `AUTH_COOKIE_SECURE` réservée aux bancs servis en HTTP simple), `SameSite=Lax` et origines de confiance explicites.
- Le rate limiting Better Auth est persisté en base ; les plafonds de `/get-session` et de `/sign-in/anonymous` sont relevés pour éviter les 429 sur navigation normale et bornés par IP pour la création d'invité.
- La résolution d'IP cliente derrière mandataire lit `X-Forwarded-For` uniquement pour les `TRUSTED_PROXIES` déclarés ; liste vide, aucun en-tête n'est cru.
- Côté client, la session est mise en cache par TanStack Query et invalidée après connexion, inscription ou déconnexion ; les secrets et clés restent dans l'environnement, jamais dans ce fichier.
