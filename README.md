# Hexamap

Monorepo du jeu de cartes à collectionner géographique français Hexamap.

## Prérequis

- Docker
- Docker Compose

Toutes les commandes Bun sont exécutées **dans un conteneur**. Aucun outil n'est requis sur la machine hôte.

## Démarrage

```sh
./scripts/bootstrap.sh
```

Le script crée `.env` si nécessaire, installe les dépendances dans le conteneur, démarre PostgreSQL, applique les migrations, puis construit et démarre l'API et le web.

**Le développement reste à deux conteneurs, par choix** : `api` (Elysia) et `web`
(serveur de développement Vite) séparés, pour conserver le HMR et le proxy `/api`
de Vite. La production fait l'inverse : **un seul conteneur** sert l'API et le SPA
construit (voir « Déploiement »). Les deux services de développement sont bâtis
depuis le `Dockerfile` racine, `target: dev`.

- Web (Vite, HMR) : http://localhost:5174
- API : http://localhost:3000
- Documentation OpenAPI : http://localhost:3000/api/docs

## Commandes (toujours via le conteneur)

```sh
docker compose --profile tools run --rm dev bun install
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose --profile tools run --rm dev bun run test
docker compose --profile tools run --rm dev bun run db:migrate
docker compose --profile tools run --rm dev bun run build
docker compose --profile tools run --rm dev bun run ci:check
```

## Vérification avant PR

```sh
docker compose --profile tools run --rm dev bun run ci:check
```

`bun run ci:check` (`scripts/ci-check.ts`) est le garde-fou local : six étapes
séquentielles, arrêt à la première en échec.

| Étape | Commande |
| :--- | :--- |
| `1/6 Documentation` | `bun run docs:check` |
| `2/6 Lint` | `biome check .` |
| `3/6 Typecheck` | `bun run typecheck` |
| `4/6 Base de données` | `bun run --cwd packages/db db:prepare` |
| `5/6 Spécifications` | `bun test packages/spec/src` |
| `6/6 Mesure de charge` | `bun test packages/spec/perf` |

La suite de spécifications tourne **toujours sur une base de test dédiée**, jamais
sur la base de développement. Le script impose `TEST_DATABASE_URL` et refuse de
démarrer dans trois cas :

1. `NODE_ENV=production` ;
2. `TEST_DATABASE_URL` absent ;
3. `TEST_DATABASE_URL` identique à `DATABASE_URL`.

```sh
# .env
TEST_DATABASE_URL=postgres://hexamap:hexamap@db:5432/hexamap_test
```

La CI GitHub (`.github/workflows/ci.yml` : `oven-sh/setup-bun@v2`, service
`postgres:16-alpine` sur `hexamap_test`, `bun install --frozen-lockfile`) exécute
directement `bun run gate` avec `GATE_NO_REEXEC=1`. La seule case à cocher de la pull
request reste la gate.

## Quality Gate

`bun run gate` (`scripts/gate.sh`) est la gate déterministe du dépôt : **exit 0 = la
modification est acceptée**, tout autre code = refusée. Elle s'arrête à la première couche
rouge, du moins cher au plus cher, et chaque couche annonce son nom (`=== gate: biome ===`)
pour qu'on sache immédiatement où ça casse.

```sh
bun run gate
```

Sans Docker lancé, elle se relance d'elle-même dans le service `dev` : les spécifications ont
besoin du réseau Docker pour résoudre l'hôte `db`. À l'intérieur du conteneur, elle tourne
directement.

| Couche | Commande | Ce qu'un échec veut dire, et quoi faire |
| :--- | :--- | :--- |
| `docs` | `bun run docs:check` | `.docs/INDEX.md` ne correspond plus au dépôt → `bun run docs:index` |
| `biome` | `biome check .` | lint, format ou ordre des imports → `bun run lint:fix`, puis **relire** le diff |
| `typecheck` | `tsc --noEmit` (+ `apps/web/tsconfig.sw.json`) | une vraie erreur de type : corriger le code, **jamais** la config |
| `madge` | `madge --circular` | un cycle d'imports : casser le cycle, pas le contourner |
| `knip` | `knip` | export/fichier/dépendance morts : supprimer, ou déclarer une entrée réelle dans `knip.json` |
| `semgrep` | `semgrep scan …` | secrets, motifs Node/React dangereux. Tourne hors du conteneur `dev` : binaire du `PATH`, sinon service Docker `semgrep`, sinon il est ignoré (voir `GATE-NOTES.md` §4) |
| `database` | `bun run --cwd packages/db db:prepare` | `TEST_DATABASE_URL` absente, ou base de test injoignable |
| `tests` | `bun test packages/spec/src --coverage` | une spécification est rouge : c'est elle qui a raison |
| `perf` | `bun test packages/spec/perf` | la mesure de charge dépasse son budget |

