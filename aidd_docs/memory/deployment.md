# Deployment

Où le projet tourne et comment il est livré : CI/CD, environnements et release.

## Pipeline

- CI GitHub Actions dans `.github/workflows/ci.yml`, déclenchée sur `push` vers `main` et sur `pull_request` : job `quality` sur la dernière Ubuntu avec service `postgres:16-alpine`, installation de Bun, `bun install --frozen-lockfile`, puis `bun run gate` (avec `GATE_NO_REEXEC=1` et `TEST_DATABASE_URL` pointant le service).
- Déploiement : Dokploy, sur un VPS de production inaccessible depuis cet environnement. Le déploiement est automatique au push sur `main` ou à la fusion d'une PR sur `main`.
- L'image est construite depuis le `Dockerfile` racine, dont la cible `prod` embarque l'API groupée, le migrateur et le SPA construit.

```mermaid
flowchart LR
    Push["push ou PR"] --> CI["GitHub Actions — quality"]
    CI -->|push main / merge de PR sur main| Dokploy[Dokploy — redéploiement automatique]
    Dokploy --> Prod["VPS : conteneur api + PostgreSQL"]
```

## Environments

- **Développement** : `compose.yml` — PostgreSQL isolé sur le réseau interne `backend`, `api` exposée sur `http://localhost:3000` et Vite sur `http://localhost:5174`, service `dev` (profil `tools`) pour toutes les commandes Bun, services `semgrep` et `pgadmin` optionnels. `./scripts/bootstrap.sh` crée `.env`, installe, migre et démarre.
- **E2E** : `docker-compose.e2e.yml` — base dédiée `hexamap_e2e`, Caddy en bordure TLS sur `https://hexamap.test`, service `seed`, conteneur Playwright ; `AUTH_COOKIE_SECURE=true` y exerce de vrais cookies `Secure`.
- **Production** : `docker-compose.prod.yml` sur le VPS Dokploy — un unique conteneur `api` (cible `prod`, utilisateur non root, `HEALTHCHECK`) sert l'API et le SPA sous `WEB_DIST_DIR=/app/public`, applique les migrations au démarrage (`RUN_MIGRATIONS=0` pour désactiver) et publie le port `${WEB_HOST_PORT:-8080}` en local ; PostgreSQL n'est joignable que sur le réseau interne `backend`. `docker-compose.dokploy.yml` ajoute le réseau externe `dokploy-network` et les labels Traefik pour le TLS.
- Variables : voir `.env.example` et `README.md` ; les variables de production propres au frontend portent le préfixe `PROD_` (`PROD_FRONTEND_URL`, `PROD_APP_URL`, `PROD_BETTER_AUTH_URL`). Ne jamais consigner de valeur réelle ici.

## Release

- Une fusion dans `main` fait office de release ; elle se demande explicitement, jamais automatiquement.
- Dokploy redéploie au push ou merge sur `main` ; aucune procédure de rollback automatisée n'est documentée dans le dépôt.

## Monitoring

- Pas d'outil de supervision ou d'alerting applicatif documenté dans le dépôt.
- Sonde de santé : `GET /api/v1/health` ; le conteneur `api` porte un `HEALTHCHECK` Docker avec un délai de démarrage pour laisser passer les migrations.
- Umami est une mesure d'audience côté navigateur, pas une supervision serveur (voir `integration.md`).
