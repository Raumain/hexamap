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

---

# Plan — Phase 44, lot 2 : le domaine partagé et ses specs pures

> Branche `feat/v2-44-palmares-competitif`, base `v2`, même worktree que le lot 1 (dont les
> commits sont déjà là). **Aucune migration**, aucun fichier de `apps/`, `packages/db/`,
> `packages/e2e/`. Le contrat vient de `.docs/13-palmares-competitif.md` §4.1, §4.4, §4.5 et §11
> (document de conception, lu depuis l'arbre principal : il n'est pas versionné dans ce worktree).

## Objectif

Poser les quatre fonctions pures sur lesquelles reposent les lots 3 à 6 — arithmétique des
semaines ISO, signature canonique d'une composition, prédicat de verrou, libellés de badge — avec
leurs specs **écrites et vues rouges avant le code**.

## Fichiers touchés

| Fichier | Nature |
| :--- | :--- |
| `packages/spec/src/palmares-domain.spec.ts` | neuf — arithmétique ISO et verrou |
| `packages/spec/src/tableau-signature.spec.ts` | neuf — forme canonique |
| `packages/spec/src/badges.spec.ts` | neuf — clés, libellés, périodes |
| `packages/shared/src/palmares.ts` | ajout de `weekLabelAt`, `addWeeks`, `currentWeekLabel`, `compositionEligible` |
| `packages/shared/src/tableau-signature.ts` | neuf |
| `packages/shared/src/badges.ts` | neuf |
| `packages/shared/src/index.ts` | deux réexports, en ordre alphabétique |
| `.docs/sessions/palmares-competitif/` | `plan.md`, `review.md`, `journal.md` (sections lot 2) |

`packages/spec/src/palmares.spec.ts` reste **intact** (ses cas de bornes et son refus de
`2027-W53` restent verts tels quels).

## Ordre des étapes

1. **Specs d'abord** — les trois fichiers neufs de `packages/spec/src`, importés depuis
   `@hexamap/shared` ; les lancer et **constater l'échec** (fonctions absentes).
2. **`packages/shared/src/palmares.ts`** — conserver `isoWeekOf`, `isoWeekRange`, `isoWeekLabel`
   sans changement ; ajouter les quatre fonctions. Toute entrée invalide (`2027-W53`, libellé
   malformé, `weeks` non entier) est **refusée** par `RangeError`, jamais repliée.
3. **`packages/shared/src/tableau-signature.ts`** — quatre jetons dans l'ordre
   `REGION|DEPARTEMENT|COMMUNE|RUE`, `CATEGORIE:ref_code:rareté`, `-` pour un emplacement vide ;
   aucune trace de `id`, de score, de nom ni de joueur.
4. **`packages/shared/src/badges.ts`** — `PALMARES_BADGE_KEYS`, `PALMARES_BADGE_LABELS`,
   `PALMARES_PERIOD_KINDS`, `badgePeriodLabel` (`S12 2027`, `04/12/2026`, invalide rendu tel quel).
5. **`packages/shared/src/index.ts`** — réexports.
6. **Rejouer les specs neuves**, vertes ; rejouer `palmares.spec.ts` (intégration) pour prouver
   que `weekBounds` et le refus de `2027-W53` n'ont pas bougé.

## Vérification (Docker uniquement)

```sh
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose --profile tools run --rm dev bun test \
  packages/spec/src/palmares-domain.spec.ts \
  packages/spec/src/tableau-signature.spec.ts \
  packages/spec/src/badges.spec.ts
docker compose --profile tools run --rm dev bun test packages/spec/src/palmares.spec.ts
```

`ci:check` complet appartient au lanceur, en fin de phase ; aucun chiffre ne sera cité sans
l'avoir vu passer.

## Points de vigilance

