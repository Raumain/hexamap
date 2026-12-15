# Stories Instagram — Livraison P0 « Activation et rétention immédiate » (et découverte sans compte P0.5)

> Pack prêt à publier pour annoncer la phase P0 de Hexamap et sa **découverte sans compte**
> (P0.5), avec trame réutilisable pour les prochaines livraisons. Rédigé en français, dans la
> voix du **Cabinet de cartographie**. Vérifié contre le code et la documentation le
> 15 décembre 2026, y compris `apps/web/src/content/decouverte.ts` et `releases.ts`. Aucune
> fonctionnalité des phases ultérieures n'est évoquée.

---

## 1. Vue d'ensemble

| Élément | Choix retenu |
| :--- | :--- |
| **Objectif de la séquence** | Faire découvrir les nouveautés P0 qui donnent envie d'ouvrir le cabinet et d'y revenir chaque jour : essayer deux tickets sans compte et garder ses cartes, réclamer son carnet, revenir pour les Quêtes, dire ce que l'on cherche. |
| **Nombre de stories** | **6 stories** dans la séquence principale, plus **1 story de relance à J+3** (hors séquence). |
| **Date de publication** | **Mardi 15 décembre 2026 à 18 h 30** (heure de Paris). Relance : **vendredi 18 décembre 2026 à 12 h 30**. |
| **Durée totale conseillée** | 5 à 7 secondes par story, soit **35 à 40 secondes** pour la séquence. |
| **Angle éditorial** | « Le cabinet ouvre de nouveaux tiroirs » : on montre des gestes concrets (gratter, réclamer, tenir sa série, souhaiter une planche, compléter une carte), sans jargon ni promesse commerciale. Le fil rouge est la **constance récompensée** et la **collection qui prend corps**. |
| **Format** | **Purement textuel, sans voix off ni bande-son** : le texte à l'écran porte tout le message. Chaque story doit se comprendre en lecture seule, son coupé. |
| **Appel à l'action principal** | **« Entrez au cabinet »** — créer son compte et récupérer son carnet de bienvenue. Le lien est ajouté directement dans l'application Instagram (sticker lien), jamais imprimé dans le visuel. |
| **Appel à l'action secondaire** | Essayer la **découverte sans compte** (story 1) et ouvrir **L'Atlas** (story 5). |

### Cadre visuel commun (1080 × 1920)

- **Fond** : la pièce vert-noir `#0C1210`, lumière chaude venant du haut, vignettage doux, grain
  fixe à 5 % (jamais animé). Aucune couleur hors jetons du design system.
- **Surfaces** : vélin `#EFE7D7` pour les documents (bordereau, carnet, registre, carte) ; encre
  `#1A1712` / `#4A4237` pour le texte sur vélin ; laiton `#C6A15B` et `#8A6A2F` pour les filets,
  vis, étiquettes et boutons ; cire `#8E3B2E` (oxide) et `#4E7C6A` (verdigris) pour les sceaux.
- **Typographie** : **Fraunces** pour les titres et les chiffres gravés ; **Instrument Sans** pour
  le corps de texte ; **JetBrains Mono** en capitales espacées pour les sur-titres et étiquettes
  (ex. `LES QUÊTES · LE REGISTRE DU JOUR`). Les noms de lieux ne s'écrivent jamais en capitales.
- **Zones sûres Instagram** (format 1080 × 1920) : réserver **250 px en haut** (profil, en-tête) et
  **320 px en bas** (barre de réponse, sticker lien) ; marges latérales de **64 px**. Tout texte
  utile et tout élément lisant doit tenir dans la zone centrale **x = 64 → 1016 px,
  y = 280 → 1580 px**. Le sticker d'interaction se place dans la bande basse **y = 1420 → 1560 px**
  ou juste au-dessus de la zone de réponse, jamais sous un texte.
- **Mouvement** : 180 ms pour les micro-états, 320 à 600 ms pour les révélations, courbe
  `cubic-bezier(0.22, 1, 0.36, 1)`. Rien ne rebondit, rien ne clignote, rien ne « pulse ».