**Interdits.** Faire passer la gate ne se fait jamais en affaiblissant la vérification :
pas de `// biome-ignore`, `// @ts-ignore`, `// @ts-expect-error`, `as any`, pas de `strict`
désactivé, pas de seuil abaissé, pas de code supprimé pour éteindre un warning. Les seules
exclusions admises sont ponctuelles (une règle, un périmètre nommé) et **chacune est justifiée
dans [`GATE-NOTES.md`](GATE-NOTES.md)**.

`bun run ci:check` reste le garde-fou local rapide ; `bun run gate` est le sur-ensemble
(docs, lint, typecheck, cycles, code mort, secrets, base, specs, charge) et c'est lui que
la CI GitHub exécute.

## Déploiement (production)

`docker-compose.prod.yml` décrit la pile définitive : PostgreSQL et **un unique
conteneur applicatif**. L'API sert elle-même le SPA construit : `apps/web/dist` est
embarqué dans l'image sous `/app/public`. Il n'y a plus de conteneur web, plus de
Nginx, plus de proxy inverse interne. La base n'est joignable que sur le réseau
interne Docker ; seul le conteneur `api` publie un port.

| Conteneur | Image | Rôle | Port publié |
| :--- | :--- | :--- | :--- |
| `api` | `Dockerfile`, `target: prod` | API Elysia **et** SPA statique | `${WEB_HOST_PORT:-8080}` → `3000` |
| `db` | `postgres:16-alpine` | PostgreSQL | aucun (réseau `backend`, `internal: true`) |

`api` est rattaché à **deux** réseaux : `backend` (interne, pour joindre `db`) et
`public` (pour publier le port). Un rattachement au seul réseau `internal`
interdit la publication de port ; la séparation reste néanmoins réelle, `db`
n'étant jamais exposée.

### `Dockerfile` — quatre étapes

| Étape | Contenu |
| :--- | :--- |
| `deps` | manifestes des workspaces + `bun install --frozen-lockfile` |
| `dev` | image des deux services de développement (`api` et Vite `web`) |
| `build` | build API, build web, et `packages/db/src/migrate.ts` groupé en `dist-db/migrate.js` |
| `prod` | `oven/bun:alpine` ; `dist/index.js`, `db-migrate.js`, `apps/web/dist` monté en `/app/public` |

L'image finale tourne en `USER bun`, avec
`ENV WEB_DIST_DIR=/app/public SERVE_WEB=true` et un `HEALTHCHECK` doté d'un
`--start-period=30s` (le temps des migrations). Le bundle API est autonome : aucun
`node_modules` n'est copié dans l'étape `prod`.

```sh
# 1. Secrets et origine publique
cp .env.example .env
#   BETTER_AUTH_SECRET=$(openssl rand -base64 48)   # jamais « change-me »
#   POSTGRES_PASSWORD=<mot de passe unique>         # obligatoire : la pile refuse de démarrer sans
#   DATABASE_URL=postgres://hexamap:<mot de passe>@db:5432/hexamap
#   PROD_FRONTEND_URL=https://hexamap.example.com
#   PROD_APP_URL=https://hexamap.example.com
#   PROD_BETTER_AUTH_URL=https://hexamap.example.com

# 2. Démarrage (migrations appliquées par l'API)
docker compose -f docker-compose.prod.yml up -d --build
```

Les variables de production propres au frontend utilisent le préfixe `PROD_`
pour ne pas hériter des valeurs de développement de `.env` :
`PROD_FRONTEND_URL`, `PROD_APP_URL`, `PROD_BETTER_AUTH_URL`
(défaut : `http://localhost:${WEB_HOST_PORT}`).

