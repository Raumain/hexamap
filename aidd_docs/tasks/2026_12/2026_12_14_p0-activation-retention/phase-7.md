---
status: pending
---

# Instruction: Clôture P0 — banc E2E, documentation, gate et vérification navigateur

## Architecture projection

```txt
.
├── .docs/01-architecture.md     ✏️ modify  (§2.8, §4.2, §4.10)
├── .docs/02-database.md         ✏️ modify  (§4.1, §4.17 à §4.21, §5 si référence)
├── DESIGN_SYSTEM.md             ✏️ modify  (§8 écrans P0)
├── .docs/03-active-task.md      ✏️ modify  (statut de la tâche P0)
├── .docs/08-journal.md          ✏️ modify  (entrée de session P0)
├── .docs/INDEX.md               ✏️ modify  (régénéré par docs:index)
└── packages/e2e/tests/mobile.spec.ts ✏️ modify  (si la navigation a changé)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Démarrer la pile de test E2E (`docker compose -f docker-compose.e2e.yml`) et la base de test dédiée | Banc prêt, TLS et alias `hexamap.test` valides | system |
| Happy path | Lancer `bun run gate` puis `docker compose --profile tools run --rm dev bun run ci:check` | Les six étapes sont vertes : documentation, lint, typecheck, base, specs, mesure de charge | system |
| Happy path | Ouvrir le parcours navigateur P0 : `/` sans session (ticket d'essai), `/register`, `/releve` (bienvenue), `/quetes`, `/souhaits`, `/atlas` (récompenses), `/compte` (parrainage) | Chaque écran est atteignable, sans débordement à 390 px, avec les actions principales fonctionnelles ou leur état vide correctement rendu | browser |
| Edge case | Vérifier le budget de contexte et `docs:check` après mise à jour de `.docs/03-active-task.md` et régénération de `INDEX.md` | `docs:check` vert ; aucun fichier de build, log ou journal dans le contexte injecté | system |
| Teardown | Arrêter la pile E2E et nettoyer les comptes de test | Aucun conteneur orphelin, aucune donnée de test en base de développement | system |

## Tasks to do

### `1)` Documentation et décisions

1. Mettre à jour `.docs/01-architecture.md` : §2.8 contient la règle amendée des missions quotidiennes et séries encadrées par `game_config`, §4.2 liste les nouvelles routes (`/quests`, `/welcome`, `/wishlist`, `/completion/rewards`, `/referral/milestones`), §4.10 si un kind de notification a été ajouté.
2. Vérifier que `.docs/02-database.md` décrit toutes les tables et clés `game_config` des migrations 0032 à 0036, avec les statuts passés à « Migrée » ; mettre à jour `DESIGN_SYSTEM.md` §8 avec les écrans P0.
3. Régénérer `.docs/INDEX.md` via `docker compose --profile tools run --rm dev bun run docs:index` ; mettre à jour `.docs/03-active-task.md` (statut, branche, gate) et ajouter l'entrée de session dans `.docs/08-journal.md`.

### `2)` Banc complet et gate

1. Lancer toute la suite E2E dans Docker avec `docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test`, ou la commande équivalente documentée par le dépôt ; corriger les specs existantes dont les attentes de navigation changent sans relâcher leurs assertions.
2. Lancer `bun run gate` puis `ci:check` complet dans Docker ; vérifier en particulier l'étape « Documentation », le budget de contexte et l'étape « Mesure de charge ».
3. Vérifier la rejouabilité des migrations 0032 à 0036 : sur une base de test neuve, supprimer les tables de migration, lancer `db:migrate` deux fois, constater l'idempotence.

### `3)` Vérification navigateur et clôture

1. Démarrer la pile de développement ou la pile E2E et vérifier au navigateur (Playwright ou navigateur) les états clés : ticket d'essai anonyme, modale de bienvenue et réclamation, quêtes et série, souhaits et alerte, récompenses de complétion, parrainage progressif ; vérifier aussi le vivier de features marquées « gate verte, navigateur en attente » dans `.docs/03-active-task.md` (Palmarès thème, corps SSR, dictionnaire, accès règles, instantané de révélation, exemplaires, Atelier) ; consigner captures ou constats dans `.docs/sessions/etude-concurrence/` ou le journal de tâche.
2. Vérifier qu'aucune API externe n'est appelée au runtime par les nouveaux écrans (onglet réseau) et qu'aucun secret n'a été ajouté.
3. Ne pas commiter ni fusionner sans demande explicite ; si la livraison est demandée, créer la branche `feat/p0-activation-retention`, commits atomiques `type(scope): impératif en français`, PR brouillon vers `main`, sans fusion.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `docs:check` est vert ; `INDEX.md` est à jour ; les sections d'architecture, de base et de design décrivent les cinq migrations et les nouveaux écrans ; `.docs/03-active-task.md` reflète exactement l'état livré et le journal est dans `08`. |
| 2 | Les suites E2E, specs, lint, typecheck, base et perf sont vertes ; les migrations 0032 à 0036 se rejouent deux fois sans erreur ; aucune spec existante n'a été ignorée ou affaiblie. |
| 3 | Le parcours navigateur P0 est vérifié et documenté ; aucun appel externe runtime ; aucun commit ni fusion effectué sans demande explicite ; la gate finale est verte. |
