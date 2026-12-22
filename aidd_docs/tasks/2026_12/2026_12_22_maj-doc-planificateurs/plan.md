---
objective: "Mettre à jour la documentation d'architecture des planificateurs in-process de l'API (les quatre travaux périodiques et leurs clés de verrou) et supprimer les commentaires devenus faux dans le point d'entrée."
status: implemented
---

# Plan: Mettre à jour la doc des planificateurs de l'API

Source: issue GitHub #192 — https://github.com/Raumain/hexamap/issues/192

## Phases

| #   | Phase                        | File                         | Depends on |
| --- | ---------------------------- | ---------------------------- | ---------- |
| 1   | Documentation des planificateurs | [`phase-1.md`](./phase-1.md) | none       |

## External sources

| URL   | What it settled |
| ----- | --------------- |
| none  | Aucune source externe consultée ; le code des planificateurs et les mémoires suffisent. |

## Impact

| Category | Verdict and evidence | Handled in |
| --- | --- | --- |
| runtime | Aucun changement de comportement : seuls un fichier Markdown et des commentaires sont modifiés. Les quatre planificateurs restent démarrés par `apps/api/src/index.ts` (push, Palmarès, enchères, nettoyage invités). | phase 1 |
| regression | Aucun risque de régression fonctionnelle ; `bun run lint` et `bun run typecheck` couvrent la syntaxe des commentaires et des fichiers TypeScript. | phase 1 |
| architecture | `aidd_docs/memory/architecture.md` documente les quatre planificateurs in-process, leurs cadences, leurs clés advisory (`2_147_483_043` dans `apps/api/src/services/push.ts:23`, `2_147_483_044` dans `palmares-scheduler.ts:14`, `2_147_483_045` dans `auction-scheduler.ts:11`) et l'absence de verrou dans `guest-cleanup-scheduler.ts` pour le nettoyage des invités. | phase 1 |
| documentation | La mention « seul travail périodique du runtime » est retirée de `aidd_docs/memory/architecture.md` et des commentaires obsolètes de `apps/api/src/index.ts` ; `aidd_docs/memory/integration.md` reste centré Web Push et n'est pas modifié. | phase 1 |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Français, Biome (2 espaces, 100 colonnes, single quotes, point-virgules, trailing commas), pas de `any` (`AGENTS.md` §4). | Conventions du dépôt. |
| Ne pas modifier les fichiers générés ni créer de documentation d'état non demandée (`AGENTS.md` §7). | Seuls la mémoire d'architecture, les commentaires du point d'entrée et l'artefact de plan sont touchés. |
| Vérifications dans le conteneur `dev` (`docker compose -p hexamap ...`), sans gate ni perf (`mission`). | Isolation Docker/DB de l'audit. |

## Decisions

| Decision   | Why   |
| ---------- | ----- |
| Documenter les quatre planificateurs dans un seul point de la section « Décisions clés », avec cadence et clé de verrou. | Corrige directement l'affirmation « seul travail périodique » et donne la liste exhaustive demandée par la correction suggérée. |
| Corriger aussi les commentaires de `apps/api/src/index.ts` qui disent encore « le seul travail périodique » et « le second travail périodique ». | Ces commentaires portent la même dérive documentaire que la mémoire et contredisent les quatre démarrages du fichier. |
| Laisser `aidd_docs/memory/integration.md` inchangé. | Son passage Web Push reste exact ; aucune incohérence factuelle n'y est relevée. |