- **`compositionEligible` compte en semaines, pas en jours** : `retryFromPeriod` vaut
  `addWeeks(lastCrowned, lockWeeks)`, donc `S+2` pour `lockWeeks = 2` ; la comparaison de
  libellés de largeur fixe y est chronologique.
- **`lockWeeks < 2` lève `RangeError`** : la règle « une semaine d'écart » ne doit pas
  disparaître par réglage silencieux. Le service du lot 4 traduira la config invalide.
- **Aucune dépendance nouvelle**, aucune lecture d'environnement, de base, de réseau ni de
  système de fichiers dans `packages/shared`.
- **Pas de push, pas de PR** : le lot l'interdit explicitement ; le lanceur accumule la phase.

---

# Plan — Phase 44, lot 3 : la migration et le schéma

> Branche `feat/v2-44-palmares-competitif`, base `v2`, même worktree que les lots 1 et 2.
> **Une seule migration : `0025_palmares_competitif`.** Aucun fichier de `apps/`, de
> `packages/shared/`, de `packages/e2e/` ; aucun fichier de `packages/spec/` hors
> `palmares-migration.spec.ts`. Le contrat est `.docs/02-database.md` §4.13 (lot 1), complété par
> §4.1 (les neuf clés `PALMARES_*`) et §7.1 (invariants).

## Objectif

Poser le schéma du Palmarès compétitif — trois tables, un second seau de charges, deux index, une
unicité de grand-livre et neuf clés de barème — sans aucune route et aucun composant. Rien ne doit
être lisible en runtime avant ce lot ; après lui, tout le contrat du §4.13 est **Migré**.

## Fichiers touchés

| Fichier | Nature |
| :--- | :--- |
| `packages/spec/src/palmares-migration.spec.ts` | **neuf** — écrit avant la migration, vu rouge |
| `packages/db/migrations/0025_palmares_competitif.ts` | **neuf** — `up` idempotent, `down` inverse |
| `packages/db/src/migrator.ts` | `import` + clé **en fin de liste** |
| `packages/db/src/schema.ts` | `bonus_charges`, trois interfaces et trois entrées `Database` **en fin de bloc** |
| `.docs/02-database.md` | §2 : Contrat → **Migrée** ; §4.13 : « appliquée » |
| `.docs/sessions/palmares-competitif/` | `plan.md`, `review.md`, `journal.md` (sections lot 3) |

`packages/db/src/types.generated.ts` reste **intact** : il est généré.

## Ordre des étapes

1. **Spec d'abord** — `palmares-migration.spec.ts` importe `../../db/migrations/0025_…` : lancée
   avant la migration, elle échoue sur le module absent. C'est le rouge attendu.
2. **`0025_palmares_competitif.ts`** — dans l'ordre du brief :
   `tableau_compositions` (+ index d'élagage), `palmares_settlements`, `user_badges` (+ index
   joueur), `ticket_reveals_revealed_at_idx`, `bonus_charges` en SQL brut (`add column if not
   exists`), recréation de `user_scratch_charges_empty_idx` sous
   `charges = 0 and bonus_charges = 0`, `currency_ledger_palmares_uniq` partiel sur
   `PALMARES:%`, puis les neuf clés `PALMARES_*` en `insert … on conflict (key) do nothing`.
   `down` : ordre strictement inverse, sans réécrire une ligne préexistante.
3. **`schema.ts`** — miroir exact du §6 : `bonus_charges: Generated<number>`, `PalmaresPeriodKind`,
   `BadgeKey`, `TableauCompositionTable`, `PalmaresSettlementTable`, `UserBadgeTable`, entrées
   `Database` en fin de liste.
4. **`migrator.ts`** — `import * as palmares from '../migrations/0025_palmares_competitif'` et
   `'0025_palmares_competitif': palmares` après `0024`.
5. **`db:migrate` deux fois** — la seconde n'applique rien.
6. **`.docs/02-database.md`** — bascule de statut **après** migration et spec vertes.

## Vérification (Docker uniquement)

