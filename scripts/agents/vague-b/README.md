# Vague B — outillage de lancement

Runner dédié à la vague B du roadmap Hexamap : rattrapage des règles, de l'argent et de la
récupération du joueur. Il remplace, pour cette vague, l'ancien runner `scripts/agents/run.sh`
(conservé intact) par un graphe plus simple en **couches** : les phases d'une même couche
tournent en parallèle dans leurs worktrees respectifs, et une couche ne démarre qu'après
l'intégration verte de la précédente.

- `plan.tsv` — le plan (13 phases B11 à B23, dont B17 marquée `skipped`).
- `run.sh` — le runner (préflight, worktrees, sessions, état, intégration, reprise).
- `ask.sh` — le canal de questions humaines d'une session vers le tableau de bord.
- `dashboard.ts` — le tableau de bord local (lit l'état TSV et les questions/réponses).
- `prompts/` — `_commun.md` (préambule) et un brief par phase `<PHASE>.md`.

## Graphe et couches

```
Couche 1 (parallèle) : B11 B12 B14 B15 B16 B19 B20 B22 ──┐
                                                          ▼
                                            agents/vague-b-1
                                                          │
Couche 2 (parallèle) : B13 B18 B21 B23 ───────────────────┴──▶ agents/vague-b-2
```

Toutes les branches de la couche 1 partent de `BASE` (défaut `feat/vague-b-orchestration`).
Les branches de la couche 2 partent de la branche d'intégration de la couche 1
(`agents/vague-b-1`), qui contient déjà toutes ses phases fusionnées et vérifiées.

La séparation en deux couches est dictée par les fichiers partagés entre phases — deux
phases qui modifient le même fichier ne doivent pas tourner en parallèle, sinon leurs
branches entrent en conflit à l'intégration :

- **B12 ↔ B13** : `decouverte.tsx` (couche 1 puis couche 2).
- **B11 ↔ B21** : `routes/tableaux.ts` (couche 1 puis couche 2).
- **B22 ↔ B23** : `app.ts` (couche 1 puis couche 2).
- **B16 ↔ B20 ↔ B18** : `migrator.ts` / `migrations` (B20 en couche 1 réserve
  `0045_ticket_seed`, B16 a pris `0046_equilibrage_atelier` renumérotée à l'intégration,
  B18 en couche 2 réserve `0047_completion_tiers`).

B17 (`ecus-sans-changement`) n'a ni couche ni branche : statut `skipped`, décision produit
déjà tranchée. Le runner la signale comme ignorée dans l'état et le bilan, sans lancer de
session.

## Commandes

Depuis la racine du dépôt, sur la branche `feat/vague-b-orchestration` :

```bash
# 1. Vérifier le plan sans rien créer ni écrire (aucun état, log, base ni worktree).
scripts/agents/vague-b/run.sh --dry-run

# 2. Lancer toute la vague (couche 1 en parallèle, intégration, puis couche 2).
scripts/agents/vague-b/run.sh

# 3. Reprendre après un échec, un conflit ou une interruption.
scripts/agents/vague-b/run.sh --resume

# 4. Restreindre à une couche ou une phase.
scripts/agents/vague-b/run.sh --layer 1
scripts/agents/vague-b/run.sh --phase B16

# 5. Après succès total, ne pas conserver les worktrees de phase.
scripts/agents/vague-b/run.sh --cleanup
```

Options : `--dry-run`, `--resume`, `--layer N`, `--phase Bxx`, `--keep-worktrees` (défaut :
les worktrees de phase restent pour permettre la reprise), `--cleanup` (les supprime après
succès total), `-h/--help`.

Variables surchargeables :

| Variable | Défaut |
| --- | --- |
| `PLAN` | `scripts/agents/vague-b/plan.tsv` |
| `PROMPTS` | `scripts/agents/vague-b/prompts` |
| `BASE` | `feat/vague-b-orchestration` |
| `WAVE_PREFIX` | `agents/vague-b` |
| `WT_ROOT` | `$ROOT/../hexamap-vague-b/worktrees` |
| `LOGDIR` | `$ROOT/../hexamap-vague-b-logs` |
| `STATE_FILE` | `$LOGDIR/state.tsv` |
| `QA_DIR` | `$LOGDIR/questions` |
| `COMPOSE_PROJECT` | `hexamap` |
| `SESSION_TIMEOUT` | `10800` (secondes) |
| `MAX_PARALLEL` | `12` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` | `hexamap` / `hexamap` |

Le runner écrit un état en ajout pur dans `$STATE_FILE` :
`epoch<TAB>phase<TAB>step<TAB>status<TAB>detail` (`queued`, `running`, `done`, `failed`,
`skipped`). Les événements d'intégration utilisent le pseudo-phase `layer-<n>`. Chaque
session a son journal `$LOGDIR/session-<PHASE>.log`, son prompt composé
`$LOGDIR/prompt-<PHASE>.md`, et l'intégration de la couche `n` son journal
`$LOGDIR/integration-layer-<n>.log`.

Une phase n'est acceptée que si la session sort en 0, produit au moins un nouveau commit
au-delà du parent de couche et laisse son worktree propre. Sinon la session est marquée
`failed`, les autres sessions de la couche sont attendues, et le runner s'arrête en code 1
sans rien supprimer.

## Tableau de bord

Le tableau de bord compagnon lit les mêmes fichiers que le runner :

```bash
STATE_FILE="$PWD/../hexamap-vague-b-logs/state.tsv" \
QA_DIR="$PWD/../hexamap-vague-b-logs/questions" \
LOGDIR="$PWD/../hexamap-vague-b-logs" \
DASHBOARD_PORT=7777 \
bun scripts/agents/vague-b/dashboard.ts
```

Il écoute uniquement sur `127.0.0.1` (défaut `http://127.0.0.1:7777`) et affiche
l'avancement des phases et des couches, les journaux de session, ainsi que les questions
humaines en attente et leurs réponses.

## Questions humaines (`ask.sh`)

Une session qui a besoin d'une décision produit appelle `scripts/agents/vague-b/ask.sh` :

```bash
scripts/agents/vague-b/ask.sh B16 "Quelle fourchette de prix pour l'atelier ?"

printf 'Peut-on supposer la spec A2 disponible ?\n' | scripts/agents/vague-b/ask.sh B23
```

Le runner exporte `VAGUE_B_QA_DIR` et `VAGUE_B_PHASE` dans chaque session (hors runner,
`ask.sh` retombe sur `<racine>/../hexamap-vague-b-logs/questions`). `ask.sh` dépose
`$QA_DIR/pending/<id>.json` de façon atomique, attend `$QA_DIR/answers/<id>.txt` (poll 1 s),
puis imprime `Réponse humaine :` suivi de la réponse sur stdout. La session reste bloquée
tant que l'humain n'a pas répondu via le tableau de bord.

## Reprise après échec ou conflit

- **Session en échec** : le worktree de la phase et son journal sont conservés. Inspecter
  `$LOGDIR/session-<PHASE>.log` et le worktree (`$WT_ROOT/phase-<PHASE>`), corriger
  éventuellement à la main (les fichiers non commités sont conservés), puis relancer
  `scripts/agents/vague-b/run.sh --resume`. Une phase dont la branche a déjà > 0 commit
  au-delà du parent et dont le worktree est propre (ou absent) n'est pas relancée : elle est
  marquée prête pour l'intégration.
- **Couche déjà intégrée** : si `$LOGDIR/integrated-layer-<n>.ok` existe et que la branche
  `agents/vague-b-<n>` existe, la couche est sautée.
- **Conflit d'intégration** : le worktree `$WT_ROOT/integration-layer-<n>` reste en place
  avec la fusion en cours. Le seul conflit résolu automatiquement est
  `apps/web/src/routeTree.gen.ts` (régénéré par `bun run --cwd apps/web generate`). Pour
  tout autre conflit, résoudre dans le worktree d'intégration, faire `git add` +
  `git commit`, puis relancer `--resume` : les branches déjà fusionnées sont sautées et
  l'intégration reprend au bon endroit.
- **`ci:check` rouge** après fusion : le worktree d'intégration et le journal
  `$LOGDIR/integration-layer-<n>.log` sont conservés ; le runner sort en 1 et rien n'est
  marqué intégré.

## Décisions produit intégrées

- **B11** (intégrité tableaux marché/troc) : décision produit intégrée au brief.
- **B13** (découverte explicite) : décision produit intégrée au brief.
- **B16** (équilibrage atelier) : décision produit **à demander** à l'humain via `ask.sh`.
- **B17** (écus sans changement) : **no-op**, marquée `skipped` — « Décision produit : on
  laisse l'économie des écus telle quelle (pas de puits PvE, pas de retrait) ».
- **B18** (complétion paliers) : expr / affiche en **pourcentages**.
- **B19** (CI build + routeTree) : **sans Playwright**.
- **B23** (CSP/HSTS docs) : **dépend de A2**, décision à demander à l'humain.

## Branches finales

- Branches de phase : `feat/b11-integrite-tableaux`,
  `fix/b12-rearmer-case-grattage`, `fix/b14-sheet-focus-scroll`,
  `perf/b15-lazy-monuments`, `feat/b16-equilibrage-atelier`,
  `chore/b19-ci-build-routetree`, `feat/b20-rng-csprng-seed`,
  `feat/b22-rate-limiting`, `feat/b13-decouverte-explicite`,
  `feat/b18-completion-paliers`, `fix/b21-catch-transaction`,
  `feat/b23-csp-hsts-docs`.
- Branche d'intégration de la couche 1 : `agents/vague-b-1`, depuis
  `feat/vague-b-orchestration`.
- Branche d'intégration de la couche 2 : `agents/vague-b-2`, depuis
  `agents/vague-b-1`. C'est la branche finale de la vague à relire puis remonter vers la
  branche de base.
