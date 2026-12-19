# Vague D — outillage de lancement (temporaire)

Runner et tableau de bord dédiés à la vague D du roadmap Hexamap (**D35 et D36**), livrés sur la
branche d'orchestration `feat/vague-d-orchestration` (base `feat/vague-c-orchestration`, qui
contient la vague C : C24–C34 intégrées, dont C27, C28 et C29 requises par D35). Tout cet
outillage est temporaire et sera supprimé en fin de vague, en conservant le rapport de revue.

- `plan.tsv` — le plan en 2 couches (D35 puis D36).
- `run.sh` — runner : préflight, worktrees, sessions `opencode run --auto`, surveillance du CLI,
  état append-only, intégration de couche, reprise, nettoyage.
- `ask.sh` — canal de questions humaines des sessions vers le tableau de bord.
- `dashboard.ts` — tableau de bord local (`127.0.0.1:7800`), questions/réponses, journaux, sessions
  OpenCode (API locale), coût/tokens.
- `prompts/` — `_commun.md` (préambule) et un brief par phase (`D35.md`, `D36.md`).

## Graphe en couches et parallélisme décidé à l'avance

```
Couche 1 : D35 ────────────────────────────────────┐
                                                    ▼
                                          agents/vague-d-1
Couche 2 : D36 ────────────────────────────────────┐
                                                    ▼
                                          agents/vague-d-2 (branche finale)
```

Les deux phases sont des chantiers L et sont **sérialisées** à l'avance :

- **D35** touche la chaîne SEO/géo : `apps/api/src/routes/seo.ts`,
  `apps/api/src/lib/seo-html.ts`, `packages/shared/src/seo-body.ts`, `seo-meta.ts`,
  `apps/api/src/services/geo.ts`, les pages web région/département, une nouvelle route commune
  et potentiellement `apps/web/src/routes/atlas.tsx`.
- **D36** refactore `atlas.tsx` (2 276 lignes) et balaie les références `.docs` dans tout le
  dépôt, y compris des fichiers SEO/géo/API. Lancer D36 en parallèle de D35 produirait des conflits
  sur ces fichiers et forcerait une intégration risquée. D36 passe donc en couche 2, après
  intégration verte de D35, ce qui correspond aussi à la recommandation du graphe de dépendances.
- Les fichiers `scratch-cell` (B12/C24), `tableaux` (B11/C26) et `tickets` (A4/C25) sont déjà
  stabilisés sur la base de la vague D ; D36 peut les refactorer sans concurrence.

## Décisions produit

- **D35** : décision renseignée dans `audits/ROADMAP.md` — **pas de pages rues**, périmètre borné
  aux **villes légendaires et mythiques**. Le brief impose de respecter cette décision ; tout
  autre arbitrage produit devrait passer par `ask.sh`.
- **D36** : deux décisions encore ouvertes (`import-status` : écran admin protégé ou suppression
  helper + route + exception `knip` ; carte morte de la case Rénovation : retirer ou octroyer au
  joueur). Le brief impose de poser chaque question via `ask.sh` avant d'implémenter, puis
  d'attendre la réponse humaine saisie dans le dashboard.

## Commandes

Depuis la racine du dépôt, sur `feat/vague-d-orchestration` :

```bash
# Vérifier le plan sans rien créer ni écrire
scripts/agents/vague-d/run.sh --dry-run

# Lancer toute la vague
scripts/agents/vague-d/run.sh

# Reprendre après échec/conflit/interruption
scripts/agents/vague-d/run.sh --resume

# Restreindre à une couche ou une phase
scripts/agents/vague-d/run.sh --layer 1
scripts/agents/vague-d/run.sh --phase D35

# Après succès total, supprimer les worktrees du périmètre (s'ils sont propres)
scripts/agents/vague-d/run.sh --cleanup
```

Options : `--dry-run`, `--resume`, `--layer N`, `--phase Dxx`, `--keep-worktrees`,
`--cleanup`, `-h/--help`.

Variables surchargeables : `PLAN`, `PROMPTS`, `BASE` (défaut `feat/vague-d-orchestration`),
`WAVE_PREFIX` (défaut `agents/vague-d`), `WT_ROOT` (défaut `../hexamap-vague-d/worktrees`),
`LOGDIR` (défaut `../hexamap-vague-d-logs`), `STATE_FILE`, `QA_DIR`, `COMPOSE_PROJECT` (défaut
`hexamap`), `SESSION_TIMEOUT` (10800), `ASK_TIMEOUT` (7200), `MAX_PARALLEL` (12),
`LINGER_CHECK_SECONDS` (5), `LINGER_GRACE_SECONDS` (15), `LINGER_IDLE_SECONDS` (120),
`POSTGRES_USER`/`POSTGRES_PASSWORD`.

### Validation et intégration

- Une phase est validée si : code de sortie 0, au moins un nouveau commit au-delà du parent de la
  couche (et au-delà du commit de départ de la session), worktree propre.
- Le runner surveille la session via l'API locale OpenCode (`/api/session`) : si la session est
  terminée (outcome ou inactivité stable) avec commits + worktree propre et aucune question en
  attente, il arrête proprement le CLI s'il reste vivant après un court délai de grâce, au lieu
  d'attendre `SESSION_TIMEOUT` (3 h). Repli sur la stabilité du journal si l'API est inaccessible.
- Une couche est intégrée dans `agents/vague-d-<n>` par fusions `--no-ff`, puis
  `bun install --frozen-lockfile`, **Semgrep** et **`bun run gate` complet** (Biome, typecheck,
  madge, knip, build + contrôle `routeTree.gen.ts`, base de test, specs, perf) sur la base de test
  dédiée de la couche. Le marqueur `integrated-layer-<n>.ok` n'est écrit que si toutes les phases
  de la couche sont fusionnées.
- **Reprise** : `--resume` réutilise les worktrees/fusions existants ; une phase livrée (marqueur
  `phase-<PHASE>.ok` + branche avec commits + worktree propre) n'est pas relancée. Un conflit autre
  que `routeTree.gen.ts` est laissé en place dans le worktree d'intégration pour l'orchestrateur ;
  `routeTree.gen.ts` est résolu par `checkout --ours` + régénération `tsr generate`.

## État `state.tsv`

Journal append-only : `epoch<TAB>phase<TAB>step<TAB>status<TAB>detail`, avec
`status ∈ queued|running|done|failed|skipped`. Pseudo-phase `layer-<n>` pour l'intégration.
Journaux : `$LOGDIR/session-<PHASE>.log`, `$LOGDIR/prompt-<PHASE>.md`,
`$LOGDIR/integration-layer-<n>.log`.

## Tableau de bord

```bash
scripts/agents/vague-d/dashboard.ts   # ou : bun scripts/agents/vague-d/dashboard.ts
# écoute uniquement sur http://127.0.0.1:7800
# arrêt propre / nettoyage du pid :
bun scripts/agents/vague-d/dashboard.ts --cleanup
```
