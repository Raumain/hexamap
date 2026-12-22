# Codebase Audit: architecture

Conformité aux docs de `aidd_docs/memory` globalement bonne et aucun cycle ; dettes structurelles sur le couplage route→DB et route→route, la frontière `@hexamap/api` côté web et une dérive documentaire sur les planificateurs.

- **Date**: 2026-12-22
- **Scope**: tout le codebase (`apps/api`, `apps/web`, `packages/shared`, `packages/db`, `packages/spec`, `packages/e2e`, `scripts`)
- **Health**: good
- **Findings**: 0 critical, 5 major, 2 minor

Health: `good` = no critical findings; `fair` = critical findings exist but are isolated and addressable; `poor` = systemic or widespread critical findings.

## Findings

One row per issue. Every row MUST cite a concrete `file:line`. Sort by severity (critical first). Read-only: an audit reports, it never edits code.

| Sev | Category     | Location                                   | Issue                                                                                                                                              | Suggested fix                                                                                     | Effort |
| --- | ------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------ |
| 🟡  | architecture | `apps/api/src/index.ts:13`                 | Dérive documentaire : `aidd_docs/memory/architecture.md` annonce « La Sonnette … le seul travail périodique du runtime » alors que 4 planificateurs sont démarrés (push, palmarès, enchères, nettoyage invités) | Mettre à jour le doc d'architecture (liste des planificateurs et clés de verrou)                 | S      |
| 🟡  | architecture | `apps/api/src/routes/tableaux.ts:9`        | 30 des 37 fichiers de routes importent `../db` et exécutent SQL/transactions directement (ex. transaction inline `tableaux.ts:783`) en court-circuitant la couche `services` | Déplacer les accès Kysely dans les services et laisser les routes en HTTP + validation            | L      |
| 🟡  | architecture | `apps/api/src/routes/palmares-archive.ts:5` | Couplage route→route pour les schémas TypeBox (`palmares.ts`, mais aussi `guest.ts:18`, `market.ts:22-23`, `tableaux.ts:54-55` vers `cards`/`secrets`/`tickets`) | Regrouper les schémas partagés dans un module de contrats neutre (ex. `routes/schemas`)            | S      |
| 🟡  | architecture | `apps/web/src/lib/api.ts:2`                | Frontière de package : le web importe `type App` de `@hexamap/api/app` et `auth` de `@hexamap/api/auth` (`auth.ts:1`), alors que `aidd_docs/memory/api.md` documente un export de types Eden depuis `@hexamap/api/type` | Passer par le point d'entrée de types documenté et éviter d'importer les modules internes de l'API | M      |
| 🟡  | architecture | `apps/api/src/routes/tableaux.ts:783`      | God-module de route (1066 lignes) portant orchestration, transaction, règles de score, parrainage et événements de quête (idem `services/ticket.ts`, `services/auctions.ts`) | Extraire des services spécialisés par cas d'usage                                                  | L      |
| 🟢  | architecture | `packages/shared/src/index.ts:43`          | Barrel `export *` exposant tout le domaine (≈587 déclarations exportées sur 52 fichiers) et donc des détails d'implémentation                         | Restreindre la surface publique aux symboles consommés ou exposer des sous-chemins dédiés          | M      |
| 🟢  | architecture | `apps/api/src/lib/seo-body.ts:1`           | Frontière floue entre domaine pur (`packages/shared/src/seo-body.ts`) et chargeur API homonyme mêlant SQL/cache et assemblage de page              | Renommer et séparer explicitement les responsabilités                                              | S      |

## Top actions

Highest impact first. Each action names the finding rows it resolves and, when a fix is wanted, the act-skill to hand off to (refactor, test, impeccable - the audit itself never edits code).

1. Restaurer la séparation HTTP/`services` en sortant les requêtes Kysely des routes (`routes/tableaux.ts:9`, god-modules) — hand off to `07-refactor`.
2. Découpler les contrats partagés entre routes et corriger la frontière web→`@hexamap/api` (`palmares-archive.ts:5`, `apps/web/src/lib/api.ts:2`) — hand off to `07-refactor`.
3. Réaligner `aidd_docs/memory/architecture.md` sur le runtime réel (4 planificateurs) et clarifier les homonymes `seo-body` — hand off to `10-learn`.

## Coverage

- **Scanned**: code-quality, architecture
- **Skipped**: none

Notes de couverture :
- Documents d'architecture lus et comparés au code réel : `aidd_docs/memory/architecture.md`, `codebase-map.md`, `project-brief.md`, `data.md`, `api.md`, `database.md`, `auth.md`, `design.md`.
- Vérifications outillées en lecture seule : `madge --circular` (0 cycle sur 702 fichiers), `knip` (exit 0), inspection manuelle des imports croisés (aucun `@hexamap/db`/`@hexamap/api` dans `packages/shared`, aucun import externe dans `packages/shared/src`).
- Aucun fichier de code, config, doc ou lockfile n'a été modifié.
