# Assertions de code

Les contrôles qui doivent passer pour qu'un changement compte comme terminé. Minimaux, lancés après chaque changement.

## Avant commit

La gate rapide.

| Ordre | Commande | Vérifie |
| --- | --- | --- |
| 1 | `bun run lint` | Biome check |
| 2 | `bun run typecheck` | shared → db → api → web → spec → e2e |

## Avant push

La gate plus lourde.

| Ordre | Commande | Vérifie |
| --- | --- | --- |
| 1 | `bun run gate` | semgrep, biome, tsc + tsconfig SW, madge circular, knip, `db:prepare` sur `TEST_DATABASE_URL`, specs avec coverage, perf |

- La gate relance dans Docker `dev` sauf `GATE_NO_REEXEC=1` ; elle refuse `NODE_ENV=production` et `TEST_DATABASE_URL` absente ou égale à `DATABASE_URL`.
- `bun run ci:check` existe mais la CI exécute `bun run gate`.

## Comportement

I fix is needed, spawn 1 agent per assertion to fix (e.g typechecking / tests / rules violated on category UI = 3 agents).
