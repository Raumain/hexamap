# Vague C — outillage de lancement (temporaire)

Runner et tableau de bord dédiés à la vague C du roadmap Hexamap (**C24 à C34**), livrés sur la
branche d'orchestration `feat/vague-c-orchestration` (base `fix/vague-b-post-review`, qui contient
B11 et B20). Tout cet outillage est temporaire et sera supprimé en fin de vague, en conservant le
rapport de revue.

- `plan.tsv` — le plan en 5 couches (C24 à C34).
- `run.sh` — runner : préflight, worktrees, sessions `opencode run --auto`, surveillance du CLI,
  état append-only, intégration de couche, reprise, nettoyage.
- `ask.sh` — canal de questions humaines des sessions vers le tableau de bord.
- `dashboard.ts` — tableau de bord local (`127.0.0.1:7799`), questions/réponses, journaux, sessions
  OpenCode (API locale), coût/tokens.
- `prompts/` — `_commun.md` (préambule) et un brief par phase `C24.md` … `C31.md`.

## Graphe en couches et parallélisme décidé à l'avance

```
Couche 1 (parallèle) : C24  C27  C28 ──────────────┐
                                                    ▼
                                          agents/vague-c-1
Couche 2 (parallèle) : C29  C32  C33 ──────────────┐
                                                    ▼
                                          agents/vague-c-2
Couche 3 (parallèle) : C25  C30  C34 ──────────────┐
                                                    ▼
                                          agents/vague-c-3
Couche 4 : C26 ────────────────────────────────────┐
                                                    ▼
                                          agents/vague-c-4
Couche 5 : C31 ────────────────────────────────────┘ (branche finale agents/vague-c-5)
```

La séparation en couches est dictée par les fichiers réellement partagés et les dépendances :

