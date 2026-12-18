# Stories Instagram — Livraison P1 « Le cabinet s’agrandit et se raconte »

> Pack prêt à publier pour annoncer la phase P1 de Hexamap : **cinq stories** au format
> **1080 × 1920**, rédigées en français, au vouvoiement, dans la voix sobre et lettrée du
> **Cabinet de cartographie**. Vérifié contre la note de version P1
> (`apps/web/src/content/releases.ts`, version `2026-12-15-p1`), les libellés d’écran
> (`defis.ts`, `cercles.ts`, `market.ts`, `atelier.ts`, `patrimoine.ts`) et les règles
> (`rules.ts`), le plan P1 et les phases 1 à 5. Aucune fonctionnalité P2 n’est évoquée,
> aucune nouveauté P0 n’est présentée comme nouvelle. Rendu vérifié via Docker uniquement.

---

## 1. Vue d’ensemble

| Élément | Choix retenu |
| :--- | :--- |
| **Objectif de la séquence** | Annoncer les nouveautés P1 sans les entasser : Défis du Cadastre et duels, Cercles de cartographes, Patrimoine, Enchères, fonte des doublons, révélations animées. Le paramètre de son n’est pas annoncé : aucune story ne lui est consacrée. |
| **Nombre de stories** | **5 stories.** Assez pour qu’une idée soit comprise en 3 secondes par story, sans arriver à six stories ni au rythme d’une séquence longue : la story 4 réunit les deux gestes complémentaires sur les doubles (Enchères et fonte à L’Atelier), les autres portent une idée principale chacune. Le pack P0 en comptait six plus une relance ; ici cinq stories suffisent et la séquence reste courte. |
| **Durée conseillée** | 5 à 7 secondes par story, soit environ **25 à 35 secondes** pour la séquence. |
| **Format** | **1080 × 1920**, **JPG qualité 93** (prêt à publier) + **PNG master**. Purement textuel, sans voix off ni bande-son : le message se lit à l’écran, son coupé. |
| **Date de publication** | Non imposée par la demande ; à caler par l’équipe éditoriale. Ordre de publication : story 1 → story 5. |
| **Charte visuelle** | Fond vert-noir `#0C1210`, lumière chaude, vélin `#EFE7D7`, encre `#1A1712`, laiton `#C6A15B` / `#8A6A2F`, cire `#8E3B2E`, verdigris `#4E7C6A`. Fraunces pour les titres et les chiffres, Instrument Sans pour le corps (48 px), JetBrains Mono pour les surtitres et étiquettes. Grain fixe discret, aucun néon, aucun emoji, aucun rebond (visuels fixes). |
| **Zones sûres** | Marges latérales 64 px ; texte utile et éléments lisibles dans **x = 64 → 1016**, **y = 280 → 1580**. Aucun texte ni objet dans les 250 px du haut et les 320 px du bas. Bande sticker **y = 1420 → 1560** laissée vide ; plaques de CTA entre **y = 1308 et 1400**. |
| **Vocabulaire** | On dit **cartes**, **écus**, **L’Atelier**, **Le Cadastre**, **Le Patrimoine**, **Les Défis**, **Les Cercles**, **Enchères**. Aucune occurrence de « Le Marché » ni de « Ma Collection ». |

### Décompte des mots

Conformément au pack P0, le décompte porte sur le **titre + les lignes de corps** (le surtitre
mono et les micro-textes des objets illustrés ne sont pas comptés).

| Story | Titre + corps | Avec la plaque de CTA | Lignes de copie |
| :--- | ---: | ---: | :--- |
| 1 — Le défi du jour | **26 mots** | 31 mots | 4 lignes (titre + 3 lignes) + plaque CTA |
| 2 — À dix, on collectionne. | **21 mots** | 24 mots | 4 lignes (titre + 3 lignes) + plaque CTA |
| 3 — Le Patrimoine | **19 mots** | 22 mots | 4 lignes (titre + 3 lignes) + plaque CTA |
| 4 — Vos doubles, deux atouts. | **15 mots** | 20 mots | 3 lignes (titre + 2 lignes) + plaque CTA |
| 5 — Révélations animées | **16 mots** | 19 mots | 3 lignes (titre + 2 lignes) + plaque CTA |

