# Revue — Phase 44, lot 1 (les contrats)

> Relecture hostile du diff, faite après `lint` et `typecheck`. Verdict : **prêt à livrer**,
> avec une réserve de forme explicitée plus bas (le « §7.1 » d'`01-architecture.md` demandé
> par le brief n'existe pas dans ce document).

## Contrôle du périmètre

`git diff --name-only` et `git status --porcelain` :

```
.docs/01-architecture.md
.docs/02-database.md
.docs/07-roadmap-v2.md
.docs/sessions/palmares-competitif/   (neuf)
```

Aucun fichier de `apps/`, `packages/` ou `scripts/`. Aucune migration, aucun `schema.ts`, aucun
`migrator.ts`. `.docs/13-palmares-competitif.md`, `.docs/03-active-task.md`, `ROADMAP.md`,
`AGENTS.md` et `DESIGN_SYSTEM.md` sont intacts.

## Critères d'acceptation

| # | Critère | État |
| :--- | :--- | :--- |
| 1 | §4.13 dont le SQL correspond exactement au §7 de la conception | **Tenu** — extraction automatique des deux blocs : `IDENTICAL`. |
| 2 | Trois tables + colonne + index au statut **Contrat**, jamais **Migrée** | **Tenu** — trois lignes ajoutées au §2, origine `0025_palmares_competitif.ts`. |
| 3 | `PALMARES_WEEK` / `PALMARES_DAY` dans la liste fermée du §4.6 | **Tenu** — deux lignes positives, écrivain : le règlement. |
| 4 | Les neuf clés `PALMARES_*` au §4.1, type/valeur/rôle | **Tenu**. |
| 5 | `01-architecture.md` §2.5, §2.6, §2.8 amendés, phrase fausse sur la boutique réparée | **Tenu pour §2.5/§2.6/§2.8** ; voir la réserve sur §7.1. |
| 6 | `07-roadmap-v2.md` contient la phase 44 | **Tenu** — section au format, statut « en cours, non livrée ». |
| 7 | `lint` et `typecheck` verts | **Tenu** — `biome check .` 388 fichiers, 0 erreur ; `tsc --noEmit` vert sur les six workspaces. |
| 8 | Aucun fichier de `apps/`, `packages/`, `scripts/` | **Tenu**. |
| 9 | Au moins un commit | **Tenu** — voir le journal. |

## Réserve de forme — le « §7.1 » d'`01-architecture.md`

Le brief demande d'amender « §7.1 » de `.docs/01-architecture.md` (idempotence du règlement, badge
survivant à la suppression). **Ce document n'a pas de §7.1** : son §7 s'appelle « Où écrire quoi »
et n'a aucune sous-section ; les invariants vivent dans `.docs/02-database.md` §7.1. Inventer un
« §7.1 » sous « Où écrire quoi » aurait été une section mal placée, et un invariant dupliqué dans
un tableau de renvois.

La substance est donc livrée **là où elle fait foi** :

- `.docs/02-database.md` §7.1 : couronne personnelle par `(user_id, signature)`, une entrée par
  joueur, ex æquo du jour tous premiers, unicité du badge par période, règlement idempotent, seau
  bonus sans plafond, badge survivant à la suppression de son objet, score figé à **chaque**
  écriture.
- `.docs/01-architecture.md` §2.5 (entrée par joueur, couronne, `S`/`S+1`/`S+2`, score figé à la
  soumission **et** à la modification), §2.6 (second seau), §2.8 (robinet borné, idempotence,
  badge survivant).

Le critère 5 est donc coché sur le fond, pas sur la lettre d'un numéro de section inexistant.

## Défauts trouvés en relecture

Aucun *deal-breaker*.

- **Suggestion — §4.7 garde le DDL migré sans `bonus_charges`.** C'est volontaire : le §4.7 décrit
  l'état **Migré** (`0020`) et la prose annonce le contrat `0025` ; mettre la colonne dans le
  `create table` migré rendrait le document faux jusqu'au lot 3. Le DDL de la colonne est au
  §4.13, sous statut **Contrat**.
- **Suggestion — deux répertoires de session cités par le brief.** `44-1-contrats/` apparaît au
  §4 du brief, `palmares-competitif/` dans les paramètres de session. J'ai retenu
  `palmares-competitif/`, qui est le répertoire partagé des six lots et l'autorité d'exécution.
- **Suggestion — libellé d'affichage vs libellé de stockage.** Le badge affiche `04/12/2026`
  (`badgePeriodLabel`), mais `period_label` stocke `2026-12-04`. C'est la conception : la
  comparaison et l'unicité se font sur l'ISO, l'affichage est français. Aucune dépendance i18n.

## Vérifications réellement exécutées

