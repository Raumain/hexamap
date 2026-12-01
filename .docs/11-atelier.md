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
| Cartes engagées | une copie engagée bloque le groupe | les copies engagées sont **écartées**, on fond 3 copies libres |
| Plafond | `LÉGENDAIRE`, jamais `MYTHIQUE` | inchangé |
| Marque visuelle | aucune | un **filet de laiton et son rivet** sur les cartes fondues |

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

Une copie n'est **pas** consommable dans quatre cas. Les trois premiers sont des exclusivités
réelles portées par la base ; le quatrième protège un document déjà soumis.

| État de la copie | Consommable ? | Pourquoi |
| :--- | :--- | :--- |
| `locked = true` ou annonce `OPEN` | non | une carte en vente ne peut pas disparaître (index partiel `market_listings_open_card_idx`) |
| offre de troc `PENDING`, offerte ou demandée | non | index partiels `trade_offers_*_pending_idx` |
| présente dans un `tableaux` | non | la suppression viderait un emplacement déjà soumis (`on delete set null`) |
| libre | oui | |

Le serveur prend les **3 copies libres les plus anciennes** (`acquired_at, id`). Il n'échoue que
s'il n'en trouve pas trois : `409 CARD_ENGAGED`, avec un message qui dit combien sont retenues et
pourquoi. Un joueur qui possède huit copies dont deux en vente fond normalement — ce que la
phase 41 interdisait.

**Écart avec la phase 41, assumé :** l'ancienne règle refusait tout groupe touché par un tableau,
alors que `.docs/01-architecture.md` §2.5 dit qu'une carte peut appartenir à **autant de tableaux
que le joueur le souhaite**. Refuser sur cette base contredisait le modèle ; écarter les copies
engagées le respecte.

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
     → 201 { craftedCard, consumed: 3, remaining, bonus }
     → 401 UNAUTHORIZED · 409 CRAFT_NOT_ENOUGH · 409 CRAFT_CEILING · 409 CARD_ENGAGED
```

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
   rareté cible, score, **et la marque de fonte**), puis l'action en deux temps
   (« Fondre » → « Confirmer / Annuler »).
4. **Une grappe bloquée reste listée** avec sa raison et un lien vers la salle qui la retient.
5. **État vide** — jamais un écran blanc : ce qu'il faut réunir, et la grappe la plus proche.

**Accessibilité.** Chaque grappe est une `region` étiquetée par le nom de la carte ; l'action a un
`aria-label` explicite ; le résultat s'annonce en `role="status"`, le refus en `role="alert"`, avec
le message du serveur non réécrit.

**Budget.** ≤ 18 nœuds non-SVG par planche, y compris l'aperçu de la carte produite : l'aperçu
n'ajoute pas de planche complète, il complète le cartouche existant. Pas de virtualisation (100
groupes au plus), donc aucune contrainte de ligne.

## 8. La marque de fonte

Une carte issue d'une fusion doit se reconnaître **au premier regard**, dans une liste comme au
Cartel. Le champ qui le dit est déjà là : `user_cards.source = 'CRAFT'`, rendu par
`GET /api/v1/cards` (`routes/cards.ts:41`), par la fiche du Cartel (`:117`), et déjà traduit en
français dans `apps/web/src/content/card-detail.ts` (`CRAFT: 'Fondue à l’Atelier'`).
**Aucune évolution d'API n'est donc nécessaire.**

**Le moyen le moins coûteux : un pseudo-élément.** Le budget DOM du banc se mesure par
`querySelectorAll('*')` moins `querySelectorAll('svg *')` ; un `::before` n'est pas un `Element`
et **coûte zéro nœud**. Un composant dédié coûterait deux nœuds et ferait descendre une prop de
plus dans `Card.tsx`.

**La marque : « le filet de fonte ».** Un filet de laiton de 3 px sur toute la hauteur, à
l'intérieur du bord gauche de la planche, et un rivet de laiton à mi-hauteur — la reliure et son
clou. Il ne croise rien : le contenu commence après le rembourrage du carton, le sceau de rareté
est en bas à droite, le blason en haut à droite.

```css
@layer components {
  /* Un seul pseudo-élément : `::before` porte le cône de lumière et doit survivre. */
  .exhibit[data-source='CRAFT']::after { /* filet 3px + rivet rond 7px, --color-brass */ }
}
```

**La mention lisible**, pour les planches qui portent du texte (≥ 120 px) : le libellé de
catégorie de l'en-tête devient « Commune · fonte », et la ligne éditoriale du Cartel devient
« Commune · Fondue à l'Atelier ». Zéro nœud, et `.plate-optional` masque déjà l'en-tête sous
110 px — aucun texte ne descend donc sous 10 px.

**Propagation.** `cardShellProps` reçoit `source` et pose `data-source` sur la racine
`<article>` : les quatre planches compactes héritent gratuitement de la marque (elles spreadent
`{...shell}`), et `DetailedPlate` aussi puisqu'elle appelle la même coquille. Seuls `CardProps`,
`Card.tsx` et `DetailedPlateProps` gagnent une prop à transmettre.

**Portée.** La marque suit `source` là où la charge utile le porte : **Le Cadastre**,
**Le Cartel** et l'aperçu de **L'Atelier**. Le mode `decorative` (70 px) la reçoit aussi : c'est
le seul signe qui y reste lisible.

Elle n'apparaît pas encore dans **Le Comptoir**, **La Planche**, **Le Palmarès** ni **La Vitrine** :
ces contrats ne rendent pas `source`, et l'ajouter aurait élargi le lot à quatre schémas de
réponse. L'écart est assumé et borné : le Cartel, atteignable depuis chacune de ces listes, porte la
mention écrite. Étendre ces charges utiles est un lot séparé, à décider sur constat d'usage.

**Accessibilité.** La marque est décorative ; la vérité sémantique est le texte du Cartel et le
champ `source` de l'API. Aucun `aria-label` supplémentaire n'est posé sur l'article (il porte déjà
`title` pour le crédit du blason).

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

## 11. Ce qui reste à surveiller

- **La fenêtre du ratio.** Elle dépend de `EDITION_SCORE` et des bornes de population du
  référentiel. Toute retouche du barème doit rejouer le test de propriété du §3 ; c'est pour cela
  qu'il est asserté, et pas seulement documenté.
- **Le prix des doublons au marché.** Si la boucle d'arbitrage s'emballe, la parade est un coût de
  fonte, pas une modification de la formule.
- **La lisibilité de la marque à 70 px**, sur les planches décoratives de La Planche : à vérifier
  en capture, pas au typecheck.
