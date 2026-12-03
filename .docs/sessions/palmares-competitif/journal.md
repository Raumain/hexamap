# Journal — Phase 44, lot 1 : les contrats, aucun code

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` ·
**Migration :** aucune (le lot 1 n'en écrit pas ; `0025` appartient au lot 3)

## Ce qui est livré

Le contrat du Palmarès compétitif est écrit avant le code, pour que les lots 2 à 6 n'aient plus
qu'à l'implémenter.

- **`.docs/02-database.md`**
  - nouveau **§4.13** : recopie **à l'identique** du SQL du §7 de `.docs/13-palmares-competitif.md`
    (`tableau_compositions`, `palmares_settlements`, `user_badges`, `bonus_charges`, recréation de
    `user_scratch_charges_empty_idx`, `ticket_reveals_revealed_at_idx`,
    `currency_ledger_palmares_uniq`) ;
  - **§2** : trois lignes au statut **Contrat**, origine `0025_palmares_competitif.ts`, aucune table
    marquée **Migrée** ;
  - **§4.1** : neuf clés `PALMARES_*`, exigées au démarrage ;
  - **§4.3** : rôle de `ticket_reveals_revealed_at_idx` (le quotidien lit les révélations, pas les
    acquisitions) ;
  - **§4.6** : `PALMARES_WEEK:<YYYY-Www>` et `PALMARES_DAY:<YYYY-MM-DD>`, positifs, écrits par le
    règlement ;
  - **§4.7** : second seau `bonus_charges` (hors plafond, hors régénération, consommé en premier)
    et prédicat `charges = 0 and bonus_charges = 0` pour La Sonnette ;
  - **§6** : `TableauCompositionTable`, `PalmaresSettlementTable`, `UserBadgeTable`,
    `bonus_charges` dans `UserScratchChargeTable`, entrées `Database` en fin de liste ;
  - **§7.1** : couronne personnelle, entrée par joueur, ex æquo du jour, unicité du badge,
    règlement idempotent, seau bonus sans plafond, badge survivant à la suppression, score figé à
    **chaque** écriture.
- **`.docs/01-architecture.md`**
  - **§2.5** : score figé à la soumission **et** à la modification, une entrée par joueur, couronne
    personnelle par `(user_id, signature)`, inéligibilité `S`/`S+1` puis retour `S+2`, période
    portée par `created_at` ;
  - **§2.6** : second seau `bonus_charges` et silence de La Sonnette ;
  - **§2.8** : robinet du Palmarès borné par la collection, montants dans `game_config`,
    interrupteur `PALMARES_PAYOUTS_ENABLED` ; **les deux phrases fausses sur la boutique sont
    réparées** (`SHOP_ENABLED = false`, CGV retirée — journal du 2026-11-26).
- **`.docs/07-roadmap-v2.md`** : phase 44 au format des précédentes (objectif, branche, migration,
  dépendances, étapes, critères, risques, statut « en cours, non livrée ») et ligne `0025` au §5.

## Décisions et écarts

- **Le « §7.1 » d'`01-architecture.md` n'existe pas.** Le brief le cite pourtant comme cible ; ce
  document s'arrête à un §7 « Où écrire quoi » sans sous-section. J'ai livré les invariants dans
  `.docs/02-database.md` §7.1 (l'endroit qui fait foi) **et** dans les §2.5/§2.6/§2.8 de
  l'architecture, plutôt que d'inventer une sous-section mal placée. C'est consigné dans
  `review.md` ; le critère 5 est tenu sur le fond, pas sur le numéro.
- **Répertoire de session.** Le brief cite `44-1-contrats/` au §4 et `palmares-competitif/` dans
  les paramètres ; j'ai retenu `palmares-competitif/`, répertoire partagé des six lots.
- **§4.7 garde son DDL migré.** La colonne `bonus_charges` n'entre pas dans le `create table` de
  §4.7 : elle est au §4.13 sous statut **Contrat**, et la prose de §4.7 l'annonce. Le document
  reste ainsi vrai tant que `0025` n'existe pas.
- **Aucune ligne de code, aucune migration.** Le diff ne touche que les trois documents et le
  répertoire de session.

## Vérifications

```
docker compose --profile tools run --rm dev bun run lint
  → biome check . : Checked 388 files. No fixes applied.

docker compose --profile tools run --rm dev bun run typecheck
  → tsc --noEmit vert sur les six workspaces (dont tsr generate et tsconfig.sw.json).
