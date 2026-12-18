# 11 — L'Atelier : la fonte des doublons

> **Note de conception de la salle.** Elle fixe la règle, la formule de score et la marque
> visuelle *avant* le code : la phase s'exécute ensuite comme d'habitude, spec-first. Elle ne
> décrit pas un comportement livré ; le comportement attendu, lui, vit dans `packages/spec`.
> Plan d'exécution : `.docs/12-plan-atelier.md`.
> Dernière mise à jour : 2026-12-01.

---

## 1. Décision

L'Atelier a existé en v2 (phase 41) sous la forme d'un panneau monté dans Le Cadastre, puis a été
retiré le 2026-11-25. Le retrait ne visait pas la règle mais la **surface** : « l'Atelier n'était
pas une salle ». Cette note rouvre la phase comme **salle**, avec quatre décisions qui la
distinguent de la phase 41.

| Point | Phase 41 | Décision retenue |
| :--- | :--- | :--- |
| Surface | un panneau dans Le Cadastre | une **salle** `/atelier` + un lien depuis Le Cadastre |
| Score produit | `EDITION_SCORE[palier]` seul | `EDITION_SCORE[palier] + bonus de fonte` |
| Consommation | tout le groupe (6 → 1 carte) | **exactement 3** par action |
| Cartes engagées | une copie engagée bloque le groupe | seules la vente et le troc écartent ; une copie d'un tableau est **consommée et remplacée** (révision du 2026-12-04) |
| Plafond | `LÉGENDAIRE`, jamais `MYTHIQUE` | inchangé |
| Marque visuelle | aucune | un **sceau de fonte** — pastille d'oxyde et hexagone de vélin — sur les cartes fondues |

Le socle de la phase 41 reste intact et n'est pas redéfini ici : `CRAFT` dans `CardSource`,
`CHECK` de la migration `0018`, `t.Literal('CRAFT')` dans les schémas de réponse (le champ
`source` est déjà rendu par `GET /api/v1/cards` et par la fiche du Cartel), et
`packages/shared/src/atelier.ts`. **Aucune migration n'est nécessaire.**

`craftGroupKey` reste le pivot de la fonctionnalité livrée des **exemplaires** (regroupement en
lecture) : elle n'est pas touchée, et la fonte ne fait que la consommer.

## 2. La règle

| # | Règle |
| :--- | :--- |
| R1 | Un **groupe** est l'ensemble des cartes du joueur de même `catégorie`, même `ref_code` et même `rareté`. On ne fond jamais deux lieux différents. |
| R2 | Seuil : **3 copies**. Une action consomme **exactement 3** copies. Six copies donnent deux fontes ; sept donnent deux fontes et un reste. |
| R3 | Le palier produit est le **suivant** (`CRAFT_TRANSITIONS`), jamais sauté. `LÉGENDAIRE` est le plafond, `MYTHIQUE` n'est **jamais** produit (`409 CRAFT_CEILING`). |
| R4 | Seules des copies **libres** sont consommées (§5). |
| R5 | La carte produite est une carte **normale** : `source = 'CRAFT'`, `locked = false`, utilisable au marché, au troc, dans un tableau, et refondable à son tour. |
| R6 | La fonte est **instantanée, déterministe et gratuite** : aucun RNG, aucun écu, aucun ordonnanceur. |
| R7 | Une transaction, `SELECT … FOR UPDATE` sur les copies du groupe, ordre `acquired_at, id`. |
| R8 | Le serveur ne croit jamais un compteur client : il relit le groupe. Le client n'envoie qu'une cible `(category, refCode, rarity)`. |
| R9 | Le score produit suit la formule du §3. |

La chaîne complète coûte `3ⁿ` copies **d'une seule référence** : 81 communes identiques pour un
Légendaire, 27 depuis une Inhabituelle. C'est cette contrainte, et non une règle supplémentaire,
qui borne l'inflation.

## 3. La formule de score

