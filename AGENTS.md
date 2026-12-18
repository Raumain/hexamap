# AGENTS.md — Hexamap

## Ce fichier est court par dessein

Il est injecté **à chaque session et dans chaque sous-agent**. Sa taille est un coût fixe. Il ne
contient que des règles et des pointeurs ; tout le reste vit dans `.docs/`.

## Lecture au démarrage

1. `.docs/INDEX.md` — table « si je touche X, je lis Y §Z ». **Seul point d'entrée.**
2. La section que l'index nomme pour la tâche en cours.
3. `.docs/03-active-task.md` — la tâche du jour.

**Ne jamais lire `.docs/01-architecture.md` ni `.docs/02-database.md` en entier** (~100 Ko et
~83 Ko). On y va par section, avec l'index.

## Règles non négociables

1. **Tout dans Docker.** Jamais `bun`, `npm`, `tsc`, `vite` ni un build sur l'hôte.
2. **Spec-first.** `packages/spec` est la vérité exécutable ; une PR d'implémentation ne modifie pas
   une spec pour la faire passer.
3. **Français uniquement.** Aucune dépendance i18n ; les textes visibles sont en français.
4. **Aucune table inventée.** Le contrat de données est `.docs/02-database.md` §4 ; toute évolution
   commence par ce document, puis une migration.
5. **Serveur autoritaire.** Tirage, Pépite, récompenses, combos, charges, monnaie : décidés côté
   serveur. Ne jamais exposer `grid` ni `treasure_index`.
6. **Pas d'état React pour le Canvas de grattage** : contrôleur impératif, `ref`, `rAF`.
7. **Aucun appel externe au runtime.** Les API Open Data sont réservées au pipeline d'import.
8. **Ne pas commiter sans demande explicite.** Quand une phase est demandée, voir § Git.
9. **Aucun test ignoré, aucun échec laissé derrière.** La suite complète est jouée à chaque
   session ; un échec ancien se corrige, il ne s'excuse pas.
10. **Vérifier dans un navigateur dès que possible.** Quand la vérification visuelle est impossible,
    le journal de la tâche le dit, avec la raison.

## Où vit quoi

| Information | Fichier | Section |
| :--- | :--- | :--- |
| Décision durable, règle de jeu, stack | `.docs/01-architecture.md` | §1 à §7 |
| Table, colonne, index, type Kysely | `.docs/02-database.md` | §4, §5 |
| Tâche du jour et statut (**jamais le journal**) | `.docs/03-active-task.md` | — |
| Historique des sessions, entrées archivées | `.docs/08-journal.md` | `rg` ciblé seulement |
| Feuille de route v2 | `.docs/07-roadmap-v2.md` | planification, pas contrainte |
| Conception de L'Atelier | `.docs/11-atelier.md` | — |
| Design system, jetons, planches | `DESIGN_SYSTEM.md` | — |
| Comportement attendu, exemples chiffrés | `packages/spec` | — |
| Règle locale d'un dossier | `AGENTS.md` du dossier | — |

## Commandes (toujours via Docker)

```sh
bun run gate                                                    # gate déterministe (relance Docker)
docker compose --profile tools run --rm dev bun run ci:check     # gate de la CI historique
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose --profile tools run --rm dev bun test packages/spec
docker compose --profile tools run --rm dev bun run build
docker compose --profile tools run --rm dev bun run db:migrate
docker compose --profile tools run --rm dev bun run docs:index   # régénère .docs/INDEX.md
```

## Workflow attendu

1. Lire `.docs/INDEX.md`, puis la ou les sections nommées pour la tâche.
2. Vérifier que la tâche ne viole aucun contrat (surtout la DB).
3. Écrire ou ajuster la spec avant l'implémentation si le comportement change.
4. Implémenter.
5. `bun run gate` (elle relance Docker d'elle-même).
6. Mettre à jour le **statut** de `.docs/03-active-task.md` — une entrée de session s'écrit dans
   `.docs/08-journal.md`, jamais dans `03`.
7. Ne pas commiter sans demande explicite.

## Git et publication

Règle unique : **une phase se livre sur une branche dédiée, jamais sur sa branche de base.** La base
est `main` ; `v2` n'est plus qu'un jalon historique, sans remote.

1. Partir de la base à jour : `git switch main && git pull`.
2. Créer la branche annoncée dans `.docs/03-active-task.md` (`feat/…`).
3. Commits atomiques, format `type(scope): impératif en français`.
4. Avant de pousser : `ci:check` vert dans Docker.
5. `git push -u origin <branche>`, puis PR **draft** vers `main`. **Ne pas fusionner sans demande.**
6. Une fusion dans `main` fait office de release ; elle se demande explicitement, jamais
   automatiquement.

Les étapes 2 à 5 ne valent que lorsque la livraison est demandée : la règle 8 (ne pas commiter sans
demande) reste la règle par défaut et prime sur ce paragraphe.

## Hygiène de contexte

- `node_modules/`, `dist/`, `.bun/`, `bun.lock`, `routeTree.gen.ts`, `types.generated.ts`, les logs
  et les fichiers de build ne se lisent pas.
- `.docs/08-journal.md` ne se lit pas au démarrage : c'est une archive, on y va par `rg`.
- **Le contexte injecté est plafonné et vérifié par `ci:check`** (étape « Documentation ») :
  `AGENTS.md` + les fichiers d'`instructions` + `03-active-task.md` ne doivent pas dépasser le
  budget. Un dépassement est un échec de gate, pas un avertissement.
- Un fichier injecté ne sert jamais de journal. Une entrée de session va dans `.docs/08-journal.md`.
- Ne pas dupliquer dans le contexte ce qui est déjà dans `.docs` : y référer.

## Memory Management

Project docs, memory, specs, and plans live in `aidd_docs/`.

Read only task-relevant context and linked memory files; complete required reads.

<!-- aidd_project_memory:start -->

[aidd_docs/memory/api.md](aidd_docs/memory/api.md)
[aidd_docs/memory/architecture.md](aidd_docs/memory/architecture.md)
[aidd_docs/memory/auth.md](aidd_docs/memory/auth.md)
[aidd_docs/memory/codebase-map.md](aidd_docs/memory/codebase-map.md)
[aidd_docs/memory/coding-assertions.md](aidd_docs/memory/coding-assertions.md)
[aidd_docs/memory/database.md](aidd_docs/memory/database.md)
[aidd_docs/memory/deployment.md](aidd_docs/memory/deployment.md)
[aidd_docs/memory/design.md](aidd_docs/memory/design.md)
[aidd_docs/memory/ecosystem.md](aidd_docs/memory/ecosystem.md)
[aidd_docs/memory/forms.md](aidd_docs/memory/forms.md)
[aidd_docs/memory/integration.md](aidd_docs/memory/integration.md)
[aidd_docs/memory/navigation.md](aidd_docs/memory/navigation.md)
[aidd_docs/memory/project-brief.md](aidd_docs/memory/project-brief.md)
[aidd_docs/memory/testing.md](aidd_docs/memory/testing.md)
[aidd_docs/memory/vcs.md](aidd_docs/memory/vcs.md)

<!-- aidd_project_memory:end -->

- Load `aidd_docs/memory/external/*` only when asked.
- Load `aidd_docs/memory/internal/*` when relevant.
