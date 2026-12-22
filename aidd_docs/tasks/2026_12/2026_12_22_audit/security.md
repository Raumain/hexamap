# Codebase Audit: security

Audit statique du pilier `security` — validation des entrées aux frontières, authentification/autorisation, secrets, injections, désérialisation, valeurs par défaut insécurisées.

- **Date**: 2026-12-22
- **Scope**: tout le codebase (apps/api, apps/web, packages, scripts, Dockerfile, compose, CI)
- **Health**: good
- **Findings**: 0 critical, 1 major, 3 minor

Health: `good` = no critical findings; `fair` = critical findings exist but are isolated and addressable; `poor` = systemic or widespread critical findings.

## Findings

One row per issue. Every row MUST cite a concrete `file:line`. Sort by severity (critical first). Read-only: an audit reports, it never edits code.

| Sev | Category | Location | Issue | Suggested fix | Effort |
| --- | --- | --- | --- | --- | --- |
| 🟡 | security | `apps/api/src/env.ts:63` | `TRUSTED_PROXIES` vaut `''` par défaut et `docker-compose.prod.yml:105` la laisse vide (`${TRUSTED_PROXIES:-}`). Derrière Traefik/Dokploy, `resolveClientIp` (`apps/api/src/lib/rate-limit.ts:228`) retourne l'IP du proxy pour tous les joueurs : tous partagent un seul seau (60 req/min en lecture, 30 en écriture, y compris le rate limit de connexion Better Auth, averti seulement en `console.warn` dans `apps/api/src/auth.ts:57`). Un client peut épuiser le quota et bloquer tout le monde (déni de service), sans pouvoir falsifier d'IP. | Exiger `TRUSTED_PROXIES` dans le compose de production pour les topologies avec reverse proxy (`docker-compose.dokploy.yml`) ou refuser le démarrage en production si la valeur est vide ; sinon documenter et vérifier le CIDR de la bordure au déploiement. | S |
| 🟢 | security | `apps/api/src/app.ts:281` | En mode développement (`isDev`), le callback CORS renvoie `true` pour toute `Origin` avec `credentials: true`, et `NODE_ENV` vaut `development` par défaut (`apps/api/src/env.ts:31`). Une instance de dev exposée au LAN ou par erreur hors dev autorise n'importe quel site à lire des réponses authentifiées (selon la politique de cookies). | Limiter les origines de dev à une liste explicite (localhost + motifs LAN configurables, jamais `return true` arbitraire avec credentials) ; conserver la liste blanche de production en l'appliquant aussi hors production. | S |
| 🟢 | security | `apps/api/src/routes/feedback.ts:111` | La route publique `GET /api/v1/feedback/images/:id` retourne une `Response` brute sans passer par `applySecurityHeaders`/`securityHeaders`, contrairement à `apps/api/src/routes/og.ts:58` et `apps/api/src/static.ts:211` (ces fichiers notent que `onAfterHandle` n'atteint pas une `Response` construite dans le handler). Elle servie avec un `Content-Type` issu du MIME déclaré par le client (`image/png`, `image/jpeg`, `image/webp` uniquement, `packages/shared/src/feedback.ts:13`), sans `X-Content-Type-Options: nosniff` ni CSP/HSTS. | Envelopper la réponse avec `securityHeaders(request, { production })` et ajouter `X-Content-Type-Options: nosniff` (ou factoriser un helper commun aux réponses brutes). | S |
| 🟢 | security | `apps/api/src/lib/rate-limit.ts:4` | Le limiteur `/api/v1` est un stockage en mémoire par processus (`createRateLimitStore`, `apps/api/src/lib/rate-limit.ts:307`) : il repart à zéro au redémarrage et chaque réplique a son propre quota. Une montée en plusieurs conteneurs ou un redémarrage fréquent contourne la limite ; le commentaire assume le mono-conteneur actuel. | Si le déploiement passe en multi-réplicas, déplacer les compteurs dans un stockage partagé (PostgreSQL/Redis) ou documenter le caractère mono-instance comme prérequis de sécurité du compose. | M |

## Top actions

1. Rendre `TRUSTED_PROXIES` explicite et vérifié pour le déploiement derrière reverse proxy (finding `apps/api/src/env.ts:63`) — hand-off `refactor`.
2. Regrouper les réponses brutes (images de signalement) derrière un helper qui pose systématiquement `securityHeaders` (finding `apps/api/src/routes/feedback.ts:111`) — hand-off `refactor`.
3. Restreindre le CORS de développement aux origines explicitement autorisées (finding `apps/api/src/app.ts:281`) — hand-off `refactor`.
4. Prévoir un stockage partagé du limiteur avant tout passage en multi-réplicas (finding `apps/api/src/lib/rate-limit.ts:4`) — hand-off `refactor`.

## Coverage

Proves each pillar was examined. A pillar with no findings is still scanned and listed here. A pillar that could not be examined (missing tool or runtime) is listed under Skipped with the reason - never silently dropped.

- **Scanned**: security
- **Skipped**: aucun sous-périmètre écarté. `semgrep scan --config p/nodejs --metrics=off --quiet apps/api/src` (semgrep local, lecture seule) exécuté, exit 0, aucun finding remonté. Vérifications manuelles : validation des entrées et schémas Elysia/TypeBox sur les routes examinées, contrôle d'accès (authPlugin, `user_id` dans les lectures sensibles), CORS/headers/CSP, SQL paramétré et `sql.raw` limité à des noms de savepoint littéraux (`apps/api/src/lib/savepoint.ts:20`, appelés depuis `apps/api/src/services/quests.ts:281,359`), injections HTML/JSON-LD échappées (`apps/api/src/lib/seo-html.ts:25,36`), absences de secrets suivis (`.env` ignoré par `.gitignore:5` et `.dockerignore`; `.env.example` ne contient que des valeurs d'exemple). Aucun fichier de code modifié.

Audit read-only : seuls les rapports `security.md` et `dependencies.md` ont été créés.