```text
score produit = EDITION_SCORE[palier cible] + round(0,6 × moyenne des scores consommés)
```

Le barème est celui de `packages/shared/src/rarity.ts` :
`COMMUNE 200 · INHABITUELLE 400 · RARE 750 · ÉPIQUE 1 250 · LÉGENDAIRE 2 000 · MYTHIQUE 3 500`.

**Le ratio n'est pas choisi au goût : la fenêtre est étroite, et 0,6 en est la seule valeur ronde.**
Elle est bornée par les données du jeu lui-même.

- **Borne basse (0,556)** — une fonte doit rapporter **plus** que chacune des copies consommées.
  La contrainte la plus serrée est `COMMUNE → INHABITUELLE` sur une commune de 999 hab. (900 pts) :
  `400 + r × 900 > 900` ⇒ `r > 0,5556`. Les quatre autres paliers sont plus permissifs (0,423 ;
  0,265 ; 0,200).
- **Borne haute (0,600)** — aucune carte fondue ne doit dépasser le barème Mythique (3 500). La
  contrainte la plus serrée est `ÉPIQUE → LÉGENDAIRE` sur une commune de 99 999 hab. (2 500 pts) :
  `2 000 + r × 2 500 ≤ 3 500` ⇒ `r ≤ 0,600`.

Conséquences vérifiées pour tout couple de paliers autorisé et pour les scores extrêmes du
référentiel :

1. **strictement supérieur** à chacune des copies consommées ;
2. **jamais au-delà de 3 500** — égalité dans le seul cas extrême ci-dessus, sinon en dessous ;
3. la rareté paie le barème de son palier (400 → 2 000) **et** la donnée reste sensible, amortie
   par le bonus : une commune de 19 000 hab. fondue vaut plus qu'une de 5 000.

| Groupe (3 copies) | Base | Produit | Score |
| :--- | ---: | :--- | ---: |
| COMMUNE — village 200 hab. | 529 | Peu commune | 400 + 317 = **717** |
| COMMUNE — commune 999 hab. | 900 | Peu commune | 400 + 540 = **940** |
| RARE — commune 10 000 hab. | 1 600 | Épique | 1 250 + 960 = **2 210** |
| RARE — région | 750 | Épique | 1 250 + 450 = **1 700** |
| RARE — rue présente dans 50 communes | 1 112 | Épique | 1 250 + 667 = **1 917** |
| ÉPIQUE — commune 50 000 hab. | 2 208 | Légendaire | 2 000 + 1 325 = **3 325** |
| ÉPIQUE — commune 99 999 hab. | 2 500 | Légendaire | 2 000 + 1 500 = **3 500** |
| LÉGENDAIRE, quelle que soit la base | — | — | **refusé** |

La base est la moyenne des scores des **trois copies réellement consommées**, jamais le score du
groupe entier : un réimport du référentiel entre deux tirages peut laisser des scores légèrement
différents dans un même groupe, et c'est ce qui a été détruit qui paie.

Le score de la carte produite est ensuite **figé à l'insertion**, comme celui de toute carte : il
n'est jamais recalculé plus tard.

## 4. La convention assumée : trois lectures du score

Le jeu applique déjà, pour une carte hors référentiel, une règle **qui dépend de la catégorie** —
on le voit dans `resolveCardMeta` après un bonus de rénovation :

| Catégorie | Score d'une carte dont la rareté a été relevée |
| :--- | :--- |
| Région / Département | `editionScore(nouvelle rareté)` — la rareté **est** l'édition |
| Commune / Rue | `score_base` du référentiel, la rareté ne change que le libellé |

L'Atelier ajoute une troisième lecture, et il faut l'écrire pour que personne ne « corrige »
l'écart dans six mois :

> **La rénovation change l'édition d'une carte. L'Atelier crée une carte.**
> Une carte rénovée est le même objet avec un meilleur sceau ; une carte fondue est un objet neuf,
> dont la valeur est le barème de son édition plus la valeur de ce qui a été fondu.

