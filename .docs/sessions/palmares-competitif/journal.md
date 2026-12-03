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