La story 1 dépasse légèrement la cible de 20 mots (26) pour formuler les trois idées sans les
tronquer ; les autres tiennent entre 15 et 21 mots. Toutes restent en **2 à 4 lignes** avec un
corps à **48 px** et un titre à **88 px**.

---

## 2. Séquences détaillées

### Story 1 — « Le défi du jour » (Défis du Cadastre et duels)

| Champ | Détail |
| :--- | :--- |
| **Fichiers** | `stories-p1/01-defis-du-cadastre.jpg` (JPG qualité 93) et `01-defis-du-cadastre.png` (master) |
| **Rôle** | Ouvrir la séquence sur le rendez-vous quotidien : trois questions sur les communes de France, des écus à la clé et des duels entre amis. |
| **Surtitre (mono)** | `LES DÉFIS · LE CADASTRE` |
| **Titre (Fraunces)** | **Le défi *du jour*** |
| **Texte à l’écran** | **3 questions** sur les communes de France.<br>Des **écus à la clé**, des duels entre amis.<br>Vous répondez d’abord, l’ami joue ensuite.<br>Plaque CTA : **Relevez le défi du jour** |
| **Nombre de mots** | **26 mots** (titre 4 + lignes 7 + 9 + 6), **31 avec la plaque CTA**. Surtitre non compté. Corps et CTA à 48 px, titre à 88 px. |
| **Micro-textes des objets** | **Bordereau du Cadastre** : `LE CADASTRE`, `DÉFI DU JOUR`, `3 questions`, `sur les communes de France`, `1 Département A B C`, `2 Population A B C`, `3 Comparaison A B C`, `Écus à la clé`, `3/3 : 10 écus · 2/3 : 5 écus`.<br>**Billet duel** : `DUEL ENTRE AMIS`, `À son rythme`, `Vous répondez d’abord, l’ami joue ensuite.` (sceaux V et A). |
| **Direction visuelle** | En haut, surtitre mono laiton, titre Fraunces vélin avec *du jour* en italique laiton pâle, puis trois lignes de corps centrées à 48 px (mots clés en gras vélin). Au centre : à gauche, un **bordereau de vélin du Cadastre** (x 69,5–598,5, y 688,9–1175,1), incliné, portant « 3 questions » en Fraunces 54 px, trois lignes de questions numérotées par jetons de laiton (Département, Population, Comparaison) et, en pied, une pièce d’écu et les montants exacts. À droite, posé en léger recouvrement sur le bord du bordereau, un **billet de duel** (x 584,8–979,2, y 922,1–1193,9) épinglé d’une vis de laiton, scellé d’une cire H, avec deux sceaux (cire « V » et verdigris « A ») reliés par un fil pointillé, « À son rythme » en Fraunces 31 px et la règle du duel asynchrone. Plaque de laiton **« Relevez le défi du jour »** (x 239,7–840,3, y 1308–1400). Rien dans la bande y 1420–1560. Visuel fixe. |
| **Sticker / interaction** | **Sticker lien** à ajouter dans l’application Instagram : libellé **« Relever le défi du jour »**, cible **`/defis`** (URL complète ajoutée dans Instagram, jamais imprimée), position bande basse libre **y ≈ 1440–1520**, centré sous la plaque CTA. Tester le lien depuis un téléphone. |
| **Alt text** | « Sur fond vert-noir sous une lumière chaude, un bordereau en vélin du Cadastre porte « Défi du jour », « 3 questions sur les communes de France » avec les trois thèmes Département, Population et Comparaison, et « Écus à la clé — 3/3 : 10 écus · 2/3 : 5 écus ». À droite, un billet « Duel entre amis » épinglé d’une vis de laiton montre deux sceaux, la mention « À son rythme » et « Vous répondez d’abord, l’ami joue ensuite. » Texte : Le défi du jour. 3 questions sur les communes de France. Des écus à la clé, des duels entre amis. Vous répondez d’abord, l’ami joue ensuite. Bouton : Relevez le défi du jour. » |