Deux cartes `(COMMUNE, X, ÉPIQUE)` peuvent donc valoir des scores différents selon leur origine.
Ce n'est pas une anomalie : `user_cards.score` est une valeur **par carte**, figée à l'insertion,
et le Cartel affiche le score de la carte, pas celui de sa référence. `source = 'CRAFT'` rend la
provenance visible.

## 5. Les copies consommées

Une copie n'est **pas** consommable dans deux cas, et ce sont deux exclusivités réelles portées
par la base :

| État de la copie | Consommable ? | Pourquoi |
| :--- | :--- | :--- |
| `locked = true` ou annonce `OPEN` | non | une carte en vente ne peut pas disparaître (index partiel `market_listings_open_card_idx`) |
| offre de troc `PENDING`, offerte ou demandée | non | index partiels `trade_offers_*_pending_idx` |
| posée dans un `tableaux` | **oui** | la carte produite reprend l'emplacement et le score est réécrit (§5.1) |
| libre | oui | |

Le serveur prend les **3 copies libres les plus anciennes** (`acquired_at, id`). Il n'échoue que
s'il n'en trouve pas trois : `409 CARD_ENGAGED`, avec un message qui dit combien sont retenues et
pourquoi. Un joueur qui possède huit copies dont deux en vente fond normalement — ce que la
phase 41 interdisait.

**Révision du 2026-12-04.** La phase 41 puis la réouverture de l'Atelier refusaient une copie
citée par un `tableaux`, parce que sa suppression viderait un emplacement déjà soumis
(`on delete set null`). Le refus contredisait `.docs/01-architecture.md` §2.5, qui autorise une
carte à appartenir à autant de tableaux que le joueur le souhaite, et il bloquait la fonte d'un
doublon pour une raison de présentation. La fonte **élève** désormais l'emplacement au lieu de le
vider.

### 5.1 La copie d'un tableau est élevée, pas détruite

La carte produite a **la même catégorie et le même `ref_code`** que les trois copies consommées :
elle est donc, par construction, compatible avec l'emplacement qu'occupait chacune. La fonte, dans
sa transaction :

1. identifie les tableaux **du joueur** qui citent une copie consommée (`region_card_id`,
   `departement_card_id`, `commune_card_id` ou `rue_card_id`), verrouillés `FOR UPDATE` ;
2. règle (`settleWeek`, idempotent) toute **semaine close** concernée, avant toute réécriture ;
3. remplace l'emplacement par la carte produite, et **réécrit `tableaux.score`** avec
   `evaluateTableau`, comme le fait un `PATCH` ;
4. réenregistre la composition élevée (`registerComposition`) et lui transmet la couronne de
   l'ancienne composition, si elle en portait une.

Le tableau reste donc **complet** : pas de trou, pas de `null`, pas de `PATCH` refusé. Son score
monte, puisque la rareté produite est strictement supérieure. La période ne bouge pas :
`created_at` est inchangé, et un tableau d'une semaine close est payé au score qu'il avait avant la
fonte. Seule la liste historique du Palmarès, qui se recalcule depuis `tableaux.score`, peut
afficher la carte élevée — le versement, lui, est figé.

**Hors périmètre, consigné :** une carte d'un **autre** joueur ne peut pas être élevée ; le filet
reste `on delete set null`, et la vente ou le troc d'une carte posée dans un tableau n'est pas
traité par cette révision (le score figé survit à la sortie de la carte, défaut connu).

### 5.2 La fonte des doublons (P1.4)

Une seconde fonte, distincte de la fusion 3 → 1 : **dix exemplaires libres d'une même rareté**
donnent **une charge bonus** (`user_scratch_charges.bonus_charges`), sans carte produite et sans
médaille ni écu. Le contingent éligible d'une rareté est la somme des `max(0, copies - 1)` par
groupe `(category, ref_code, rarity)` : le **premier exemplaire libre** (le plus ancien
`(acquired_at, id)`) de chaque groupe est protégé, même lorsqu'il n'y en a qu'un.

