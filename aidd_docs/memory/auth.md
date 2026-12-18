# Auth

## Authentification

- Better Auth sur Kysely/PostgreSQL (`apps/api/src/auth.ts`) ; email + mot de passe uniquement.
- Plugin anonyme pour les invités (`Invité`, domaine `invites.hexamap.test`) ; vérification d'email (`expiresIn` 1 h, `sendOnSignUp: false`) via l'outbox mail.
- Réinitialisation de mot de passe non câblée ; changement d'email et suppression de compte activés (suppression désactivable par `accountDeletionEnabled`).
- Pseudo unique insensible à la casse, validé par `validatePseudo` (`@hexamap/shared`), préfixe `invite-` refusé.
- Rate limit stocké en base (règles custom `/get-session`, `/sign-in/anonymous`).

## Autorisation

- Pas de rôles ni d'admin ; `authPlugin` (`apps/api/src/middleware/auth.ts`) protège les routes (401/403).
- Rôles de groupe (OWNER/MEMBER des Cercles) portés par le domaine ; contrôles de propriété dans les services et routes.

## Sessions

- Cookie Better Auth ; `useSecureCookies` = `AUTH_COOKIE_SECURE` sinon production.
- Origines de confiance : `FRONTEND_URL`, `APP_URL`, `BETTER_AUTH_URL`, `TRUSTED_ORIGINS`.
- Hook de création de session met à jour `last_seen_at` (échec avalé).
