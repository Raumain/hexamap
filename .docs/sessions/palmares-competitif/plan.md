# Plan — Phase 44, lot 1 : les contrats, aucun code

> Branche `feat/v2-44-palmares-competitif`, base `v2`. Aucune migration, aucun fichier de
> `apps/`, `packages/` ou `scripts/`. Le contrat vient de `.docs/13-palmares-competitif.md` §7
> (document de conception de la phase, lu depuis l'arbre principal).

## Objectif

Écrire le contrat **avant** le code pour que les lots 2 à 6 n'aient plus qu'à l'implémenter.
Ce lot ne contient pas une ligne de code exécutable : il fige le SQL, les clés `game_config`,
les motifs de grand-livre, les types Kysely, les invariants et les règles du GDD.

## Fichiers touchés

| Fichier | Nature |
| :--- | :--- |
| `.docs/02-database.md` | §2 (statut **Contrat**), §4.1, §4.3, §4.6, §4.7, §4.13 (neuf), §6, §7.1 |
| `.docs/01-architecture.md` | §2.5, §2.6, §2.8 |
| `.docs/07-roadmap-v2.md` | Phase 44 (§4) et ligne `0025` du §5 |
| `.docs/sessions/palmares-competitif/` | `plan.md`, `review.md`, `journal.md` |

Aucun autre fichier. `.docs/13-palmares-competitif.md`, `.docs/03-active-task.md`,
`ROADMAP.md`, `AGENTS.md` et `DESIGN_SYSTEM.md` restent intacts.

## Ordre des étapes

1. **`.docs/02-database.md`** — le contrat de données d'abord (règle 4 d'`AGENTS.md`) :
   - §4.13 « Palmarès compétitif » : recopie **à l'identique** du SQL du §7 de la conception
     (`tableau_compositions`, `palmares_settlements`, `user_badges`, `bonus_charges`,
     recréation de `user_scratch_charges_empty_idx`, `ticket_reveals_revealed_at_idx`,
     `currency_ledger_palmares_uniq`).
   - §2 : trois tables + colonne + index au statut **Contrat**, origine
     `packages/db/migrations/0025_palmares_competitif.ts`.
   - §4.1 : neuf clés `PALMARES_*`, exigées au démarrage.
   - §4.3 : rôle de `ticket_reveals_revealed_at_idx`.
   - §4.6 : `PALMARES_WEEK` / `PALMARES_DAY` dans la liste fermée.
   - §4.7 : second seau `bonus_charges` et nouveau prédicat de l'index de La Sonnette.
   - §6 : trois interfaces + `bonus_charges`, entrées `Database` **en fin de liste**.
   - §7.1 : invariants (couronne personnelle, entrée par joueur, ex æquo du jour, unicité du
     badge, règlement idempotent, seau bonus sans plafond, badge survivant à la suppression,
     score figé à **chaque** écriture).
2. **`.docs/01-architecture.md`** — §2.5 (entrée par joueur, couronne personnelle, `S`/`S+1`/
   `S+2`, score figé à chaque écriture), §2.6 (second seau), §2.8 (robinet du Palmarès et
   réparation des deux phrases fausses sur la boutique).
3. **`.docs/07-roadmap-v2.md`** — phase 44 au format des précédentes, statut « en cours, non
   livrée ».
4. **Session** — `review.md` (relecture hostile) et `journal.md`.

## Vérification

- `git diff --name-only` : aucun chemin hors des quatre cibles.
- Le bloc SQL de §4.13 est comparé mot pour mot au §7 de `.docs/13-palmares-competitif.md`.
- `docker compose --profile tools run --rm dev bun run lint`
- `docker compose --profile tools run --rm dev bun run typecheck`
- Aucune spec jouée par ce lot ; `ci:check` complet appartient au lanceur en fin de phase.

## Points de vigilance

- **Ne rien marquer « Migrée »** : la migration `0025` n'existe pas.
- **Ne pas réécrire l'économie** : §2.8 répare les deux phrases fausses (boutique ouverte) et
  ajoute le robinet, sans toucher au catalogue des médailles, aux packs ni au reste.
- **Contradiction relevée** : le brief demande un « §7.1 » d'`01-architecture.md`, or ce document
  n'a pas de §7.1 — ses invariants vivent dans `.docs/02-database.md` §7.1. Je livre la
  substance dans §7.1 de la base **et** dans les §2.5/§2.6/§2.8 de l'architecture, et je le
  consigne dans `review.md` plutôt que d'inventer une section mal placée.
- **Chemins de session** : le brief cite tour à tour `44-1-contrats/` et `palmares-competitif/` ;
  les paramètres de session (autorité d'exécution) imposent `palmares-competitif/`, qui est aussi
  le répertoire partagé des six lots. C'est celui-là qui est écrit.
