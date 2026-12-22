# Orchestration de l'audit 2026-12-22

Outil pour résoudre les 48 issues GitHub (#180–#227) de l'audit en sessions OpenCode autonomes,
chacune dans son worktree, avec PR empilées par vague, tableau de bord et agent superviseur.

## Fichiers

- `plan.tsv` — graphe des 48 tâches en 8 vagues, avec justifications de parallélisme/série.
- `run.ts` — lanceur : worktrees, sessions `opencode run --auto`, vérification commits/worktree/
  rapport, PR, intégration et gate par vague, PR finale.
- `dashboard.ts` — tableau de bord local (`http://127.0.0.1:7778`) lu à chaque requête.
- `prompt-session.md` — prompt injecté dans chaque session (flux SDLC AIDD
  `plan → executor → assert → review`, décisions autonomes, rapport obligatoire).
- `SUPERVISOR_PROMPT.md` — prompt à donner à l'agent qui lance et supervise le script.
- `lib.ts` — plan, chemins, événements d'état partagés lanceur/dashboard.

## Graphe retenu (8 vagues)

Une vague est une barrière : ses tâches partent de la même base et s'exécutent en parallèle
(fichiers disjoints), puis sont fusionnées dans `audit/wave-<n>` qui devient la base de la vague
suivante. Les PR d'une vague ciblent donc la branche de la vague précédente (stack), pas `main`.

| Vague | Base | Tâches (issues) | Raison du parallélisme / de la série |
| --- | --- | --- | --- |
| 1 | `main` | #187 #180 #181 #195 #199 #194 | Chantiers indépendants : schéma d'erreur API, proxy, wishlist, gate, contraste bouton, frontière web→API. |
| 2 | `audit/wave-1` | #188 #182 #185 #196 #200 #206 | Suite des chaînes #187→#188, #181→#182, #199→#200 ; audit workbox, config E2E, DAY_MS. |
| 3 | `audit/wave-2` | #186 #217 #214 #197 #208 #222 | Fin route/erreurs, batched notifications, retrait workbox, attentes E2E, warnings CSS, ARIA. |
| 4 | `audit/wave-3` | #190 #215 #198 #209 #213 #226 | Routes→services, digest infra (après #180), tests planificateurs, barrel, doc rate limiter, styles sidebar. |
| 5 | `audit/wave-4` | #191 #216 #205 #220 #221 #227 | Découpe tableaux, licences (après #215), palmarès, specs, sidebar (après #226). |
| 6 | `audit/wave-5` | #193 #183 #189 #212 #211 #225 | Schémas routes, batch tableaux, split ticket, headers feedback, CORS, migration `rounded-sheet` isolée des autres TSX. |
| 7 | `audit/wave-6` | #204 #184 #202 #207 #223 #192 | Renommage seo-body, plafond `/cards`, erreur PushOptin, SVG, scroll modales, doc planificateurs. |
| 8 | `audit/wave-7` | #210 #218 #219 #201 #203 #224 | Frontière seo-body, stats SQL, collection web, filtres Comptoir, focus MonumentDialog et champs de recherche. |

Chaînes structurantes sérialisées par le plan : routes/erreurs
`#187 → #188 → #186 → #190 → #191 → #193 → #204 → #210`, wishlist
`#181 → #182 → #217`, dépendances web `#185 → #214`, infrastructure
`#180 → #215 → #216`, UI/styles `#199 → #208 → #226 → #227`, `#199 → #225`,
`#200 → #222`, `#202 → #224`, cartes `#184 → #218/#219`.

## Commandes

```bash
# Vérifier le plan sans rien lancer
bun scripts/audit/run.ts --dry-run

# Lancer / reprendre toute la campagne (idempotent)
bun scripts/audit/run.ts --resume

# Relancer une issue non livrée après nettoyage de sa branche/worktree
bun scripts/audit/run.ts --reset-issue 190 --resume

# Options utiles
bun scripts/audit/run.ts --parallel 4 --session-timeout 10800
bun scripts/audit/run.ts --no-dashboard --no-final-pr --allow-dirty --keep

# Tableau de bord seul
bun scripts/audit/dashboard.ts   # http://127.0.0.1:7778
```

Par défaut les worktrees vont dans `../hexamap-audit-worktrees`, les journaux/l'état dans
`../hexamap-audit-logs` (`state.jsonl`, `markers/`). Le lanceur est idempotent : les marqueurs
`task-<N>.ok`, `session-<N>.ok` et `wave-<N>.ok` évitent de rejouer ce qui est déjà livré. Un
conflit d'intégration laisse le worktree `integration-wave-<N>` en place pour l'agent superviseur
(voir `SUPERVISOR_PROMPT.md`).