```
docker compose --profile tools run --rm dev bun run lint
  → biome check . : Checked 388 files. No fixes applied.

docker compose --profile tools run --rm dev bun run typecheck
  → tsc --noEmit vert sur packages/shared, packages/db, apps/api, apps/web
    (tsr generate + tsconfig.sw.json compris), packages/spec, packages/e2e.
```

Aucune spécification n'est jouée par ce lot : `ci:check` complet appartient au lanceur, en fin de
phase. Aucun chiffre de spécifications n'est donc cité ici — il n'a pas été mesuré.

---

# Revue — Phase 44, lot 2 (le domaine partagé)

> Relecture hostile du diff, faite après les specs, `lint` et `typecheck`. Verdict : **prêt à
> livrer**.

## Contrôle du périmètre

Fichiers touchés :

```
packages/shared/src/palmares.ts            (ajout de 4 fonctions, existant intact)
packages/shared/src/tableau-signature.ts   (neuf)
packages/shared/src/badges.ts              (neuf)
packages/shared/src/index.ts               (2 réexports)
packages/spec/src/palmares-domain.spec.ts  (neuf)
packages/spec/src/tableau-signature.spec.ts (neuf)
packages/spec/src/badges.spec.ts           (neuf)
.docs/sessions/palmares-competitif/        (plan, revue, journal)
```

Aucun fichier de `apps/`, `packages/db/`, `packages/e2e/`, aucune migration, aucun
`packages/spec/src/palmares.spec.ts` modifié. Aucune dépendance ajoutée.

## Critères d'acceptation

| # | Critère | État |
| :--- | :--- | :--- |
| 1 | `weekBounds` et le refus de `2027-W53` intacts | **Tenu** — `isoWeekOf`, `isoWeekRange`, `isoWeekLabel` non modifiés ; `palmares.spec.ts` rejoué, 19/19 vert. |
| 2 | `weekLabelAt`, `addWeeks`, `currentWeekLabel`, `compositionEligible` purs | **Tenu** — aucun import de base, réseau, environnement ni système de fichiers. |
| 3 | `tableauSignature` stable sur l'ordre et les doublons, ignore les identifiants | **Tenu** — quatre permutations, doublon d'entrée, copies à `id`/score différents dans la spec. |
| 4 | `PALMARES_BADGE_KEYS`, libellés et `badgePeriodLabel` | **Tenu** — `S12 2027`, `04/12/2026`, zéro-padding, invalide rendu tel quel. |
| 5 | Specs neuves vertes | **Tenu** — 42 cas, 185 assertions, 0 échec. |
| 6 | `lint` et `typecheck` verts | **Tenu** — 393 fichiers, 0 erreur ; six workspaces. |
| 7 | Au moins un commit | **Tenu**. |

## Défauts trouvés en relecture

Aucun *deal-breaker*. Deux points corrigés **pendant** la relecture, avant commit :

- **Débordement de calendrier dans `addWeeks`.** `weeks = Number.MAX_SAFE_INTEGER` produisait un
  `Date` invalide, donc `isoWeekOf` rendait `NaN` et le libellé `NaN-WNaN` — un repli silencieux,
  exactement ce que le contrat interdit. `Number.isNaN(target.getTime())` lève désormais
  `RangeError`, et un cas de spec le verrouille.
- **Le test des 26 semaines attendait `2027-W19`.** L'attendu était faux : 2027 n'a pas de
  `2027-W01` au 1er janvier (cette semaine appartient à `2026-W53`), donc 26 semaines depuis
  `2026-W45` finissent en `2027-W18`. Le calcul est cohérent avec les bornes existantes de
  `palmares.spec.ts` (`2026-W53` = 28/12/2026 → 04/01/2027). L'attendu a été corrigé sur mon
  propre cas neuf ; aucune assertion existante n'a été touchée.

Suggestions, non bloquantes :

- **`compositionEligible` valide aussi la semaine courante** (malformée ou inexistante →
  `RangeError`), au-delà du seul `lockWeeks < 2` demandé. Une comparaison de chaînes sur une
  entrée invalide déciderait d'un verrou au hasard ; refuser est plus sûr.
- **`badgePeriodLabel` refuse une semaine ou une date inexistante** (`2027-W53`, `2026-02-31`)
  en rendant la chaîne reçue. Le brief parle d'« entrée invalide » ; j'y inclus l'inexistence,
  pour ne jamais afficher une période qui n'a pas eu lieu.
- **Deux cartes de même catégorie dans l'entrée** : le jeton lexicographiquement le plus petit
  l'emporte, ce qui garde la sortie indépendante de l'ordre. Les tableaux réels ont quatre
  catégories distinctes ; c'est une garde, pas un cas d'usage.

## Vérifications réellement exécutées