- **Texte à l'écran** : 2 à 4 lignes maximum, **15 à 20 mots maximum** par story, corps ≥ 48 px
  sur le canevas 1080 × 1920, interlignage aéré, jamais de pavé.
- **Voix** : vouvoiement, ton sobre et lettré, pas d'emoji, pas de jargon technique. Les noms de
  salles sont ceux du jeu : **Le Relevé, Le Cadastre, La Planche, Les Planches, L'Atlas, Le
  Comptoir, Le Guichet, Les Quêtes, Mes Souhaits, Les Amis, Le Palmarès, Le Seuil**. On dit
  **bordereau** (ticket), **planche** (carte), **écus** (minuscule dans la phrase), **sceau**.

> **Visuels générés** : les 7 images au format **1080 × 1920** sont livrées dans
> `.docs/sessions/etude-concurrence/stories-p0/` (JPG prêts à publier et PNG, sources HTML/CSS et
> script de rendu dans `src/`). Les stickers Instagram (sondages, question, liens) ne sont pas
> incrustés dans les images : ils se posent directement dans l'application, comme prévu par les
> briefs ci-dessous, qui restent la référence pour le texte, l'alt text et les variantes.

---

## 2. Séquence détaillée

### Story 1 — Accroche · La découverte sans compte (P0.5)