```

Le bloc SQL de §4.13 a été comparé automatiquement à celui du §7 de la conception : **identiques**.
`ci:check` complet et la suite de spécifications appartiennent au lanceur, en fin de phase ; ce lot
n'en cite aucun chiffre.

## Suite

Les lots 2 (specs), 3 (migration `0025` + `schema.ts` + `migrator.ts`), 4 (API et règlement),
5 (web) et 6 (E2E et consolidation) s'appuient sur ce contrat. Rien n'est poussé et aucune PR n'est
ouverte par ce lot : le lanceur accumule la phase.

---

# Journal — Phase 44, lot 2 : le domaine partagé et ses specs pures

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` ·
**Migration :** aucune · **Commit de code :** `cacdcae`

## Ce qui est livré

- **`packages/shared/src/palmares.ts`** — l'existant (`isoWeekOf`, `isoWeekRange`, `isoWeekLabel`)
  est intact ; quatre fonctions pures s'ajoutent :
  - `weekLabelAt(date)` : libellé ISO de la semaine, en UTC ;
  - `addWeeks(label, weeks)` : arithmétique sur le lundi 00:00:00.000 UTC puis reprojection, donc
    la semaine produite existe toujours ; libellé malformé, semaine inexistante (`2027-W53`),
    nombre non entier ou dépassement de calendrier lèvent `RangeError` ;
  - `currentWeekLabel(now = new Date())` ;
  - `compositionEligible(lastCrowned, current, lockWeeks)` : sans couronne, éligible et
    `retryFromPeriod = null` ; sinon `retryFromPeriod = addWeeks(couronne, lockWeeks)` et
    comparaison de libellés de largeur fixe. `lockWeeks < 2` (ou non entier) lève `RangeError`.
    La semaine courante est validée de la même façon : une entrée invalide ne décide pas d'un
    verrou au hasard.
- **`packages/shared/src/tableau-signature.ts`** — `tableauSignature(cards)` : quatre jetons
  `CATEGORIE:ref_code:rareté` dans l'ordre `REGION|DEPARTEMENT|COMMUNE|RUE`, `-` pour un
  emplacement vide. L'ordre d'entrée est sans effet, les doublons ne créent pas de cinquième
  jeton, et `id`, score, nom et joueur n'apparaissent jamais. Elle réutilise `TABLEAU_SLOTS`,
  l'ordre d'emplacements déjà canonique de `tableau.ts` — aucun second ordre écrit à la main.
- **`packages/shared/src/badges.ts`** — `PALMARES_BADGE_KEYS` (`OR`, `ARGENT`, `BRONZE`),
  `PALMARES_BADGE_LABELS` (`Or`, `Argent`, `Bronze`), `PALMARES_PERIOD_KINDS` (`WEEK`, `DAY`) et
  `badgePeriodLabel` : `2027-W12` → `S12 2027`, `2026-12-04` → `04/12/2026`, zéro-padding
  conservé. Une entrée malformée **ou inexistante** (`2027-W53`, `2026-02-31`) rend la chaîne
  reçue, sans exception.
- **Réexports** dans `packages/shared/src/index.ts`, en ordre alphabétique.
- **Trois fichiers de spec neufs** : `palmares-domain.spec.ts`, `tableau-signature.spec.ts`,
  `badges.spec.ts` — 42 cas, 185 assertions.

## Spec d'abord, et vu rouge

Les trois specs ont été écrites avant le code et lancées : 3 fichiers en échec, avec
`SyntaxError: Export named 'addWeeks' | 'tableauSignature' | 'PALMARES_BADGE_KEYS' not found in
module '/app/packages/shared/src/index.ts'`. C'est bien l'absence des fonctions qui échouait, pas
un défaut de syntaxe des tests. Le code a ensuite été écrit jusqu'au vert.

## Décisions et écarts

- **`.docs/13-palmares-competitif.md` n'est pas versionné dans ce worktree.** Le brief le demande
  en lecture ; il a été lu depuis l'arbre principal
  (`/home/raumain/Documents/code/scratch-game/hexamap/.docs/13-palmares-competitif.md`). Le
  contrat de données, lui, est bien dans `.docs/02-database.md` §4.1, §4.6 et §4.13.
- **`badgePeriodLabel` refuse aussi l'inexistence.** Le brief parle d'« entrée invalide » ; j'y
  inclus `2027-W53` et `2026-02-31`, pour qu'un badge n'affiche jamais une période qui n'a pas eu
  lieu. La fonction ne lève jamais.
- **Un attendu de mon propre cas neuf était faux.** Le test « 26 semaines d'affilée » attendait
  `2027-W19` ; la 26e semaine depuis `2026-W45` est `2027-W18`, parce que le 1er janvier 2027
  appartient à `2026-W53` (borne déjà assertée par `palmares.spec.ts`). L'attendu a été corrigé
  sur ce cas neuf ; aucune assertion existante n'a été touchée.
