# 12 — Plan d'exécution : L'Atelier

> **Plan opérationnel de la phase.** La règle, la formule et la marque sont fixées par
> `.docs/11-atelier.md` ; ce document ne fait que découper le travail. Aucune décision produit ne
> se prend ici : si un point manque, il remonte dans la note de conception d'abord.
> Dernière mise à jour : 2026-12-01.

---

## 1. Cadre

- **Branche** : `feat/v2-atelier`, à créer depuis la branche de base en cours. Le `v2` de la
  roadmap est la base prescrite pour une phase ; les derniers correctifs sont partis de `main`.
  **Premier geste de la session : constater la base et l'inscrire dans `.docs/03-active-task.md`**
  avant la première ligne de code.
- **Spec-first** : la spécification de chaque lot est écrite avec le lot, jamais après. Aucun cas
  n'est ajouté en `skip`, aucun délai n'est relâché.
- **Docker uniquement** : `docker compose --profile tools run --rm dev <commande>`.
- **Aucune migration, aucune clé `game_config`, aucune table** *pour L'Atelier*. Si un lot en
  réclame une, c'est que la conception a changé : on revient à `.docs/11-atelier.md`.
  **Un seul changement de schéma sur cette branche, et il est hors périmètre** :
  `0024_orphan_scan`, fait avant le lot C. `orphan_user_cards()` comparait `o.id::text` côté
  référentiel, ce qui interdisait la clé primaire de `ref_odonymes` ; mesuré à **25,5 s** sur un
  référentiel de 1 017 779 odonymes, il faisait expirer `ref-integrity.spec.ts` sur la base de
  développement. Le comparateur numérique gardé le ramène à **5 ms**.
- **Ordre imposé** : A → B → C → D → E. C dépend du contrat d'API, D dépend de C pour la preuve
  visuelle, E dépend de tout.

## 2. Lot 0 — Mémoire et cadrage