Les exclusions sont plus larges que pour la fusion 3 → 1 : sont écartées les copies verrouillées
(`locked`), en annonce `OPEN`, dans un troc `PENDING`, dans une enchère ouverte
(`market_auctions.status = 'OPEN'`), posées dans un tableau (les quatre colonnes de `tableaux`) et
la catégorie `MONUMENT`. Une fonte consomme les dix exemplaires éligibles les plus anciens, tous
groupes confondus pour la rareté choisie, par `deleteFrom('user_cards')` après verrouillage
`FOR UPDATE` ; elle journalise une ligne dans `duplicate_melt_events` et crédite une charge dans la
même transaction. Le plafond est de **deux fontes par jour civil `Europe/Paris`**, lu sur ce
journal ; une fonte refusée n'écrit rien. Codes stables : `MELT_NOT_ENOUGH` (409),
`MELT_DAILY_CAP` (409), `MELT_INVALID_RARITY` (422), `DUPLICATE_MELT_DISABLED` (503).

## 6. L'API

Une salle a besoin que le serveur tienne le registre : le client ne peut ni grouper une collection
de plusieurs milliers de cartes (`GET /cards` est plafonné) ni connaître les engagements.

```text
GET  /api/v1/atelier
     → { threshold, groups[], summary, truncated }

       group   = { key, category, refCode, nom, blasonUrl, blasonCredit,
                   rarity, targetRarity, score, targetScore, bonus,
                   total, free, blocked: { listed, traded, tabled },
                   status: 'READY' | 'NEAR' | 'BLOCKED', missing }
       summary = { ready, near, blocked }

POST /api/v1/atelier/craft   { category, refCode, rarity }
     → 201 { craftedCard, consumed: 3, remaining, bonus,
             tableaux: [{ id, previousScore, score }] }
     → 401 UNAUTHORIZED · 409 CRAFT_NOT_ENOUGH · 409 CRAFT_CEILING · 409 CARD_ENGAGED
```

- `free` compte désormais les copies posées dans un tableau : `blocked.tabled` reste rendu, mais
  il est **informatif** — il dit combien d'emplacements la fonte va élever, il ne retient plus la
  grappe. Seuls `listed` et `traded` bloquent encore.
- `tableaux` est vide quand aucune copie consommée n'était posée, et contient sinon chaque tableau
  élevé avec son score avant et après. Le résultat s'annonce dans la salle (« 1 tableau mis à
  jour »), jamais dans une planche.

- `NEAR` = deux copies, `missing: 1`. C'est ce qui garde la salle vivante quand rien n'est
  fusible : elle montre la grappe la plus proche.
- Seuls les groupes d'au moins **deux** copies sont rendus (un groupe d'une copie, c'est une
  carte). Tri : `READY` d'abord (palier cible décroissant, puis volume, puis nom), puis `NEAR`,
  puis `BLOCKED`. Plafond de 100 groupes, `truncated` le cas échéant.
- `targetScore` et `bonus` sont calculés **sur les trois copies que la fonte consommerait**
  (mêmes `acquired_at, id`), pour que l'annonce soit exacte. Le serveur reste le juge.
- Aucune requête par groupe : les noms et les blasons se résolvent en lot
  (`resolveCardNoms`, `resolveCardAssets`), comme au Palmarès.
- Réponses TypeBox **fermées** (`additionalProperties: false`), codes anglais stables, messages
  français, erreurs rendues telles quelles par le client.

## 7. La salle

**Navigation.** Salle **secondaire** : `/atelier` entre dans `SalonPath`, `SECONDARY_NAV` et
`SALON_TITLES`, donc dans le rail de bureau *et* dans la feuille « Plus » du téléphone. C'est la
leçon du 2026-12-01 : une salle sans porte mobile n'existe pas.