### Story 2 — « À dix, on collectionne. » (Les Cercles)

| Champ | Détail |
| :--- | :--- |
| **Fichiers** | `stories-p1/02-cercles-de-cartographes.jpg` et `02-cercles-de-cartographes.png` |
| **Rôle** | Expliquer le but du cercle : réunir un nombre de cartes distinctes, avec des objectifs de rareté par paliers hebdomadaires. |
| **Surtitre (mono)** | `LES CERCLES · LES CARTOGRAPHES` |
| **Titre (Fraunces)** | **À dix, on *collectionne.*** |
| **Texte à l’écran** | Jusqu’à **10 membres** avec un code.<br>Réunissez des **cartes distinctes**.<br>Chaque palier a ses **objectifs de rareté**.<br>Plaque CTA : **Rejoignez un cercle** |
| **Nombre de mots** | **21 mots** (titre 4 + lignes 6 + 4 + 7), **24 avec la plaque CTA**. Surtitre non compté. Corps et CTA à 48 px, titre à 88 px. |
| **Micro-textes des objets** | `LES CERCLES`, `CERCLE DES CARTOGRAPHES`, `10 MEMBRES`, `Cercle des cartographes`, `CODE D’INVITATION`, `K7M2QX` (exemple décoratif de code à 6 caractères), `PALIERS DE LA SEMAINE`, `CARTES DISTINCTES · RARETÉS`, puis les trois paliers :<br>**Éclaireurs** : `150 cartes distinctes`, `3 Épiques`.<br>**Explorateurs** : `300 cartes distinctes`, `8 Épiques · 1 Légendaire`.<br>**Maîtres cartographes** : `500 cartes distinctes`, `15 Épiques · 3 Légendaires · 1 Mythique`. |
| **Direction visuelle** | Même pièce et même lumière chaude. Au centre, une **grande fiche de vélin** (x 105,3–974,7, y 682,5–1247,5) légèrement inclinée, scellée d’une cire H sur son bord gauche. En haut : un **médaillon de laiton** de 170 px à dix studs, cadran vert-noir « 10 MEMBRES », puis à droite le titre Fraunces « Cercle des cartographes » et la plaque de laiton « Code d’invitation K7M2QX » en JetBrains Mono 24 px. En dessous, trois **paliers de la semaine** sur toute la largeur, chacun sur une ligne de registre à filet de laiton, verdigris ou cire selon le palier, avec le nom en Fraunces, le nombre de cartes distinctes et les objectifs de rareté à droite. Plaque de laiton **« Rejoignez un cercle »** (x 264,1–815,9, y 1308–1400). Bande y 1420–1560 vide. Visuel fixe. |
| **Sticker / interaction** | **Sondage** (y ≈ 1440–1520) : « Vous avez déjà un cercle ? » — options **« Oui »** / **« Pas encore »**. CTA dans la copie : « Rejoignez un cercle ». |
| **Alt text** | « Sur fond vert-noir sous une lumière chaude, une grande fiche en vélin « Les Cercles — Cercle des cartographes » présente un médaillon de laiton à dix studs marqué « 10 membres », un code d’invitation K7M2QX sur plaque de laiton et trois paliers de la semaine : Éclaireurs (150 cartes distinctes, 3 Épiques), Explorateurs (300 cartes distinctes, 8 Épiques, 1 Légendaire) et Maîtres cartographes (500 cartes distinctes, 15 Épiques, 3 Légendaires, 1 Mythique). Texte : À dix, on collectionne. Jusqu’à 10 membres avec un code. Réunissez des cartes distinctes. Chaque palier a ses objectifs de rareté. Bouton : Rejoignez un cercle. » |

### Story 3 — « Le Patrimoine » (fragments et monuments)