> **Avant toute mise en production réelle** : remplacer `BETTER_AUTH_SECRET`,
> `POSTGRES_PASSWORD` et `PROD_FRONTEND_URL` (les valeurs par défaut de `.env`
> sont celles du développement local).

- Application (API + web) : http://localhost:8080 (`WEB_HOST_PORT`).
- L'API applique les migrations au démarrage (`RUN_MIGRATIONS=0` pour désactiver).
- Sonde de santé du conteneur : `GET /api/v1/health`.
- Le SPA est servi dès que `SERVE_WEB=true` **ou** `NODE_ENV=production` ;
  `WEB_DIST_DIR` (défaut `./public`) désigne le dossier des fichiers construits.
- **Cache** : `/assets/*` (noms hachés) est servi `public, max-age=31536000,
  immutable` ; `index.html` est `no-cache` ; le reste est `public, max-age=0,
  must-revalidate`. Les réponses portent un ETag **faible** `W/"<taille>-<mtime>"`
  (`If-None-Match` → `304`) : un validateur faible désigne des représentations sémantiquement
  équivalentes, ce qui est exactement le rapport gzip / identité (`.docs/01-architecture.md` §6.1).
- **CORS** : en production (`NODE_ENV=production`), seules les origines de
  `FRONTEND_URL` et de `TRUSTED_ORIGINS` obtiennent un en-tête CORS ; toute autre
  origine est refusée. `credentials: true` est nécessaire aux cookies Better Auth.
- **Cookies** : `Secure` est forcé en production. Le banc E2E l'exerce aussi
  réellement : `AUTH_COOKIE_SECURE=true`, parce que son origine est en HTTPS.

### Dokploy

`docker-compose.dokploy.yml` surcharge la pile de production pour un déploiement
Dokploy : le service `api` rejoint le réseau externe `dokploy-network` et son port
cible `3000` est réaffirmé.

## Installation (PWA)

Hexamap s'installe comme une application de bureau ou de téléphone : manifeste déclaré,
icônes générées, service worker qui précache la coquille. Le menu du navigateur propose
alors « Installer Hexamap ».

| Élément | Emplacement | Rôle |
| :--- | :--- | :--- |
| Manifeste | `apps/web/public/manifest.webmanifest` | fichier **statique** lié par `index.html` ; `vite-plugin-pwa` tourne avec `manifest: false` et ne le génère jamais |
| Icônes | `apps/web/public/icons/` | dérivées du favicon hexagonal par `apps/web/pwa-assets.config.ts` — 64, 192, 512, maskable 512, apple-touch 180 — et **versionnées** |
| Service worker | `apps/web/vite.config.ts` | `strategies: 'generateSW'`, `filename: 'sw.js'`, `registerType: 'prompt'` |
| Preuve | `packages/e2e/tests/pwa.spec.ts` | 8 cas, projet Playwright `pwa` |

Les icônes se régénèrent depuis `apps/web` : `bunx pwa-assets-generator`. Les PNG produits
sont versionnés, donc le build Docker n'a besoin d'aucun réseau.

### Installer

Une seule condition, et c'est elle qui surprend : une **origine sécurisée**.

- `http://localhost:8080` — le build de production servi par l'API : **oui**.
- Toute origine `https://` : **oui**.
- `http://<IP-LAN>:5174` — le serveur de développement Vite : **non**. Hors `localhost`,
  `http://` n'est pas un contexte sécurisé : `navigator.serviceWorker` n'existe même pas,
  et rien ne s'enregistre.

`devOptions.enabled: false` est un choix, pas un oubli : le serveur de développement ne
sert jamais de worker, sans quoi il en tournerait un à chaque rechargement à chaud.
L'installation se vérifie donc sur le build de production, ou sur n'importe quelle origine
HTTPS.

### Hors ligne

Le précache porte la **coquille** : `index.html`, les assets hachés par Vite, les polices,
les icônes et le manifeste. `html` figure dans `globPatterns` **obligatoirement** :
`navigateFallback: '/index.html'` appelle `createHandlerBoundToURL('/index.html')` et, sans
entrée de précache correspondante, Workbox lève `non-precached-url` à l'installation — le
worker ne s'active jamais et le navigateur refuse d'installer.

