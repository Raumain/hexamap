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