| Champ | Détail |
| :--- | :--- |
| **Rôle** | Accroche / activation immédiate |
| **Statut** | **À jour** : la page publique `/decouverte` (P0.5) remplace l'ancien ticket d'essai DOM ; CTA d'accueil « Ouvrir le cabinet » vers `/decouverte` hors session. |
| **Durée conseillée** | 7 secondes |
| **Surtitre (mono)** | `LA DÉCOUVERTE` |
| **Texte à l'écran** | **Deux tickets d'essai, sans compte.**<br>Grattez de vraies cartes, sans charge ni inscription.<br>Créez votre compte pour les retrouver. *(19 mots)* |
| **Direction visuelle** | Plein cadre sur la pièce sombre, cône de lumière chaude tombant du haut. Au centre (x 180–900, y 470–1360), **deux bordereaux de vélin** superposés en éventail : celui du dessus est gratté et révèle trois **planches gravées** (carton de montage, nom de lieu en Fraunces, sceau de cire) ; celui du dessous reste intact et porte l'étiquette `Votre ticket d'essai` en JetBrains Mono. En bas à droite du bordereau, un **compteur de laiton** gravé en Fraunces tabular affiche `3 cartes à récupérer`. Un liseré de laiton souligne le titre en Fraunces 104 px, vélin, posé en haut de la zone centrale (y 300–490) ; le corps de texte en Instrument Sans 50 px occupe y 1120–1320, au-dessus de la zone du sticker. Poussière de grattage couleur laiton sous les cases. Mouvement : les deux bordereaux entrent par le bas en 480 ms, puis trois cases se révèlent l'une après l'autre (320 ms chacune) et le compteur passe à trois sans clignotement. Aucun élément dans les 250 px du haut ni les 320 px du bas. |
| **Sticker / interaction** | **Sticker lien** ajouté directement dans l'application Instagram après import du visuel (y ≈ 1440), libellé « Essayer gratuitement ». Aucune URL imprimée dans le visuel. |
| **Alt text** | « Deux tickets d'essai en vélin sur fond vert-noir : le premier gratté révèle trois planches gravées, le second est intact, un compteur de laiton indique 3 cartes à récupérer. Texte : Deux tickets d'essai, sans compte, grattez de vraies cartes sans charge ni inscription, créez votre compte pour les retrouver. » |

### Story 2 — Découverte · Le carnet de bienvenue

| Champ | Détail |
| :--- | :--- |
| **Rôle** | Découverte d'un avantage d'arrivée |
| **Durée conseillée** | 5 secondes |
| **Surtitre (mono)** | `VOTRE ARRIVÉE AU CABINET` |
| **Texte à l'écran** | **Votre carnet de bienvenue vous attend.**<br>100 écus et 2 charges bonus à récupérer. *(12 mots)* |
| **Direction visuelle** | Un **carnet de vélin** fermé par un fil de laiton, posé au centre sur la pièce (x 220–860, y 560–1320), avec un sceau de cire oxide frappé d'un « H ». Le carnet s'ouvre légèrement pour laisser voir, sur la page de droite, le chiffre **100** gravé en Fraunces (tabular nums) et deux **bordereaux** vierges glissés dans une pochette. Un filet de laiton de 1 px souligne le titre, à la largeur du texte seulement. Titre en Fraunces 96 px, vélin, en haut de la zone centrale (y 310–500) ; la ligne des 100 écus s'inscrit en Instrument Sans 52 px sous le titre. Mouvement : ouverture du carnet en 480 ms, puis le sceau est tamponné (180 ms) sans rebond. |
| **Sticker / interaction** | **Sondage** (y ≈ 1430) : « Vous l'avez déjà récupéré ? » — options « Oui » / « Pas encore ». |
| **Alt text** | « Carnet de vélin scellé d'un sceau de cire rouge, ouvert sur le chiffre 100 et deux bordereaux vierges. Texte : Votre carnet de bienvenue vous attend, 100 écus et 2 charges bonus. » |

### Story 3 — Fonctionnalité · Les Quêtes et la Série

| Champ | Détail |
| :--- | :--- |
| **Rôle** | Fonctionnalité phare / rythme quotidien |
| **Durée conseillée** | 7 secondes |
| **Surtitre (mono)** | `LES QUÊTES · LE REGISTRE DU JOUR` |
| **Texte à l'écran** | **Cinq missions chaque jour.**<br>5 écus par quête, 10 écus de bonus complet.<br>Série de 7 jours : 1 charge bonus. *(18 mots)* |
| **Direction visuelle** | Une **feuille de registre en vélin** occupe le centre (x 120–960, y 520–1420), posée sur un plateau de liège sombre. Cinq lignes de missions y sont inscrites en Instrument Sans (libellés exacts du jeu : « Gratter 1 ticket », « Obtenir une légendaire », « Obtenir une épique », « Enregistrer un tableau », « Fondre 1 fois »), chacune précédée d'un **tampon de laiton** en forme de vis. Un compteur de série en JetBrains Mono à droite indique `SÉRIE 7 JOURS`, et un cartouche de laiton en bas de page porte `+ 1 CHARGE BONUS`. Titre en Fraunces 100 px au-dessus du registre (y 300–480). Mouvement : les cinq tampons s'apposent l'un après l'autre (180 ms), puis le cartouche de série s'éclaire brièvement en laiton (320 ms, sans clignotement). |
| **Sticker / interaction** | **Sondage** (y ≈ 1430) : « Votre série ? » — options « En cours » / « Je commence ». |
| **Alt text** | « Registre de vélin à cinq lignes de missions tamponnées au laiton, compteur de série à sept jours et cartouche charge bonus. Texte : Cinq missions chaque jour, 5 écus par quête, 10 écus de bonus complet, série de 7 jours : 1 charge bonus. » |

### Story 4 — Fonctionnalité · Mes Souhaits et les alertes du Comptoir

| Champ | Détail |
| :--- | :--- |
| **Rôle** | Fonctionnalité / désir et entraide |
| **Durée conseillée** | 6 secondes |
| **Surtitre (mono)** | `MES SOUHAITS · LE REGISTRE DES ENVIES` |
| **Texte à l'écran** | **Dites ce que vous cherchez.**<br>Le Comptoir vous prévient quand elle est en vente.<br>Vos amis savent qui a un double. *(19 mots)* |
| **Direction visuelle** | Une **page de registre de vélin** (« Mes Souhaits ») occupe la gauche de la zone centrale (x 80–760, y 520–1380), avec une liste de vingt lignes numérotées en JetBrains Mono, dont une seule est remplie : le nom d'une commune en Fraunces, épinglé d'une **punaise de laiton**. À droite, un **avis du Guichet** en papier vélin plus petit (x 640–1016, y 760–1160), légèrement de travers, portant le texte exact du jeu : « … que vous souhaitez est en vente au Comptoir à … pour … écus. » Un sceau de cire verdigris marque l'avis. Titre en Fraunces 96 px en haut de la zone centrale (y 300–500). Mouvement : l'avis glisse depuis la droite en 400 ms, puis la punaise de laiton se pose (180 ms). |
| **Sticker / interaction** | **Sticker question** (y ≈ 1420) : « Quelle planche attendez-vous ? » — boîte de réponse ouverte. |
| **Alt text** | « Registre de souhaits en vélin avec une ligne épinglée au laiton, et un avis du Guichet annonçant une planche en vente au Comptoir. Texte : Dites ce que vous cherchez, le Comptoir vous prévient quand elle est en vente, vos amis savent qui a un double. » |

### Story 5 — Preuve · L'Atlas, la complétude et le score figé

| Champ | Détail |
| :--- | :--- |
| **Rôle** | Preuve concrète / confiance et récompense |
| **Durée conseillée** | 7 secondes |
| **Surtitre (mono)** | `L'ATLAS · RÉCOMPENSES DE COMPLÉTION` |
| **Texte à l'écran** | **Ce que vous complétez se grave.**<br>Département complet : 50 écus. Région complète : 250 écus.<br>Score de planche figé à l'enregistrement. *(19 mots)* |
| **Direction visuelle** | Une **carte de France gravée** dans le style de L'Atlas (contours `path_d`, traits d'encre sur vélin) occupe le centre (x 140–940, y 540–1280). Un département est rempli de laiton et porte un petit cartouche `50 ÉCUS` ; une région est cerclée de cire oxide et porte `250 ÉCUS`. En bas à droite de la carte, un **cartouche de score** en laiton gravé affiche un nombre en Fraunces tabular (ex. `1 240`) barré d'un trait de cire et accompagné de la mention manuscrite « figé ». Titre en Fraunces 100 px au-dessus (y 300–490). Mouvement : la carte se révèle du nord au sud en 600 ms ; le département s'éclaire en laiton (320 ms), puis le sceau du score est posé (180 ms). |
| **Sticker / interaction** | **Sticker lien** ajouté directement dans l'application Instagram (y ≈ 1440) : « Ouvrir L'Atlas ». Aucune URL imprimée dans le visuel. |
| **Alt text** | « Carte de France gravée sur vélin, un département éclairé au laiton avec 50 écus, une région cerclée de cire avec 250 écus, et un cartouche de score scellé. Texte : Ce que vous complétez se grave, département complet : 50 écus, région complète : 250 écus, score de planche figé à l'enregistrement. » |

