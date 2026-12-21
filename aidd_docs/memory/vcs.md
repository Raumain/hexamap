# VCS

## Configuration

- Branche principale : `main`
- Plateforme : GitHub (`origin git@github.com:Raumain/hexamap.git`)
- Tickets : aucun tracker (GitHub Issues/Projects non utilisés) ; backlog local dans `scripts/{agents,idees,retours}/*.tsv` et `audits/ROADMAP.md` (voir `backlog.md`)
- Hooks : aucun hook git ; le plugin `.opencode/plugin/gate.ts` lance Biome après édition et rappelle `bun run gate`

## Branches

- Format observé : `type/slug` (`feat/...`, `fix/...`, `chore/...`, `docs/...`).
- Phases de campagne : préfixe `feat/phase-` suivi du numéro et du slug (voir `scripts/agents/phases.tsv`).

## Commits

- Convention : Conventional Commits en français, `type(scope): description` (souvent sans scope, ex. `docs: ...`).
- Historique avec merges de PR GitHub (`Merge pull request #...`).

## Commit Strategy

AI should auto commit: `never` (sans demande explicite).