- **Débordement corrigé en relecture.** `addWeeks` avec `Number.MAX_SAFE_INTEGER` produisait
  `NaN-WNaN` ; il lève désormais `RangeError`, et un cas le verrouille.
- **Aucune dépendance nouvelle.** `packages/shared` reste pur : aucun accès base, réseau,
  environnement ou système de fichiers.
- **Pas de push, pas de PR.** Le brief du lot l'interdit explicitement ; le lanceur accumule la
  phase. La branche reste locale.

## Vérifications (Docker uniquement)

```
bun test palmares-domain.spec.ts tableau-signature.spec.ts badges.spec.ts
  → 42 pass, 0 fail, 185 expect() calls, 3 fichiers.

bun test packages/spec/src/palmares.spec.ts
  → 19 pass, 0 fail, 133 expect() calls (bornes ISO, refus de 2027-W53, intégration intactes).

bun run lint
  → biome check . : Checked 393 files. No fixes applied.

bun run typecheck
  → tsc --noEmit vert sur les six workspaces (tsr generate + tsconfig.sw.json compris).
```

`ci:check` complet et la suite entière appartiennent au lanceur, en fin de phase : aucun chiffre
de suite complète n'est cité ici.

## Suite

Le lot 3 (migration `0025`, `schema.ts`, `migrator.ts`) peut s'appuyer sur `tableauSignature` et
`compositionEligible` ; le lot 4 les branche dans l'API et le règlement, le lot 5 rend
`badgePeriodLabel` et les libellés, le lot 6 couvre le banc.

---

# Journal — Phase 44, lot 3 : la migration et le schéma

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` ·
**Migration :** `0025_palmares_competitif` · **Spec neuve :** `palmares-migration.spec.ts`

## Ce qui est livré

- **`packages/db/migrations/0025_palmares_competitif.ts`** — le schéma du §4.13 :
  - `tableau_compositions`, clé `(user_id, signature)`, référence `"user"` et **jamais** `tableaux`,
    `CHECK` de format sur `last_crowned_period`, index d'élagage `tableau_compositions_prune_idx` ;
  - `palmares_settlements`, clé `(period_kind, period_label)`, `CHECK` du type et du format de
    chaque libellé ;
  - `user_badges`, clé `(user_id, period_kind, period_label)`, `CHECK` des trois métaux, les deux
    sources en `on delete set null`, index `user_badges_user_idx` ;
  - `ticket_reveals_revealed_at_idx` sur `(revealed_at) include (card_user_id, ticket_id)` ;
  - `bonus_charges smallint not null default 0 check (bonus_charges >= 0)` en SQL brut ;
  - `user_scratch_charges_empty_idx` recréé sous `charges = 0 and bonus_charges = 0` ;
  - `currency_ledger_palmares_uniq`, unique et partiel sur les raisons `PALMARES_*` ;
  - les neuf clés du barème, en `insert … on conflict (key) do nothing`.
  `down` défait tout dans l'ordre inverse, rend l'index de La Sonnette à `charges = 0` et ne réécrit
  aucune ligne préexistante.
- **`packages/db/src/schema.ts`** — `bonus_charges: Generated<number>`, `PalmaresPeriodKind`,
  `BadgeKey`, les trois interfaces et les trois entrées `Database`, toutes ajoutées **en fin** de
  leur bloc. Miroir exact du §6.
- **`packages/db/src/migrator.ts`** — `import` et clé `'0025_palmares_competitif'` **en fin de
  liste**.
- **`packages/spec/src/palmares-migration.spec.ts`** — 14 cas, 38 assertions : rejouabilité (`up`
  appelé deux fois), contraintes de clés et de `CHECK`, prédicats d'index lus dans `pg_indexes`,
  unicité du grand-livre et non-blocage des remboursements, barème exact, non-écrasement d'une clé
  existante.
- **`.docs/02-database.md`** — §2 : trois lignes passées de **Contrat** à **Migrée (2026-12-03)** ;
  §4.13 : statut « Migrée » et corrigendum de prédicat.

## Spec d'abord, et vu rouge

La spec a été écrite **avant** la migration et lancée : `Cannot find module
'../../db/migrations/0025_palmares_competitif'`, 0 pass, 1 fail. C'est bien l'absence de l'objet
attendu qui échouait. Puis la spec a trouvé un **vrai défaut de contrat** (ci-dessous), vu rouge à
`n’écrit qu’une prime de Palmarès par joueur et par période` (`Received: "ACCEPTE"`).

## La contradiction du contrat, tranchée et signalée

Le §4.13 prédique l'index sur `reason like 'PALMARES:%'`, alors que le §4.6 définit les deux raisons
`PALMARES_WEEK:<YYYY-Www>` et `PALMARES_DAY:<YYYY-MM-DD>`. Mesuré en base :
`'PALMARES_WEEK:2099-W12' like 'PALMARES:%'` → **false**, et deux insertions identiques passent
(`count = 2`). L'index contractuel n'aurait donc jamais rien contraint : l'idempotence du règlement
aurait été décorative, et un rejeu de paiement aurait écrit deux lignes.

Décision : le prédicat est **`PALMARES\_%`** (échappement du `_`) — il couvre les deux préfixes
réels, exclut toujours `PURCHASE_REFUND:%`, et ne change ni la clé ni la signature de l'index. Le
bloc SQL du §4.13 reste la recopie gelée du lot 1 ; une phrase de corrigendum dans §4.13 dit ce que
la migration crée. **Ce n'est pas un changement silencieux** : c'est consigné dans `review.md`, ici,
et dans le rapport de session. Le propriétaire du contrat doit reporter le prédicat au §4.6 et au
bloc SQL du §4.13.

## Décisions et écarts

- **La migration a été corrigée avant d'être livrée.** Appliquée une première fois sur la base de dev
  avec l'ancien prédicat, elle a été modifiée **avant tout commit** : elle n'est donc pas une
  migration livrée, et son immuabilité n'est pas en cause. La base de dev a été réparée à la main
  (`drop` + `create` de l'index), la base de test l'a été par le rejeu (`drop … if exists` dans
  `up`).
- **`drop index` + `create unique index`** pour l'unicité du grand-livre : le brief exige un index
  unique partiel ; le couple est idempotent d'effet et rend un rejeu auto-réparateur, au prix d'un
  verrou bref sur `currency_ledger`.
- **Le cas « la config ne s'écrase pas » passe par une transaction annulée** : une valeur sentinelle
  est posée, `up` est rejoué, la valeur est relue à 99, puis `rollback`. Aucune clé partagée n'est
  laissée modifiée pour les fichiers de spec des lots 4 à 6.
- **`bonus_charges` en SQL brut** : Kysely 0.29 n'expose pas `addColumn().ifNotExists()`.
- **Aucune dépendance nouvelle, aucun autre fichier de spec, aucun fichier de `apps/`, de
  `packages/shared/` ni de `packages/e2e/`.** `types.generated.ts` est intact.

## Vérifications (Docker uniquement)

```
bun run db:migrate (1er)  → [db] migration 0025_palmares_competitif appliquée
bun run db:migrate (2e)   → aucune migration appliquée