### Story 6 — CTA · Entrer au cabinet et parrainer

| Champ | Détail |
| :--- | :--- |
| **Rôle** | Appel à l'action final / bouche-à-oreille |
| **Durée conseillée** | 6 secondes |
| **Surtitre (mono)** | `LE SEUIL` |
| **Texte à l'écran** | **Entrez au cabinet.**<br>Créez votre compte, invitez un ami avec votre lien.<br>Parrainage : 50 écus, 100 écus, 1 charge bonus. *(19 mots)* |
| **Direction visuelle** | Une **porte de cabinet en chêne** entrouverte au centre de la pièce, poignée et platine de laiton, laissant échapper une lumière chaude (cône descendant du haut). Sur le seuil, une **carte de visite de vélin** porte la mention `HEXAMAP — Cabinet de cartographie` en Fraunces, avec un filet de laiton et un petit sceau oxide. Le titre s'inscrit en Fraunces 120 px, vélin, au-dessus de la porte (y 300–500). En bas de la zone centrale, un bouton de laiton (x 250–830, y 1320–1420) affiche `Entrer au cabinet` en Instrument Sans 54 px. Mouvement : la porte s'entrouvre de 3° en 600 ms, la lumière s'élargit doucement ; rien ne brille ni ne pulse. |
| **Sticker / interaction** | **Sticker lien** ajouté directement dans l'application Instagram (y ≈ 1460) : « Entrer au cabinet ». Aucune URL imprimée dans le visuel. |
| **Alt text** | « Porte de cabinet en chêne entrouverte sur une lumière chaude, poignée de laiton et carte de visite Hexamap. Texte : Entrez au cabinet, créez votre compte, invitez un ami avec votre lien. » |

