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