Un lien profond ouvert hors ligne retombe donc sur la coquille, et le routeur reprend la
main. Les blasons sont la seule ressource servie depuis une cache :
`StaleWhileRevalidate`, 200 entrées, 30 jours. Une armoirie périmée de quelques minutes
est sans conséquence.

### Ce qui n'est jamais mis en cache

**Un ticket, une case révélée et un solde ne viennent jamais d'une cache.** Cinq entrées
`NetworkOnly` couvrent `/api/` :

| Méthode | Handler | Ce qu'elle porte |
| :--- | :--- | :--- |
| `GET` | `NetworkOnly` | le ticket actif, la collection, les annonces, le solde |
| `POST` | `NetworkOnly` | **toutes** les mutations Eden : gratter une case, acheter, mettre à l'offre |
| `PUT` | `NetworkOnly` | méthode qu'Eden n'emploie pas encore : la garde est posée d'avance |
| `PATCH` | `NetworkOnly` | idem — aucune route actuelle ne doit trouver de cache si elle arrive |
| `DELETE` | `NetworkOnly` | retirer une annonce |

Une entrée Workbox ne s'applique qu'à **une seule** méthode HTTP : c'est pourquoi il y a
cinq lignes et non une. La conséquence est celle qu'on veut — hors ligne, une action
**échoue franchement** au lieu de mentir sur un état que le serveur n'a jamais confirmé.

### Mettre à jour

`skipWaiting: false` et `clientsClaim: false` : un worker neuf **attend**. Conséquence non
évidente à garder en tête — au premier chargement, `navigator.serviceWorker.controller`
vaut `null`, et la page n'est contrôlée qu'après un rechargement. L'invitation française
vit dans `apps/web/src/components/layout/pwa-update-prompt.tsx` (« Recharger » / « Plus
tard ») et n'est montée que par `app-shell.tsx`.

## Tests de bout en bout (Playwright)

Le banc E2E utilise **sa propre base** (`hexamap_e2e`, volume dédié) : il ne touche
jamais `hexamap_pgdata` ni aux référentiels importés en développement.

```sh
docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm seed
docker compose -f docker-compose.e2e.yml run --rm playwright
docker compose -f docker-compose.e2e.yml down -v
```

Le banc termine TLS sur une **bordure Caddy** (`proxy`) avec une AC interne :
l'origine du banc est `https://hexamap.test`, et Playwright lance Chrome avec
`ignoreHTTPSErrors: true` puisque cette AC n'est dans aucun trust store. Le
conteneur `api` sert l'API et le SPA derrière ce proxy ; l'alias `hexamap.test`
appartient au proxy, jamais à `api` (deux adresses DNS pour la même origine
enverraient des requêtes HTTP nues sur une origine `https`). Playwright attend que
l'`api` soit `healthy` et que la tâche `seed` soit terminée avant de démarrer.

Le banc est en HTTPS pour une raison mécanique : le service worker ne s'enregistre que
dans un **contexte sécurisé**, et c'est aussi ce qui permet d'exercer de vrais cookies
`Secure` (`AUTH_COOKIE_SECURE=true`, sans dérogation). Ce que l'application installable
précache, et ce qu'elle ne met jamais en cache, est décrit dans « Installation (PWA) ».