- **Chaîne SEO** : `C29 → C30 → C31` (C30 dépend de C29 pour les archives, C31 dépend de C29/C30 et
  utilise C28 pour l'OG joueur). C28 est placé en couche 1, avant C29/C30 et C31.
- **SEO / copies partagées** : `C25`, `C26`, `C28`, `C29`, `C30`, `C31` touchent à des degrés divers
  `packages/shared/src/seo-body.ts`, `seo-meta.ts`, `apps/api/src/lib/seo-html.ts`,
  `apps/api/src/routes/seo.ts` ou `apps/web/src/content/home.ts` → séparés en couches distinctes
  sauf `C30` avec `C25`/`C34` (fichiers disjoints) et `C31` en dernier.
- **UI tickets** : `C24 ↔ C25` (`routes/tickets.$ticketId.tsx`, `content/tickets.ts`) ;
  `C24 ↔ C32` (`routes/decouverte.tsx`, `components/scratch-cell.tsx`) ;
  `C24 ↔ C34` (`components/account/account-section.tsx`, `content/account.ts`).
- **API tickets** : `C25 ↔ C33` (`services/ticket.ts`, `routes/tickets.ts`) ;
  `C27 ↔ C33` (`services/draw.ts`).
- **Carte / Atlas** : `C27 ↔ C31` (`routes/card.$cardId.tsx`, `routes/atlas.tsx`) ;
  `C27 ↔ C32` (`components/revealed-cell.tsx`).
- **Migrations** (`packages/db/src/migrator.ts` partagé) : C27 (couche 1, `0048_rue_communes`),
  C33 (couche 2, `0049_ticket_batch_index`), C34 (couche 3, `0050_recuperation_compte`),
  C26 (couche 4, `0051_planche_couronne`) sont dans des couches distinctes ; chaque brief n'autorise
  la migration que si l'option produit retenue la rend nécessaire.
- **C32** est volontairement isolé dans une couche avec des phases non-UI (C29, C33) car son
  périmètre d'accessibilité balaie de nombreux composants/routes web.

## Commandes

Depuis la racine du dépôt, sur `feat/vague-c-orchestration` :

```bash
# Vérifier le plan sans rien créer ni écrire
scripts/agents/vague-c/run.sh --dry-run

# Lancer toute la vague
scripts/agents/vague-c/run.sh

# Reprendre après échec/conflit/interruption
scripts/agents/vague-c/run.sh --resume

# Restreindre à une couche ou une phase
scripts/agents/vague-c/run.sh --layer 1
scripts/agents/vague-c/run.sh --phase C24

# Après succès total, supprimer les worktrees du périmètre (s'ils sont propres)
scripts/agents/vague-c/run.sh --cleanup
```

Options : `--dry-run`, `--resume`, `--layer N`, `--phase Cxx`, `--keep-worktrees`,
`--cleanup`, `-h/--help`.

Variables surchargeables : `PLAN`, `PROMPTS`, `BASE` (défaut `feat/vague-c-orchestration`),
`WAVE_PREFIX` (défaut `agents/vague-c`), `WT_ROOT` (défaut `../hexamap-vague-c/worktrees`),
`LOGDIR` (défaut `../hexamap-vague-c-logs`), `STATE_FILE`, `QA_DIR`, `COMPOSE_PROJECT` (défaut
`hexamap`), `SESSION_TIMEOUT` (10800), `ASK_TIMEOUT` (7200), `MAX_PARALLEL` (12),
`LINGER_CHECK_SECONDS` (5), `LINGER_GRACE_SECONDS` (15), `LINGER_IDLE_SECONDS` (120),
`POSTGRES_USER`/`POSTGRES_PASSWORD`.

### Validation et intégration

- Une phase est validée si : code de sortie 0, au moins un nouveau commit au-delà du parent de la
  couche (et au-delà du commit de départ de la session), worktree propre.
- Le runner surveille la session via l'API locale OpenCode (`/api/session`) : si la session est
  terminée (outcome ou inactivité stable) avec commits + worktree propre et aucune question en attente,
  il arrête proprement le CLI s'il reste vivant après un court délai de grâce, au lieu d'attendre
  `SESSION_TIMEOUT` (3 h). Repli sur la stabilité du journal si l'API est inaccessible.
- Une couche est intégrée dans `agents/vague-c-<n>` par fusions `--no-ff`, puis
  `bun install --frozen-lockfile`, **Semgrep** et **`bun run gate` complet** (Biome, typecheck,
  madge, knip, build + contrôle `routeTree.gen.ts`, base de test, specs, perf) sur la base de test
  dédiée de la couche. Le marqueur `integrated-layer-<n>.ok` n'est écrit que si toutes les phases de
  la couche sont fusionnées.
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
scripts/agents/vague-c/dashboard.ts   # ou : bun scripts/agents/vague-c/dashboard.ts
# écoute uniquement sur http://127.0.0.1:7799
# arrêt propre / nettoyage du pid :
bun scripts/agents/vague-c/dashboard.ts --cleanup
```

Variables : `DASHBOARD_PORT` (défaut **7799**), `STATE_FILE`, `PLAN`, `QA_DIR`, `LOGDIR`,
`OPENCODE_TITLE_PREFIX` (défaut `Hexamap · Vague C`), `OPENCODE_URL`.

Le dashboard :
- échappe tout contenu dynamique (DOM `textContent`, aucun `innerHTML`) ;
- affiche les phases par couche, les journaux, les sessions OpenCode actives (API locale
  `/api/session`), le coût et les tokens ;
- place les questions en attente en bloc prioritaire avec saisie de réponse et POST atomique
  (tmp + `rename`) vers `answers/` ;
- ne remplace pas les cartes de questions au polling : la saisie en cours (texte, focus, sélection)
  est conservée ;
- n'accepte que `Host` loopback (`127.0.0.1:<port>`/`localhost:<port>`), refuse une `Origin` étrangère
  et exige `Content-Type: application/json` pour les POST ;
- confine la lecture des journaux sous `LOG_DIR` ;
- gère `SIGINT`/`SIGTERM`/`SIGHUP` et un fichier `dashboard.pid` dans `LOGDIR`.

## Questions humaines (`ask.sh`)

```bash
scripts/agents/vague-c/ask.sh C24 "Question avec options et recommandation ?"
printf 'Question…\n' | scripts/agents/vague-c/ask.sh C29
```

`ask.sh` dépose atomiquement `$QA_DIR/pending/<id>.json` (id, phase, question, created), attend
`$QA_DIR/answers/<id>.txt` (poll 1 s), affiche `Réponse humaine :` + réponse. `ASK_TIMEOUT`
(défaut 7200 s ; `0` illimité) et la suppression de la question dans `pending/` interrompent proprement
l'attente.

## Décisions produit

Toutes les décisions encore ouvertes dans `audits/ROADMAP.md` doivent être demandées via `ask.sh`
avant implémentation, avec 2–3 options concrètes et une recommandation :

- **C24** — son unifié désactivé ou activé par défaut ?
- **C25** — grille 4×4 assumée/renommée, grille réduite, ou fin de ticket ?
- **C26** — contrainte d'engagement des cartes dans la Planche + règle de couronne ?
- **C27** — rue = odonyme enrichi de communes ou lieu « rue + commune » ?
- **C28** — vitrines ouvertes aux anonymes + prérendues, ou `noindex` + retirées du sitemap ?
- **C29** — choix 404 strict vs 200 `noindex` à confirmer avec le fallback SPA.
- **C31** — entités avec page publique partageable et visibilité sans session ?
- **C34** — transport mail + récupération, ou masquer les actions non supportées ?
- **C32** — pas de décision requise sauf arbitrage DA si la palette doit changer.

## Nettoyage en fin de vague

Supprimer `scripts/agents/vague-c/`, retirer l'entrée `scripts/agents/vague-c/dashboard.ts` de
`knip.json`, arrêter le dashboard (`--cleanup`), supprimer les répertoires temporaires de worktrees
et de journaux (`../hexamap-vague-c/`, `../hexamap-vague-c-logs/`), en conservant le rapport de revue
dans `aidd_docs/tasks/2026_12/2026_12_19_vague-c/review.md` (ou le dossier daté de la vague).
