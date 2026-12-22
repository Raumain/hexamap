# Déploiement

## Chaîne de déploiement

- CI GitHub Actions `.github/workflows/ci.yml` sur push `main` et pull_request : service PostgreSQL, `bun install --frozen-lockfile`, `bun run gate` avec `GATE_NO_REEXEC=1`.
- Déploiement : Dokploy déploie automatiquement sur push `main`, construit `Dockerfile` cible `prod`, lance `docker-compose.prod.yml` + `docker-compose.dokploy.yml` (jamais le dokploy seul) ; Traefik (labels, Let's Encrypt, `dokploy-network`) route le domaine.
- `scripts/prod-entrypoint.sh` applique les migrations si `RUN_MIGRATIONS=1` puis lance `bun /app/dist/index.js`.
- L'image `prod` embarque `/app/THIRD_PARTY_LICENSES.md` (notices et textes LGPL-3.0/MPL-2.0/CC-BY-4.0, copié tel quel par le `Dockerfile`) ; `sharp` charge dynamiquement `libvips-cpp.so.8.18.8` depuis `/app/node_modules/@img/sharp-libvips-linux-x64/lib`, liaison dynamique conservée sans liaison statique.

```mermaid
flowchart LR
    Push["push main"] --> CI["GitHub Actions · gate"]
    Push --> Dokploy["Dokploy · build Dockerfile cible prod"]
    Dokploy --> Container["Conteneur API + SPA · Traefik"]
```

## Environnements

- Dev : `./dev.sh` / `compose.yml` (API `:3000`, web `:5174`, PostgreSQL en loopback uniquement ; profils `tools` pour la gate et les commandes DB, `admin` pour pgAdmin).
- E2E : `docker-compose.e2e.yml` isolé (base `hexamap_e2e`, API cible prod, Caddy `https://hexamap.test`, seed).
- Production : conteneur unique API + SPA derrière Traefik (port conteneur 3000, `PUBLIC_ORIGIN` canonique, volumes `hexamap_prod_*`) ; signalements joueurs via `GITHUB_TOKEN` (facultatif, `503 FEEDBACK_UNAVAILABLE` sans) et `GITHUB_REPO` (défaut `Raumain/hexamap`), transmis par `docker-compose.prod.yml`. Prérequis de sécurité : une seule instance/réplique, car le limiteur `/api/v1` (`apps/api/src/lib/rate-limit.ts`) est en mémoire du processus (quota par réplique, compteurs remis à zéro au redémarrage) ; un passage multi-réplicas exige d'abord un stockage partagé (PostgreSQL/Redis).

## Publication

- Pas de tags ni de releases dans le dépôt ; déploiement = push sur `main`.
- Sauvegardes : `scripts/backup.sh` (base + volumes blasons et statut d'import) et `scripts/backup-nas.sh` (chaîne hors site SSH/rsync vers un NAS, inclut `/etc/dokploy`, rétention).

## Supervision

- Healthchecks Docker `/api/v1/health` et `/api/v1/health/db`, logs conteneur ; aucun outil externe de monitoring, d'erreurs ou d'analytics dans le dépôt.