Le dossier `packages/e2e/tests/` contient 35 fichiers de spécification couvrant le
cœur du jeu (`core-loop`, `market-buy`, `market-sell`, `trade`, `decouverte`, `atelier`,
`tableau`, `quetes`, `palmares`, `atlas`, `seo`…). Playwright définit quatre projets :
`chromium` (par défaut), `pwa` (`pwa.spec.ts`, 8 cas d'installation et hors ligne),
`Pixel 7` et `iPhone 13` (`mobile.spec.ts`). Les sélecteurs sont orientés utilisateur
(`getByRole`, `getByLabel`) : aucun sélecteur CSS fragile.

## Inspecter la base de données

- **pgAdmin** (web) : `docker compose --profile admin up -d pgadmin` → http://localhost:5050
  Identifiants : `admin@hexamap.dev` / `hexamap` (variables `PGADMIN_DEFAULT_EMAIL` et
  `PGADMIN_DEFAULT_PASSWORD`). Le serveur « Hexamap (local) » est déjà configuré ; le mot de
  passe PostgreSQL à saisir est celui de `.env` (`hexamap` par défaut).
- **DBeaver / psql** (client local) : `postgres://hexamap:hexamap@localhost:5432/hexamap`
  (ou `127.0.0.1`). Si ton client refuse la connexion, force l'hôte à `127.0.0.1` :
  `localhost` résout parfois uniquement en `::1`, mais le port est publié sur les deux.

Ces deux accès sont publiés **sur la boucle locale uniquement** (`127.0.0.1` et `::1`), jamais sur
le LAN. `POSTGRES_BIND`, `POSTGRES_HOST_PORT` et `PGADMIN_HOST_PORT` (dans `.env`) permettent d'ajuster.

> `LOG: invalid length of startup packet` dans les logs de `db` = un client non PostgreSQL
> (navigateur, `curl`, sonde HTTP) a contacté le port 5432. PostgreSQL rejette la connexion,
> ce n'est ni un problème de Docker ni de la base.

## Données de référence (import Open Data)

L'import **n'est pas exécuté au démarrage de l'API** : c'est un batch one-shot, et les données
persistent dans le volume PostgreSQL `pgdata`. Aucun appel aux API gouvernementales n'a lieu au
runtime.

- `./scripts/bootstrap.sh` lance l'**import national complet** (régions, départements,
  communes, voies, blasons puis contours IGN), qui peut prendre plusieurs heures. Il est
  rejouable : les tables de référence sont vidées avant rechargement. `SKIP_BAN=1` et
  `SKIP_BLASONS=1` permettent de sauter les étapes longues ; un échec réseau est signalé
  sans interrompre le démarrage.
- `./dev.sh --fresh` repart d'une base vide, applique les migrations puis lance l'import
  `--lite` (Bretagne, ~20 s), sans `--if-empty`. `./dev.sh` et `./dev.sh --no-build`
  démarrent ou reconstruisent la pile sans toucher aux données.
- Import national complet, une seule fois :
  `docker compose --profile tools run --rm dev bun run scripts/import/index.ts`
- Import développement (Bretagne, ~20 s) :
  `docker compose --profile tools run --rm dev bun run scripts/import/index.ts --lite`
- Le script est idempotent (TRUNCATE des tables de référence avant insertion) ; `--if-empty`
  sort en code 0 si `ref_communes` / `ref_odonymes` sont déjà remplis.

Détail des options : [`scripts/import/README.md`](scripts/import/README.md).

## Mentions légales et Open Data

Hexamap exploite des données publiques ouvertes. Leur réutilisation est soumise à
attribution, conformément à la **Licence Ouverte v2.0 (Etalab)**.

> **Attribution obligatoire.** Les données d'adressage proviennent de la **Base Adresse
> Nationale (BAN)**, produite par l'IGN, La Poste et Etalab/DINUM, et diffusée sous
> **Licence Ouverte v2.0 (Etalab)**. Les données administratives et démographiques
> (régions, départements, communes, populations, codes officiels géographiques)
> proviennent de l'**Institut National de la Statistique et des Études Économiques
> (INSEE)**, via l'API Découpage administratif `geo.api.gouv.fr`, également diffusée sous
> **Licence Ouverte v2.0 (Etalab)**. Les contours administratifs proviennent de
> **IGN Admin Express** (Licence Ouverte v2.0). Les blasons et armoiries proviennent de
> **Wikimedia Commons** et de **Wikidata** : leurs licences sont hétérogènes
> (CC BY-SA, CC0, domaine public…) et chaque visuel conserve son auteur, sa licence et
> l'URL de sa page source (`blason_credit`).

