---
objective: "Les règlements WEEK, THEME et DAY du palmarès écrivent grand-livre, badges et couronnes par opérations ensemblistes dans la même transaction, sans changer leur comportement observable."
status: implemented
---

# Plan: Batcher les règlements hebdomadaire, thématique et journalier du palmarès

Source: issue GitHub #220 — https://github.com/Raumain/hexamap/issues/220

## Phases

| #   | Phase                              | File                         | Depends on |
| --- | ---------------------------------- | ---------------------------- | ---------- |
| 1   | Écritures ensemblistes des règlements | [`phase-1.md`](./phase-1.md) | none       |

## External sources

| URL   | What it settled |
| ----- | --------------- |
| none  | Aucune source externe consultée ; le dépôt et les mémoires suffisent. |

## Impact

| Category      | Verdict and evidence | Handled in |
| ------------- | -------------------- | ---------- |
| runtime       | Le nombre de requêtes par règlement diminue (insertions multi-lignes, mise à jour de solde unique, mise à jour de couronnes unique, évaluations de l'Éternel second limitées au gagnant ARGENT) ; aucune mesure de latence avant/après n'est réalisée dans cette session. | phase 1 |
| regression  | Les specs `palmares-competitif.spec.ts` et `palmares-theme-settlement.spec.ts` couvrent les paiements, badges, couronnes, charges, rejeux idempotents, ex æquo du jour et payouts désactivés (`palmares-competitif.spec.ts:884,947,975,1027`, `palmares-theme-settlement.spec.ts:384,479,584,668`) ; leur exécution sur la base de test dédiée n'est pas encore vérifiée à la rédaction du plan. | phase 1 |
| architecture | Aucun changement d'architecture : les règlements restent dans leur transaction unique et les mêmes tables sont écrites. | phase 1 |
| documentation | Aucune documentation de conception à modifier ; le contrat de règlement reste porté par `palmares-settlement.ts`. | none |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Code, commentaires et libellés en français ; Biome 2 espaces, largeur 100, single quotes, point-virgules, trailing commas, imports organisés (`AGENTS.md` §4). | Conventions du dépôt. |
| Aucun `any`, aucun `@ts-ignore`, fichiers générés non édités (`AGENTS.md` §4). | Discipline de typage du dépôt. |
| Une transaction unique par règlement ; l'insertion dans `palmares_settlements` reste la première garde d'idempotence. | Contrat existant du service `palmares-settlement.ts`. |
| Toute vérification passe par le conteneur `dev` du projet Compose `hexamap` sur la base `hexamap_test_audit_220`. | Consigne de la session d'audit. |
| Ne pas lancer `bun run gate`, `bun run ci:check` ni `packages/spec/perf` ; lancer lint, typecheck et les specs ciblées. | Consigne de la session d'audit. |

## Decisions

| Decision | Why |
| --- | --- |
| Conserver l'idempotence par `on conflict do nothing` en insertion multi-lignes et ne créditer `"user".currency` que pour les lignes de grand-livre réellement insérées (retour de `returning`). | Un rejeu ou une ligne déjà payée ne doit jamais recréditer le solde. |
| Ne conserver l'évaluation de l'Éternel second que pour le gagnant dont le badge de la semaine est `ARGENT`. | La condition exige trois semaines ARGENT consécutives ; les autres rangs ne peuvent pas la satisfaire. |