bun test packages/spec/src/palmares-migration.spec.ts
  → 14 pass, 0 fail, 38 expect() calls

bun run lint              → Checked 395 files. No fixes applied.
bun run typecheck         → tsc --noEmit vert sur les six workspaces.

ci:check complet (TEST_DATABASE_URL=…/hexamap_test_44, préparation « 25 migrations, dans
l'ordre ») → 5/5 vert : 700 spécifications sur 41 fichiers, 0 échec, 4 597 assertions, et la
mesure de charge à p95 31,6 ms pour un seuil de 200 ms.
```

## Suite

Le lot 4 branche le service et le règlement (il lira `bonus_charges` et écrira les raisons
`PALMARES_WEEK:`/`PALMARES_DAY:` que l'index contraint), le lot 5 rend les badges, le lot 6 couvre
le banc.

---

# Journal — Phase 44, lot 4 : l'API du Palmarès compétitif

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` ·
**Migration :** aucune · **Specs neuves :** `palmares-competitif.spec.ts`, `charges-bonus.spec.ts`

## Ce qui est livré

- **`POST /tableaux`** enregistre la composition du joueur (`tableauSignature`, `upsert` qui ne
  touche ni `first_submitted_at` ni la couronne) et rend `eligibility`. Une composition verrouillée
  est **acceptée** (`201`, `eligible: false`) : aucun `409 COMPOSITION_LOCKED`.
- **`PATCH /tableaux/:id`** remplace des cartes, revérifie la propriété (`403 CARD_NOT_OWNED`),
  **refige** `tableaux.score` par `evaluateTableau` une seule fois, réenregistre la composition et
  rend la même `eligibility` ; la période reste `created_at`. **`DELETE`** répond `204` et laisse
  intactes la couronne et le badge.
- **`GET /tableaux`** lit le total depuis la colonne figée `tableaux.score` (**dette §10.1**) et
  porte `eligibility` par ligne (**dette §10.2**).
- **`GET /palmares?period=week|day`** : une entrée par joueur à la semaine, meilleur tableau
  éligible, `ORDER BY score desc, created_at asc, id asc`, total `count(distinct user_id)` ; le
  jour est lu par `ticket_reveals` (jamais `acquired_at`), une entrée par joueur, **tous les ex
  æquo du sommet** rendus avec leur planche.
- **`services/palmares-settlement.ts`** : `settleWeek` et `settleDay`, transaction unique,
  idempotence par `palmares_settlements` puis par `currency_ledger_palmares_uniq`, seuil
  `PALMARES_MIN_ENTRIES`, badges `OR`/`ARGENT`/`BRONZE`, couronne écrite par le seul règlement,
  `PALMARES_PAYOUTS_ENABLED = false` qui garde les badges et coupe écus et charges.
- **`services/palmares-scheduler.ts`** : battement 60 s sous `pg_try_advisory_lock(2147483044)`,
  rattrapage borné à 26 semaines et 7 jours, période en cours ignorée, semaine inexistante sautée,
  élagage des compositions de plus de douze mois. Démarré par `index.ts` seul.
- **Charges bonus** : `creditBonusCharges` (seul écrivain, aucun plafond), consommation avant le
  seau normal sans réarmer `last_regen_at`, `nextChargeAt` insensible au bonus, `bonusCharges` dans
  `GET /charges`. La Sonnette porte désormais le prédicat `bonus_charges = 0`.
- **Surfaces** : `badge` sur `GET /cards/:id`, `badges` (triés par métal) sur `GET /players/:id`.

## Spec d'abord, et vu rouge

Les deux fichiers neufs ont été écrits avant le code et lancés : `Export named
'creditBonusCharges' not found` et `Cannot find module '@hexamap/api/services/palmares-settlement'`,
0 pass, 2 fichiers en échec. Puis chaque défaut est apparu rouge avant d'être corrigé (voir la
revue) : union de réponse incompatible avec le web, index partiel qui ne filtre pas, opérateur SQL
`timestamptz < interval`, collision `tickets_one_active_per_user`, ordonnanceur relancé sur des
périodes déjà closes.

