# Préambule de session — vague E, phase {{PHASE}} (`{{SLUG}}`)

Tu exécutes **UNE phase** de la vague E du roadmap Hexamap, seul, dans ton worktree git dédié.
- Worktree : `{{WORKTREE}}`
- Branche : `{{BRANCH}}`
- Base : `{{BASE}}`
- Couche : `{{LAYER}}`
- Migration réservée : `{{MIGRATION}}`
- Base de test dédiée : `{{TEST_DB_URL}}`

## Isolation
Ne touche ni aux autres worktrees, branches ou à `main`. Ne change pas de branche. Ne quitte pas
ton worktree. Ne modifie jamais `scripts/agents/vague-e/*` (outillage temporaire de
l'orchestrateur), `audits/ROADMAP.md`, ni les autres briefs. Jamais de `git push`, pas de PR, pas
de rebase, pas de force-push. Ne lance pas de session OpenCode ni de sous-agent lourd : travaille
directement dans ce worktree.

## Lecture préalable
- Lis `AGENTS.md` à la racine du dépôt (règles du projet).
- Lis la fiche de ta phase dans `audits/ROADMAP.md` §2 (vague E) et ton brief ci-dessous.
- Lis aussi les mémoires utiles (`aidd_docs/memory/*.md`, notamment `architecture.md`, `api.md`,
  `database.md`, `testing.md`, `vcs.md`).
- Ignore les références mortes `.docs` et `GATE-NOTES.md` (documentation supprimée).
- Les numéros de ligne de la roadmap sont datés : re-vérifie le code réel avant d'agir.

## Méthode et périmètre
- Specs/tests d'abord quand c'est pertinent, puis implémentation. Reste strictement dans le
  périmètre de ta fiche : n'implémente pas une autre phase de la vague E ni une décision produit
  non tranchée.
- Code, commentaires et libellés en français.
- Biome : 2 espaces, largeur 100, single quotes, point-virgules, trailing commas, imports organisés.
- Pas de `any` ni de suppression de type (`@ts-ignore`, `@ts-expect-error`).
- Ne modifie jamais à la main les fichiers générés : `apps/web/src/routeTree.gen.ts` et
  `packages/db/src/types.generated.ts`. Si une route web est ajoutée ou supprimée, régénère
  `routeTree.gen.ts` via
  `docker compose -p hexamap --profile tools run --rm dev bun run --cwd apps/web generate`
  et committe-le (jamais d'édition manuelle). `types.generated.ts` reste ignoré de git après
  `bun run db:types` dans le conteneur.
- Ne crée pas de documentation d'état (pas de dossier de sessions `.docs`) : le compte rendu final
  suffit dans ta réponse.

## Décisions produit — obligatoire avant de coder
Aucune réponse aux décisions de la vague E n'est consignée dans `audits/ROADMAP.md` (les questions
§6 sont encore ouvertes). Si ton brief contient une section « Décisions à demander », tu DOIS
poser chaque question à l'humain via `ask.sh` **avant d'implémenter** la partie concernée :
1. Inspecte le code pour proposer 2 à 3 options concrètes, chiffrées/argumentées, avec une
   recommandation claire et son impact (joueurs existants, économie, copie, migration).
2. Lance la commande `scripts/agents/vague-e/ask.sh {{PHASE}} "..."` (ou un heredoc)
   **au premier plan**, sans arrière-plan (`&`, `nohup`, `timeout` court) ni option de mise en
   arrière-plan de l'outil. L'outil natif `question` échoue en `opencode run` non interactif.
3. Attends la réponse humaine saisie dans le tableau de bord : le script l'affiche sur stdout.
   Le tableau de bord est à `http://127.0.0.1:7801`.
4. N'implémente que l'option retenue. Si le script échoue (timeout/annulation) ou si la réponse
   est ambiguë, arrête-toi et signale-le dans ton compte rendu sans deviner.
Ne devine aucune décision produit. Pour les autres arbitrages non prévus, demande aussi via
`ask.sh`.

## Docker obligatoire
Tout s'exécute depuis ton worktree via le conteneur `dev`, avec le projet **`hexamap`** obligatoire
(`-p hexamap`) pour partager la base et les réseaux du compose existant. Ne lance jamais `bun`
directement sur l'hôte (hors outils de lecture git).

```bash
docker compose -p hexamap --profile tools run --rm dev bun <commande>
```

Base de test dédiée : `{{TEST_DB_URL}}`. Avant des specs API :

```bash
docker compose -p hexamap --profile tools run --rm \
  -e DATABASE_URL='{{TEST_DB_URL}}' dev bun run --cwd packages/db db:prepare
```

Specs ciblées (adapte la liste à ta phase) :

```bash
docker compose -p hexamap --profile tools run --rm \
  -e DATABASE_URL='{{TEST_DB_URL}}' -e TEST_DATABASE_URL='{{TEST_DB_URL}}' \
  dev bun test packages/spec/src/<fichier>.spec.ts
```

Vérifications obligatoires dans le conteneur `dev` : `bun run typecheck` et
`bunx @biomejs/biome check` sur les fichiers touchés (ou `bun run lint`).
Ne lance **pas** la suite complète des specs ni `bun run gate` / `ci:check` (le lanceur exécute la
gate complète à l'intégration de la couche) : cible tes specs et laisse l'outillage travailler
sans contention.

## Migrations
Tu ne prends QUE le numéro indiqué pour ta phase (`{{MIGRATION}}`), et **seulement si elle est
réellement nécessaire** au travail demandé. Jamais un autre numéro, jamais deux migrations.
Si ta fiche n'en prévoit pas (`-`), n'en crée pas sauf absolue nécessité — et signale-le alors.
Ordre d'ajout : import + clé à la FIN de `packages/db/src/migrator.ts`, types à la FIN de
`packages/db/src/schema.ts`. Toute évolution de schéma passe par une migration Kysely dans
`packages/db/migrations/*.ts`, puis `bun run db:types` dans le conteneur (ne committe jamais
`types.generated.ts`, ignoré par git). Signale dans ton rapport si la migration réservée n'a pas été
utilisée.

## Questions à l'humain
L'outil natif `question` échoue en exécution non interactive (`opencode run`). Le canal unique est :

```bash
scripts/agents/vague-e/ask.sh {{PHASE}} "question avec 2–3 options concrètes et une recommandation"
```

Le script dépose une question atomique dans le dossier QA fourni par le runner (`VAGUE_E_QA_DIR`,
`VAGUE_E_PHASE` sont déjà exportées) et bloque au premier plan jusqu'à la réponse saisie dans le
tableau de bord puis l'affiche. Ne redirige pas la commande en arrière-plan et ne la coupe pas par
un timeout court.

## Commits
La demande de commit est explicite : le lanceur attend **au moins un nouveau commit** sur ta branche
au-delà du parent de couche. Commits atomiques en Conventional Commits français (`feat`, `fix`,
`test`, `chore`…). Committe à chaque étape vérifiée et avant de terminer. Ne termine jamais ton tour
en attendant un sous-agent : attends son verdict dans le même tour. Laisse le worktree **propre** à
la fin (aucun fichier non suivi ni modifié). Ne pousse pas.

## Vérification finale
Rapporte dans ta réponse finale : les commandes exactes et leurs résultats, ce qui est livré, ce
qui ne l'est pas, les éventuels écarts, les fichiers touchés et le hash de tes commits. Ne coche
pas un critère non tenu.