**Le lien depuis Le Cadastre**, là où le joueur *voit* ses doublons : un lien fixe vers L'Atelier
dans la zone des compteurs. Il reste **sans compteur** : afficher « 7 exemplaires fusibles »
demanderait soit un appel de plus sur Le Cadastre, soit une seconde implémentation client de la
règle de groupe — deux sources de vérité pour la même règle.

**Structure de l'écran**, sur le gabarit de `collection.tsx` (un seul `main`, en-tête de salle,
filet de laiton) :

1. **En-tête** — l'eyebrow de salle, le titre, le sous-titre, le filet.
2. **La règle, toujours visible** — « 3 exemplaires identiques donnent une édition supérieure »,
   le plafond, et le bonus de fonte. Les paliers sont **calculés** depuis `CRAFT_TRANSITIONS` et
   `CRAFT_BONUS_RATIO` ; aucun « 3 », aucun « Légendaire » écrit à la main.
3. **Les grappes**, dans l'ordre `READY` → `NEAR` → `BLOCKED`. Chaque grappe rend la planche de
   la carte (`Card`, `compact`), son compteur `×N`, l'aperçu de la carte produite (sceau de la
   rareté cible, score, **et le sceau de fonte**), puis l'action en deux temps
   (« Fondre » → « Confirmer / Annuler »).
4. **Une grappe bloquée reste listée** avec sa raison et un lien vers la salle qui la retient.
5. **État vide** — jamais un écran blanc : ce qu'il faut réunir, et la grappe la plus proche.

**Accessibilité.** Chaque grappe est une `region` étiquetée par le nom de la carte ; l'action a un
`aria-label` explicite ; le résultat s'annonce en `role="status"`, le refus en `role="alert"`, avec
le message du serveur non réécrit.

**Budget.** ≤ 18 nœuds non-SVG par planche, y compris l'aperçu de la carte produite : l'aperçu
n'ajoute pas de planche complète, il complète le cartouche existant. Pas de virtualisation (100
groupes au plus), donc aucune contrainte de ligne.

## 8. Le sceau de fonte

Une carte issue d'une fusion reste **une carte normale**, à un sceau près. Le champ qui le dit
est déjà là : `user_cards.source = 'CRAFT'`, rendu par `GET /api/v1/cards` (`routes/cards.ts:41`)
et par la fiche du Cartel (`:117`). **Aucune évolution d'API n'est donc nécessaire.**

**Le sceau, et rien d'autre.** Un premier jet posait un filet de laiton et son rivet en
pseudo-élément, plus des mentions textuelles (« Commune · fonte », « … · Fondue à l’Atelier »).
Le titulaire l'a remplacé : une carte fondue doit se lire comme une carte normale, et le sceau
suffit à la nommer. Tout le reste — en-tête, pied, ligne éditoriale — redevient exactement ce
qu'il était.

**Le composant.** `apps/web/src/components/ui/cards/craft-seal.tsx` : une pastille de cire
d'oxyde (`--color-oxide`) portant un hexagone de vélin (`--color-vellum`). Il coûte **un nœud** —
la pastille seule, l'hexagone étant son `::before` (`.craft-seal` de `styles.css`) —, se
dimensionne sur la planche (`clamp(13px, 6.4cqi, 18px)`) ou reçoit une taille explicite, et porte
`role="img"` + `aria-label="Fondue à l’Atelier"`. C'est un second sceau, distinct de celui de
rareté : deux marques, deux composants, deux rôles.

**Le nœud rendu.** La planche Rue était déjà à **17 nœuds** sans sceau : un nœud de plus l'aurait
portée à 19, au-delà du budget de 18. Le filet sous son nom est donc passé en `::after`
(`.name-block` de `styles.css`), et le sceau consomme exactement le nœud récupéré. Mesuré (racine
incluse, internes `<svg>` exclus, blason compris) : Région 16 → 17, Département 17 → 18,
Commune 16 → 17, Rue 17 → 18, normale → fondue. Aucune autre planche n'a été touchée.

