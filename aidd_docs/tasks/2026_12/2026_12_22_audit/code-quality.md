# Codebase Audit: code-quality

Dette de duplication et modules surdimensionnés dans l'API, quelques noms et constantes ambigus ; pas de code mort détecté par knip ni de cycle madge.

- **Date**: 2026-12-22
- **Scope**: tout le codebase (`apps/api`, `apps/web`, `packages/shared`, `packages/db`, `packages/spec`, `packages/e2e`, `scripts`)
- **Health**: good
- **Findings**: 0 critical, 4 major, 5 minor

Health: `good` = no critical findings; `fair` = critical findings exist but are isolated and addressable; `poor` = systemic or widespread critical findings.

## Findings

One row per issue. Every row MUST cite a concrete `file:line`. Sort by severity (critical first). Read-only: an audit reports, it never edits code.

| Sev | Category     | Location                               | Issue                                                                                                              | Suggested fix                                                                                  | Effort |
| --- | ------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------ |
| 🟡  | code-quality | `apps/api/src/routes/tableaux.ts:835`  | Sérialisation `HttpError -> { code, message }` recopiée dans 41 gestionnaires répartis sur 12 fichiers de routes    | Extraire un helper partagé (ou un hook Elysia) qui pose `set.status` et renvoie la charge      | M      |
| 🟡  | code-quality | `apps/api/src/routes/account.ts:13`    | Schéma TypeBox `errorSchema` (`code`/`message`, `additionalProperties: false`) redéclaré à l'identique dans 32 fichiers de routes | Exporter un unique schéma d'erreur depuis un module partagé de l'API                          | S      |
| 🟡  | code-quality | `apps/api/src/routes/account.ts:20`    | Constante `unauthorized` (`UNAUTHORIZED`/`Non authentifié`) recopiée dans ~28 fichiers de routes (ex. `tableaux.ts:175`, `tickets.ts:114`) | Centraliser le payload 401 dans un module partagé                                             | S      |
| 🟡  | code-quality | `apps/api/src/services/ticket.ts:1`    | God-module de 1115 lignes (aussi `services/auctions.ts:1` 996 l., `services/draw.ts:1` 898 l., `routes/tableaux.ts:1` 1066 l.) mêlant plusieurs responsabilités | Découper par cas d'usage (génération, verrouillage/grattage, expiration, scoring)             | L      |
| 🟢  | code-quality | `apps/api/src/lib/seo-body.ts:1`       | Deux modules homonymes `seo-body` : chargeur SQL+cache côté API et rendu pur côté `packages/shared/src/seo-body.ts` | Renommer le module API (ex. `seo-body-loader.ts`) pour lever l'ambiguïté                        | S      |
| 🟢  | code-quality | `apps/api/src/services/palmares-archive.ts:199` | Cast `as unknown as Record<string, string \| null>` (aussi `:223`) pour accéder dynamiquement aux colonnes de slot malgré Kysely | Typer une union explicite de colonnes de slot au lieu du cast                                 | S      |
| 🟢  | code-quality | `packages/shared/src/notifications.ts:82` | Constante `24 * 60 * 60 * 1000` réexprimée (ex. `packages/shared/src/trade.ts:22`, `apps/api/src/services/guest-discovery.ts:13-14`, `apps/web/src/routes/guichet.tsx:47`) | Exporter `DAY_MS` depuis `@hexamap/shared` et l'importer partout                             | S      |
| 🟢  | code-quality | `apps/web/src/components/ui/cards/monument-art/set-2-day.tsx:1` | Fichier de 2764 lignes (et `set-2.tsx:1` en compte 2688) concentrant un pavé de tracé SVG sans découpage           | Extraire les données de tracé dans des modules dédiés ou les générer                           | M      |
| 🟢  | code-quality | `apps/web/src/styles.css:964`          | 55 avertissements Biome persistants, dont `noDescendingSpecificity` sur `styles.css:964` et `:1147` lorsque `biome check .` est lancé | Réordonner les sélecteurs concernés et résorber la dette de warnings                           | S      |

## Top actions

Highest impact first. Each action names the finding rows it resolves and, when a fix is wanted, the act-skill to hand off to (refactor, test, impeccable - the audit itself never edits code).

1. Factoriser le motif de réponse d'erreur API (rows `tableaux.ts:835`, `account.ts:13`, `account.ts:20` : helper `HttpError`/`errorSchema`/payload 401 partagés) — hand off to `07-refactor`.
2. Découper les god-modules de l'API (`services/ticket.ts`, `services/auctions.ts`, `services/draw.ts`, `routes/tableaux.ts`) par responsabilité — hand off to `07-refactor`.
3. Nettoyer les dettes mineures (`seo-body` homonyme, cast `palmares-archive.ts`, constante `DAY_MS`, warnings Biome CSS) — hand off to `07-refactor`.

## Coverage

- **Scanned**: code-quality, architecture
- **Skipped**: none

Notes de couverture :
- Outils statiques exécutés en lecture seule : `knip` (exit 0, aucun export inutilisé), `madge --circular` (0 cycle), `biome check .` (0 erreur, 55 warnings).
- Aucun fichier de code, config, doc ou lockfile n'a été modifié.