> **Rappel de formulation** : les montants de parrainage sont ceux du barème en base — 50 écus
> pour le parrain par filleul qualifié (plafond 10 primes par mois calendaire), 1 charge bonus pour
> le filleul ; les deux paliers progressifs sont « Premier tableau » (100 écus au parrain) et
> « Série de 7 jours » (1 charge bonus au parrain). Le texte de la story reste volontairement
> ramassé ; le détail exact figure dans le récapitulatif ci-dessous et devra être repris mot pour
> mot par l'équipe avant toute réponse en message privé.

---

## 3. Couverture des fonctionnalités P0

| Fonctionnalité P0 (libellé exact) | Traitement dans la séquence | Formulation retenue |
| :--- | :--- | :--- |
| **Découverte sans compte** (P0.5 : `/decouverte`, « Découverte sans compte », « Essayer gratuitement ») | **Accroche forte — story 1** | Deux tickets d'essai sans charge ni inscription ; cartes réservées et récupérables en créant son compte ; bouton « Créer mon compte pour garder mes cartes ». |
| **Carnet de bienvenue** (`Votre carnet de bienvenue`) | **Accroche forte — story 2** | 100 écus et 2 charges bonus à récupérer par le bouton « Récupérer ». |
| **Quêtes quotidiennes et série** (`Les Quêtes` — `Le registre du jour`, `Série`) | **Accroche forte — story 3** | Cinq missions quotidiennes par jour : gratter un ticket, obtenir une légendaire, obtenir une épique, enregistrer un tableau, fondre une fois ; 5 écus par quête, 10 écus de bonus complet ; palier de série à 7 jours : 1 charge bonus. |
| **Souhaits et alertes marché** (`Mes Souhaits`, alerte au `Guichet`, `Le Comptoir`) | **Accroche forte — story 4** | Liste de souhaits (20 références maximum) ; alerte dans Le Guichet quand une planche souhaitée est mise en vente au Comptoir ; amis qui possèdent un double signalés. |
| **Récompenses de complétion** (`Récompenses de complétion`, dans L'Atlas) | **Résumé — story 5** | 50 écus par département complété, 250 écus par région complétée ; réclamation groupée. |
| **Score figé** (score de tableau figé à l'enregistrement) | **Résumé — story 5** | Le score d'une planche enregistrée ne bouge plus ; il fait foi au Palmarès. |
| **Parrainage progressif** (`Parrainage`, paliers « Premier tableau » et « Série de 7 jours ») | **Résumé — story 6** | Lien personnel ; 50 écus par filleul qualifié (plafond 10 primes par mois calendaire) et 1 charge bonus pour le filleul ; paliers : 100 écus au premier tableau du filleul, 1 charge bonus à sa série de 7 jours. |

**Principe de répartition** : quatre accroches fortes pour les gestes qui donnent envie d'ouvrir le
cabinet (essayer, réclamer, revenir chaque jour, souhaiter) ; les trois autres nouveautés sont
résumées en une ligne chacune, sur les stories 5 et 6, sans jamais empiler plus de trois lignes
à l'écran. Les bénéfices sont formulés en termes de jeu et de collection, jamais en jargon
technique.

**Formulations à ne pas employer** :
- Ne pas dire « Le Marché » ni « Ma Collection » : dire **Le Comptoir** et **Le Cadastre**.
- Ne pas écrire « 3 missions » : le code et l'écran disent **cinq missions quotidiennes**.
- Ne pas annoncer de panneau, cadre cosmétique, badge de complétion ni ticket de niveau
  supérieur : ces éléments ne font pas partie de la livraison P0.
- Ne pas présenter la découverte comme une démonstration locale sans serveur : la page
  `/decouverte` crée une session d'essai anonyme et réserve les cartes (deux tickets, essai
  limité dans le temps) ; ne jamais promettre une conservation définitive sans créer de compte.

---

## 4. Variantes et recyclage

### 4.1 Trois accroches alternatives pour la story 1

| Variante | Texte à l'écran (2–4 lignes) | Direction visuelle associée | Interaction |
| :--- | :--- | :--- | :--- |
| **A — Le geste** | `Deux tickets d'essai, sans compte.`<br>`Grattez, puis gardez vos cartes.` | Très gros plan sur une main ou un ongle qui gratte une case du bordereau en vélin ; poussière de laiton en suspension figée ; titre en bas de zone centrale, au-dessus du sticker. | Sticker lien « Essayer gratuitement ». |
| **B — La curiosité** | `Vos premières cartes, sans inscription.`<br>`Deux tickets d'essai vous attendent.` | Les deux bordereaux d'essai posés de travers sur un meuble sombre, partiellement cachés par une ombre ; sur celui du dessus, une case est déjà grattée et révèle une planche. | Sondage « Curieux ? » — « Oui » / « Je gratte ». |
| **C — Le secret du cabinet** | `Le cabinet vous ouvre sa découverte.`<br>`Deux tickets d'essai, sans compte.` | Plan large de la pièce : les deux bordereaux dépassent d'un tiroir entrouvert, éclairés par un cône de lumière ; titre en Fraunces en haut de la zone centrale. | Sticker lien « Ouvrir la découverte » ajouté dans Instagram. |

### 4.2 Story de relance à J+3 (vendredi 18 décembre 2026, 12 h 30)

| Champ | Détail |
| :--- | :--- |
| **Rôle** | Relance / rappel d'une fonctionnalité et sondage |
| **Durée conseillée** | 5 secondes |
| **Surtitre (mono)** | `RAPPEL · LES QUÊTES DU JOUR` |
| **Texte à l'écran** | **Votre série vous attend aux Quêtes.**<br>Sept jours : 1 charge bonus.<br>Qu'en dites-vous ? *(14 mots)* |
| **Direction visuelle** | Un **compteur de série** en gros plan : un cadran de laiton gravé, aiguille sur le `7`, posé sur une page de registre en vélin ; à gauche, trois tampons de quêtes déjà posés, deux cases encore vides. Texte en Fraunces 96 px au-dessus (y 320–500) ; le compteur occupe le centre (x 220–860, y 620–1200). Mouvement : l'aiguille avance d'un cran en 320 ms, puis se stabilise. |
| **Sticker / interaction** | **Sondage** (y ≈ 1420) : « Votre série ? » — « En cours » / « Je commence aujourd'hui ». |
| **Alt text** | « Cadran de laiton indiquant sept jours de série, posé sur un registre de quêtes en vélin avec trois tampons posés. Texte : Votre série vous attend aux Quêtes, sept jours : 1 charge bonus. » |

### 4.3 Trame réutilisable pour les prochaines releases (P1, P2)

| Emplacement | À remplacer | Contrainte |
| :--- | :--- | :--- |
| `[NOM_RELEASE]` | Nom éditorial de la livraison (ex. « Les Quêtes ») | Un titre de salle ou un nom, jamais un verbe. |
| `[DATE_PUBLICATION]` | Date et heure de publication | Convenir avec l'équipe éditoriale. |
| `[ACCROCHE]` | Titre de la story 1 (≤ 6 mots) | Une seule promesse, vérifiée dans le code livré. |
| `[BÉNÉFICE_JOUEUR]` | La phrase qui dit ce que le joueur peut faire | Interdit : jargon technique, fonctionnalité non livrée. |
| `[PREUVE_CHIFFRÉE]` | Un chiffre exact lu dans `game_config` ou la spec | Ne jamais improviser un montant. |
| `[ÉCRAN_NOMMÉ]` | Salle du jeu où l'action se passe (`Le Relevé`, `Les Quêtes`, `Mes Souhaits`, `L'Atlas`, `Le Comptoir`, `Le Guichet`…) | Vérifier le nom exact dans `DESIGN_SYSTEM.md` §2 / §9. |
| `[ILLUSTRATION]` | Objet Hexamap support de l'idée : bordereau, carnet, registre, carte, cartel, sceau | Une matière dominante, pas plus de quatre matières. |
| `[INTERACTION]` | Sondage, question, compteur ou lien | Une seule interaction par story, dans la bande basse. |
| `[CTA_LIBELLÉ]` | Libellé du sticker lien, ajouté directement dans l'application Instagram | Ne jamais imprimer d'URL dans le visuel ; tester le lien depuis un téléphone avant publication. |
| `[TEXTE_ALT]` | Description factuelle de l'image et du texte | 1 à 2 phrases, sans interprétation. |

**Squelette des six stories** :

1. **Accroche** — le geste le plus simple de la release, faisable tout de suite (sans compte si
   possible) ; story la plus courte (5–6 s).
2. **Découverte** — l'avantage d'arrivée ou le premier pas qui donne confiance.
3. **Fonctionnalité phare** — le rythme ou le cœur de la boucle ; un seul chiffre à retenir.
4. **Fonctionnalité secondaire** — un manque concret résolu, raconté par un objet (registre,
   avis, cartel).
5. **Preuve** — une carte, un compteur, un sceau : ce que le joueur voit et ce qui est garanti
   (montant exact, conservation).
6. **CTA** — entrer au cabinet ou ouvrir l'écran clé ; le parrainage ou le partage en une ligne
   si c'est pertinent.

**Règles de la trame** :
- Maximum **six stories** par release, une seule idée par story, **15 à 20 mots** à l'écran,
  deux à quatre lignes.
- Quatre accroches fortes au maximum ; le reste est résumé en une ligne sur les stories 5 ou 6.
- Aucune mention d'une fonctionnalité non livrée ni d'une promesse de date future.
- Citer les écrans et les montants **tels quels** après vérification dans le code et la spec.
- Rejouer la check-list ci-dessous avant chaque mise en ligne.

---

## 5. Check-list de publication

- [ ] **Relecture française** : vouvoiement, accents et ponctuation vérifiés (après relecture à
  voix haute) ; aucun emoji ; aucun anglicisme ; « écus » en minuscule dans les phrases.
- [ ] **Noms exacts** : `Le Relevé`, `Les Quêtes`, `Mes Souhaits`, `Le Comptoir`, `Le Guichet`,
  `L'Atlas`, `Le Cadastre`, `Le Seuil`, `Les Planches`, `Le Palmarès` ; on écrit bien
  **bordereau** et **planche**.
- [ ] **Montants vérifiés dans le code** : carnet de bienvenue 100 écus + 2 charges bonus ;
  quêtes 5 écus par quête + 10 écus de bonus complet, palier de série à 7 jours : 1 charge
  bonus ; complétion 50 écus par département, 250 écus par région ; parrainage 50 écus par
  filleul qualifié (1 charge pour lui, plafond 10 primes/mois), paliers « Premier tableau »
  100 écus et « Série de 7 jours » 1 charge bonus.
- [ ] **Contraste** : sur le fond `cabinet`, aucun texte utile sous `vellum/55` ; sur vélin, encre
  `ink`, `ink-soft` ou `ink-faint` (≥ 4,5:1) ; filets de laiton porteurs de sens ≥ 3:1 ; tester
  le rendu réel sur téléphone, en luminosité basse.
- [ ] **Lisibilité mobile** : corps ≥ 48 px sur 1080 × 1920, deux à quatre lignes par story,
  maximum 20 mots ; aucun texte ne recouvre un détail de l'illustration ; vérifier le raccourci
  d'écran sur un petit écran (iPhone SE / mobile 6,1 pouces).
- [ ] **Zones sûres** : haut 250 px et bas 320 px libres de texte et d'éléments lisants ; marges
  latérales 64 px ; stickers d'interaction placés dans la bande basse prévue.
- [ ] **Cohérence avec la note de version in-app** : la note livrée est
  `apps/web/src/content/releases.ts`, version `2026-12-15-p0`, titre « Le cabinet récompense vos
  gestes » (5 entrées : score figé, cinq quêtes et série, carnet de bienvenue et ticket d'essai,
  souhaits, complétion et parrainage progressif). Vérifier une dernière fois que les montants
  (100 écus + 2 charges bonus, 5 écus par quête, 10 écus de bonus complet, 50/250 écus, paliers de
  parrainage) et les noms d'écrans concordent ; ne pas publier avec un écart.
- [ ] **Purement textuel** : aucune voix off, aucune bande-son, aucun sous-titre à prévoir ; le
  message se lit intégralement à l'écran, son coupé.
- [ ] **Aucun élément P1/P2** : pas de duel, club, enchère, fonte de doublons, édition limitée,
  album, révélation sonore, PWA, partenariat ou monétisation ; le contrôle se fait sur les six
  textes et sur les réponses types aux messages privés.
- [ ] **CTA vérifié** : sticker lien ajouté directement dans l'application Instagram (pas
  d'URL dans le visuel), cible testée depuis un téléphone (redirection, connexion, création de
  compte), page d'arrivée qui affiche bien le ticket d'essai et le carnet de bienvenue ; variante
  de lien parrainage testée si utilisée.