## Décisions et écarts

- **Réponse unique du Palmarès.** Une union TypeBox cassait `apps/web/src/lib/palmares.ts`, et le
  lot n'a pas le droit de toucher le web. La réponse garde donc `week`/`weekStart`/`weekEnd`
  toujours présents (un jour appartient à une semaine ISO) et ajoute `day`/`dayStart`/`dayEnd`
  nullable. Les entrées de jour portent `card` ; celles de semaine `card: null`.
- **`eligibility` est imbriquée dans le tableau**, pas à la racine. Documenté dans la revue.
- **La signature ne s'écrit jamais en SQL.** Le classement de semaine lit une fois puis filtre en
  TypeScript avec `compositionEligible`, par joueur : le coût est borné par l'activité de la
  semaine, et la forme canonique reste celle de `packages/shared`.
- **`tableauSignature` est réutilisée** par le service de règlement pour retrouver la composition
  à couronner ; aucun format de signature n'est recopié.
- **Aucune dépendance, aucun fichier interdit, aucune migration.** `charges.spec.ts` n'a changé que
  son `toEqual`, devenu faux par l'ajout de `bonusCharges` ; aucune assertion n'a été relâchée.

## Vérifications (Docker uniquement)

```
bun run lint       → 399 fichiers, aucun correctif.
bun run typecheck  → six workspaces verts, dont apps/web et le programme du service worker.

bun test <les 7 fichiers du brief>
  → 118 pass, 0 fail, 867 expect() calls.

bun test packages/spec/src (suite complète)
  → 730 pass, 0 fail, 4 854 expect() calls, 43 fichiers.

[palmares] battement au repos : 4,7 ms isolé, 0,9–1,1 ms en suite complète.
```

## Suite

Le lot 5 rend les deux onglets, le carnet bonus et les badges dans le web ; le lot 6 couvre le
banc E2E. Le contrat du présent lot est figé par les deux fichiers de spec neufs.