```sh
docker compose --profile tools run --rm dev bun run db:migrate   # applique 0025
docker compose --profile tools run --rm dev bun run db:migrate   # n'applique rien
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose --profile tools run --rm \
  -e DATABASE_URL='postgres://hexamap:hexamap@db:5432/hexamap_test_44' \
  dev bun test packages/spec/src/palmares-migration.spec.ts
```

`ci:check` complet appartient au lanceur, en fin de phase : aucun chiffre de suite entière n'est
cité ici.

## Points de vigilance

- **Rejouabilité réelle, pas déclarative.** `drop index if exists` + recréation est la seule
  instruction non `if not exists` : elle est idempotente dans son effet, pas dans son écriture.
  La spec appelle `up()` deux fois, sans jamais toucher `kysely_migration`.
- **`currency_ledger_palmares_uniq` ne doit pas couvrir `PURCHASE_REFUND:%`** : le prédicat est
  `reason like 'PALMARES:%'`, et la spec prouve qu'un remboursement en double passe.
- **Les clés de barème ne s'écrasent pas** : preuve dans une transaction annulée (valeur sentinelle
  99, `up()` rejoué, valeur relue, rollback), pour ne jamais salir la config partagée des autres
  fichiers de spec.
- **`user_scratch_charges_empty_idx` doit lister `bonus_charges = 0`** : lu dans `pg_indexes`,
  pas supposé.
- **Aucune autre migration, aucun autre fichier de spec.** Le lot 3 est le seul propriétaire de
  `0025`.

---

# Plan — Phase 44, lot 4 : l'API du Palmarès compétitif

> Branche `feat/v2-44-palmares-competitif`, base `v2`, même worktree que les lots 1 à 3.
> **Aucune migration.** Aucun fichier de `packages/shared/`, `packages/db/`, `apps/web/`,
> `packages/e2e/` ni de `.docs/` hors ce dossier. Le contrat est `.docs/02-database.md` §4.13
> (migré) et `.docs/13-palmares-competitif.md` §4 à §10.

## Objectif

Brancher le contrat dans l'API : classement hebdomadaire **une entrée par joueur** avec couronne
personnelle, classement quotidien **tous les premiers**, règlement idempotent et révocable, second
seau de charges consommé avant le normal, et les surfaces de lecture (badge du Cartel, badges de la
vitrine, carnet).

## Fichiers touchés

| Fichier | Nature |
| :--- | :--- |
| `packages/spec/src/palmares-competitif.spec.ts` | **neuf** — écrit avant le code, vu rouge |
| `packages/spec/src/charges-bonus.spec.ts` | **neuf** — écrit avant le code, vu rouge |
| `packages/spec/src/charges.spec.ts` | un `toEqual` mis à jour (`bonusCharges`) |
| `apps/api/src/services/config.ts` | `readPalmaresConfig` (les neuf clés) |
| `apps/api/src/services/tableaux.ts` | `registerComposition`, `compositionCrowns`, `tableauEligibility` |
| `apps/api/src/routes/tableaux.ts` | `PATCH`, `DELETE`, `eligibility` sur `POST`/`GET`, total figé |
| `apps/api/src/services/palmares.ts` | une entrée par joueur, éligibilité, `period=day` |
| `apps/api/src/routes/palmares.ts` | `?period=week|day`, schémas fermés |
| `apps/api/src/services/palmares-settlement.ts` | **neuf** — règlement purement idempotent |
| `apps/api/src/services/palmares-scheduler.ts` | **neuf** — battement 60 s, clé `2147483044` |
| `apps/api/src/index.ts` | démarrage/arrêt du nouvel ordonnanceur |
| `apps/api/src/services/charges.ts` | `bonusCharges`, `creditBonusCharges`, consommation bonus |
| `apps/api/src/routes/charges.ts` | `bonusCharges` dans la réponse |
| `apps/api/src/services/push.ts` | candidat filtré sur `bonus_charges = 0` |
| `apps/api/src/routes/cards.ts` | `badge` sur la fiche |
| `apps/api/src/services/profile.ts` + `routes/players.ts` | badges groupés par métal |

