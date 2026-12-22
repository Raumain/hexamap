# Review: audit-palmares-reglements-par-lot

- Rounds: 1
- Started: 2026-12-22

## Round 1 · r-7e51

- Date: 2026-12-22
- By: Raumain
- Diff: `audit/wave-4...HEAD`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 5/5 met, 0 unmet, 0 unverified at runtime, 0 out of the diff

### Criteria

- [x] Un règlement n'émet plus qu'une insertion de grand-livre, une mise à jour de solde, une insertion de badges et une mise à jour de couronnes, hors charges et fragments — `apps/api/src/services/palmares-settlement.ts:78-110,113-136,139-158` ; appels uniques en WEEK `:223-254`, THEME `:333-364`, DAY `:411-428` ; seules les boucles de charges `:231-238,341-348` et de fragments `:280-283` subsistent
- [x] Les rejeux et les lignes déjà présentes en conflit ne recrédient ni le solde ni les badges — `apps/api/src/services/palmares-settlement.ts:88-109` (`returning` puis mise à jour `unnest` limitée aux lignes réellement insérées), `:134` (`on conflict do nothing` sur `user_badges`) ; rejeu vérifié par `packages/spec/src/palmares-competitif.spec.ts:1080-1090`
- [x] Les specs des règlements WEEK, THEME et DAY restent vertes, y compris paiements désactivés, minimum d'entrées et fragments thématiques — run enregistré 2026-12-22 sur HEAD `1d5aed0`, conteneur `dev`, base `hexamap_test_audit_220` : `bun test packages/spec/src/palmares-competitif.spec.ts packages/spec/src/palmares-theme-settlement.spec.ts` → 36 pass, 0 fail, 749 `expect()` calls
- [x] La nouvelle spec DAY avec de nombreux ex æquo vérifie chaque gagnant et le second appel idempotent — `packages/spec/src/palmares-competitif.spec.ts:1029-1090` : six ex æquo, delta 10 et solde crédité pour chacun, badge OR avec `source_card_id`, rejeu `settled: false`, `winners: 0`, soldes et badges inchangés ; run enregistré ci-dessus
- [x] `bun run lint`, `bun run typecheck` et les specs ciblées passent dans le conteneur `dev` — run enregistré 2026-12-22 sur HEAD `1d5aed0`, arbre propre : lint exit 0 (778 fichiers), typecheck exit 0 (shared, db, api, web, spec, e2e), specs 36 pass