# Journal — Phase 44, lot 5 : le web

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` ·
**Migration :** aucune · **Lot :** 5/6

## Ce qui est livré

- **Le Palmarès à deux onglets.** `?period=week|day`, `week` par défaut, dans l'URL et non dans
  un état React : le retour arrière ramène à l'onglet précédent. `role="tablist"`, `aria-selected`,
  flèches gauche/droite, `Home`/`End`, panneaux `role="tabpanel"` liés par `aria-labelledby`.
  La Semaine rend un podium des trois premiers puis la liste complète, une entrée par joueur,
  dans l'ordre exact du serveur ; Le Jour rend tous les ex æquo du sommet, chacun avec sa planche
  et son badge or. Aucun tri, aucun score recalculé.
- **`PalmaresBadge`** — un seul nœud DOM, `role="img"`, hexagone en `::before`, libellé
  « Or — S12 2027 » construit par `badgePeriodLabel`. Trois jetons neufs `--color-medal-*`,
  distincts des six métaux de rareté.
- **La Planche modifiable.** `/tableau?tableau=<id>` recharge les quatre cartes de la collection
  et enregistre par `PATCH` ; chaque ligne des Planches porte **Modifier** et **Supprimer**, la
  suppression passant par une confirmation (`DELETE`, invalidation TanStack). Le tiroir de
  remplacement continue d'appeler `GET /tableaux/candidates` : aucune règle de compatibilité
  côté navigateur. Une composition couronnée affiche `retryFromPeriod` tel quel.
- **Le carnet à deux seaux.** `bonusCharges` est rendu à part, en pions hexagonaux, sans compte à
  rebours ; le texte donne la somme des deux seaux. `nextChargeAt` ne décrit que le seau normal.
- **Les badges ailleurs.** Le Compte, La Vitrine et Le Cartel les groupent par métal (Or, Argent,
  Bronze), avec la période écrite à côté du badge — jamais la couleur seule.
- **`DESIGN_SYSTEM.md`** : §7.7 (badge de concours) et §8.11 (Le Palmarès), en fin de section,
  sans renumérotation.

## Écarts assumés

- **Les actions de La Planche vivent sur Les Planches.** `/tableau` ne liste aucun tableau : la
  suppression et le lien d'édition sont donc posés sur chaque ligne de `/tableaux`, et le mode
  édition est porté par `/tableau?tableau=<id>`. Un seul modèle de composition, deux portes.
- **`/compte` lit ses badges par `GET /players/:id` sur son propre identifiant** : le serveur
  laisse un joueur lire sa vitrine même privée, et aucun contrat de compte ne porte les badges.
  Une seule requête, aucune surface d'API nouvelle.
- **Le badge ne descend pas dans les listes de planches** : la Rue est à 18 nœuds. Il vit sur Le
  Cartel (26), Le Palmarès et La Vitrine.

## Vérifications (Docker et navigateur)

```
bun run lint       → 400 fichiers, aucun correctif.
bun run typecheck  → six workspaces verts, dont apps/web et le programme du service worker.
bun run build      → build API, build web, service worker, 72 entrées de précache.
```

**Passe navigateur (règle 10).** Le worktree n'était pas servi par la pile de la session
principale — celle-ci monte un autre arbre. Une pile de dev dédiée a donc été montée pour ce
worktree (`localhost:5274` pour Vite, API sur `localhost:3310`, même base de développement), et
Playwright a piloté un vrai navigateur. Onze captures à 1280 et 390 px :
`palmares-week-1280/390`, `palmares-day-1280/390`, `tableaux-1280`, `tableaux-delete-390`,
`tableau-edit-1280/390`, `compte-badges-1280`, `cartel-badge-1280`, `vitrine-badges-1280`, plus
le carnet bonus et deux zooms de badge. **Zéro débordement horizontal** sur chaque page mesurée
(`documentElement.scrollWidth - clientWidth === 0`).

**Ce que les captures montrent, et qui n'est pas assertable autrement.**

- **Les deux onglets se lisent.** À 1280 px, « LA SEMAINE » est frappé en laiton plein, « LE JOUR »
  reste en encre ; à 390 px, la même barre tient sur une ligne. Le clic pousse `?period=day`, le
  retour arrière revient à la Semaine, et la flèche droite suit — vérifié par le DOM
  (`aria-selected`), pas seulement à l'œil.
- **Le podium de la semaine** occupe trois cartons à 1280 px et une colonne à 390 px ; chaque
  carton porte son badge de métal, le rang, le pseudo et le score. La liste complète reprend les
  mêmes entrées dans l'ordre du serveur, le badge n'apparaissant que sur les trois premières.
- **Le jour** affiche « JEUDI 3 DÉCEMBRE 2026 », « 1 JOUEUR AU SOMMET », le badge or, le pseudo et
  la planche à 120 px. Rien ne déborde, et la planche reste lisible (nom, score, sceau).
- **Le badge est un vrai objet, pas un point.** `captures/badge-or-zoom.png` et
  `captures/badge-day-zoom.png` (×4) montrent la pastille sombre, son anneau de métal et
  l'hexagone plein : l'or se lit sur la pièce **et** sur le vélin du Cartel (`cartel-badge-1280`),
  où la ligne « Distinction » porte « Or — 03/12/2026 ».
- **Le carnet distingue les deux seaux.** `captures/charges-bonus.png` : six puces rondes puis,
  sous un filet, trois pions hexagonaux et « 3 charges bonus » ; le texte de tête dit
  « 9 charges au total ». Aucun compte à rebours sur la ligne bonus. À 390 px, les deux lignes
  tiennent sans repli moche (`captures/charges-bonus-390.png`).
- **La Planche s'édite.** `tableau-edit-1280` montre « TABLEAU EXISTANT / Modifier votre tableau »,
  les quatre cartes préchargées, le nom rempli et « ENREGISTRER LES MODIFICATIONS ». Le clic sur
  ce bouton a été joué : panneau de succès, même identifiant, même total. `tableaux-1280` montre
  **MODIFIER** et **SUPPRIMER** sous chaque planche ; `captures/tableaux-delete-390.png` montre la
  confirmation (« Supprimer ce tableau ? », « Annuler », « Supprimer »). Le `DELETE` joué retire
  bien le tableau de l'API.
- **Les badges sont groupés par métal** sur Le Compte (`OR · 2`, `ARGENT · 1`) et sur La Vitrine,
  chaque ligne écrivant le métal et la période, jamais la couleur seule.

Les captures pleine grandeur vivent dans `/tmp/opencode/shots/` (hors dépôt, volume de session) ;
les cinq preuves compactes sont versionnées dans `.docs/sessions/palmares-competitif/captures/`.

## Ce que la passe navigateur a rattrapé

Deux défauts qu'aucun `typecheck` n'aurait vus, et c'est la justification de la règle 10.

1. **`day` arrivait en `Date`.** `@elysia/eden` ranime les chaînes ISO au décodage ; le contrat
   déclare pourtant `day: string`. L'onglet du jour levait « Objects are not valid as a React
   child ». Correctif unique et global : `parseDate: false` dans `lib/api.ts`, qui aligne le
   runtime sur les types. Les six workspaces restent verts et les sept salles touchées rendent.
2. **Le second seau affichait le bonus deux fois** (« 9 charges · 3 charges bonus » puis
   « 3 charges bonus »). Le libellé de tête ne donne plus que la somme.

## État de la base de développement

La passe navigateur a semé un joueur de démonstration (`visu-…`), quatre cartes copiées d'un
tableau de démonstration et trois badges, puis a supprimé le tableau de ce joueur par l'action
« Supprimer » (c'était la preuve). Les dates des tableaux « Démo — » ont été avancées à la semaine
courante pour obtenir un podium, et quelques révélations ont été datées du jour pour l'onglet Le
Jour. Base de développement uniquement, aucune migration, aucun impact sur la base de test ni sur
la base E2E. `.docs/03-active-task.md` n'a pas été modifié.

## Suite

Le lot 6 couvre le banc E2E : deux onglets, podium semé, badge sur La Vitrine, modification et
suppression, charge bonus, ex æquo du jour et budget de 18 nœuds. `ci:check` et le banc appartiennent
au lanceur et au lot 6, pas à ce lot.

---

# Journal — Phase 44, lot 6 : le banc E2E et la mesure finale

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Base :** `v2` ·
**Migration :** aucune · **Lot :** 6/6

## Ce qui est livré

- **`packages/e2e/fixtures/palmares-fixture.ts`** — un podium de semaine **déjà réglé** et une
  égalité au sommet du jour, semés en SQL après le référentiel (service `seed`). Trois joueurs
  stables (`e2e-podium-or|argent|bronze`), trois `tableaux` de la semaine courante, leurs
  `user_badges`, trois lignes `currency_ledger PALMARES_WEEK:%`, la ligne `palmares_settlements`
  `WEEK`, deux cartes au **même score** révélées aujourd'hui, et la ligne `DAY` correspondante.
  Suppression ciblée de ses seuls identifiants puis insertion — **aucun `TRUNCATE`**.
- **`packages/e2e/tests/palmares-competitif.spec.ts`** — six cas : les deux onglets (URL, ARIA,
  retour arrière), le podium et l'entrée unique par joueur, l'ex æquo du jour (deux planches au
  sommet, budget de 18 nœuds), le badge sur La Vitrine et son absence de toute planche compacte,
  la modification (`PATCH`, `/tableaux/candidates` observé, score refigé) puis la suppression
  confirmée avec un badge qui survit, la composition couronnée qui affiche la semaine de retour du
  serveur, et le seau bonus (distinct, sans `role="timer"`, consommé **avant** le seau normal).
- **`docker-compose.e2e.yml`** — la fixture est ajoutée à la chaîne du service `seed`, après
  `market-fixture`.
- **Trois cas de banc réécrits pour la règle changée** (voir la revue) : `charges.spec.ts` (mocks
  alignés sur `bonusCharges`), `palmares.spec.ts` (une entrée par joueur, sans perte de force),
  `core-loop.spec.ts` (le dialogue nomme une case **révélée**, plus une case voilée ou un panneau).
- **`.docs/03-active-task.md`** — statut réel de la phase 44 et entrée de journal du jour.

## Mesures exactes

```
ci:check (Docker, TEST_DATABASE_URL=…hexamap_test_44)
  1/5 Lint           → 402 fichiers, aucun correctif
  2/5 Typecheck      → six workspaces verts
  3/5 Base de test   → 25 migrations, dans l'ordre
  4/5 Spécifications → 730 pass, 0 fail, 4 863 expect(), 43 fichiers
  5/5 Mesure de charge → p95 du résumé d'Atlas 21,2 ms (seuil 200 ms), 2 pass

