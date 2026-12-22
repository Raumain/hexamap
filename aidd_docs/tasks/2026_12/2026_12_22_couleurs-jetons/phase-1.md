---
status: pending
---

# Instruction: Remplacer les couleurs en dur des trois surfaces ciblées

## Architecture projection

> Tree of the final files. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── ✏️ apps/web/src/styles.css
├── ✏️ apps/web/src/components/layout/sidebar.tsx
└── ✏️ aidd_docs/tasks/2026_12/2026_12_22_couleurs-jetons/phase-1.md
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Ouvrir le worktree sur la branche dédiée. | Arbre propre, base `audit/wave-3`. | cli |
| Happy path | Rechercher les littéraux ciblés dans `sidebar.tsx` et `styles.css`. | Aucune occurrence de `rgba(198,161,91,0.18)`, `#17231d`, `#f7f0e1`, `#ece3d0`, `#e2d6bd`. | cli |
| Edge case | Lancer lint et typecheck dans le conteneur `dev`. | Les deux commandes sortent en succès. | cli |
| Teardown | Vérifier `git status --short`. | Aucun fichier modifié ou non suivi. | cli |

## Tasks to do

### `1)` Ajouter les jetons dérivés et remplacer les surfaces

> Les trois surfaces ciblées consomment des jetons du design system.

1. Dans `@theme` de `apps/web/src/styles.css`, ajouter `--color-cabinet-glow: color-mix(in oklab, var(--color-cabinet-raised) 70%, var(--color-veil));`, `--color-vellum-hi: color-mix(in oklab, var(--color-vellum) 70%, white);` et `--shadow-brass-ring: 0 0 0 2px color-mix(in oklab, var(--color-brass) 18%, transparent);`.
2. Remplacer le dégradé de `body` par `var(--color-cabinet-glow)`, `var(--color-cabinet)` et `var(--color-cabinet-sunk)`.
3. Remplacer le dégradé radial de `.vellum` par `var(--color-vellum-hi)`, `color-mix(in oklab, var(--color-vellum) 75%, var(--color-vellum-2))` et `var(--color-vellum-2)`.
4. Dans `apps/web/src/components/layout/sidebar.tsx`, remplacer `shadow-[0_0_0_2px_rgba(198,161,91,0.18)]` par `shadow-brass-ring`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les trois jetons sont définis dans `@theme` et dérivés de jetons existants sans hexadécimal ni rgba. |
| 1 | `sidebar.tsx` n'utilise plus de classe d'ombre arbitraire et utilise `shadow-brass-ring`. |
| 1 | `body` et `.vellum` n'exposent plus les littéraux de couleur ciblés. |
| 1 | `bun run lint` et `bun run typecheck` passent dans le conteneur `dev`. |