| Fichier | Travail |
| :--- | :--- |
| `.docs/11-atelier.md` | créé (conception) |
| `.docs/12-plan-atelier.md` | créé (ce document) |
| `.docs/07-roadmap-v2.md` | encadré de reprise sous la phase 41, renvoi vers 11 et 12 |
| `AGENTS.md` | une ligne au tableau « Mise à jour de la mémoire » |
| `DESIGN_SYSTEM.md` | ligne `/atelier` au §2 (nommage de salle, dû dès l'ouverture de la phase) |

**Sortie du lot** : la salle porte un nom dans la mémoire projet avant d'exister dans le code,
comme le demande `.docs/01-architecture.md` §4.9.

## 3. Lot A — la règle pure

**Fichiers**

- `packages/shared/src/atelier.ts` — modifier.
- `packages/spec/src/atelier.spec.ts` — créer (le fichier de la phase 41 a été supprimé).

**Travail**

1. `CRAFT_BONUS_RATIO = 0.6`, exporté, commenté par sa fenêtre (0,556 ; 0,600].
2. `craftedScore(target: Rarity, consumedScores: readonly number[]): number` remplace la
   signature à un argument. Le seul appelant de l'ancienne version était le module web supprimé :
   aucun autre site n'est à mettre à jour.
3. Conserver `CRAFT_THRESHOLD`, `CRAFT_TRANSITIONS`, `nextCraftRarity`, `isCraftableRarity`,
   `craftGroupKey` — `craftGroupKey` sert les exemplaires et ne bouge pas.

**Tests (spec pure)**

- les cinq transitions, `MYTHIQUE` jamais produit, aucun palier sauté ;
- seuil = 3 ;
- la clé de groupe distingue catégorie, référence et rareté ;
- **formule** : bonus = `round(0,6 × moyenne)`, sur des scores hétérogènes (100 / 200 / 300) ;
- **propriété du §3, sur tous les couples autorisés et les bornes du référentiel** :
  `produit > base` et `produit ≤ 3 500`. Écrit comme une boucle assertée, pas comme quatre
  exemples choisis à la main.

**Sortie du lot** : `bun test packages/spec/src/atelier.spec.ts` vert.

## 4. Lot B — l'API

**Fichiers**

- `apps/api/src/services/atelier.ts` — créer.
- `apps/api/src/routes/atelier.ts` — créer.
- `apps/api/src/app.ts` — monter le module (même emplacement que `tableauRoutes`).
- `packages/spec/src/atelier-api.spec.ts` — créer (intégration, **fichier séparé** : la spec du lot A
  doit rester exécutable sans `DATABASE_URL`, et un `createDb` en tête de module le lui interdirait).

**Travail**

1. `listCraftGroups(userId)` : une requête de groupe (`category`, `ref_code`, `rarity`,
   `count(*) >= 2`), les copies **libres** comptées par engagement, et les **trois plus anciennes
   copies libres** pour le score annoncé. `row_number()` partitionné par groupe, filtré libre et
   `rn <= 3`, puis agrégation — une seule requête, jamais une par groupe.
   Noms et blasons en lot (`resolveCardNoms`, `resolveCardAssets`).
   `targetScore` et `bonus` calculés par `craftedScore` sur ces trois copies, **exactement comme
   la fonte les sélectionnera**.
2. `craftCards(userId, input)` : `CRAFT_CEILING` avant toute lecture, puis transaction,
   `FOR UPDATE` ordonné `acquired_at, id`, sélection des 3 copies libres, `CARD_ENGAGED` si moins
   de trois, suppression des trois, insertion `source: 'CRAFT'`.
3. Schémas TypeBox fermés, codes stables, messages français, `201` avec `{ craftedCard, consumed,
   remaining, bonus }`.
4. Statuts de groupe : `READY` (≥ 3 libres), `NEAR` (2 au total, `missing: 1`), `BLOCKED`
   (assez de copies mais pas assez de libres). Tri et plafond de 100 avec `truncated`.

**Tests (intégration, PostgreSQL réel)**

| Cas | Attendu |
| :--- | :--- |
| 3 doublons | `201`, `consumed: 3`, carte du palier suivant, `source = 'CRAFT'`, score = formule |
| rejeu immédiat | `409 CRAFT_NOT_ENOUGH`, une seule carte produite |
| 2 copies | `409 CRAFT_NOT_ENOUGH`, rien de consommé |
| 6 copies | deux fontes successives ; une action ne consomme que 3, `remaining` décroît |
| 7 copies | deux fontes et un reste de 1 |
| `LÉGENDAIRE` et `MYTHIQUE` | `409 CRAFT_CEILING`, rien de touché |
| 4 copies dont 1 en vente | `201` sur les 3 libres, la vente reste ouverte |
| 4 copies dont 2 en vente | `409 CARD_ENGAGED`, rien de consommé |
| 1 copie dans un tableau, 3 libres | `201` — la copie engagée n'est pas choisie |
| 3 copies toutes dans des tableaux | `409 CARD_ENGAGED` |
| offre de troc `PENDING` sur une copie | `409 CARD_ENGAGED` (ou copies écartées si 3 libres) |
| cartes d'un autre joueur | `409 CRAFT_NOT_ENOUGH`, ses cartes intactes |
| scores hétérogènes (100/200/300) | `targetScore` annoncé par `GET` = score réellement produit |
| `GET` | `READY` / `NEAR` / `BLOCKED` corrects, `blocked` renseigné, tri respecté |
| sans session | `401` sur les deux routes |

**Sortie du lot** : `bun test packages/spec/src/atelier.spec.ts` vert, aucune requête par groupe
(vérifiée par un journal Kysely, comme au lot Atlas).

## 5. Lot C — la salle

**Fichiers**

- `apps/web/src/routes/atelier.tsx` — créer.
- `apps/web/src/lib/atelier.ts` — créer (`queryOptions`, mutation, traduction d'erreurs).
- `apps/web/src/content/atelier.ts` — créer (tous les libellés, règle calculée depuis le partagé).
- `apps/web/src/components/layout/nav-items.ts` — `SalonPath`, `SECONDARY_NAV`, `SALON_TITLES`.
- `apps/web/src/routes/collection.tsx` et `apps/web/src/content/collection.ts` — le lien depuis
  Le Cadastre.
- `DESIGN_SYSTEM.md` — `### 8.10 L'Atelier — /atelier`.

**Travail**

1. Garde de session identique aux autres salles (`useSessionState`, `SessionUnavailable`).
2. En-tête de salle sur le gabarit de `collection.tsx` ; l'eyebrow reprend sa nomenclature.
3. Panneau « la règle », dont les paliers sont **calculés** depuis `CRAFT_TRANSITIONS` et
   `CRAFT_BONUS_RATIO`.
4. Liste des grappes : planche `compact`, compteur `×N`, aperçu (sceau cible + score + bonus),
   action en deux temps, `role="status"` pour le résultat, `role="alert"` pour le refus serveur
   rendu tel quel.
5. Grappe bloquée : raison lisible + lien vers la salle qui retient (Le Comptoir, La Planche,
   Les Amis).
6. État vide : ce qu'il faut réunir + la grappe la plus proche.
7. Invalidation TanStack Query : `atelier`, `collection`, `collectionStats` après une fonte.

**Vérification** : `typecheck`, `lint`, `build`, puis **regarder la salle dans un navigateur** —
1280 px et 390 px, états `READY`, `NEAR`, `BLOCKED` et vide, ouverture depuis la feuille mobile.
Une capture par état, consignée au journal.

## 6. Lot D — le sceau de fonte

**Fichiers**

- `apps/web/src/components/ui/cards/craft-seal.tsx` — créer : la pastille d'oxyde et son hexagone
  de vélin, `role="img"` + `aria-label="Fondue à l’Atelier"`, **1 nœud** (l'hexagone est un
  `::before`).
- `apps/web/src/components/ui/cards/card-shell.ts` — `source` dans les options et `data-source`
  sur la racine.
- `apps/web/src/components/ui/Card.tsx` — `source` dans `CardProps`, transmis à `shared` et à
  `DetailedPlate`.
- `apps/web/src/components/ui/cards/detailed-plate.tsx` — reçoit `source`, le passe à la coquille,
  et pose le sceau dans son pied, avant le sceau de rareté.
- les quatre planches (`region`, `departement`, `commune`, `rue`) — passent `source` à
  `cardShellProps`, posent le sceau dans le pied et en absolu sur la variante `decorative`.
- `apps/web/src/styles.css` — les règles `.craft-seal` (la pastille et son `::before`) et
  `.name-block::after` (le filet sous le nom d'une Rue, passé en pseudo-élément pour rendre le
  nœud que le sceau consomme). L'ancien filet de laiton reste retiré.
- `DESIGN_SYSTEM.md` — le sceau au §7.6, à côté de l'anatomie des planches.

**Travail**

1. Un composant `CraftSeal` : pastille `--color-oxide`, hexagone `--color-vellum`, diamètre
   `clamp(13px, 6.4cqi, 18px)` ou explicite — l'hexagone est un `::before`, donc **un seul nœud**.
2. Le poser dans le pied des quatre planches compactes et du Cartel, avant le sceau de rareté, et
   en absolu en bas à droite de `decorative` (`inset-block-end: 6%`, `inset-inline-end: 6%`,
   taille `13`).
3. Aucune couleur littérale hors l'ombre du jeton : `--color-oxide` et `--color-vellum`. Aucun
   `filter`, `backdrop-filter` ni `mix-blend-mode`. Aucune mention textuelle : une carte fondue
   est identique à une carte normale, à un sceau près.

**Vérification** : capture à 120 px, 70 px (`decorative`) et en Cartel ; contrôle que le budget
DOM tient sur une planche **fondue** (≤ 18 nœuds, le cas « planche fondue » du banc le mesure
lui-même : Rue 18) ; contrôle que le sceau n'apparaît que sur `source = 'CRAFT'`.

## 7. Lot E — le banc et la clôture

**Fichiers**

- `packages/e2e/tests/atelier.spec.ts` — créer.
- `packages/e2e/fixtures/atelier-fixture.ts` — créer.
- `packages/e2e/tests/design-system.spec.ts` — étendre d'un cas sur la marque.
- `.docs/03-active-task.md` — journal et statut.
- `.docs/07-roadmap-v2.md` — §3 (jalon), journal.

**Travail**

1. **Fixture idempotente** sur une référence dédiée (`E2E-C-RARE-1`, distincte du combo de La
   Planche et des cartes du marché et du troc) : la fonte **consomme**, elle ne peut pas toucher
   les fixtures partagées. Suppression ciblée puis insertion, comme l'ancienne fixture.
2. Cas E2E :
   - trois doublons fondent, la carte produite apparaît au Cadastre avec sa marque ;
   - une grappe bloquée affiche la raison rendue par le serveur ;
   - un compte sans doublon voit la règle, l'état vide et la grappe la plus proche ;
   - L'Atelier est atteignable depuis la feuille mobile (deux projets mobiles) ;
   - la marque de fonte est présente sur la carte fondue et absente sur une carte grattée.
3. **Rejouer la suite complète** : `ci:check` (lint, typecheck, base, spécifications) **et** le
   banc E2E entier sur base neuve (`down -v`, `up -d --build`). Consigner les deux comptes.

**Sortie du lot** : `ci:check` vert, banc E2E complet vert, zéro `skip`, chiffres inscrits au
journal.

## 8. Définition de terminé

1. Aucun cas ignoré, aucun test relâché ; les chiffres (spécifications, cas E2E) sont au journal.
2. Aucune migration, aucune table, aucune clé `game_config` ajoutée.
3. `source` n'est **pas** un canal d'écriture client : la route n'accepte ni `source`, ni `score`,
   ni `id`.
4. Le score annoncé par `GET /atelier` égale le score produit par `POST /atelier/craft` sur des
   copies hétérogènes — asserté, pas supposé.
5. La marque de fonte coûte un nœud DOM et apparaît sur les quatre planches et au Cartel.
6. `.docs/01-architecture.md` porte la phrase du §4 de la note (rénovation ≠ fonte), et
   `DESIGN_SYSTEM.md` porte la salle et la marque.
7. Rien n'est commité ni poussé sans demande explicite ; le découpage est proposé, pas imposé.

## 9. Risques et parades

| Risque | Parade |
| :--- | :--- |
| Le ratio 0,6 dépend du barème | test de propriété sur les bornes du référentiel (§3 de la note) |
| `targetScore` diverge du score produit | cas de spec à scores hétérogènes |
| N+1 sur `GET /atelier` | une requête de groupe + deux résolutions en lot, mesuré au journal Kysely |
| La fonte consomme des cartes du banc | référence `E2E-C-RARE-1` dédiée et fixture idempotente |
| La marque fait déborder le budget DOM | pseudo-éléments uniquement ; le test existant reste vert sans retouche |
| La salle n'est pas atteignable sur mobile | cas E2E sur les deux projets mobiles |
| Le prix des doublons s'emballe | surveiller ; la parade est un coût de fonte, pas un changement de formule |
