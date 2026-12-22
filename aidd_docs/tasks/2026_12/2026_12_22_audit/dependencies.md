# Codebase Audit: dependencies

Audit du pilier `dependencies` — vulnérabilités connues, licences, obsolescence, dépendances déclarées non utilisées, intégrité du lockfile et chaîne d'approvisionnement.

- **Date**: 2026-12-22
- **Scope**: tout le codebase (`package.json` racine et workspaces, `bun.lock`, `Dockerfile`, compose, CI, `node_modules/.bun`)
- **Health**: good
- **Findings**: 0 critical, 1 major, 3 minor

Health: `good` = no critical findings; `fair` = critical findings exist but are isolated and addressable; `poor` = systemic or widespread critical findings.

## Findings

One row per issue. Every row MUST cite a concrete `file:line`. Sort by severity (critical first). Read-only: an audit reports, it never edits code.

| Sev | Category | Location | Issue | Suggested fix | Effort |
| --- | --- | --- | --- | --- | --- |
| 🟡 | dependencies | `bun.lock:1078` | `bun audit --json` remonte 3 avis modérés sur des dépendances transitives de build : `glob@11.1.0` (GHSA-3g3m-2fjr-6pw4, versions vulnérables `>=9.0.0 <13.0.7`, contournement d'`AbortSignal` permettant un parcours post-timeout du système de fichiers), `minimatch@10.2.6` (GHSA-g3hv-75wg-m249, DoS par amplification `globparts`, `<11.0.1`, et GHSA-c859-jr93-m5j4, `>=7.4.0 <=11.0.7`). Ils viennent de `workbox-build@7.4.1` (`bun.lock:1614`, devDependency de `apps/web/package.json:38`), donc du pipeline de build PWA et non du runtime servi. `minimatch@5.1.9` (via `filelist`, `bun.lock:1040`) et `minimatch@11.0.12` ne sont pas dans les plages vulnérables. | Mettre à jour `workbox-build`/`vite-plugin-pwa` vers une version qui tire `glob >=13.0.7` et `minimatch >=11.0.8`, ou ajouter un `overrides` Bun ciblé sur `glob` et `minimatch` puis relancer `bun audit` et la gate. | S |
| 🟢 | dependencies | `apps/web/package.json:38` | `workbox-build` est déclaré en devDependency directe mais n'est référencé nulle part dans `apps/`, `packages/` ou `scripts/` (0 occurrence hors manifests/lockfile) : c'est un outil interne de `vite-plugin-pwa`, déjà tiré transitivement (`bun.lock:1614`). Les autres `workbox-*` déclarés (expiration, precaching, routing, strategies, window) sont bien importés par `apps/web/src/sw.ts`/`vite.config.ts`. | Retirer `workbox-build` de `apps/web/package.json` (ou l'utiliser explicitement s'il manque un appel) et vérifier avec `knip`. | S |
| 🟢 | dependencies | `Dockerfile:14` | Images de base et actions CI épinglées par tag mobile/majeur, sans digest : `oven/bun:1` (`Dockerfile:14`, `Dockerfile:66`), `postgres:16-alpine` (`compose.yml:5`, `docker-compose.prod.yml:27`), `dpage/pgadmin4:latest` (`compose.yml:91`) et `actions/checkout@v4` / `oven-sh/setup-bun@v2` (`.github/workflows/ci.yml:43,46`). Le build n'est pas reproductible et un tag réécrit en amont s'appliquerait silencieusement. | Épingler les images par digest (`image@sha256:…`) et les actions GitHub par SHA de commit ; pour `pgadmin4`, fixer une version majeure au lieu de `latest`. | S |
| 🟢 | dependencies | `apps/api/package.json:32` | Relevé de licences des 3064 paquets installés : aucune licence GPL/AGPL/UNKNOWN. À documenter pour conformité : `@img/sharp-libvips-linux-x64@1.3.5` en LGPL-3.0-or-later (`bun.lock:406`), embarqué dans l'image de production via `sharp` (`Dockerfile:58-59,81`) ; `web-push@4.0.0` en MPL-2.0 (`bun.lock:1594`) et 15 autres paquets MPL-2.0 ; `caniuse-lite` en CC-BY-4.0 (dev, `bun.lock:888`). LGPL et MPL imposent notices/licence et, pour LGPL, la possibilité de relier la bibliothèque ; CC-BY impose l'attribution. | Ajouter un fichier de licences tierces/notices dans l'image de production, conserver la liaison dynamique de libvips et documenter la conformité LGPL-3.0/MPL-2.0/CC-BY-4.0. | S |

## Top actions

1. Corriger les 3 avis `bun audit` (glob/minimatch via `workbox-build`) par montée de version ou override ciblé (finding `bun.lock:1078`) — hand-off `refactor`.
2. Retirer la dépendance directe non utilisée `workbox-build` (finding `apps/web/package.json:38`) — hand-off `refactor`.
3. Épingler images Docker et actions GitHub par digest/SHA (finding `Dockerfile:14`) — hand-off `refactor`.
4. Documenter la conformité des licences LGPL-3.0/MPL-2.0/CC-BY-4.0 (finding `apps/api/package.json:32`) — hand-off `refactor`.

## Coverage

Proves each pillar was examined. A pillar with no findings is still scanned and listed here. A pillar that could not be examined (missing tool or runtime) is listed under Skipped with the reason - never silently dropped.

- **Scanned**: dependencies
- **Skipped**: comparaison aux dernières versions publiées (`bun outdated`) non exécutée — nécessite un accès réseau au registre et aucune version « latest » n'a été inventée ; les plages déclarées sont toutes en `^` et résolues exactement dans `bun.lock`. Aucun CVE n'a été supposé hors de la sortie de `bun audit --json` (exécuté le 2026-12-22, exit 0, 3 avis modérés listés ci-dessus). Intégrité du lockfile vérifiée : `bun.lock` version 2 présent et suivi, checksums `sha512-…` présents sur les entrées (échantillon `bun.lock:123-140`, 3064 paquets), aucune dépendance `git:`, `git+`, `http(s)://`, `ssh:` ou `file:` dans le lockfile. Aucun fichier de code, configuration ou lockfile modifié.

Audit read-only : seuls les rapports `security.md` et `dependencies.md` ont été créés.
