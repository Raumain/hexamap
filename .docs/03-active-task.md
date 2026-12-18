# 03 — Tâche active

> Seul fichier de consignes. Le journal d'une session va dans `.docs/08-journal.md`.

---

## Retours post-P1 — Défis, patrimoine, cercles et règles des salles

Statut : **implémenté, non commité, validé**. Défis : correction détaillée des réponses par
question (`review` créateur/adversaire, sans fuite avant réponse), aperçu de duel stable,
notification `DUEL_RECEIVED` au Guichet, crédit de 10 écus au vainqueur réel. Cercles :
3 paliers hebdomadaires avec raretés (Éclaireurs 150 cartes différentes + 3 Épiques → 10 écus ;
Explorateurs 300 + 8 Épiques + 1 Légendaire → 20 écus ; Maîtres 500 + 15 Épiques + 3 Légendaires
+ 1 Mythique → 30 écus), réclamation unique par palier/membre/semaine. Règles : textes simples
sans jargon, section `#regles` sur `/`, bouton « ? » de 44 px à droite du titre de chaque salle
ouvrant un panneau repliable. Patrimoine : badge « Édition 2026 » retiré (données conservées) ;
monuments en collection pure sans rareté ni score (migration `0044`, `user_cards.rarity/score`
NULL pour `MONUMENT`, écusson « M », API sans `rarete`/`scoreBase`) et refonte en **planches
nocturnes uniques** : 24 scènes SVG dessinées main, palettes et ornements propres, cartes
compactes/détaillées hors Cartel géographique, et **versions jour déblocables par possession**
(bascule Nuit/Jour persistée, fondu enchaîné, jetons `--color-jour-*`) et **ouverture de carnet
scénarisée** (carnet scellé, éclat, carte révélée ~2,7 s, « Passer », reduced motion). Pack stories P1 corrigé
(cercles à paliers de rareté, enchères sans prolongation 2 min, aucune story pour le son) ;
story 3 passée en motion 16 s (`03-le-patrimoine.mp4`) + visuel final collecte
(`03-le-patrimoine-collecte.png/.jpg`), anciens JPG/PNG supprimés.
Validation Docker : gate verte (1 321 specs, 2 perf), `docs:check` vert, E2E ciblées
`patrimoine` + `design-system` 18/18 ; E2E complète non rejouée après le refactor. Détail au journal.

---

## Tâche en cours — P1 clôturée sur `feat/p1-social-collection`

Statut : **P1 (phases 1 à 7) terminée, non commitée, prête pour revue**. Cinq migrations
`0038`–`0042` (défis/duels, cercles, enchères, fonte des doublons, monuments), écrans `/defis`,
`/cercles`, `/patrimoine`, onglet Enchères, fonte dans `/atelier`, révélation/son et notes de
version P1. Validation : gate verte (1 317 specs, 2 perf), `ci:check` vert, E2E 244/244, écrans
vérifiés en navigateur desktop 1280×800 et mobile 390×844 (captures
`/tmp/opencode/p1-verification/`). Vérité : `02` §4.23–§4.27, `01` §2.12–§2.15, §4.2, §4.5,
§4.6, §4.9, `11-atelier.md`, `DESIGN_SYSTEM.md`. Détail, décisions et écarts au journal.

---

## Historique P1 (détail au `.docs/08-journal.md`)

- P1.1 Défis/duels : migration `0038`, `/api/v1/challenges`, `/defis`.
- P1.2 Cercles : migration `0039`, `/api/v1/circles`, `/cercles`.
- P1.3 Enchères : migration `0040`, `/api/v1/market/auctions`, planificateur, onglet Enchères.
- P1.4 Fonte : migration `0041`, `/api/v1/atelier/melt`, section de `/atelier`.
- P1.5 Monuments : migration `0042`, `/api/v1/monuments`, planche et `/patrimoine`.
- P1.6 Révélation/son : `reveal.ts`, préférence dans `/compte`.
- P0.5 Découverte sans compte : fusionnée dans `docs/plans-concurrence` (PR #148).

---

## Points ouverts (hérités)

1. **Relire `v2`** — c'est l'état de référence, mesuré sur place.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main` sur demande explicite.
3. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`)** a expiré une fois sous contention.
4. **`market — un double-appui n'achète qu'une fois`** : instabilité expliquée et corrigée en P1
   (annonce dédiée par projet tactile, restauration de l'état).
5. **Le service `dev` monte `./node_modules`** : `bun install` installe dans l'arbre principal.
6. **L'Atelier** attend son découpage de commits et sa PR vers `main`.