```
docker compose --profile tools run --rm dev bun test \
  packages/spec/src/palmares-domain.spec.ts \
  packages/spec/src/tableau-signature.spec.ts \
  packages/spec/src/badges.spec.ts
  → 42 pass, 0 fail, 185 expect() calls, 3 fichiers.

docker compose --profile tools run --rm dev bun test packages/spec/src/palmares.spec.ts
  → 19 pass, 0 fail, 133 expect() calls.

docker compose --profile tools run --rm dev bun run lint
  → biome check . : Checked 393 files. No fixes applied.

docker compose --profile tools run --rm dev bun run typecheck
  → tsc --noEmit vert sur les six workspaces (tsr generate + tsconfig.sw.json compris).
```

`ci:check` complet appartient au lanceur ; aucun chiffre de suite complète n'est cité ici.

---

# Revue — Phase 44, lot 3 : la migration et le schéma

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Verdict :** prêt à
livrer, avec **un écart de contrat documenté** (voir « Deal-breaker évité » ci-dessous).

## Ce que le diff contient

`packages/db/migrations/0025_palmares_competitif.ts` (neuf), `packages/db/src/schema.ts`,
`packages/db/src/migrator.ts`, `packages/spec/src/palmares-migration.spec.ts` (neuf),
`.docs/02-database.md` (§2 + §4.13), plus les fichiers de session. `git status` confirme
qu'aucun fichier de `apps/`, `packages/shared/`, `packages/e2e/` ni `types.generated.ts` n'est
touché, et qu'aucune autre spec n'est modifiée.

## Deal-breaker évité — le prédicat du §4.13 ne pouvait rien contraindre

Le contrat écrit `where reason like 'PALMARES:%'` et le §4.6 fixe les raisons à `PALMARES_WEEK:<YYYY-Www>`
et `PALMARES_DAY:<YYYY-MM-DD>`. Vérifié en base :
`'PALMARES_WEEK:2099-W12' like 'PALMARES:%'` vaut **false** — le neuvième caractère est `_`, pas
`:`. L'index contractuel aurait donc été créé, visible dans `pg_indexes`, et **n'aurait jamais
refusé un doublon** : l'idempotence du règlement annoncée au §4.6 serait restée décorative, et un
rejeu de paiement aurait écrit deux lignes de grand-livre.

Preuve du défaut avant correction, dans `hexamap_test_44` : deux `insert` identiques de
`PALMARES_WEEK:2099-W12` passent, `count = 2`. La spec du lot l'a vu rouge, puis vert après
correction du prédicat en `PALMARES\_%` (échappement du `_`), qui couvre les deux préfixes réels et
exclut toujours `PURCHASE_REFUND:%`.

**Décision assumée.** Le prédicat est corrigé, la clé et la signature de l'index ne bougent pas. Le
bloc SQL du §4.13 reste la recopie gelée du lot 1 ; une phrase de corrigendum dans la même section
dit ce que la migration crée réellement. Je ne réécris ni `.docs/01-architecture.md` ni §4.6 (les
documents ne sont modifiables que pour la bascule de statut) : **le propriétaire du contrat doit
reporter ce prédicat au §4.6 et au bloc SQL du §4.13** lors de la consolidation de la vague.

## Défauts examinés et écartés

- **Immigration modifiée après application locale.** `0025` a été appliquée sur la base de dev avec
  l'ancien prédicat, puis corrigée **avant tout commit** : la migration n'est pas livrée, elle n'est
  donc pas immuable. La base de dev a été réparée (`drop` + `create` manuel) pour que le schéma local
  corresponde au code ; la base de test a été réparée par le rejeu (`drop … if exists` dans `up`).
- **`drop index` + `create` dans `up`** : deux instructions non déclaratives. Idempotence d'effet
  prouvée par le rejeu, et c'est le même motif que la recréation de `user_scratch_charges_empty_idx`
  exigée par le brief. Coût : un verrou bref sur `currency_ledger` à chaque rejeu — acceptable.
- **Spec et config partagée.** Le cas « un second `up` n'écrase pas » pose une valeur sentinelle
  **dans une transaction annulée** : aucune clé du barème n'est salie pour les autres fichiers de
  spec, alors qu'une écriture directe aurait pu faire lire 99 à un test parallèle du lot 4.
- **Nettoyage.** `palmares_settlements` n'a pas de `user_id` : ses lignes de spec (`2099-*`) sont
  supprimées explicitement ; tout le reste tombe par cascade depuis `"user"`.
- **Casts.** Un seul `as unknown as` sur `trx`, pour le paramètre de type fantôme de `up` — même
  justification que le précédent de `palmares.spec.ts`.
- **`types.generated.ts`** : intact, vérifié par `git status`. Il est généré.
- **Notices PostgreSQL** (`42P07`, `42701`) sur chaque rejeu : ce sont les `if not exists` qui
  parlent. Cosmétique, aucune écriture. Non corrigé.