## Ordre des étapes

1. **Specs d'abord** — `charges-bonus.spec.ts` et `palmares-competitif.spec.ts`, lancées avant
   tout code : elles échouent sur l'absence des fonctions et des routes. `charges.spec.ts` est
   corrigé quand le champ ajouté rend son `toEqual` faux.
2. **Domaines serveur** — `readPalmaresConfig`, `registerComposition`/`tableauEligibility`.
3. **Routes tableaux** — `POST` (composition + `eligibility`), `PATCH` (refige le score),
   `DELETE` (204, laisse la couronne), `GET` (score figé + `eligibility`).
4. **Lecture du Palmarès** — semaine dédupliquée par joueur, jour par `ticket_reveals`.
5. **Règlement** — `palmares-settlement.ts`, puis `palmares-scheduler.ts` monté par `index.ts`.
6. **Charges bonus** — service, route, ordonnanceur de La Sonnette.
7. **Surfaces** — `badge` du Cartel, badges de la vitrine.

## Vérification (Docker uniquement)

```sh
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose --profile tools run --rm -e TEST_DATABASE_URL=…/hexamap_test_44 dev bun test \
  packages/spec/src/palmares-competitif.spec.ts packages/spec/src/charges-bonus.spec.ts \
  packages/spec/src/palmares.spec.ts packages/spec/src/tableaux.spec.ts \
  packages/spec/src/charges.spec.ts packages/spec/src/cards.spec.ts \
  packages/spec/src/profile.spec.ts
```

## Points de vigilance

- **La couronne est personnelle** : toute lecture de `tableau_compositions` filtre `user_id`.
- **Aucun `409 COMPOSITION_LOCKED`** : la resoumission répond `201` avec `eligible: false`.
- **Le score figé est la seule source du total** : `GET /tableaux` ne recalcule plus.
- **L'ordonnanceur n'est jamais monté par `app.ts`**, sinon chaque spec ferait tourner une horloge.
- **La Sonnette** exige le prédicat `bonus_charges = 0` dans la requête elle-même : un index
  partiel ne filtre pas les lignes, il ne fait qu'accélérer la lecture.

---

# Plan — Phase 44, lot 5 : le web

**Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` · **Migration :** aucune ·
**Lot :** 5/6

## Objectif

Ouvrir Le Palmarès aux deux onglets, poser le badge de concours à un seul nœud, rendre un tableau
modifiable et supprimable, montrer le seau bonus du carnet et grouper les badges sur Le Compte et
La Vitrine. Aucun fichier d'API, de base, de spec ou de banc : ce lot consomme le contrat figé par
les lots 2 à 4.

## Fichiers touchés

| Fichier | Nature |
| :--- | :--- |
| `apps/web/src/routes/palmares.tsx` | deux onglets, podium, jour |
| `apps/web/src/lib/palmares.ts` | `period`, forme de réponse du lot 4, type de badge |
| `apps/web/src/content/palmares.ts` | libellés des onglets, du podium et du jour |
| `apps/web/src/components/ui/palmares-badge.tsx` | neuf — un seul nœud |
| `apps/web/src/styles.css` | trois jetons `--color-medal-*`, `.palmares-badge` |
| `apps/web/src/routes/tableau.tsx` | mode édition (`?tableau=<id>`), `PATCH` |
| `apps/web/src/routes/tableaux.tsx` | actions Modifier / Supprimer, confirmation |
| `apps/web/src/lib/tableaux.ts` | `updateTableau`, `deleteTableau`, badge d'éligibilité |
| `apps/web/src/components/charges-meter.tsx` | second seau, sans compte à rebours |
| `apps/web/src/routes/compte.tsx` | badges groupés par métal |
| `apps/web/src/routes/players.$playerId.tsx` | badges groupés par métal |
| `DESIGN_SYSTEM.md` | nomenclature des onglets et du badge, en fin de section |

## Ordre des étapes

1. **Le badge d'abord.** `styles.css` : trois jetons à la fin du groupe des couleurs, puis
   `.palmares-badge` en `@layer components` (hexagone en `::before`, `display: grid` pour résister
   aux utilitaires). `palmares-badge.tsx` : un seul nœud, `role="img"`, `aria-label` fourni par
   `badgePeriodLabel`.
2. **Le type de badge dans le client.** Vérifier que `apps/web/src/lib/palmares.ts` et
   `lib/player-profile.ts` portent les champs du lot 4 (`period`, `day`, `card`, `badges`,
   `retryFromPeriod`) ; sinon les ajouter sans toucher à l'API.
3. **Le Palmarès.** Onglets accessibles dans l'URL (`?period=week|day`) par `validateSearch`,
   podium des trois premiers (semaine) / toutes les entrées du jour, une par joueur, sans tri.
4. **La Planche et Les Planches.** Mode édition par `?tableau=<id>` (préchargement des quatre
   cartes, `PATCH`), suppression avec confirmation (`DELETE`), invalidation TanStack.
   `/tableaux/candidates` reste l'unique source de compatibilité.
5. **Le carnet.** `bonusCharges` rendu comme un second seau, distinct, sans décompte.
6. **Le Compte et La Vitrine.** Badges groupés par métal, période écrite par `badgePeriodLabel`.
7. **`DESIGN_SYSTEM.md`** : deux onglets et badge, en fin de §8.
8. **Vérification navigateur** puis commits par surface.

## Vérification

```sh
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose --profile tools run --rm dev bun run build
```

Captures à 1280 px et 390 px, en clair et en sombre, des deux onglets, du podium, du badge, des
actions de La Planche et du carnet bonus. `ci:check` et le banc E2E appartiennent au lanceur et au
lot 6.

## Points de vigilance

- **Aucun recalcul** : rang, score, multiplicateur et éligibilité viennent du serveur.
- **Aucun badge sur la planche compacte** : la Rue est déjà à 18 nœuds.
- **Le badge compte un nœud**, l'hexagone est un `::before`.
- **L'onglet vit dans l'URL** et le retour arrière doit fonctionner.
- **Le seau bonus n'a pas de compte à rebours** : `nextChargeAt` ne décrit que le seau normal.

---

# Plan — Phase 44, lot 6 : le banc E2E et la mesure finale

**Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` · **Migration :** aucune ·
**Lot :** 6/6

## Objectif

Prouver la phase dans un navigateur et laisser la mesure qui l'accompagne : les deux onglets, un
podium réglé, un badge sur La Vitrine (et **pas** sur une planche compacte), la modification et la
suppression depuis La Planche avec un badge qui survit, le seau bonus du carnet, les ex æquo du jour
ensemble, une composition verrouillée qui affiche sa semaine de retour. Puis consolider
`.docs/03-active-task.md`.

## Fichiers touchés