**Où il se pose.** Dans le pied des quatre planches compactes, avant le sceau de rareté
(`[score] … [sceau de fonte] [sceau de rareté]`) ; dans le pied du Cartel, à côté du libellé de
rareté ; et en position absolue en bas à droite de la variante `decorative`
(`inset-block-end: 6%`, `inset-inline-end: 6%`, taille `13`), où c'est le seul signe qui reste
lisible à 70 px.

**Propagation.** `cardShellProps` reçoit `source` et pose `data-source` sur la racine
`<article>` : les quatre planches compactes spreadent `{...shell}` et n'ont qu'à tester
`source === 'CRAFT'`, et `DetailedPlate` reçoit la même prop. `CardProps`, `Card.tsx` et
`DetailedPlateProps` transmettent `source` sans changement.

**Portée.** Le sceau suit `source` là où la charge utile le porte : **Le Cadastre**, **Le
Cartel** et l'aperçu de **L'Atelier**.

Il n'apparaît pas encore dans **Le Comptoir**, **La Planche**, **Le Palmarès** ni **La Vitrine** :
ces contrats ne rendent pas `source`, et l'ajouter élargirait le lot à quatre schémas de réponse.
L'écart est assumé et borné. Étendre ces charges utiles est un lot séparé, à décider sur constat
d'usage.

**Accessibilité.** Le sceau est décoratif mais il est nommé : `role="img"` et
`aria-label="Fondue à l’Atelier"` sur la pastille, jamais sur l'article (qui porte déjà `title`
pour le crédit du blason). La vérité sémantique reste le champ `source` de l'API.

### 8.1 Les événements de la fonte des doublons

La fonte des doublons ne produit **aucune carte** : elle ne porte donc ni `source = 'CRAFT'` ni
sceau. Sa trace est la table `duplicate_melt_events` (`user_id`, `rarity`, `cards_consumed`,
`charges_granted`, `created_at`, index `(user_id, created_at)`), qui sert à la fois de journal
d'audit et de compteur du plafond quotidien dans la journée civile `Europe/Paris`. L'onglet
« Fondre les doublons » de `/atelier` lit `GET /api/v1/atelier/melt` (état, compteurs par rareté,
capacité du jour) et écrit par `POST /api/v1/atelier/melt` `{ rarity }` ; aucun autre écran ni
aucune planche n'affiche la fonte.

## 9. Économie et risques acceptés

1. **L'Atelier est la seule opération du jeu qui crée de la valeur.** Partout ailleurs (marché,
   troc) on redistribue. Ici, trois cartes donnent un objet qui vaut plus que chacune d'elles.
   C'est la demande produit, et cela ouvre une boucle d'arbitrage : acheter trois doublons bon
   marché, fondre, revendre. Elle s'autorégule tant que la masse monétaire reste bornée (médailles
   finies + achats) : les prix des doublons montent jusqu'à ce que le gain disparaisse.
   **À surveiller, pas à bloquer.**
2. **L'inversion de rareté au sommet est possible.** Une rue Épique fondue peut valoir plus qu'une
   rue Mythique réelle (`N = 1`, 3 000 pts). C'est la promesse de l'Atelier — le seul chemin qui
   dépasse le barème naturel — et c'est cohérent avec la rareté inversée du §2.7. Si le produit
   veut l'interdire un jour, il faudra un plafond explicite et une autre justification que « c'est
   plus propre ».
3. **Pas de médaille, pas d'écu, aucun frais.** Le catalogue de médailles vaut exactement un
   `PACK_6000` (6 000 écus) et il est verrouillé par spec : une médaille « première fonte »
   casserait cet invariant. Une prime d'écus serait un choix budgétaire explicite, pas un effet
   de bord.