| Donnée | Source | Licence / attribution |
| :--- | :--- | :--- |
| Régions, départements, communes, population, centroïde | [INSEE](https://www.insee.fr) via [`geo.api.gouv.fr`](https://geo.api.gouv.fr) | Licence Ouverte v2.0 (Etalab) — « © Etalab / INSEE, base des codes officiels géographiques » |
| Voies et adresses | [Base Adresse Nationale](https://adresse.data.gouv.fr) | Licence Ouverte v2.0 (Etalab) — « © Base Adresse Nationale (BAN) / IGN / Etalab » |
| Contours, formes de secours | [IGN Admin Express](https://geoservices.ign.fr) | Licence Ouverte v2.0 (Etalab) — « © IGN » |
| Blasons, armoiries | [Wikimedia Commons](https://commons.wikimedia.org) / [Wikidata](https://www.wikidata.org) | Licences Commons hétérogènes, attribution par visuel |

Hexamap n'est ni affilié à l'IGN, ni à l'INSEE, ni à Etalab. Les données sont
retraitées (normalisation, agrégation, calcul de rareté et de score) et ne doivent pas
être considérées comme une source officielle.

## Architecture

```text
apps/
  api/                Elysia + Kysely + Better Auth, exposé via Eden Treaty
  web/                React + Vite + TanStack Router/Query/Table/Form + Tailwind
packages/
  shared/             scoring, rareté, constantes partagées
  db/                 création Kysely, migrations, codegen
  spec/               tests de spécification issus du GDD
  e2e/                parcours Playwright (banc Docker dédié)
scripts/
  import/             pipeline d'import Open Data (voir scripts/import/README.md)
  ci-check.ts         garde-fou local en six étapes
  gate.sh             gate déterministe (sur-ensemble)
  docs-index.ts       génération de .docs/INDEX.md
  bootstrap.sh        amorçage complet + import national
  prod-entrypoint.sh  point d'entrée du conteneur de production
  backup*.sh          sauvegardes PostgreSQL
  e2e/Caddyfile       terminaison TLS du banc Playwright
.docs/                documentation de référence (commencer par .docs/INDEX.md)
```

### Fonctionnalités clés

- **Découverte sans compte** (`/decouverte`) : accessible hors session, elle crée une
  session Better Auth anonyme et un premier ticket invité, avec un quota de deux tickets
  sans charges et un TTL de 24 h. Les cartes obtenues sont réclamables après inscription
  ou connexion (cookie HMAC HttpOnly de 72 h, transfert idempotent), puis l'invité est
  supprimé. Migration `0037_guest_discovery` ; les bornes `GUEST_DISCOVERY_*` sont des
  réglages en base, pas des variables d'environnement. Voir `.docs/03-active-task.md`.
- **L'Atelier** (`/atelier`) : fonte des doublons de cartes. Règle, formule de score et
  économie dans `.docs/11-atelier.md` et `.docs/01-architecture.md` §2.10.
- **Le reste du cabinet** : collection, marché, tableaux, quêtes, succès, amis, palmarès,
  archives, atlas géographique, dictionnaire, boutique, guichet, souhaits et compte.

### Design system

L'interface suit un parti pris unique, **le cabinet de cartographie** : une pièce sombre où
les cartes sont des planches exposées, sur vélin, avec du laiton et de la cire.

- Les jetons (couleurs, ombres, rayons, durées, polices) vivent dans un seul bloc `@theme`
  de `apps/web/src/styles.css` — Tailwind v4 CSS-first, jamais de `tailwind.config.ts`.
- Trois familles **auto-hébergées** dans `apps/web/public/fonts/`, sans CDN : **Fraunces**
  (éditorial), **Instrument Sans** (interface), **JetBrains Mono** (données).
- La rareté est un **métal**, pas une pastille : `RARITY_ACCENT_HEX` dans
  `packages/shared/src/rarity.ts` porte les six valeurs (étain, cuivre, argent, émail, or,
  électrum) et `RARITY_LABELS` les libellés français ; `apps/web/src/lib/rarity-theme.ts`
  n'ajoute que l'initiale, l'épaisseur et l'encre du sceau.
- Quatre planches (`region-card`, `departement-card`, `commune-card`, `rue-card`) partagent le
  châssis `cards/card-shell.ts` ; la vue communale est générée de façon déterministe depuis
  le code INSEE. Budget : **≤ 18 nœuds non-SVG par planche** (les internes d'un `<svg>` ne
  comptent pas).
- Effets autorisés sur les surfaces (lumière, grain, fibre du vélin), **interdits dans les
  listes virtualisées et autour du canvas de grattage**.

La référence complète est `DESIGN_SYSTEM.md`.

## Méthode

Les tests de `packages/spec` sont la source de vérité. Une implémentation doit faire passer la spécification, jamais l'inverse.
