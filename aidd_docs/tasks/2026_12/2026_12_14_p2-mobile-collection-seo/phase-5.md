---
status: pending
---

# Instruction: Clôture P2 — banc E2E, documentation, gate et vérification navigateur

## Architecture projection

```txt
.
├── .docs/01-architecture.md     ✏️ modify  (§4.2, §4.5, §4.9, §4.10, §4.12)
├── .docs/02-database.md         ✏️ modify  (§4.27, §4.28, statuts des tables)
├── DESIGN_SYSTEM.md             ✏️ modify  (§8, §9, §12)
├── .docs/03-active-task.md      ✏️ modify  (statut de la tâche P2)
├── .docs/08-journal.md          ✏️ modify  (entrée de session P2 et rituel de release)
├── .docs/INDEX.md               ✏️ modify  (régénéré par docs:index)
└── packages/e2e/tests/mobile.spec.ts ✏️ modify  (si la navigation a changé)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | Démarrer la pile E2E et la base de test dédiée | Banc prêt avec TLS et alias `hexamap.test` | system |
| Happy path | Lancer `bun run gate` puis `bun run ci:check` dans Docker | Les six étapes sont vertes, y compris documentation, specs et mesure de charge | system |
| Happy path | Parcours navigateur P2 : prompt d'installation (simulé et iOS), `/passeport`, commune de cœur sur `/compte`, `/albums`, épingles et cadre sur vitrine publique, page `/communes/<code>` | Chaque écran est atteignable, les actions principales fonctionnent sur fixture ou état vide, aucun débordement à 390 px | browser |
| Edge case | Rejouer les migrations 0043 et 0044 sur base neuve après suppression des tables de migration, deux fois | Migration idempotente, aucune erreur, colonnes et tables conformes | system |
| Edge case | Vérifier le budget de contexte et `docs:check` | `docs:check` vert, `INDEX.md` à jour, aucun journal dans le contexte injecté | system |
| Teardown | Arrêter la pile E2E et supprimer les comptes de test | Aucun conteneur orphelin, base de développement intacte | system |

## Tasks to do

### `1)` Documentation, décisions et cadence

1. Vérifier et compléter `.docs/01-architecture.md` (§4.2 routes, §4.5 front, §4.9 écrans/nav, §4.10 PWA, §4.12 SEO), `.docs/02-database.md` §4.27 et §4.28 (statuts « Migrée »), `DESIGN_SYSTEM.md` §8/§9/§12.
2. Documenter dans `.docs/08-journal.md` le rituel de release P2 (checklist de gate, vérification navigateur, note de version dans `03-active-task` et journal) et mettre à jour la carte de `.docs/03-active-task.md` (statut, branche, gate).
3. Régénérer `.docs/INDEX.md` avec `bun run docs:index` dans Docker ; vérifier `docs:check`.

### `2)` Banc complet et gate

1. Lancer la suite E2E complète dans Docker (`docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test` ou la commande documentée) ; corriger les specs de navigation, SEO ou design system sans affaiblir leurs assertions.
2. Lancer `bun run gate` puis `ci:check` complet dans Docker ; vérifier le budget de contexte, la mesure de charge et l'absence de régression des specs existantes.
3. Rejouer les migrations 0043 et 0044 deux fois sur une base neuve et consigner la preuve dans le journal.

### `3)` Vérification navigateur et clôture

1. Vérifier au navigateur (Playwright ou navigateur dans Docker) les parcours P2 avec captures ou constats : prompt d'installation (événement simulé, report, iOS), passeport et commune de cœur, albums et épingles/cadre sur vitrine publique, page commune SSR avec Open Graph et version mobile 390 px.
2. Vérifier qu'aucun appel externe n'est émis au runtime par les pages SEO, le passeport ou les albums ; vérifier qu'aucune donnée de géolocalisation, aucun paiement, aucun partenaire B2B et aucun i18n n'ont été introduits.
3. Ne pas commiter ni fusionner sans demande ; si la livraison est demandée, branche `feat/p2-mobile-collection-seo`, commits atomiques `type(scope): impératif en français`, PR brouillon vers `main`.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | `docs:check` vert ; `INDEX.md` à jour ; architecture, base et design system décrivent les deux migrations et les nouveaux écrans ; le rituel de release est dans le journal et le statut dans `03-active-task`. |
| 2 | `ci:check` complet vert ; E2E complets verts ; migrations 0043 et 0044 rejouables deux fois ; aucune spec ignorée ou affaiblie. |
| 3 | Parcours navigateur P2 vérifié et documenté ; aucun appel externe runtime ; aucune monétisation, aucun B2B, aucun i18n ; aucun commit ou fusion sans demande ; gate finale verte. |
