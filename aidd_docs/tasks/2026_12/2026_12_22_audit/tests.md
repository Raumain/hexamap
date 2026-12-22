---
name: audit
description: Codebase audit report template
argument-hint: N/A
---

# Codebase Audit: codebase entier (monorepo Hexamap)

Audit tests statique : couverture des chemins critiques, flakiness, équilibre de la pyramide et couplage des specs à l'implémentation.

- **Date**: 2026_12_22
- **Scope**: codebase entier (packages/spec, packages/e2e, scripts de test, configuration)
- **Health**: good
- **Findings**: 0 critical, 4 major, 1 minor

Health: `good` = no critical findings; `fair` = critical findings exist but are isolated and addressable; `poor` = systemic or widespread critical findings.

## Findings

One row per issue. Every row MUST cite a concrete `file:line`. Sort by severity (critical first). Read-only: an audit reports, it never edits code.

Severity (shared rubric across every audit pillar, so a full audit ranks consistently):
- 🔴 critical - exploitable security hole, data loss, or broken correctness. Fix now.
- 🟡 major - real debt or risk that will bite later. Fix soon.
- 🟢 minor - nit or cleanup. Fix when convenient.

Effort: `S` (under 1h), `M` (under 1d), `L` (over 1d).
Category (the audit pillar, one of): `code-quality`, `architecture`, `security`, `dependencies`, `performance`, `tests`, `ui`.

| Sev | Category | Location                                         | Issue                                                                                                                                                                                                                                                                                                                                                                                                             | Suggested fix                                                                                                                                                                                    | Effort |
| --- | -------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 🟡  | tests    | `scripts/gate.sh:202`                            | La gate exécute `bun test packages/spec/src --coverage` mais aucun seuil de couverture n'est défini (pas de `bunfig.toml` à la racine) et le rapport n'est ni archivé ni comparé : une baisse de couverture ne peut jamais faire échouer la gate.                                                                                                                                                                    | Configurer `coverageThreshold` dans `bunfig.toml` (ou vérifier le rapport dans `gate.sh`) et persister/consulter le résumé de couverture pour les fichiers critiques.                             | S      |
| 🟡  | tests    | `packages/e2e/playwright.config.ts:23`           | Pyramide déséquilibrée et suite E2E lourde : `workers: 1`, `fullyParallel: false`, 41 fichiers E2E totalisant 13 457 lignes pour 15 specs DOM unitaires (`*.dom.spec.ts`) sur 141 specs Bun ; de nombreux parcours métier/UI ne sont couverts qu'en Playwright contre la pile Docker complète (`timeout: 60_000`, `retries: 1` en CI).                                                                             | Déplacer les vérifications d'UI déterministes vers des specs DOM/unitaires rapides, garder l'E2E pour les parcours critiques, et isoler les données par worker pour permettre la parallélisation. | L      |
| 🟡  | tests    | `packages/e2e/tests/mobile.spec.ts:362`          | Attentes temporelles fixes et polling manuel dans l'E2E : `waitForTimeout(300)` ici, `waitForTimeout(120)` aux lignes 333 et 455, `atlas.spec.ts:988` (`waitForTimeout(450)`), `trade.spec.ts:76` (boucle 80 × 30 ms), `global-setup.ts:274` et `:306` (`sleep(200)`/`sleep(150)` en boucle), `fixtures/auth.ts:62` (`waitForTimeout`). Un artefact d'échec résiduel (`test-results/.../error-context.md`) montre un timeout de 60 s sur `mobile.spec.ts:322` en attente du bouton « Obtenir un ticket ». | Remplacer les sleeps par des assertions web-first (`expect(locator)`), `expect.poll` ou l'attente d'événements/réponses réseau ; supprimer le polling DOM manuel de `global-setup.ts`.             | M      |
| 🟡  | tests    | `apps/api/src/services/guest-cleanup-scheduler.ts:11` | Chemins critiques planifiés sans test : aucune occurrence de `guest-cleanup`/`startGuestCleanupScheduler` ni de `startPushScheduler` dans `packages/spec` ou `packages/e2e` (vérifié par recherche texte). Seuls `runPushSweep`, `runAuctionSweep` et `runPalmaresSweep` sont exercés ; le démarrage/arrêt, l'anti-chevauchement et la purge horaire des invités inactifs (`cleanupInactiveGuests`) ne le sont pas. | Ajouter des specs unitaires avec faux minuteurs/faux sender pour `startGuestCleanupScheduler` et `startPushScheduler` (battement, verrou local, `stop()`, tolérance aux erreurs).               | M      |
| 🟢  | tests    | `packages/spec/src/tableau-helpers.spec.ts:23`   | Couplage à l'implémentation : import profond d'un module interne via chemin relatif (`../../../apps/api/src/services/tableaux`) au lieu des exports du paquet, et `share-cache.spec.ts:40` mocke `@hexamap/api/services/share-card` par nom de module interne. Un déplacement/renommage interne casse les specs sans changement de comportement. | Passer par les exports publics (`@hexamap/api/services/*`) ou exposer une surface de test dédiée ; préférer un test d'intégration API à un `mock.module` sur un service interne.               | S      |

## Top actions

Highest impact first. Each action names the finding rows it resolves and, when a fix is wanted, the act-skill to hand off to (refactor, test, impeccable - the audit itself never edits code).

1. Rendre la couverture bloquante dans la gate (`gate.sh:202`, seuil + rapport) — hand off `06-test`.
2. Remplacer les attentes temporelles E2E par des assertions web-first (`mobile.spec.ts:362`, `atlas.spec.ts:988`, `trade.spec.ts:76`, `global-setup.ts:306`) — hand off `06-test`.
3. Tester les planificateurs et rééquilibrer la pyramide (`guest-cleanup-scheduler.ts:11`, `playwright.config.ts:23`) — hand off `06-test`.

## Coverage

Proves each pillar was examined. A pillar with no findings is still scanned and listed here. A pillar that could not be examined (missing tool or runtime) is listed under Skipped with the reason - never silently dropped.

- **Scanned**: tests
- **Skipped**: none (no coverage report artifact found in the repository and no test execution performed under the read-only constraint: no coverage tool, static inspection only; no coverage percentages reported)
