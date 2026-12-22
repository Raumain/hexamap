# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Hexamap — image applicative unique (API Elysia + SPA React compilée).
#
# `deps`   : installation des dépendances (cache Docker partagé par tous les stades).
# `dev`    : cible utilisée par `compose.yml` pour `api` ET `web` (code monté en
#            volume, rechargement Bun / Vite ; `web` surcharge la commande).
# `build`  : compilation de l'API, de la SPA et du script de migration.
# `prod`   : image finale, minimale, sans code source ni outillage de build.
#            Un seul conteneur sert l'API et les fichiers statiques du web.
# ---------------------------------------------------------------------------

FROM oven/bun:1@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS deps
WORKDIR /app

COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/spec/package.json packages/spec/package.json
COPY packages/e2e/package.json packages/e2e/package.json
COPY scripts/import/package.json scripts/import/package.json
RUN bun install --frozen-lockfile

COPY . .

# --------------------------------------------------------------------------
# Développement local (compose.yml) : code monté en volume.
# Ce stade sert les deux services : `api` garde la CMD par défaut, `web`
# remplace la commande par le serveur Vite (`--host 0.0.0.0`).
# --------------------------------------------------------------------------
FROM deps AS dev
RUN chmod +x scripts/docker-entrypoint.sh
# Points de montage des volumes `blasons` et `importstatus` : créés au build avec
# les droits du runtime (UID/GID 1000, cf. compose) pour que les volumes soient
# inscriptibles dès leur première initialisation (copy-up Docker).
RUN mkdir -p /data/blasons /data/import-status && chown 1000:1000 /data/blasons /data/import-status
ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]
CMD ["bun", "run", "--cwd", "apps/api", "dev"]

# --------------------------------------------------------------------------
# Compilation : bundle autonome et SPA statique (aucune dépendance à installer
# au runtime).
# --------------------------------------------------------------------------
FROM deps AS build
RUN bun run --cwd apps/api build
# La SPA est compilée dans `apps/web/dist`, copiée en `./public` dans l'image prod.
RUN bun run --cwd apps/web build
# Script de migration embarqué : même bundle, pas besoin des sources TS en prod.
RUN bun build packages/db/src/migrate.ts --outdir apps/api/dist-db --target bun
# Outil d'opérateur embarqué : rattrapage des scores de rénovation (jamais au démarrage).
RUN bun build apps/api/src/scripts/backfill-renovation.ts --outdir apps/api/dist-db --target bun
# Le bundle de sharp garde des `require()` dynamiques vers les modules natifs
# `@img/sharp-linux-*` et `@img/sharp-libvips-linux-*` : on isole les binaires
# résolus (glibc, produits par `deps`) pour les copier dans l'image finale.
RUN mkdir -p /app/prod-node-modules \
  && cp -RL /app/node_modules/.bun/node_modules/@img /app/prod-node-modules/@img

# --------------------------------------------------------------------------
# Production : un seul conteneur, à la fois API et serveur de la SPA.
# Base glibc (`oven/bun:1`) et non Alpine : les binaires précompilés de sharp
# installés au stade `deps` sont liés à glibc (les variantes musl diffèrent).
# --------------------------------------------------------------------------
FROM oven/bun:1@sha256:01967713f1169462f5d7a800801b3371a1061262bb44b9425a9049cee5d8eed8 AS prod
WORKDIR /app

# `SERVE_WEB` active le service des fichiers statiques ; `WEB_DIST_DIR` pointe
# vers la SPA copiée ci-dessous.
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST_DIR=/app/public \
    SERVE_WEB=true

# L'application est bundlée : seuls les binaires natifs de sharp restent
# nécessaires dans `node_modules` (les polices TTF, elles, sont copiées plus bas).
COPY --from=build --chown=bun:bun /app/apps/api/dist/index.js ./dist/index.js
COPY --from=build --chown=bun:bun /app/apps/api/dist-db/migrate.js ./db-migrate.js
COPY --from=build --chown=bun:bun /app/apps/api/dist-db/backfill-renovation.js ./backfill-renovation.js
COPY --from=build --chown=bun:bun /app/prod-node-modules ./node_modules
# Polices TTF lues au runtime par le rendu Open Graph (`opentype.js`).
COPY --from=build --chown=bun:bun /app/apps/api/assets ./assets
# Sortie Vite : servie par l'API sous `/`.
COPY --from=build --chown=bun:bun /app/apps/web/dist ./public
COPY --chown=bun:bun scripts/prod-entrypoint.sh ./prod-entrypoint.sh
# Notices et textes des licences tierces (LGPL, MPL, CC-BY).
COPY --chown=bun:bun THIRD_PARTY_LICENSES.md ./THIRD_PARTY_LICENSES.md

# Volume `blasons` en lecture seule côté API.
RUN mkdir -p /data/blasons \
  && chown -R bun:bun /app /data/blasons \
  && chmod +x /app/prod-entrypoint.sh

USER bun
EXPOSE 3000

# Sonde sur la route publique : n'exige ni curl ni wget dans l'image.
# `start-period` à 30 s : les migrations s'exécutent sur ce même conteneur avant
# l'écoute du port, et peuvent dépasser 15 s sur une base déjà peuplée.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "const res = await fetch('http://127.0.0.1:3000/api/v1/health'); process.exit(res.ok ? 0 : 1)"]

ENTRYPOINT ["/app/prod-entrypoint.sh"]
CMD ["bun", "/app/dist/index.js"]