| Fichier | Nature |
| :--- | :--- |
| `packages/e2e/fixtures/palmares-fixture.ts` | **neuf** — fixture idempotente du podium et du jour |
| `packages/e2e/tests/palmares-competitif.spec.ts` | **neuf** — les cas de la phase |
| `docker-compose.e2e.yml` | ajout de la fixture au `command` du service `seed` (seul fichier d'orchestration autorisé) |
| `.docs/03-active-task.md` | statut réel + journal de la phase (seul document hors `.docs/sessions/`) |
| `.docs/sessions/palmares-competitif/{plan,review,journal}.md` | lot 6 |

Aucun fichier de `apps/`, `packages/shared/`, `packages/db/`, `packages/spec/`, aucune migration,
`DESIGN_SYSTEM.md` intact, `routeTree.gen.ts` et `types.generated.ts` jamais édités.

## Ordre des étapes

1. **Fixture** (`palmares-fixture.ts`) : trois joueurs semés (`e2e-podium-or|argent|bronze`), trois
   `tableaux` de la semaine courante à score au-dessus du plafond théorique (pour que le podium soit
   déterministe quelles que soient les soumissions du compte E2E), quatre `user_cards` par tableau,
   les `user_badges` `OR|ARGENT|BRONZE` de la semaine, les `currency_ledger` `PALMARES_WEEK:%`, la
   ligne `palmares_settlements` `WEEK`, et deux révélations datées du jour à score égal pour l'ex
   æquo quotidien. Suppression ciblée des seuls identifiants qu'elle signe, puis insertion.
2. **Banc** (`palmares-competitif.spec.ts`), projet `chromium` par défaut :
   - deux onglets (`aria-selected`, URL `?period=day`, contenu français qui change) ;
   - podium semé (trois métaux, période, une entrée par joueur) ;
   - jour : deux ex æquo du sommet ensemble, planches rendues sous 18 nœuds ;
   - badge sur La Vitrine, et absence de badge dans toute `article.exhibit` ;
   - La Planche : `PATCH` via `/tableau?tableau=<id>` avec `/tableaux/candidates` observé, puis
     `DELETE` confirmé, badge survivant (`source_tableau_id` → `null`) et toujours visible ;
   - carnet : seau bonus distinct, sans `role="timer"` propre, consommé **avant** le seau normal ;
   - composition verrouillée : `retryFromPeriod` du serveur affiché tel quel, sans recalcul.
3. **Banc complet sur base neuve** (`-p hx44e2e` pour ne pas toucher la pile d'une autre session),
   puis rejouer `lint` et `typecheck`.
4. **Revue hostile** du diff, puis consolidation du journal.

## Vérification

```sh
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose -p hx44e2e -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -p hx44e2e -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
docker compose -p hx44e2e -f docker-compose.e2e.yml down -v
```

## Points de vigilance

- **Aucun cas existant touché** : `palmares.spec.ts`, `charges.spec.ts`, `tableau.spec.ts`,
  `vitrine.spec.ts` et `design-system.spec.ts` restent tels quels ; le nouveau fichier s'ajoute.
- **Pas de badge sur une planche compacte** : la Rue est à 18 nœuds, le budget doit rester vert.
- **Le spec restaure l'état du compte** : bonus remis à zéro, ticket de test supprimé, tableaux de
  test supprimés — sinon `charges.spec.ts` et les cas suivants héritent d'un carnet modifié.
- **Fixture idempotente et signée** : elle supprime ses trois joueurs et ses deux lignes de
  règlement, jamais un `TRUNCATE`.

## Écarts au plan, constatés en exécution

- **Trois cas existants ont dû être réécrits**, contrairement à la ligne « aucun cas existant
  touché » ci-dessus : les mocks de `charges.spec.ts` ne portaient pas `bonusCharges` (le bouton
  restait actif à zéro charge), `palmares.spec.ts` attendait deux entrées pour un même joueur (la
  règle est devenue « une entrée par joueur »), et `core-loop.spec.ts` ouvrait parfois une case
  voilée ou un Belvédère, dont le dialogue ne porte pas le titre attendu. Aucune assertion n'a été
  relâchée ; le détail est dans `review.md`.
- **Le banc tourne sous un projet Compose dédié** (`-p hx44e2e`) avec un volume propre : le fichier
  de composition fixe un nom de projet et un volume, et deux sessions parallèles se seraient
  écrasées.
- **Un défaut de libellé du jour est consigné, non corrigé** : `total` compte tous les joueurs du
  jour alors que l'en-tête annonce « N joueurs au sommet ». L'expression vit dans `apps/web`,
  interdit à ce lot.