> **Note (2026-12-18) — story 3 en motion design.** La story 3 livrée est désormais la vidéo
> de 16 s `03-le-patrimoine.mp4` (1080 × 1920, 30 i/s, AAC) révélant la carte Monument du
> Château de Chambord (nuit → jour), suivie de son visuel final statique
> `03-le-patrimoine-collecte.png` / `.jpg` (mode d'emploi de la collecte) ; sources
> `stories-p1/src/patrimoine-motion.html`, `render-motion.cjs` et `render-motion.sh`. Les
> anciens `03-le-patrimoine.jpg` / `.png` sont supprimés ; le brief statique ci-dessous est
> conservé comme archive (`stories.html`, story `s3`).

| Champ | Détail |
| :--- | :--- |
| **Fichiers** | `stories-p1/03-le-patrimoine.jpg` et `03-le-patrimoine.png` |
| **Rôle** | Expliquer comment gagner des fragments (quêtes du jour, défi 3/3) et ouvrir un carnet pour découvrir un monument parmi 24. |
| **Surtitre (mono)** | `LE PATRIMOINE · CARNET DE FRAGMENTS` |
| **Titre (Fraunces)** | **Le *Patrimoine*** |
| **Texte à l’écran** | Quêtes du jour et défi 3/3 : des **fragments**.<br>**5 fragments** ouvrent un carnet.<br>**24 monuments** à collectionner.<br>Plaque CTA : **Ouvrez un carnet** |
| **Nombre de mots** | **19 mots** (titre 2 + lignes 8 + 5 + 4), **22 avec la plaque CTA**. Surtitre non compté. Corps et CTA à 48 px, titre à 88 px. |
| **Micro-textes des objets** | `LE PATRIMOINE`, `CARNET DE FRAGMENTS`, `FRAGMENTS`, `5 POUR UN CARNET`, `Un carnet révèle un monument.`, `QUÊTES DU JOUR`, `+ 1 fragment`, `DÉFI 3/3`, `+ 1 fragment`, `UN FRAGMENT PAR SOURCE ET PAR JOUR.`, `MONUMENT`, `FRANCE`, `24 monuments`, `À COLLECTIONNER`. |
| **Direction visuelle** | Au centre, une **grande fiche de vélin** (x 105,4–974,6, y 692,5–1237,5) légèrement inclinée, scellée d’un **verdigris H** en haut à gauche. À gauche : cinq **fragments en losange** (trois pleins en laiton, deux à compléter), la mention « Un carnet révèle un monument. », deux **bulletins de source** en vélin (« Quêtes du jour + 1 fragment », « Défi 3/3 + 1 fragment ») et la précision mono « Un fragment par source et par jour. ». À droite : une **carte de monument** en vélin, inclinée, avec une gravure de monument (architecture à colonnes, fronton et coupole), le grand chiffre de laiton **24**, « monuments » et « À collectionner ». Plaque de laiton **« Ouvrez un carnet »** (x 289,8–790,3, y 1308–1400). Bande y 1420–1560 vide. Visuel fixe. |
| **Sticker / interaction** | **Sticker question** (y ≈ 1440–1520) : « Quel monument vous tente le plus ? » — boîte de réponse ouverte. CTA dans la copie : « Ouvrez un carnet ». |
| **Alt text** | « Sur fond vert-noir sous une lumière chaude, une grande fiche en vélin « Le Patrimoine — Carnet de fragments » montre cinq fragments en losange (trois pleins, deux à compléter), la mention « Un carnet révèle un monument. », deux bulletins « Quêtes du jour + 1 fragment » et « Défi 3/3 + 1 fragment », et une carte gravée de monument marquée « 24 monuments à collectionner ». Texte : Le Patrimoine. Quêtes du jour et défi 3/3 : des fragments. 5 fragments ouvrent un carnet. 24 monuments à collectionner. Bouton : Ouvrez un carnet. » |

### Story 4 — « Vos doubles, deux atouts. » (Enchères et fonte des doublons)

| Champ | Détail |
| :--- | :--- |
| **Fichiers** | `stories-p1/04-encheres-et-fonte.jpg` et `04-encheres-et-fonte.png` |
| **Rôle** | Réunir les deux usages des doubles : mettre ses cartes aux enchères, ou fondre 10 doubles d’une même rareté à L’Atelier pour obtenir une charge bonus. |
| **Surtitre (mono)** | `ENCHÈRES · L’ATELIER` |
| **Titre (Fraunces)** | **Vos doubles, *deux atouts.*** |
| **Texte à l’écran** | Mettez vos **cartes aux enchères**.<br>**L’Atelier** : 10 doubles, une charge bonus.<br>Plaque CTA : **Mettez vos doubles à profit** |
| **Nombre de mots** | **15 mots** (titre 4 + lignes 5 + 6), **20 avec la plaque CTA**. Surtitre non compté. Corps et CTA à 48 px, titre à 88 px. |
| **Micro-textes des objets** | **Fiche Enchères** : `ENCHÈRES`, `EN COURS`, `CARTE`, `MISE AUX ENCHÈRES`, `N° 034` (numéro décoratif), `Mettez vos cartes aux enchères.`<br>**Fiche L’Atelier** : `L’ATELIER`, `FONTE DES DOUBLONS`, `10 doubles`, `d’une même rareté`, `+1`, `CHARGE BONUS`, `UNE FONTE · 2 PAR JOUR`. |
| **Direction visuelle** | Au centre, deux fiches de vélin côte à côte : à gauche, la **fiche Enchères** (x 66,6–511,4, y 693,4–1186,6), légèrement inclinée, avec une carte gravée « Mise aux enchères » et un bandeau de laiton « Mettez vos cartes aux enchères. » ; à droite, la **fiche de L’Atelier** (x 542,6–987,4, y 693,4–1186,6), avec la grille de dix volets de vélin, « 10 doubles — d’une même rareté », un creuset de laiton, le lingot « +1 CHARGE BONUS » et « Une fonte · 2 par jour », scellée d’une cire H. Plaque de laiton **« Mettez vos doubles à profit »** (x 177,7–902,3, y 1308–1400). Bande y 1420–1560 vide. Visuel fixe. |
| **Sticker / interaction** | **Sondage** (y ≈ 1440–1520) : « Que faites-vous de vos doubles ? » — options **« Enchères »** / **« Fonte »**. CTA dans la copie : « Mettez vos doubles à profit ». |
| **Alt text** | « Sur fond vert-noir sous une lumière chaude, deux fiches en vélin : à gauche, « Enchères » montre une carte « Mise aux enchères » et le bandeau « Mettez vos cartes aux enchères. » ; à droite, « L’Atelier — Fonte des doublons » montre dix doubles d’une même rareté, un creuset et un lingot « +1 Charge bonus », avec « Une fonte · 2 par jour ». Texte : Vos doubles, deux atouts. Mettez vos cartes aux enchères. L’Atelier : 10 doubles, une charge bonus. Bouton : Mettez vos doubles à profit. » |

### Story 5 — « Révélations animées » (CTA final)

| Champ | Détail |
| :--- | :--- |
| **Fichiers** | `stories-p1/05-revelations-animees.jpg` et `05-revelations-animees.png` |
| **Rôle** | Clore la séquence sur la mise en scène des révélations, puis appeler à entrer au cabinet. Aucun réglage de son n’est évoqué. |
| **Surtitre (mono)** | `LE CABINET · RÉVÉLATIONS` |
| **Titre (Fraunces)** | **Révélations *animées*** |
| **Texte à l’écran** | Chaque carte révélée entre en scène.<br>Selon sa rareté, la mise en scène change.<br>Plaque CTA : **Entrez au cabinet** |
| **Nombre de mots** | **16 mots** (titre 2 + lignes 6 + 8), **19 avec la plaque CTA**. Surtitre non compté. Corps et CTA à 48 px, titre à 88 px. |
| **Micro-textes des objets** | `RÉVÉLATIONS ANIMÉES`, `SELON LA RARETÉ`, `CARTE`, `RÉVÉLÉE`, `Mise en scène`. |
| **Direction visuelle** | Au centre, une **grande fiche de vélin** (x 136,4–943,6, y 694,4–1225,6) légèrement inclinée, scellée d’une cire H sur le bord gauche. En haut de fiche : « Révélations animées » et « Selon la rareté ». Au centre, une **grande carte de vélin** marquée « Carte » et « Révélée », avec une gravure de carte (contours, parcelle, repère de cire, rose des vents), entourée de **rayons de laiton** et de deux cercles pointillés ; sous la carte, un cartouche de laiton **« Mise en scène »**. Plaque de laiton **« Entrez au cabinet »** (x 286,6–793,4, y 1308–1400). Bande y 1420–1560 vide. Visuel fixe. |
| **Sticker / interaction** | **Sticker lien** à ajouter dans Instagram : libellé **« Entrer au cabinet »**, cible **`/`** (URL complète ajoutée dans Instagram, jamais imprimée), position bande basse libre **y ≈ 1440–1520**, centré sous la plaque CTA. Tester le lien depuis un téléphone. |
| **Alt text** | « Sur fond vert-noir sous une lumière chaude, une grande fiche en vélin « Révélations animées — Selon la rareté » montre au centre une carte gravée marquée « Carte » et « Révélée », entourée de rayons de laiton et de fins arcs de cercle, avec un cartouche « Mise en scène ». Texte : Révélations animées. Chaque carte révélée entre en scène. Selon sa rareté, la mise en scène change. Bouton : Entrez au cabinet. » |

---

## 3. Couverture des nouveautés P1

| Nouveauté P1 | Story | Traitement et vérification |
| :--- | :---: | :--- |
| **Les Défis du Cadastre et les duels entre amis** | 1 | « 3 questions sur les communes de France », « Des écus à la clé, des duels entre amis », « Vous répondez d’abord, l’ami joue ensuite. » ; bordereau : Département, Population, Comparaison, « 3/3 : 10 écus · 2/3 : 5 écus » ; billet : « Duel entre amis », « À son rythme ». Vérifié dans `defis.ts` et `rules.ts` (3 questions, 10 écus à 3/3, 5 écus à 2/3, duel asynchrone où l’adversaire joue les mêmes questions à son rythme). |
| **Les Cercles de cartographes** | 2 | « Jusqu’à 10 membres avec un code », « Réunissez des cartes distinctes », « Chaque palier a ses objectifs de rareté » ; fiche : « 10 MEMBRES », code `K7M2QX` (exemple décoratif), et les trois paliers exacts — **Éclaireurs** : 150 cartes distinctes + 3 Épiques ; **Explorateurs** : 300 cartes distinctes + 8 Épiques + 1 Légendaire ; **Maîtres cartographes** : 500 cartes distinctes + 15 Épiques + 3 Légendaires + 1 Mythique. Vérifié dans `packages/shared/src/circles.ts` et `rules.ts`. |
| **Les Enchères** | 4 | « Mettez vos cartes aux enchères. » ; fiche : carte « Mise aux enchères » et bandeau « Mettez vos cartes aux enchères. ». Description volontairement limitée au geste de mise aux enchères ; ni prolongation de fin d’enchère ni protection du dernier exemplaire ne sont mentionnées dans la story (retirées à la demande). Vérifié dans `market.ts` et `rules.ts` (les enchères existent et permettent de mettre une carte aux enchères). |
| **La fonte des doublons** | 4 | « L’Atelier : 10 doubles, une charge bonus » ; fiche : « 10 doubles — d’une même rareté », dix volets, creuset, lingot « +1 Charge bonus », « Une fonte · 2 par jour ». Vérifié dans `atelier.ts`, `packages/shared/src/melt.ts` et `rules.ts` (`MELT_SIZE = 10`, une charge bonus par fonte, plafond par défaut de 2 fontes par jour). |
| **Le Patrimoine** | 3 | « Quêtes du jour et défi 3/3 : des fragments », « 5 fragments ouvrent un carnet », « 24 monuments à collectionner » ; fiche : cinq fragments, sources « Quêtes du jour + 1 fragment » et « Défi 3/3 + 1 fragment », « Un carnet révèle un monument. », « Un fragment par source et par jour. », carte « 24 monuments — À collectionner ». Vérifié dans `patrimoine.ts`, `packages/shared/src/monuments.ts`, `rules.ts` et la migration `0042_monuments.ts` (5 fragments par carnet, 24 monuments semés, un fragment par source et par jour). |
| **Les révélations animées** | 5 | « Chaque carte révélée entre en scène », « Selon sa rareté, la mise en scène change » ; fiche : carte « Révélée » entourée de rayons, « Selon la rareté », cartouche « Mise en scène ». Vérifié dans `rules.ts` et la note de version (la mise en scène d’une carte révélée varie selon sa rareté). Le paramètre de son et Mon compte ont été retirés du pack : aucune story ne leur est consacrée. |

### Garde-fous et non-nouveautés

- **Aucune nouveauté P0 présentée comme nouvelle** : les Quêtes du jour sont uniquement citées
  comme source de fragments du Patrimoine, pas comme nouveauté P1.
- **Aucune promesse hors P1** : pas de P2, pas d’album, pas de prix, pas de date de fin
  d’enchère, pas de montant ni de taux inventé.
- **Vocabulaire** : « carte » partout dans la copie visible ; « écus » en minuscule dans les
  phrases ; « L’Atelier », « Le Cadastre », « Le Patrimoine », « Les Cercles », « Les Défis »,
  « Enchères ». Jamais « Le Marché » ni « Ma Collection ».
- **Aucun sticker ni URL dans les images** ; les interactions sont ajoutées dans Instagram dans
  la bande basse libre (y ≈ 1420 → 1560, position conseillée y ≈ 1440–1520).

---

## 4. Vérifications et limites

- **Dimensions** : les dix fichiers sont exactement en **1080 × 1920** (en-têtes PNG et JPEG
  relus). JPG qualité 93 (environ 183–245 Ko, tous sous 1 Mo), PNG master (environ 1,39–1,50 Mo).
- **Zones sûres** : audit automatique dans Chromium lors du rendu, sceaux compris — textes
  dans x 64 → 1016 et y 286 → 641 ; largeur maximale d’une ligne de corps 928,6 px sur 952 px
  disponibles (story 3) ; plaques CTA dans x 177,7 → 902,3 et y 1308 → 1400 ; illustrations
  (fiches et sceaux) dans x 66,6 → 999,6 et y 668,8 → 1247,5 ; bande sticker y 1420 → 1560 vide.
- **Lisibilité** : corps et CTA à **48 px** sur le canevas, titre à 88 px, contraste élevé
  (vélin `#EFE7D7` sur vert-noir `#0C1210`, encre `#1A1712` sur vélin, texte foncé sur plaque de
  laiton) ; pas de texte tronqué, pas de débordement horizontal ; polices locales Fraunces,
  Instrument Sans, JetBrains Mono chargées dans Chromium (`document.fonts` toutes « loaded »).
- **Rendu sans réseau** : `docker run --network none` avec l’image Playwright du dépôt ; aucune
  police, image ou ressource distante ; le grain est une data URI SVG locale.
- **Relecture** : français, vouvoiement, accents et ponctuation relus ; aucun emoji ; aucun
  anglicisme ; aucune faute constatée.
- **Cinq stories, pas six** : la story 4 réunit volontairement Enchères et fonte des doublons
  (deux gestes sur les doubles) pour rester sous le format P0 (six stories + relance) tout en
  gardant une idée principale par story. Si la lecture montre que la story 4 reste trop dense,
  c’est la seule à scinder en deux ; les stories 1, 2, 3 et 5 sont autonomes.
- **Exemples décoratifs** : le code `K7M2QX` (six caractères, sans I/O/0/1) et le numéro `N° 034`
  sont des exemples visuels, pas des données de jeu. « Une fonte · 2 par jour » reprend le
  plafond par défaut du code (`MELT_DAILY_CAP_DEFAULT = 2`).
- **Retraits demandés** : le paramètre de son (et Mon compte) a été retiré de la story 5, qui
  porte uniquement sur les révélations animées ; la prolongation de 2 minutes et la protection
  du dernier exemplaire ont été retirées de la story 4, qui dit simplement qu’on peut mettre
  ses cartes aux enchères.
- **Hors périmètre** : pas de commit, pas de push, aucune autre modification du dépôt.