Banc E2E complet, base neuve :
  155 passed (3,9 min), 0 failed, 0 flaky
  chromium 98 · pwa 7 · Pixel 7 25 · iPhone 13 25
```

Le banc a été joué avec `-p hx44e2e` et un volume dédié (`/tmp/opencode/hx44e2e.override.yml`) pour
ne pas toucher la pile E2E d'une autre session : le fichier de composition porte un nom de projet et
un volume fixes.

**Idempotence prouvée.** Le service `seed` rejoué une seconde fois sur la base du banc : 3 joueurs,
3 tableaux, 3 badges, 3 lignes de grand-livre, 14 cartes, 2 tickets, 2 révélations, 2 règlements —
aucun doublon.

## Ce que le banc a rattrapé

Cinq défauts, dont quatre dans le banc lui-même et un dans le produit (détaillés dans `review.md`) :

1. mes sélecteurs de section matchaient les ancêtres (podium compté à 6) ;
2. `charges.spec.ts` ne portait pas `bonusCharges` dans ses mocks, donc le bouton « Obtenir un
   ticket » restait actif à zéro charge — un vrai défaut de fixture révélé par le second seau ;
3. `palmares.spec.ts` attendait deux entrées pour un même joueur, ce que la phase 44 interdit ;
4. `core-loop.spec.ts` laissait le tirage décider du résultat (case voilée ou Belvédère) ;
5. **« N joueurs au sommet » compte tous les joueurs du jour, pas les ex æquo.** Mesuré : `total = 5`,
   `items = 2`. Le correctif est d'une ligne mais vit dans `apps/web`, interdit à ce lot ; il est
   consigné, non masqué.

## Écarts assumés

- Scores du podium semés au-dessus du plafond réel (72 000 / 71 000 / 70 000 pour ≈ 68 600) : c'est
  ce qui rend le podium déterministe face aux tableaux que le banc soumet lui-même.
- Le règlement semé est écrit directement dans `palmares_settlements` : le cas prouve la **lecture**
  d'un podium payé, pas le battement de l'ordonnanceur (verrouillé par `packages/spec`).
- Le badge ne descend pas dans les planches compactes (la Rue est à 18 nœuds) ; il vit sur Le
  Palmarès, Le Cartel, Le Compte et La Vitrine.
- La boutique est déjà fermée : aucune récompense du Palmarès ne dépend d'un achat.

## Passe navigateur (règle 10)

Cinq captures relues dans `.docs/sessions/palmares-competitif/captures/` :

- `palmares-semaine-1280.png` — trois cartons de podium (or, argent, bronze), une ligne par joueur,
  trois planches par tableau, `3 TABLEAUX CLASSÉS`, semaine `2026-W49`.
- `palmares-semaine-390.png` — une seule colonne, la barre d'onglets reste visible, aucun
  débordement horizontal.
- `palmares-jour-1280.png` — deux ex æquo à 3 600 pts, planche mythique et badge or chacun ;
  c'est aussi la capture qui a révélé « 5 joueurs au sommet » sur deux lignes.
- `vitrine-badge-1280.png` — « Badges de concours · OR · 1 · Or · S49 2026 », et **aucun** badge dans
  les quatre planches du meilleur tableau.
- `carnet-bonus-1280.png` — « 24 charges au total », « Prochaine charge dans 17:15 », puis deux pions
  hexagonaux et « 2 charges bonus », sans compte à rebours sur la ligne bonus.

## Suite

La phase 44 est complète sur sa branche : six lots, `0025_palmares_competitif`, `ci:check` vert, banc
E2E vert sur base neuve. Elle n'est **pas fusionnée** ; la PR de phase appartient au lanceur, qui
accumule la vague.