## Suggestion (hors périmètre de ce lot)

`.docs/02-database.md` §6 garde des commentaires « Contrat `0025` » au-dessus des trois interfaces
et de `bonus_charges` ; ils sont désormais historiques. Non touchés, la seule écriture autorisée
étant la bascule de statut.

## Vérifications réellement exécutées

```
docker compose --profile tools run --rm dev bun run db:migrate
  → [db] migration 0025_palmares_competitif appliquée
docker compose --profile tools run --rm dev bun run db:migrate
  → aucune migration appliquée (rejeu sans effet)

docker compose --profile tools run --rm -e DATABASE_URL=…/hexamap_test_44 \
  dev bun test packages/spec/src/palmares-migration.spec.ts
  → 14 pass, 0 fail, 38 expect() calls

docker compose --profile tools run --rm dev bun run lint
  → biome check . : Checked 395 files. No fixes applied.
docker compose --profile tools run --rm dev bun run typecheck
  → tsc --noEmit vert sur les six workspaces.
```

`ci:check` complet : voir le journal (chiffres reportés tels quels, jamais supposés).

```
ci:check (5/5) → 700 spécifications, 41 fichiers, 0 échec, 4 597 assertions ;
                 mesure de charge p95 31,6 ms pour un seuil de 200 ms.
```

---

# Revue — Phase 44, lot 4 : l'API du Palmarès compétitif

**Date :** 2026-12-03 · **Branche :** `feat/v2-44-palmares-competitif` · **Verdict :** prêt à
livrer, avec les écarts assumés ci-dessous.

## Ce que le diff contient

Uniquement `apps/api/src/` (routes `tableaux`, `palmares`, `charges`, `cards`, `players` ;
services `tableaux`, `palmares`, `palmares-settlement` (neuf), `palmares-scheduler` (neuf),
`charges`, `config`, `card-detail`, `profile`, `push` ; `index.ts`) et `packages/spec/src/`
(`palmares-competitif.spec.ts` et `charges-bonus.spec.ts` neufs, un `toEqual` de `charges.spec.ts`).
**Aucune migration, aucun fichier de `packages/shared/`, `packages/db/`, `apps/web/`,
`packages/e2e/`, ni de `.docs/` hors ce dossier.** Aucune dépendance ajoutée.

## Défauts trouvés en relecture, puis corrigés

1. **`GET /palmares` en union de réponses cassait le typecheck web.** Eden inférait
   `Week | Day`, et `apps/web/src/lib/palmares.ts` attend le type hebdomadaire. Modifier le web est
   interdit : la réponse est donc **une seule forme** où `week`/`weekStart`/`weekEnd` sont
   toujours présents (un jour appartient à une semaine ISO), et `day`/`dayStart`/`dayEnd` valent
   `null` hors du mode jour. Les entrées portent `card` (`null` à la semaine). Aucun fichier web
   touché, typecheck vert.
2. **La Sonnette aurait sonné malgré un bonus.** Un index partiel **ne filtre pas** les lignes ;
   il les accélère. La requête de `services/push.ts` ne testait que `charges = 0` : elle a donc
   reçu le prédicat `bonus_charges = 0`, et le commentaire dit maintenant pourquoi l'index ne
   suffit pas. Le cas de spec mesure l'abonnement, jamais le nombre global de candidats (la suite
   tourne en parallèle d'autres fichiers).
3. **`last_submitted_at < ${now} - interval '12 months'` levait `42883`** (paramètre non typé) :
   le paramètre porte un `::timestamptz`.
4. **Les fixtures de révélation percuttaient `tickets_one_active_per_user`** : un ticket
   `EXHAUSTED` par révélation, et le commentaire le dit.
5. **L'ordonnanceur supposait des périodes non réglées à la première exécution.** Après un premier
   passage, la seconde exécution du fichier ne réglait plus rien et le cas échouait. L'assertion
   vérifie désormais que les périodes de la fenêtre **sont** réglées (idempotent entre exécutions)
   et que le second battement n'écrit rien.
6. **Une période en échec affamait les suivantes.** Chaque `settleWeek`/`settleDay` du balayage est
   enveloppé d'un `try/catch` qui journalise et continue ; le verrou est rendu dans le `finally`.
7. **`GET /tableaux`, `POST` et `PATCH` peuvent lire un barème absent** : le `503` est déclaré au
   schéma de réponse, et la lecture de configuration est traduite en `HttpError` sur la liste.

## Écarts assumés

- **`eligibility` est imbriquée dans le tableau**, pour `POST`, `PATCH` et chaque ligne de
  `GET /tableaux` — pas à la racine de la réponse. C'est la forme qui se lit sans ambiguïté
  (`tableau.eligibility`) et qui garde un seul objet décrit au schéma.
