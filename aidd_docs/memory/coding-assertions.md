# Coding Assertions

Les vérifications qui doivent passer pour que le code compte comme terminé. Minimales, rejouées après chaque changement.

## Before commit

La gate rapide. Toutes les commandes passent par Docker ; jamais `bun`, `npm`, `tsc` ni `vite` sur l'hôte.

| Order | Command | Checks |
| ----- | ------- | ------ |
| 1 | `docker compose --profile tools run --rm dev bun run lint` | `biome check .` : lint, format, ordre des imports |
| 2 | `docker compose --profile tools run --rm dev bun run typecheck` | `tsc --noEmit` sur tous les workspaces, dont le service worker |
| 3 | `docker compose --profile tools run --rm dev bun run docs:check` | `.docs/INDEX.md` à jour et budget du contexte injecté respecté |

## Before push

La gate plus lourde.

| Order | Command | Checks |
| ----- | ------- | ------ |
| 1 | `bun run gate` | gate déterministe complète, relancée dans le service `dev` : docs, biome, typecheck, madge, knip, semgrep, base de test, spécifications, charge |
| 2 | `docker compose --profile tools run --rm dev bun run ci:check` | garde-fou de la CI : docs, lint, typecheck, préparation de la base de test, spécifications, charge |

- La gate est binaire : exit 0 = modification acceptée. On ne la fait jamais passer en affaiblissant la vérification (pas d'ignore, pas de `as any`, pas de seuil abaissé, pas de `strict` désactivé) ; toute exclusion ponctuelle est justifiée dans `GATE-NOTES.md`.
- Les spécifications et la préparation de base exigent une base de test dédiée (`TEST_DATABASE_URL`), distincte de `DATABASE_URL`, et refusent `NODE_ENV=production`.
- `ci:check` est la seule case à cocher de la pull request ; la CI exécute `bun run gate`.

## Behavior

Si une correction est nécessaire, un agent par assertion en échec (par exemple typecheck / tests / règle violée sur une catégorie UI = 3 agents).
