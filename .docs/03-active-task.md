# 03 — Tâche active

> **Seul fichier à modifier pour donner les ordres du jour.**
> L'agent lit ce fichier en début de session, exécute la tâche, puis met à jour le statut.
> **Le journal d'une session ne s'écrit pas ici** : il va dans `.docs/08-journal.md`.

---

# ⚠ Outillage modifié le 2026-12-09 — à lire avant de lancer la gate

1. **`ci:check` compte 6 étapes**, la première est `1/6 Documentation`. Elle échoue si
   `.docs/INDEX.md` est périmé : lancer `bun run docs:index` après toute modification de
   `01-architecture.md`, `02-database.md`, `07-roadmap-v2.md`, `11-atelier.md` ou
   `DESIGN_SYSTEM.md`. Elle échoue aussi si le contexte injecté dépasse 20 000 octets.
2. **`01-architecture.md` et `02-database.md` ne sont plus injectés** (ils ne sont pas supprimés) :
   on les lit par section via `.docs/INDEX.md`. Ne pas les remettre dans `opencode.json`.
3. **Le journal d'une session va dans `.docs/08-journal.md`**, jamais ici. `03` ne porte que la
   tâche en cours et les points ouverts ; ses treize anciennes cartes sont archivées dans `08`.
4. **Le serveur MCP GitHub est désactivé** dans la config globale. `gh` 2.97 reste disponible en
   shell.

Cette section se supprime une fois lue.

---

# Tâche en cours

**Aucune.** Les treize derniers lots sont clos ; leurs cartes complètes (lots, mesures, écarts)
sont archivées dans `.docs/08-journal.md`, section « Cartes de tâches archivées ».

| Lot récent | Statut |
| :--- | :--- |
| Réduction du contexte injecté (405 Ko → 12 Ko) | clos |
| Le Cartel partage une image de sa carte | clos |
| Les surfaces superposées montent et se referment au doigt | clos |
| Rattrapage des scores de rénovation | clos |
| L'achat du Comptoir se confirme | clos |
| Correctif — Les arrondissements PLM sont une seule commune | clos |
| Le troc montre toute la collection | clos |
| Correctif — La Rénovation donne des points | clos |
| Phase 52 — L'Atlas au centre | clos |
| Phase 51 — Les pages géographiques | clos |
| Phase 50 — Les archives du Palmarès | clos |
| Phase 49 — La mesure | clos |
| Phase 48 — La découvrabilité SEO | clos |
| La v2 — implémentée, non fusionnée | clos |

## Points ouverts (hérités, aucun n'est une tâche en cours)

1. **Relire `v2`** — c'est l'état de référence, mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **`GET /tableaux` recalcule encore le score** alors que `tableaux.score` existe depuis `0019` :
   deux surfaces, deux valeurs possibles. À trancher avant que la divergence ne devienne réelle.
4. **La suppression de compte reste derrière `LEGAL_PAGES_ENABLED`** tant que la PR #58 n'est pas
   fusionnée.
5. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`) a expiré une fois sous contention.**
6. **`market — un double-appui n'achète qu'une fois` a été instable une fois**, non expliqué.
7. **Le service `dev` monte `./node_modules`**, donc `bun install` installe dans l'arbre principal
   et pas dans celui du worktree.
8. **L'Atelier** attend son découpage de commits et sa PR vers `main`.

Une nouvelle tâche s'écrit **ici** (statut, lots, mesures) ; son journal, lui, va dans
`.docs/08-journal.md`. À la clôture, la carte est déplacée dans l'archive et cette table garde une
ligne — sinon `ci:check` refuse le budget de contexte.