- [ ] **Alt text** : chaque story a sa description accessible prête à coller, factuelle et sans
  jeu de mots.
- [ ] **Visuels** : export 1080 × 1920, JPEG ou PNG < 1 Mo par story, polices Fraunces / Instrument
  Sans / JetBrains Mono incorporées au rendu, aucun texte tronqué par l'interface d'Instagram.
- [ ] **Publication** : activation des stories à l'heure prévue, vérification de l'ordre et de
  l'heure d'expiration (24 h), confirmation que la story de relance J+3 est programmée ou
  rappelée dans l'agenda.

### Points à valider avant publication

1. **Note de version in-app et démo P0.5** : la note `releases.ts` livrée mentionne le ticket
   d'essai sans compte (« Sans compte, le ticket d'essai permet de découvrir le grattage
   librement ») mais pas les **deux tickets** ni la **récupération des cartes** ; la story 1 est
   volontairement plus précise. Décider s'il faut compléter la note in-app pour rester aligné,
   ou l'accepter comme résumé.
2. **Libellé du carnet de bienvenue** : le texte de détail dans `apps/web/src/content/welcome.ts`
   indique toujours « 2 tickets offerts en plus des charges de départ », tandis que la migration
   `0033` configure `WELCOME_GIFT_ECUS = 100` et `WELCOME_GIFT_BONUS_CHARGES = 2` et que la note
   de version dit « 100 écus et 2 charges bonus ». Les stories retiennent « 100 écus et 2 charges
   bonus » ; confirmer que le libellé in-app dit bien la même chose (le mot « tickets » peut être
   confondu avec les tickets d'essai de la découverte).
3. **Accès à la découverte** : vérifier au moment de la publication que le CTA d'accueil
   « Ouvrir le cabinet » mène bien à `/decouverte` hors session et que « Essayer gratuitement »
   ouvre le premier ticket d'essai sans second clic.
4. **Liens Instagram** : les stickers lien (et leur éventuel paramètre de campagne) sont ajoutés
   et testés directement dans l'application Instagram, hors visuel ; aucun texte de story ne porte
   d'URL.
5. **Sondages** : vérifier que les sondages et la question ouverte sont activés sur le compte et
   que les libellés tiennent dans les limites d'Instagram (les intitulés proposés ici sont courts).
5. **Parrainage en réponse privée** : préparer une réponse type reprenant les conditions exactes
   (qualification du filleul, plafond mensuel, paliers après qualification) pour ne pas promettre
   un gain immédiat.
