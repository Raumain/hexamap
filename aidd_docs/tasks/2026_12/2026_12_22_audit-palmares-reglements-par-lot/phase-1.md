---
status: pending
---

# Instruction: Écrire les règlements du palmarès par opérations ensemblistes

## Architecture projection

> Tree of the final files. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── ✏️ apps/api/src/services/palmares-settlement.ts
├── ✏️ packages/spec/src/palmares-competitif.spec.ts
└── ✏️ aidd_docs/tasks/2026_12/2026_12_22_audit-palmares-reglements-par-lot/phase-1.md
```

## Test Scope

| Scenario     | Action | Observable outcome | Actor |
| ------------ | ------ | ------------------ | ----- |
| Setup        | Ouvrir le worktree sur la branche `audit/issue-220-batcher-reglements-palmares` et préparer la base `hexamap_test_audit_220` dans le conteneur `dev`. | Base migrée et prête pour les specs. | cli |
| Happy path   | Exécuter les specs ciblées `palmares-competitif.spec.ts` et `palmares-theme-settlement.spec.ts`. | Les paiements, badges, couronnes, charges et fragments sont conformes et les rejeux restent idempotents. | cli |
| Edge case    | Régler un jour avec de nombreux ex æquo du sommet. | Chaque ex æquo reçoit une ligne de grand-livre, un badge OR et le solde suit le grand-livre. | cli |
| Teardown     | Vérifier `git status --short`. | Aucun fichier modifié ou non suivi. | cli |

## Tasks to do

### `1)` Regrouper les écritures des règlements en opérations ensemblistes

> Les trois règlements n'écrivent plus le grand-livre, les badges et les couronnes gagnant par gagnant.

1. Dans `apps/api/src/services/palmares-settlement.ts`, remplacer `payLedger` par un paiement par lot : insertion multi-lignes dans `currency_ledger` avec `on conflict do nothing returning`, puis une seule mise à jour de `"user".currency` pour les lignes réellement insérées.
2. Ajouter des helpers ensemblistes pour insérer les badges (`user_badges`) en une requête et poser les couronnes (`tableau_compositions`) en une requête via une condition OR sur les couples `(user_id, signature)`.
3. Dans `settleWeekInside`, `settleThemeInside` et `settleDayInside`, remplacer les boucles par ces helpers dans la même transaction ; conserver l'ordre transactionnel (grand-livre et charges, badges, Éternel second, couronne) et n'évaluer l'Éternel second que pour le gagnant ARGENT.
4. Ajouter dans `packages/spec/src/palmares-competitif.spec.ts` un cas de règlement DAY avec plusieurs ex æquo du sommet vérifiant grand-livre, badge OR et idempotence.
5. Vérifier le formatage, le typage et les specs ciblées dans le conteneur `dev`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Un règlement n'émet plus qu'une insertion de grand-livre, une mise à jour de solde, une insertion de badges et une mise à jour de couronnes, hors charges et fragments. |
| 1 | Les rejeux et les lignes déjà présentes en conflit ne recrédient ni le solde ni les badges. |
| 1 | Les specs des règlements WEEK, THEME et DAY restent vertes, y compris paiements désactivés, minimum d'entrées et fragments thématiques. |
| 1 | La nouvelle spec DAY avec de nombreux ex æquo vérifie chaque gagnant et le second appel idempotent. |
| 1 | `bun run lint`, `bun run typecheck` et les specs ciblées passent dans le conteneur `dev`. |
