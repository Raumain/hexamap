---
status: done
---

# Instruction: Réglage sonore : intitulé et textes simples

## Architecture projection

```txt
.
├── apps/web/src/content/account.ts          ✏️ modify  (titre, description, libellé et aide du son)
├── packages/e2e/tests/account.spec.ts       ✏️ modify  (libellé « Son des révélations », bascule)
├── .docs/03-active-task.md                  ✏️ modify  (statut)
├── .docs/08-journal.md                      ✏️ modify  (entrée de session)
└── .docs/INDEX.md                           ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Compte E2E authentifié, ouvrir `/compte` | La section affiche le titre « Son des révélations » et une description courte compréhensible ; l'ancien titre « Préférences d'affichage » n'est plus présent | browser |
| Happy path | Cocher puis décocher le réglage sonore, recharger la page | La case reste associée à un libellé clair et à son aide ; l'état est conservé dans le navigateur après rechargement | browser |
| Edge case | Naviguer au clavier sur `/compte` à 390 px et 320 px | La case est atteignable, nommée par son libellé, avec une aide reliée (`aria-describedby`), cible ≥ 44 px et aucun débordement horizontal | browser |
| Teardown | Restaurer `localStorage` du réglage sonore | Préférence de test rendue à son état initial | browser |

## Tasks to do

### `1)` Réécrire les libellés du réglage sonore

> Nommer la section pour ce qu'elle règle et retirer le jargon technique.

1. Dans `apps/web/src/content/account.ts` (`ACCOUNT_ROOM.preferences`), remplacer `title: 'Préférences d’affichage'` par `title: 'Son des révélations'` (ou formulation équivalente validée), et réécrire `description` en une phrase simple indiquant que ce réglage reste sur l'appareil.
2. Simplifier `soundLabel` et `soundHint` : libellé compréhensible (« Jouer un son lors des révélations »), aide courte sans termes techniques (« Un court son accompagne l'ouverture d'un ticket ou d'une Pépite. Désactivé par défaut. »), sans promesse de comportement nouvelle.
3. Vérifier que `apps/web/src/components/account/account-section.tsx` (`RevealSoundToggle`) relie bien le libellé et l'aide (`aria-describedby`), et qu'aucun autre libellé, doc ou test ne cite encore « Préférences d'affichage ».

### `2)` Vérifier le comportement et le parcours

> S'assurer que le renommage ne change ni la persistance ni l'accessibilité.

1. Conserver le stockage local existant du son (mêmes clés et fonctions `lib/scratch-audio`) et le comportement désactivé par défaut.
2. Ajouter ou compléter dans `packages/e2e/tests/account.spec.ts` un cas qui ouvre `/compte`, vérifie le nouveau titre et l'absence de l'ancien, contrôle la présence du libellé/l'aide, bascule la case et vérifie la persistance après rechargement, puis remet l'état initial.
3. Rejouer `packages/e2e/tests/account.spec.ts`, `mobile.spec.ts`, `design-system.spec.ts` et les specs ciblées, ainsi que lint/typecheck/docs:check dans Docker.

### `3)` Documenter la phase

> Garder la carte de tâche et le journal à jour sans alourdir le contexte injecté.

1. Mettre à jour `.docs/03-active-task.md` et `.docs/08-journal.md` (décision de nommage et simplification des textes).
2. Régénérer `.docs/INDEX.md` via `bun run docs:index` et vérifier `docs:check` et le budget de contexte.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | La section ne s'appelle plus « Préférences d'affichage » et ses textes sont courts, clairs et sans jargon ; le libellé et l'aide restent accessibles. |
| 2 | La bascule sonore conserve son comportement et sa persistance locale, vérifiés par le test E2E ciblé ; 390/320 px sans débordement. |
| 3 | La documentation et le journal mentionnent le nouveau nom ; `docs:check` est vert. |