4. **Le total de cartes baisse** (3 → 1). Les médailles déjà obtenues restent acquises ; seule la
   progression des seuils de collection ralentit. Accepté.
5. **La fonte touche un document soumis.** Élever un tableau change son score, donc sa place au
   classement de sa semaine. La parade est le règlement forcé de la semaine close : le versement
   est figé avant la réécriture. Le prix est assumé — la liste historique d'une semaine déjà
   close peut montrer la carte élevée, jamais un versement différent. Une fonte reste une action
   rare et coûteuse (trois copies), ce qui borne la surface.
6. **La fonte des doublons paie en charge bonus, jamais en carte ni en écus.** Dix exemplaires
   éligibles d'une même rareté donnent `+1 charge` dans le seau où les charges bonus sont
   consommées avant le seau normal, plafonné à **deux fontes par jour civil `Europe/Paris`**.
   Le premier exemplaire libre de chaque groupe `(category, ref_code, rarity)` reste protégé, et
   les copies verrouillées, en vente, en troc, aux enchères ou posées dans un tableau sont
   ignorées — une fonte de doublons ne touche donc jamais au Palmarès ni à un engagement.
   Aucune médaille (le catalogue reste verrouillé sur `PACK_6000`) et aucun écu ne sont versés.
   La boucle d'arbitrage du §9.1 s'applique déjà : le gain est ici une charge, dont la valeur est
   bornée par le coût de dix copies et par le cap quotidien ; à surveiller, pas à bloquer.

## 10. Ce qui n'est pas retenu

| Piste | Raison |
| :--- | :--- |
| Fusion aléatoire vers une carte réelle du référentiel | RNG de récompense, angle « coffre à butin » ; le déterminisme est un argument produit (même entrée, même sortie) |
| Fusion entre références différentes | détruirait des lieux et ouvrirait le farming |
| Fusion vers `MYTHIQUE`, même à seuil élevé | Mythe reste le sceau de ce qui ne se fabrique pas |
| Coût en écus par fonte | puits légitime, mais demande une clé `game_config` et un équilibrage — pas au lancement |
| Fonte différée (minuterie) | aucun ordonnanceur dans le runtime hors poussée |
| Table d'audit `craft_events` | `source = 'CRAFT'` et `acquired_at` expliquent déjà la provenance |
| Compteur de doublons sur Le Cadastre | seconde implémentation de la règle de groupe, ou requête de plus |
| Tirage aléatoire, carte produite ou écus en sortie de la fonte des doublons | la charge bonus est un consommable borné (cap deux par jour) ; une carte ou de la monnaie rouvrirait la boucle d'arbitrage du §9.1 sans plafond naturel |
| Consommer un exemplaire unique ou une copie engagée | le premier exemplaire libre de chaque groupe est protégé, et verrouillée/vente/troc/enchère/tableau sont exclus par la requête et ses index partiels |
| Fonte sans journal ou compteur en mémoire | `duplicate_melt_events` porte à la fois l'audit et le plafond quotidien `Europe/Paris`, sérialisé par le verrou `"user"` |
| Monuments admis à L'Atelier (fonte ou production) | un monument du Patrimoine n'est pas une catégorie de jeu : `POST /atelier/craft` répond `409 MONUMENT_NOT_CRAFTABLE` et la fonte filtre `category <> 'MONUMENT'` ; aucun monument n'est consommé ni produit |

## 11. Ce qui reste à surveiller

- **La fenêtre du ratio.** Elle dépend de `EDITION_SCORE` et des bornes de population du
  référentiel. Toute retouche du barème doit rejouer le test de propriété du §3 ; c'est pour cela
  qu'il est asserté, et pas seulement documenté.
- **Le prix des doublons au marché.** Si la boucle d'arbitrage s'emballe, la parade est un coût de
  fonte, pas une modification de la formule.
- **La lisibilité du sceau à 70 px**, sur les planches décoratives de La Planche : à vérifier
  en capture, pas au typecheck.
