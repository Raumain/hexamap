---
status: done
---

# Instruction: Documentation des planificateurs de l'API

## Architecture projection

> Tree of the final files. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── ✏️ aidd_docs/memory/architecture.md
├── ✏️ apps/api/src/index.ts
└── ✅ aidd_docs/tasks/2026_12/2026_12_22_maj-doc-planificateurs/phase-1.md
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Lire `apps/api/src/index.ts:20-32`, `apps/api/src/services/push-scheduler.ts:41`, `push.ts:23`, `palmares-scheduler.ts:14,17`, `auction-scheduler.ts:11,14`, `guest-cleanup-scheduler.ts:14` et `apps/api/src/env.ts:186`. | Les quatre démarrages, cadences et clés de verrou sont confirmés dans le code. | cli |
| Happy path | Lire `aidd_docs/memory/architecture.md` après modification. | La décision clé cite les quatre planificateurs (La Sonnette, Palmarès, enchères, nettoyage invités), leurs cadences et les clés `2_147_483_043`, `2_147_483_044` et `2_147_483_045` ; le nettoyage invités est indiqué sans verrou advisory. | cli |
| Edge case | Rechercher « seul travail périodique », « second travail périodique » et `pg_try_advisory_lock` dans `aidd_docs/memory/architecture.md`, `apps/api/src/index.ts` et `apps/api/src/services/guest-cleanup-scheduler.ts`. | Aucune occurrence « seul/second travail périodique » restante, aucune clé advisory dans `guest-cleanup-scheduler.ts` ; La Sonnette reste décrite comme désactivée sans paire VAPID. | cli |
| Teardown | Vérifier `git status --short` et les sorties lint/typecheck. | Arbre propre après commits, commandes vertes. | cli |

## Tasks to do

### `1)` Mettre à jour la mémoire d'architecture et les commentaires du point d'entrée

> La documentation des travaux périodiques reflète les quatre planificateurs réellement démarrés.

1. Dans `aidd_docs/memory/architecture.md:32`, remplacer la puce sur La Sonnette par une puce décrivant les quatre travaux périodiques in-process lancés uniquement par `apps/api/src/index.ts:20-32` : La Sonnette (balayage push, 60 s par défaut via `PUSH_SWEEP_INTERVAL_MS` — `env.ts:186` —, clé `2_147_483_043` — `push.ts:23` —, désactivée sans paire VAPID), Palmarès (thème de la semaine et règlements, 60 s, clé `2_147_483_044`), enchères (règlement des enchères échues, 30 s, clé `2_147_483_045`), nettoyage des invités (purge des invités inactifs depuis 72 h, 1 h, sans clé advisory — `guest-cleanup-scheduler.ts`).
2. Dans `apps/api/src/index.ts:16,22`, remplacer les commentaires « le seul travail périodique du runtime » et « le second travail périodique » par des libellés exacts sans changer le code de démarrage ni d'arrêt.
3. Vérifier avec `bun run lint` et `bun run typecheck` dans le conteneur `dev`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `aidd_docs/memory/architecture.md` liste les quatre planificateurs avec leurs cadences et clés de verrou, et ne contient plus « seul travail périodique » ; `apps/api/src/index.ts` ne contient plus « seul travail périodique » ni « second travail périodique ». |
| 1 | `bun run lint` et `bun run typecheck` passent dans le conteneur `dev`. |
