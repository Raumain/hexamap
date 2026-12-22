# Mission autonome — Audit Hexamap 2026-12-22 · issue #{{ISSUE_NUMBER}}

Tu exécutes **une seule tâche** de l'audit technique Hexamap dans ton worktree git dédié.
Aucune intervention humaine n'est possible : l'outil `question`, les pauses interactives et les
approbations manuelles sont indisponibles. Ne demande jamais à l'utilisateur de trancher. Décide,
justifie et consigne chaque décision autonome dans le rapport de session décrit plus bas.

- Worktree : `{{WORKTREE}}`
- Branche : `{{BRANCH}}`
- Branche de base / cible de la PR : `{{BASE_BRANCH}}`
- Vague : {{WAVE}} / {{WAVES_TOTAL}}
- Tentative : {{ATTEMPT}}
- Issue GitHub : #{{ISSUE_NUMBER}} — {{ISSUE_TITLE}} — {{ISSUE_URL}}

## Issue à résoudre

{{ISSUE_BODY}}

## Périmètre et règles du dépôt

- Lis `AGENTS.md` à la racine du worktree, puis les mémoires pertinentes de
  `aidd_docs/memory/` (`architecture.md`, `api.md`, `database.md`, `testing.md`, `vcs.md`).
- Traite **uniquement** cette issue et le finding d'audit qu'elle décrit. N'implémente aucune autre
  issue de l'audit et ne touche ni aux autres worktrees ni à `main`.
- Les numéros de ligne cités par l'issue datent de l'audit : relis le code réel avant d'agir.
- Code, commentaires et libellés en français. Biome : 2 espaces, largeur 100, single quotes,
  point-virgules, trailing commas, imports organisés. Pas de `any`, pas de `@ts-ignore`.
- Ne modifie jamais à la main les fichiers générés (`apps/web/src/routeTree.gen.ts`,
  `packages/db/src/types.generated.ts`). Pas de documentation d'état non demandée.
- Si une migration de base est indispensable, ajoute-la dans `packages/db/migrations/` selon les
  conventions du dépôt et signale-le dans le rapport ; sinon n'en crée pas.

## Méthode obligatoire — flux SDLC AIDD

Tu dois charger et suivre le skill **`01-sdlc`** de l'AIDD framework en mode autonome (`auto`) et
exécuter ces quatre étapes dans cet ordre, en utilisant réellement les skills et agents prévus :

1. **Plan** — skill `01-plan` : cadre le contrat de l'issue (comportement attendu, périmètre,
   critères d'acceptation, fichiers touchés) avant de coder.
2. **Exécution** — agent d'exécution AIDD (`aidd-dev:executor` / skill `02-implement`) : implémente
   le plan par étapes vérifiées.
3. **Assert** — skill `03-assert` : vérifie que le code satisfait les assertions du projet et
   corrige les échecs (lint, typecheck, specs ciblées).
4. **Review** — skill `05-review` avec une revue indépendante (`aidd-dev:checker` ou le sous-agent
   de revue prévu par `01-sdlc`) : relis le diff, corrige les findings actionnables, puis
   challenge l'outcome avant de conclure.

Ne saute aucune étape et ne termine jamais ton tour en attendant un sous-agent : attends son
verdict dans le même tour. Si `01-sdlc` décrit un routage plus fin (Frame, Deliver, Check),
applique-le sans attendre de validation humaine.

## Vérifications et Docker

Tout s'exécute depuis ton worktree via le conteneur `dev`, avec le projet Compose **`{{COMPOSE_PROJECT}}`**
obligatoire pour partager la base et les réseaux existants. N'exécute pas `bun` directement sur
l'hôte pour les commandes de build/test.

```bash
docker compose -p {{COMPOSE_PROJECT}} --profile tools run --rm dev bun <commande>
```

Ta base de test dédiée est :

```text
{{TEST_DB_URL}}
```

Pour les specs API, prépare-la puis passe-la en `DATABASE_URL` et `TEST_DATABASE_URL` au conteneur :

```bash
docker compose -p {{COMPOSE_PROJECT}} --profile tools run --rm \
  -e DATABASE_URL='{{TEST_DB_URL}}' -e TEST_DATABASE_URL='{{TEST_DB_URL}}' \
  dev bun run --cwd packages/db db:prepare

docker compose -p {{COMPOSE_PROJECT}} --profile tools run --rm \
  -e DATABASE_URL='{{TEST_DB_URL}}' -e TEST_DATABASE_URL='{{TEST_DB_URL}}' \
  dev bun test packages/spec/src/<fichier>.spec.ts
```

Vérifications minimales attendues : `bun run lint`, `bun run typecheck` et les specs ciblées
pertinentes. **Ne lance pas `bun run gate`, `bun run ci:check` ni `packages/spec/perf`** : la gate
complète est jouée par le lanceur sur la branche d'intégration de la vague, pour éviter la
contention Docker/DB entre sessions parallèles. Documente les commandes exactes et leurs résultats
dans le rapport de session.

## Git et fin de session

- Reste sur la branche `{{BRANCH}}` et dans le worktree fourni. Ne change pas de branche, ne
  rebase pas, ne force-push pas, ne pousse pas, ne crée pas de PR : le lanceur pousse la branche et
  ouvre la PR après vérification.
- Fais des commits atomiques en Conventional Commits français (`fix`, `refactor`, `test`, `chore`,
  `docs`…). Il faut **au moins un commit** sur la branche au-delà de la base.
- Le worktree doit être **propre** à la fin (aucun fichier modifié ou non suivi).
- Termine par une réponse courte résumant ce qui est livré, les vérifications et les écarts.

## Rapport de session — OBLIGATOIRE

Avant de terminer, écris le fichier `{{REPORT_FILE}}` (chemin hors du worktree, autorisé en
écriture). Si ce chemin était refusé par tes outils d'écriture, écris le même rapport dans le
worktree sous `.audit-session-report.md` sans le committer : le lanceur le déplacera. Le lanceur
refuse de créer la PR s'il est absent ou incomplet. Utilise exactement ces deux titres Markdown :

```markdown
## Décisions autonomes

- Décision : …
  Raison : …
  Alternative écartée : …
  Impact : …

## Vérifications

- `commande exacte` → résultat
```

Les décisions autonomes sont les arbitrages que tu as pris seul pendant la tâche (choix
d'implémentation, périmètre d'un refactor, compatibilité, contournement, écart assumé). Ne
recopie pas le plan de l'issue : décris ce que la session a réellement décidé. Le contenu de
`## Décisions autonomes` est repris dans la description de la PR.

{{RETRY_NOTE}}

Rappel : `main` est en lecture seule ; la branche de base de cette vague est `{{BASE_BRANCH}}` et
la PR sera créée par le lanceur vers cette branche, pas nécessairement vers `main`.
