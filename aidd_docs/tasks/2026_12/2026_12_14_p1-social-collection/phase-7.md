---
status: pending
---

# Instruction: Clôture P1 — banc E2E, documentation, gate et vérification navigateur

## Architecture projection

```txt
.
├── .docs/01-architecture.md     ✏️ modify  (§2, §4.2, §4.9)
├── .docs/02-database.md         ✏️ modify  (§4.22 à §4.26, statuts des tables)
├── .docs/11-atelier.md          ✏️ modify  (§9, §10)
├── DESIGN_SYSTEM.md             ✏️ modify  (§7 planche Monument, §8 écrans, §10 mouvement)
├── .docs/03-active-task.md      ✏️ modify  (statut de la tâche P1)
├── .docs/08-journal.md          ✏️ modify  (entrée de session P1)
└── .docs/INDEX.md               ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Démarrer la pile E2E et la base de test dédiée | Banc prêt avec TLS et alias `hexamap.test` | system |
| Happy path | Lancer `bun run gate` puis `bun run ci:check` dans Docker | Les six étapes sont vertes, y compris documentation, specs et mesure de charge | system |
| Happy path | Parcours navigateur P1 : `/defis` (défi du jour et duel), `/cercles`, `/marche` onglet Enchères, `/atelier` fonte, `/patrimoine` tirage, révélations | Chaque écran est atteignable, les actions principales fonctionnent sur fixture ou état vide, aucun débordement à 390 px | browser |
| Edge case | Rejouer les migrations 0037 à 0041 sur base neuve après suppression des tables de migration, deux fois | Migration idempotente, aucune erreur d'intégrité, `ref_monuments` contient 24 lignes | system |
| Edge case | Vérifier le budget de contexte et `docs:check` | `docs:check` vert, `INDEX.md` à jour, aucun journal dans le contexte injecté | system |
| Teardown | Arrêter la pile E2E et supprimer les comptes de test | Aucun conteneur orphelin, base de développement intacte | system |

## Tasks to do

### `1)` Documentation et décisions

1. Vérifier et compléter `.docs/01-architecture.md` §2 (défis, cercles, enchères, fonte, monuments), §4.2 (toutes les routes `/challenges`, `/circles`, `/market/auctions`, `/atelier/melt`, `/monuments`), §4.9 (nouveaux écrans et nav secondaire).
2. Vérifier `.docs/02-database.md` §4.22 à §4.26, les statuts « Migrée » et les clés `game_config`, `.docs/11-atelier.md` §9/§10 et `DESIGN_SYSTEM.md` §7/§8/§10.
3. Régénérer `.docs/INDEX.md` avec `docs:index`, mettre à jour `.docs/03-active-task.md` (statut, branche, gate) et écrire l'entrée de session dans `.docs/08-journal.md`.

### `2)` Banc complet et gate

1. Lancer la suite E2E complète dans Docker (`docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test` ou la commande documentée) ; corriger les specs de navigation ou de design system sans relâcher leurs assertions.
2. Lancer `bun run gate` puis `ci:check` complet dans Docker ; vérifier le budget de contexte, la mesure de charge et l'absence de régression des 1 000+ specs existantes.
3. Rejouer à la main la migration 0041 sur une base neuve pour vérifier le trigger d'intégrité référentielle et le semis des monuments ; documenter la preuve dans le journal.

### `3)` Vérification navigateur et clôture

1. Vérifier au navigateur (Playwright ou navigateur dans Docker) les parcours P1, avec captures ou constats consignés : défi du jour et duel, création/adhésion à un cercle, enchère avec deux comptes, fonte de doublons, tirage d'un monument et planche Monument, révélation animée et partage.
2. Vérifier qu'aucun nouvel appel externe n'est émis au runtime, que les noms de tables et migrations respectent `.docs/02-database.md`, et qu'aucun secret n'a été ajouté.
3. Ne pas commiter ni fusionner sans demande ; si la livraison est demandée, branche `feat/p1-social-collection`, commits atomiques `type(scope): impératif en français`, PR brouillon vers `main`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `docs:check` vert ; `INDEX.md` à jour ; architecture, base, Atelier et design system décrivent les cinq migrations et les nouveaux écrans ; statut et journal à jour. |
| 2 | `ci:check` complet vert ; E2E complets verts ; migrations 0037 à 0041 rejouables deux fois ; aucune spec ignorée ou affaiblie. |
| 3 | Parcours navigateur P1 vérifié et documenté ; aucun appel externe runtime ; aucun commit ou fusion sans demande ; gate finale verte. |
