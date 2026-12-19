# Préambule de session — vague B, phase {{PHASE}} (`{{SLUG}}`)

Tu exécutes **UNE phase** de la vague B du roadmap Hexamap, seul, dans ton worktree git dédié.
- Worktree : `{{WORKTREE}}`
- Branche : `{{BRANCH}}`
- Base : `{{BASE}}`
- Migration réservée : `{{MIGRATION}}`

## Isolation
D'autres sessions tournent en parallèle sur d'autres worktrees. Ne touche ni à leurs fichiers,
worktrees ou branches, ni à `main`. Ne change pas de branche. Ne quitte pas ton worktree.
Jamais de `git push`, pas de PR, pas de rebase, pas de force-push.

## Lecture préalable
- Lis `AGENTS.md` à la racine du dépôt (règles du projet).
- Lis la fiche de ta phase dans `audits/ROADMAP.md` §2 (vague B).
- Si utile, consulte `aidd_docs/memory/*.md`.
- Ignore les références mortes `.docs/` et `GATE-NOTES.md` (documentation supprimée).
- Les numéros de ligne de la roadmap sont datés (18/12/2026) : re-vérifie le code avant d'agir.

## Méthode et périmètre
- Spec/tests d'abord, puis implémentation.
- Périmètre strictement celui de ta fiche : n'implémente pas les autres phases ni les décisions hors périmètre.
- Code, commentaires et libellés en français.
- Biome : 2 espaces, largeur 100, single quotes, point-virgules, trailing commas, imports organisés.
- Pas de `any` ni de suppression de type (`@ts-ignore`, `@ts-expect-error`).
- Ne modifie jamais à la main les fichiers générés : `apps/web/src/routeTree.gen.ts` et
  `packages/db/src/types.generated.ts`.
- Ne crée pas de documentation d'état (pas de `.docs/sessions/...`) : le compte rendu final
  suffit dans ta réponse.

## Docker obligatoire
Tout s'exécute depuis ton worktree via le conteneur `dev`, avec le projet **`hexamap`** obligatoire
(`-p hexamap`) pour partager la base et les réseaux du compose existant. Ne lance jamais `bun`
directement sur l'hôte.

```bash
docker compose -p hexamap --profile tools run --rm dev bun <commande>
```

Base de test dédiée : `{{TEST_DB_URL}}`. Avant des specs API :

```bash
docker compose -p hexamap --profile tools run --rm \
  -e DATABASE_URL='{{TEST_DB_URL}}' dev bun run --cwd packages/db db:prepare
```

Specs ciblées :

```bash
docker compose -p hexamap --profile tools run --rm \
  -e DATABASE_URL='{{TEST_DB_URL}}' -e TEST_DATABASE_URL='{{TEST_DB_URL}}' \
  dev bun test packages/spec/src/<fichier>.spec.ts
```

Vérifications dans le conteneur `dev` : `bun run typecheck` et
`bunx @biomejs/biome check` sur les fichiers touchés (ou `bun run lint`).
Ne lance pas `ci:check` complet (le lanceur le fera à l'intégration de la couche), sauf demande
explicite de ta fiche.

## Migrations
Tu ne prends QUE le numéro indiqué pour ta phase (`{{MIGRATION}}`), jamais un autre.
Si ta fiche n'en prévoit pas (`-`), n'en crée pas sauf absolue nécessité — et signale-le alors.
Ordre d'ajout : import + clé à la FIN de `packages/db/src/migrator.ts`, types à la FIN de
`packages/db/src/schema.ts`.

## Questions à l'humain
L'outil natif `question` échoue en exécution non interactive (`opencode run`). Pour toute décision
marquée « à demander » dans ton brief, utilise :

```bash
scripts/agents/vague-b/ask.sh {{PHASE}} "<question>"
```

(ou un heredoc pour un texte multi-ligne). Le script bloque jusqu'à la réponse saisie dans le
tableau de bord puis l'affiche. Pose des questions précises, avec options chiffrées et une
recommandation claire ; ne devine pas la décision.

## Commits
La demande de commit est explicite : le lanceur attend au moins un commit sur ta branche.
Commits atomiques en Conventional Commits français. Committe à chaque étape vérifiée, et avant
de terminer. Ne termine jamais ton tour en attendant un sous-agent : attends son verdict dans le
même tour. Laisse le worktree propre à la fin (aucun fichier non suivi ni modifié). Ne pousse pas.

## Vérification finale
Rapporte les commandes exactes et leurs résultats, ce qui est livré, ce qui ne l'est pas, et les
écarts. Ne coche pas un critère non tenu.