- **Le classement de la semaine scanne tous les tableaux de la semaine demandée.** La signature
  d'une composition ne peut pas être exprimée en SQL sans recopier la forme canonique de
  `tableauSignature` (interdit par le contrat) : l'éligibilité se calcule en TypeScript, après une
  lecture ordonnée unique. Le coût est borné par l'activité de la semaine, pas par l'historique.
- **`period=day` ignore `year`/`week`** s'ils sont fournis. Aucun cas ne le demande ; le jour est
  toujours « aujourd'hui UTC », et le service accepte une horloge injectée pour les specs.
- **Le total du jour est le nombre de joueurs ayant révélé**, pas le nombre de gagnants : les
  `items` ne portent que les ex æquo du sommet.
- **Une période passée vide est close** (`winners: []`) : c'est ce que veut dire « boucler sur les
  périodes non réglées », et cela n'écrit ni écu, ni charge, ni badge.
- **`creditBonusCharges` crée la ligne du carnet si elle manque** (charges de départ), comme toute
  première lecture ; il n'écrit jamais dans le seau normal d'une ligne existante.

## Points examinés et jugés non bloquants

- **Deux gardes d'idempotence** : `palmares_settlements` (insertion en `on conflict do nothing`,
  0 ligne ⇒ sortie) et `currency_ledger` (insertion `on conflict do nothing` sans cible, qui couvre
  l'index partiel `PALMARES_%`). Les badges sont protégés par leur clé primaire.
- **Couronne** : seul le règlement écrit `last_crowned_period`, et l'`upsert` de composition ne
  touche ni `first_submitted_at` ni la couronne.
- **`PATCH`** exige les quatre cartes au final, refuse `403 CARD_NOT_OWNED` (verrou inclus) et
  refige le score dans la transaction ; `DELETE` répond `404` sur le tableau d'un autre.
- **Ordre des charges** : bonus débité sous `FOR UPDATE`, sans toucher `last_regen_at` ; la
  régénération normale est persistée à part.
- **Aucune exposition nouvelle** : `grid`, `treasure_index`, solde et cartes d'un tiers restent
  hors des réponses ; le badge d'une carte suit la visibilité de la carte.

## Vérifications réellement exécutées (Docker uniquement)

```
bun run lint       → biome check . : 399 fichiers, aucun correctif.
bun run typecheck  → six workspaces, tsc --noEmit vert (dont web et sw).

bun test <les 7 fichiers du brief>
  → 118 pass, 0 fail, 867 expect() calls, 7 fichiers.

bun test packages/spec/src   (suite complète, après le gros du lot)
  → 730 pass, 0 fail, 4 854 expect() calls, 43 fichiers.

[palmares] battement au repos : 4,7 ms isolé, 0,9–1,1 ms en suite complète.
```

---

# Revue — Phase 44, lot 5 (le web)

> Relecture hostile du diff après `lint`, `typecheck` et `build` verts, et après une passe
> navigateur réelle (Playwright sur une pile de dev montée pour ce worktree). Verdict :
> **prêt à livrer**, les cinq défauts trouvés en cours de route ont été corrigés avant la
> relecture finale.

## Contrôle du périmètre

`git status` des fichiers touchés : uniquement `apps/web/src/**`, `DESIGN_SYSTEM.md` et
`.docs/sessions/palmares-competitif/`. **Aucun** fichier de `apps/api`, `packages/db`,
`packages/shared`, `packages/spec`, `packages/e2e` (les scripts de capture ont été supprimés
après usage), aucune migration, `.docs/03-active-task.md` et `ROADMAP.md` intacts,
`routeTree.gen.ts` non modifié à la main.

## Critères d'acceptation

| # | Critère | État |
| :--- | :--- | :--- |
| 1 | Deux onglets accessibles, reflétés dans l'URL | **Tenu** — `?period=week|day`, `role="tablist"`, `aria-selected`, `aria-controls`, flèches + Home/End ; clic → URL, retour arrière → onglet précédent (vérifié au navigateur). |
| 2 | Podium de la semaine et tous les premiers du jour, sans tri navigateur | **Tenu** — `items.slice(0,3)` pour la mise en scène, `<ol>` complet dans l'ordre du serveur ; le jour rend tous les `items` (tous `rank: 1`). Aucun `sort`. |
| 3 | `PalmaresBadge` à un seul nœud, nommé, trois jetons dans `styles.css` | **Tenu** — un `<span role="img">`, hexagone en `::before`, `aria-label` « Or — S49 2026 » / « Or — 03/12/2026 » vérifié dans le DOM ; `--color-medal-or|argent|bronze` déclarés une fois. |
| 4 | Modifier / supprimer, confirmation, `/tableaux/candidates` réutilisé | **Tenu** — `PATCH` depuis `/tableau?tableau=<id>`, `DELETE` confirmé depuis `/tableaux`, invalidation `tableauxListQueryKey` ; le tiroir n'a pas changé d'appel. |
| 5 | Composition verrouillée affiche sa semaine de retour, sans calcul local | **Tenu** — `retryFromPeriod` interpolé tel quel (`eligibilityLockedLabel`), jamais recalculé. |
| 6 | Le carnet distingue le seau bonus, sans compte à rebours | **Tenu** — second groupe de pions hexagonaux, « 9 charges au total » + « 3 charges bonus », pas de `role="timer"` sur le bonus. |
| 7 | Compte et Vitrine affichent les badges groupés par métal | **Tenu** — groupes Or/Argent/Bronze dans l'ordre fixe, groupes vides omis, métal écrit. |
| 8 | Aucune planche compacte ne gagne de nœud | **Tenu par construction** — le badge n'est monté que sur Le Palmarès, Le Cartel, Le Compte, La Vitrine ; aucune planche compacte n'a été modifiée (les quatre gabarits sont inchangés). |
| 9 | `lint` et `typecheck` verts, rendu regardé au navigateur | **Tenu** — voir les mesures ; 11 captures, 0 débordement horizontal. |
| 10 | Au moins un commit | **Tenu** — voir le journal. |

## Défauts trouvés et corrigés (avant la relecture finale)

1. **`Date` au lieu de chaînes — bloquant, corrigé.** `@elysia/eden` convertit au décodage les
   chaînes qui ressemblent à une date. `palmares.day` (`2026-12-03`) arrivait donc en `Date`
   dans le navigateur : `palmaresDayLabel` ne reconnaissait plus son entrée et rendait l'objet,
   ce qui levait « Objects are not valid as a React child ». Le même piège cassait le libellé
   `periodLabel` d'un badge quotidien. **Correctif : `parseDate: false`** sur le client Eden
   (`lib/api.ts`) — le contrat déclare des chaînes ISO, le client les garde, et `new Date(...)`
   n'est appelé qu'aux points qui en ont besoin. Aucune surface ne lisait un `Date` implicite :
   toutes les occurrences passent déjà par `new Date(...)`.
2. **Liens vers `/tableau` sans `search` — bloquant, corrigé.** `validateSearch` rend le champ
   obligatoire pour le routeur ; les deux `Link` de `/tableaux` ne le fournissaient pas
   (`TS2741`). Le champ est désormais **facultatif** (`{ tableau?: string }`) et les liens
   passent `search={{}}`.
3. **Le total du carnet répétait le bonus — corrigé.** La première version affichait
   « 9 charges · 3 charges bonus » **et** une seconde ligne « 3 charges bonus ». Le libellé
   donne maintenant la somme seule (« 9 charges au total »), le détail vivant sur sa ligne.
4. **Le bronze échouait au contraste — corrigé.** `#8a5a34` sur la pastille teintée donnait
   **2,81:1** pour l'hexagone, sous le 3:1 d'un glyphe porteur de sens. `#a06a3c` donne
   **3,48:1** hexagone/pastille et **3,70:1** métal/vélin. L'or et l'argent étaient au-dessus.
5. **Deux helpers morts — supprimés.** `palmaresWeekCountLabel` et `eligibilityEligibleLabel`
   n'avaient aucun appelant.

## Points examinés et jugés non bloquants

- **Les actions vivent sur `/tableaux`, pas sur `/tableau`.** `/tableau` ne liste aucun tableau :
  le mode édition est porté par `?tableau=<id>` et les actions par chaque ligne des Planches.
  C'est le seul découpage cohérent avec les deux salles existantes.
- **Le badge du podium et celui de la ligne 1 portent le même `aria-label`** (« Or — S49 2026 ») :
  deux contextes distincts, aucune information dupliquée à l'oreille dans une même région.
- **`/compte` interroge `GET /players/:id` sur son propre identifiant.** Le serveur laisse un
  joueur lire sa vitrine même privée ; aucun contrat de compte ne porte les badges, et ce lot
  n'a pas le droit d'en ajouter un.
- **`parseDate: false` est un changement global** du client Eden. Il aligne le runtime sur les
  types déclarés et supprime une classe entière de bugs ; il est vérifié par `typecheck`, par le
  rendu des sept salles touchées et par la relecture de chaque usage de date.
- **Le seau bonus n'est pas plafonné** : le rendu ne dessine que `bonusCharges` pions, sans
  `cap` ; un gain de 12 charges affiche 12 hexagones et la ligne le dit.
- **`aria-live` du compte à rebours inchangé** (`off`) : le carnet ne parle pas à chaque tic.

## Vérifications

```
bun run lint       → 400 fichiers, aucun correctif.
bun run typecheck  → six workspaces verts (dont apps/web et le programme du service worker).
bun run build      → build API, build web, service worker ; 72 entrées de précache.
```

Passe navigateur (Playwright, pile de dev montée sur ce worktree, `http://localhost:5274`) :
onze captures à 1280 et 390 px — `palmares-week-1280/390`, `palmares-day-1280/390`,
`tableaux-1280`, `tableaux-delete-390`, `tableau-edit-1280/390`, `compte-badges-1280`,
`cartel-badge-1280`, `vitrine-badges-1280`, plus le carnet bonus et deux zooms de badge.
**Zéro débordement horizontal** sur chaque page mesurée. Interactions vérifiées en plus :
clic d'onglet → `?period=day`, retour arrière → onglet Semaine, flèche droite → Jour ;
`PATCH` depuis La Planche → panneau de succès ; `DELETE` confirmé → le tableau disparaît de
l'API et de la liste.

## Verdict

**Prêt à livrer.** Aucun défaut *deal-breaker* restant. Réserve unique : le banc E2E complet et
`ci:check` appartiennent au lanceur (lot 6), et la base de développement a été servie par une
pile dédiée à ce worktree, pas par la pile de la session principale.

---

# Revue — Phase 44, lot 6 (le banc E2E et la mesure)

> Relecture hostile du diff après un banc complet sur base neuve, une seconde
> exécution du seed (idempotence), `ci:check` et une passe navigateur réelle.
> Verdict : **prêt à livrer**, avec un défaut de libellé consigné hors périmètre
> (voir « Défaut trouvé, non corrigé »).

## Contrôle du périmètre

`git status` : `packages/e2e/fixtures/palmares-fixture.ts` et
`packages/e2e/tests/palmares-competitif.spec.ts` (neufs), `docker-compose.e2e.yml`
(une ligne de `command` du service `seed`), trois fichiers de banc réécrits pour
la règle changée (`charges.spec.ts`, `palmares.spec.ts`, `core-loop.spec.ts`),
`.docs/03-active-task.md` et `.docs/sessions/palmares-competitif/`. **Aucun**
fichier de `apps/`, `packages/shared/`, `packages/db/`, `packages/spec/`, aucune
migration, `DESIGN_SYSTEM.md` intact, `routeTree.gen.ts` et
`types.generated.ts` jamais édités. Les scripts de capture temporaires ont été
supprimés après usage.

## Critères d'acceptation

| # | Critère | État |
| :--- | :--- | :--- |
| 1 | Deux onglets, podium, badge de vitrine, modification, suppression, seau bonus, ex æquo du jour, composition verrouillée | **Tenu** — six cas dans `palmares-competitif.spec.ts`, tous verts sur `chromium`. |
| 2 | Fixture idempotente, ne supprime que ses lignes | **Tenu** — deux exécutions du seed : 3 joueurs, 3 tableaux, 3 badges, 3 lignes de grand-livre, 14 cartes, 2 tickets, 2 révélations, 2 règlements. Aucun `TRUNCATE`. |
| 3 | Aucun cas supprimé ni relâché ; `design-system.spec.ts` vert | **Tenu** — trois cas existants réécrits **sans perdre de force** (voir plus bas) ; les 14 cas du design system restent verts. |
| 4 | Budget de 18 nœuds intact, aucun badge sur une planche compacte | **Tenu** — le banc mesure les planches du jour (≤ 18), et deux cas assertent qu'aucune `article.exhibit` ne porte `[data-metal]` (La Vitrine, Le Cadastre). |
| 5 | Banc complet vert sur base neuve, nombre consigné | **Tenu** — **155 cas, 0 échec, 0 instable** (`chromium` 98, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25). |
| 6 | `.docs/03-active-task.md` : statut réel et journal exact | **Tenu** — statut « livrée, non fusionnée » et entrée du 2026-12-03. |
| 7 | `lint` et `typecheck` verts | **Tenu** — `ci:check` 1/5 et 2/5. |
| 8 | Au moins un commit | **Tenu** — voir le journal. |

## Défauts trouvés en jouant le banc (et corrigés)

1. **Mes sélecteurs de section matchaient les ancêtres.** `locator('section', { has: heading })`
   résout la section de page autant que la section interne ; le podium comptait 6 lignes au lieu de 3.
   Corrigé par `.last()` (le même choix que `vitrine.spec.ts`).
2. **`charges.spec.ts` mentait sur le contrat.** Ses deux mocks de `/charges` ne portaient pas
   `bonusCharges`, donc `noCharge` (qui exige `bonusCharges === 0`) ne pouvait jamais être vrai :
   le bouton restait actif à zéro charge. Les mocks reçoivent `bonusCharges: 0` ; **aucune assertion
   n'a bougé**.
3. **`palmares.spec.ts` supposait deux entrées pour un même joueur.** La règle a changé
   (§2.5 : une entrée par joueur). Le cas est réécrit, pas affaibli : il assert désormais qu'un
   joueur n'occupe **qu'une** entrée, que c'est son meilleur tableau, que le second n'est pas
   classé, que le total de la salle compte des joueurs distincts, puis rejoue la stabilité, le score
   figé, le cartel et les règles de lien des lignes.
4. **`core-loop.spec.ts` laissait le tirage décider du résultat.** Son sélecteur
   `Agrandir la case \d+` attrapait une case encore voilée (« — Carte ») ou un Belvédère (la modale
   est titrée du panneau, pas de la carte), donc l'assertion « le dialogue nomme la case » tombait
   une fois sur deux. Il vise maintenant une case dont la planche est réellement montée (`article`),
   ce que le pas promettait déjà.

## Défaut trouvé, non corrigé (hors périmètre du lot)

**Le compte du jour ment quand plusieurs joueurs ont gratté des cartes différentes.** Mesuré sur la
base du banc après le passage : `total = 5` (joueurs ayant révélé une carte aujourd'hui) et
`items = 2` (les ex æquo du sommet, à 3 600 pts). L'en-tête affiche donc « 5 joueurs au sommet »
au-dessus de deux lignes. L'API rend `total` = tous les joueurs du jour (`services/palmares.ts`,
`total: all.length`) ; l'interface l'interprète comme le nombre de gagnants
(`routes/palmares.tsx`, `palmaresDayCountLabel(palmares.total)`). Le correctif est d'une ligne mais
vit dans `apps/web`, **interdit à ce lot** ; le cas E2E n'asserte donc pas cette égalité, et le
défaut est consigné ici et dans le journal plutôt que masqué. La passe navigateur du lot 5 ne
pouvait pas le voir : son jour ne portait qu'un joueur, donc `total = items = 1`.

## Écarts assumés

- **Scores du podium semés au-dessus du plafond théorique** (72 000 / 71 000 / 70 000 pour un
  maximum réel d'environ 68 600). C'est ce qui rend le podium déterministe : les cas du banc
  soumettent leurs propres tableaux, et un rang qui dépendrait de leur total changerait d'un passage
  à l'autre. Le serveur classe, la fixture ne fait que fournir des entrants.
- **Le règlement du jour semé n'est pas payé par l'ordonnanceur** : la fixture écrit
  `palmares_settlements` directement (règlement déjà clos), ce que le banc veut prouver — la lecture
  d'un podium payé, pas la mécanique du battement (verrouillée par `packages/spec`).
- **Le badge ne descend pas dans les listes de planches** : la planche Rue est à 18 nœuds. Il vit sur
  Le Palmarès, Le Cartel, Le Compte et La Vitrine, et le banc l'asserte.
- **La boutique est déjà fermée** (`SHOP_ENABLED = false`, CGV retirée) : aucune récompense du
  Palmarès ne dépend d'un achat, et ce lot n'en rouvre aucune surface.

## Vérifications réellement exécutées (Docker uniquement)

```
ci:check (TEST_DATABASE_URL=…hexamap_test_44)
  1/5 Lint         → 402 fichiers, aucun correctif
  2/5 Typecheck    → six workspaces verts (dont apps/web et le programme du service worker)
  3/5 Base         → 25 migrations, dans l'ordre
  4/5 Spécifications → 730 pass, 0 fail, 4 863 expect(), 43 fichiers
  5/5 Mesure de charge → p95 du résumé d'Atlas 21,2 ms (seuil 200), 2 pass

Banc E2E complet, base neuve (down -v puis up --build) :
  155 passed (3,9 min), 0 failed, 0 flaky
  chromium 98 · pwa 7 · Pixel 7 25 · iPhone 13 25
```

**Idempotence de la fixture**, prouvée et non supposée : le service `seed` rejoué une seconde fois
sur la base du banc rend `3 | 3 | 3 | 3 | 14 | 2 | 2 | 2` (joueurs, tableaux, badges, lignes de
grand-livre, cartes, tickets, révélations, règlements).

**Passe navigateur (règle 10).** Cinq captures relues, pas seulement assertées :
`palmares-semaine-1280.png` (podium à trois métaux, une ligne par joueur, trois planches par
tableau), `palmares-semaine-390.png` (une colonne, barre d'onglets intacte, aucun débordement),
`palmares-jour-1280.png` (deux ex æquo à 3 600 pts, chacun avec sa planche mythique et son badge or —
et le libellé « 5 joueurs au sommet » qui a révélé le défaut ci-dessus), `vitrine-badge-1280.png`
(« Badges de concours · OR · 1 · Or · S49 2026 », aucun badge dans les quatre planches du meilleur
tableau) et `carnet-bonus-1280.png` (« 24 charges au total », « Prochaine charge dans 17:15 », puis
deux pions hexagonaux et « 2 charges bonus », sans compte à rebours sur cette ligne).
