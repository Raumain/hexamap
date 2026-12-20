# Vague E — outillage de lancement (temporaire)

Runner et tableau de bord dédiés à la vague E du roadmap Hexamap (**E37 à E44**), livrés sur la
branche d'orchestration `feat/vague-e-orchestration` (base `docs/vague-e-roadmap`, qui contient les
fiches de la vague E dans `audits/ROADMAP.md`). Tout cet outillage est temporaire et sera supprimé
en fin de vague, en conservant le rapport de revue.

- `plan.tsv` — le plan en 4 couches (voir ci-dessous).
- `run.sh` — runner : préflight, worktrees, sessions `opencode run --auto`, surveillance du CLI,
  état append-only, intégration de couche, reprise, nettoyage.
- `ask.sh` — canal de questions humaines des sessions vers le tableau de bord.
- `dashboard.ts` — tableau de bord local (`127.0.0.1:7801`), questions/réponses, journaux, sessions
  OpenCode (API locale), coût/tokens.
- `prompts/` — `_commun.md` (préambule) et un brief par phase (`E37.md` … `E44.md`).

## Graphe en couches et parallélisme décidé à l'avance

```
Couche 1 (parallèle) : E37 · E38 · E39 · E40 · E44 ──┐
                                                       ▼
                                          agents/vague-e-1
Couche 2 : E41 ───────────────────────────────────────┐
                                                       ▼
                                          agents/vague-e-2
Couche 3 : E42 ───────────────────────────────────────┐
                                                       ▼
                                          agents/vague-e-3
Couche 4 : E43 ───────────────────────────────────────┐
                                                       ▼
                                          agents/vague-e-4 (branche finale)
```

- **Couche 1** : E37 (inscription), E38 (ticket/découverte), E39 (page ticket), E40 (Atlas) et
  E44 (quêtes) touchent des fichiers disjoints et tournent en parallèle.
- **Couches 2 à 4** : E41, E42 et E43 partagent `apps/web/src/components/layout/nav-items.ts`,
  `apps/web/src/content/rules.ts` et `apps/web/src/content/guichet.ts` (plus quelques copies et
  specs transverses). Pour éviter tout conflit, elles sont **sérialisées à l'avance** : E41 puis
  E42 puis E43, chacune partant de l'intégration verte de la précédente.
- **Migration** : seule E42 ajoute une migration, numéro **0049** réservé (dernière migration
  existante : `0048_ticket_batch_index.ts`). Aucune autre phase n'en ajoute.

## Décisions produit

Aucune décision de la vague E n'était consignée dans `audits/ROADMAP.md` au lancement : les
briefs E38, E41, E42, E43 et E44 imposent de poser les questions via `ask.sh` (2–3 options
concrètes + recommandation) puis d'attendre la réponse humaine saisie dans le tableau de bord
avant d'implémenter. E37, E39 et E40 ne requièrent aucune décision.

- **E38** : zéro case pré-révélée sur le premier ticket de la découverte ? kit réservé au premier
  ticket invité sans second kit au premier ticket d'un compte enregistré ?
- **E41** : `/market/mine` supprimée (404) ou redirigée vers le nouvel onglet du Comptoir ? libellé
  exact de l'onglet ventes + enchères ?
- **E42** : retirer uniquement la page Défis ou toute la fonctionnalité (API/duels/données/
  achievements) ? fragment crédité à chaque ex æquo de la 1re place du thème ?
- **E43** : masquage par route 404/redirection ou feature flag désactivé par défaut ?
- **E44** : fenêtre de 7 jours calendaires Europe/Paris ou 7×24 h après l'inscription ?

## Commandes

Depuis la racine du dépôt, sur `feat/vague-e-orchestration` :

```bash
# Vérifier le plan sans rien créer ni écrire
scripts/agents/vague-e/run.sh --dry-run

# Lancer toute la vague
scripts/agents/vague-e/run.sh

# Reprendre après échec/conflit/interruption
scripts/agents/vague-e/run.sh --resume

# Restreindre à une couche ou une phase
scripts/agents/vague-e/run.sh --layer 1
scripts/agents/vague-e/run.sh --phase E37

# Après succès total, supprimer les worktrees du périmètre (s'ils sont propres)
scripts/agents/vague-e/run.sh --cleanup

# Tableau de bord (écoute sur 127.0.0.1:7801)
bun scripts/agents/vague-e/dashboard.ts
# arrêt propre / nettoyage du pid :
bun scripts/agents/vague-e/dashboard.ts --cleanup
```

Options : `--dry-run`, `--resume`, `--layer N`, `--phase Exx`, `--keep-worktrees`,
`--cleanup`, `-h/--help`.

Variables surchargeables : `PLAN`, `PROMPTS`, `BASE` (défaut `feat/vague-e-orchestration`),
`WAVE_PREFIX` (défaut `agents/vague-e`), `WT_ROOT` (défaut `../hexamap-vague-e/worktrees`),
`LOGDIR` (défaut `../hexamap-vague-e-logs`), `STATE_FILE`, `QA_DIR`, `COMPOSE_PROJECT` (défaut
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
- Une couche est intégrée dans `agents/vague-e-<n>` par fusions `--no-ff`, puis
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
`$LOGDIR/integration-layer-<n>.log`. Questions : `$LOGDIR/questions/{pending,answers}/`.
