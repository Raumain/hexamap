# Étude concurrentielle Hexamap — 14 décembre 2026

> Objet : comprendre ce que les jeux concurrents de cartes à collectionner géographiques français apportent de plus que Hexamap, et fixer des axes d'évolution pour les surpasser.
>
> Périmètre testé : Hexapioche, Villadex, Atlas Draft, TCGeo, Cartodeck, Cartopills. Date des observations : lundi 14 décembre 2026 (soir, heure de Paris).

---

## 0. Synthèse exécutive

**Hexamap garde la mécanique la plus originale et la plus « maison »** : les ~450 000 rues/odonymes à rareté inversée, le ticket à gratter 4×4 avec Pépite et distances de pas, le Tableau à alignement territorial vérifié serveur (×5), l'Atelier déterministe 3→1, le thème hebdomadaire et un Palmarès figé par instantané, la direction artistique « cabinet de cartographie », les chroniques/Atlas/blasons et le SSR. Aucun concurrent n'a cette profondeur stratégique ni cette tenue éditoriale.

**Mais la concurrence gagne sur le rythme, le social et la complétude de la boucle quotidienne.** Les cinq jeux observés partagent une recette très efficace, parfois plus aboutie que Hexamap :

1. **Une boucle immédiate et généreuse** : paquets gratuits simples et empilables (Villadex : 1 paquet toutes les 10 min jusqu'à 10, 10 paquets de bienvenue ; Atlas Draft : 8 paquets pays en réserve + 3 paquets région offerts + démo sans compte ; TCGeo : booster toutes les 1 h 30 ; Hexapioche : booster toutes les 4 h, 5 max, 50 écus garantis, booster d'essai conservable avant inscription).
2. **Du social léger et compétitif** : duels (Atlas Draft, Villadex), quiz et mini-jeux (TCGeo, Hexapioche, Villadex), batailles et clubs (Hexapioche), taverne/chat et messages privés (Atlas Draft), flux d'actualité et « âme sœur » (Hexapioche). Hexamap a des amis, le troc, le marché fixe et la vitrine, mais pas de jeu à deux ni de collectif.
3. **Un méta-jeu quotidien** : missions quotidiennes (Atlas Draft, Villadex), récompense quotidienne et série (TCGeo, Villadex), calendrier de l'Avent et événements saisonniers (Hexapioche), boutique du jour (Villadex, TCGeo), défi géographique quotidien (TCGeo). Chez Hexamap, la progression repose sur les charges, les médailles et le Palmarès — solide, mais sans rendez-vous quotidien fort hors Palmarès.
4. **Une vraie économie de collection** : enchères (Villadex, TCGeo, Hexapioche), wishlist (TCGeo), boutique quotidienne (Villadex, TCGeo), recyclage/fragments (Atlas Draft), conversion de 10 doublons en carte de rareté supérieure (Hexapioche), sceaux/quotas anti-multi-compte (Atlas Draft), cartes dorées/Collector/édition limitée (Hexapioche), cartes Patrimoine (Villadex), variantes (Atlas Draft, TCGeo). Hexamap a le marché à prix fixe et l'Atelier, mais peu de puits/récupérateurs pour les doublons et aucune variante de collection.
5. **Un live-ops rapide** : Hexapioche a publié 17 notes de version depuis l'automne (dont cartes en or, batailles, âme sœur, Avent, Ligue 1/Ligue 2) ; Atlas Draft a une campagne et des chapitres ; Cartodeck sort une version mobile quasi toutes les 2–3 semaines. La concurrence itère visiblement plus vite sur le contenu événementiel.
6. **Une acquisition plus agressive** : parrainage progressif (Atlas Draft : jusqu'à 10 paquets pays + 4 paquets région par filleul confirmé, récompenses en deux paliers ; Villadex : +3 paquets pour l'ami, +5 pour soi ; Hexapioche : boosters, codes, filleuls), SEO local massif (Cartodeck : 1 322 pages de lieux + pages régions/thèmes/villes), applications mobiles natives (Cartodeck), PWA mobile-first avec animations et sons (Hexapioche, Atlas Draft, Villadex).

**Verdict menace** : **Hexapioche** est le concurrent le plus dangereux à court terme (même terrain, 763 joueurs revendiqués côté économie publique, fonctionnalités sociales/événementielles très riches). **Villadex**, **Atlas Draft** et **TCGeo** sont des clones crédibles et rapides du même concept, avec des briques sociales ou marché que Hexamap n'a pas. **Cartodeck** est un concurrent adjacent (collecte de patrimoine sur le terrain, B2B tourisme, mobile natif), pas un TCG stratégique. **Cartopills** reste introuvable en ligne à cette date.

**Recommandation directrice** : ne pas copier le casino ni les loot boxes. Hexamap doit combler ses manques de **rythme quotidien, social léger, méta-collection et acquisition**, tout en revendiquant son ADN : profondeur cartographique, sobriété, éthique (pas de ticket vendu, pas de hasard payant), direction artistique et données souveraines.

---

## 1. Méthode, accès testés et limites

- Navigation réelle avec **Playwright/Chromium dans Docker**, captures d'écran et extraction du texte rendu ; inspection des bundles JS publics et des endpoints publics utilisés par les frontends.
- **Comptes de test créés avec des boîtes jetables** quand la plateforme le permettait :
  - **Villadex** : compte créé immédiatement (aucune vérification d'e-mail), exploration des 11 onglets, ouverture d'un paquet.
  - **Atlas Draft** : compte créé, e-mail de confirmation validé via boîte jetable, exploration complète (paquets, album, marché, arène, missions, parrainage, taverne, recyclage, classement).
  - **Hexapioche** : inscription bloquée par **Cloudflare Turnstile** en navigateur automatisé. Exploration via le **mode visiteur** (qui expose presque tout le shell applicatif), les textes publics, les notes de version et les RPC publiques anonymes (économie, classement, boutique).
  - **TCGeo** : inscription bloquée par **Cloudflare Turnstile**. Exploration de la landing publique, du bundle JS et de la table publique `rarities` (config utilisée par le client).
  - **Cartodeck** : pas de jeu web ouvert — l'application est **iOS/Android** avec connexion Google ; `app.cartodeck.com` est une administration (login). Analyse via le site, les fiches App Store/Google Play, la CGV et les i18n du site.
  - **Cartopills** : aucune trace trouvée.
- **Limite importante** : Hexamap n'a pas été rejoué dans le navigateur pour cette étude ; ses fonctionnalités sont celles documentées dans le dépôt (`.docs/03-active-task.md`, `.docs/01-architecture.md` §1–§2, `.docs/11-atelier.md`, `DESIGN_SYSTEM.md`). Les chiffres Hexamap sont ceux du dépôt, pas d'une mesure d'audience.
- Les chiffres d'audience des concurrents sont ceux affichés publiquement par leurs interfaces/API le 14/12/2026 ; ils peuvent être partiels.

---

## 2. Vue d'ensemble — matrice comparative

| Dimension | **Hexamap** | **Hexapioche** | **Villadex** | **Atlas Draft** | **TCGeo** | **Cartodeck** |
|---|---|---|---|---|---|---|
| URL / support | PWA web (SPA Vite + SSR des pages géo) | Web PWA `hexapioche.netlify.app` | Web SPA `villadex.fr` (Bolt.new) | Web SPA `atlasdraft.app` (FR/EN) | Web SPA `tcgeo.fr` | Apps iOS + Android uniquement |
| Auteur / maturité | Projet Hexamap (dépôt actif, 1 114 specs) | Titouan Courthaliac ; 17 MAJ depuis l'automne, **763 joueurs** (stats publiques) | contact@villadex.fr ; récent, prototypage rapide | Bêta ouverte ; **37 explorateurs classés** ; dev « Malzabar » visible dans la Taverne | Non affiché ; Supabase FR, infos légales dans l'app | Marc Léger EI / ML CONSEIL ; lancement 29/09/2026, v1.0.4 le 09/12/2026, 0 note App Store FR |
| Catalogue | 18 régions, 101 départements, ~34 900 communes, **~450 000 rues/odonymes** | 34 963 communes, 101 dép., 8 COM, 18 régions, **252 Collector** + cartes secrètes/limitées | 34 969 communes + cartes **Patrimoine** (monuments) | **34 876 lieux France · Monaco** (+ autres pays annoncés) | 34 969 communes | **1 322 lieux du patrimoine** |
| Raretés | 6 : Commune, Inhabituelle, Rare, Épique, Légendaire, Mythique | **10** : Courante → Peu commune, Rare, Très rare, Épique, Légendaire, Mythique, Collector, Secrète, Édition limitée + variantes **Or** | 6 + Patrimoine : Commune 70 %, Peu commune 20 %, Rare 7,1 %, Super rare 2,5 %, Ultra rare 0,4 %, Légendaire 0,1 % (20 cartes) | 5 : Commune, Peu commune, Rare, Épique, Légendaire ; variantes | 6 : Commune 17 469, Peu commune 10 500, Rare 5 000, Super rare 1 500, Ultra rare 400, Légendaire 100 | Rareté par lieu, fait évoluer le niveau de rareté de la carte |
| Boucle d'acquisition | 6 charges, +1 toutes les 20 min ; **ticket 4×4 à gratter** (4 coups, Pépite, jumelés, panneaux, routes) | Booster 5 cartes toutes les 4 h, 5 max, 50 écus garantis ; achat de boosters en boutique (610 écus, cap 15/12 h) ; casino | Paquet 5 cartes toutes les 10 min, 10 max ; **10 paquets de bienvenue** ; bonus quotidien | 1 paquet pays / 3 h (max 8) + paquets région (missions, complétion, bienvenue : 3 offerts) ; 5 cartes | 1 booster / 1 h 30, 5 cartes ; boosters régionaux/thématiques ; boutique | Pas de tirage : visite physique (QR partenaire ou < 100 m) ; récompenses de visite |
| Mécanique de révélation | Grattage tactile, anti-triche serveur | Déchirage + révélation palier par palier, carte de France, ambiance stade/foot | Révélation carte par carte, esthétique imprimée rouge/crème | Révélation N/E/S/O, « Tout révéler » | Révélation de booster, cartes à photo, carte de France | Carte recto/verso animée, souvenirs de visite |
| Construction / stratégie | **Tableau 4 cartes + multiplicateur ×1 à ×5** ; Atelier 3→1 ; rénovation ; thème hebdo | Collection, albums personnalisés, conversion 10 doublons → 1 carte de rareté supérieure, trophées par dép./région, protection du dernier exemplaire | Collection, complétion par dép./région, succès, duels de géographie | Album par région/dép., complétion → +1 paquet région, **Recyclage** en fragments (12/20 = paquet), deck 3 cartes, duels, campagne « Grand Tour » 50 étapes | Collection + carte de France, objets épinglés, **mini-jeux géo** (population, département, localisation, comparaison), battle royale mentionné, badges, collections thématiques | Albums, quêtes/défis, carte des lieux autour de soi, recherche/filtres « à collecter / débloqués » |
| Social | Amis, **troc**, marché à prix fixe, vitrine publique, blocage ; pas de chat/feed/clubs/duels | Amis, messages, **fil 24 h**, échanges avec écus + contre-offres + annonces publiques, enchères, **âme sœur** (quêtes duo), **clubs 10 joueurs**, combats de clubs, batailles, quiz, casino | Amis (200), **enchères** (marché), échanges cartes + écus, **duels** de géo, classement hebdo, profil vitrine 5 cartes, commune de cœur | Amis, **marché + sceaux d'échange (1/7, +1/j)**, **Taverne** globale FR/EN, messages privés, duels 3v3, mode solo, classements, parrainage | Amis, échanges + messages, **enchères + wishlist**, messages, fil d'activité des amis, signalements/modération | Pas de social TCG ; push « carte à collecter à proximité » |
| Économie | Écus via médailles/Palmarès/parrainage plafonné ; **boutique fermée** (packs 4,99–44,99 € en code) | Écus (cours flottant 1,5 officiel / ~1,67 sur 7 j), 8,8 M en circulation, médiane 3 248, **Gini 0,702** ; boutique, enchères, cosmétiques, casino | Écus (60 au départ, bonus quotidien), **enchères** (40 actives observées), **boutique du jour** (Légendaire 1 500, Patrimoine 200, SR 120), échanges | **Sceaux d'échange** ; pas de boutique visible (`get_shop.visible = false`) ; fragments de recyclage | **Pièces** ; boutique quotidienne + cosmétiques + colis cadeaux ; prix boutique rareté : Rare 100, SR 400, UR 1 000, Légendaire 2 500 ; enchères (suggestions 10/15/30/60/150/800) | **Gratuit, sans pub** ; B2B : 10 €/carte/mois ou 100 €/carte/an pour sites touristiques ; chevalet/affiche QR gratuit + personnalisation payante pour hébergements |
| Progression / méta | Médailles, rangs Palmarès, thème hebdo, couronne anti-rejeu, archives ; pas de niveaux ni quêtes quotidiennes | Niveaux de quiz, quêtes, séries, calendrier de l'Avent, collections saisonnières, titres, trophées, médailles top 3, albums personnalisés | Défis quotidiens 0/5, succès, classement semaine (points = cartes obtenues, top 3 = +10/+6/+3 paquets) | **Carnet de route** (3 missions/jour, récompense paquet région), titres, niveaux 1→19+, classement Cartes/Lieux/Niveau/Duels, campagne 5 chapitres | Récompense quotidienne + série, missions, badges épinglés, classement mini-jeux hebdo (récompenses), parrainage | Quêtes/défis, rareté évolutive, albums |
| Live-ops / événements | Thème hebdomadaire + Palmarès ; pas de calendrier saisonnier attesté | **Très fort** : Avent 24 cartes Collector, Halloween, Ligue 1/Ligue 2 (36 clubs), monuments, cartes en or, âme sœur, refontes régulières | Boutique du jour, classement hebdo, événements de parrainage (RPC dédiée) | Campagne « Grand Tour », missions quotidiennes, titres à débloquer | Boutique rotation quotidienne, mini-jeux quotidiens, colis cadeaux/événements | Événements partenaires (visites pendant événement → rareté) |
| Acquisition / SEO / mobile | PWA installable ; **119 pages géo SSR** + sitemap + chroniques + dictionnaire ; OG serveur absent ; FR uniquement ; pas de natif | PWA mobile-first, animations/sons ; Instagram 68 abonnés, TikTok 55 abonnés/895 likes, WhatsApp ; pas de SEO local massif visible | Web SPA ; parrainage +5/+3 paquets ; pas de pages SEO publiques visibles ; pas de natif | Web SPA FR/EN ; parrainage très généreux (jusqu'à 10 pays + 4 région/filleul confirmé) ; Taverne communautaire | Web SPA ; code parrain 8 caractères avec condition de boosters ouverts ; notifications navigateur | **SEO local massif** (1 322 pages lieux + régions/thèmes/villes), App Store + Google Play, B2B |
| Point faible principal | Boucle quotidienne et social moins riches ; pas de mobile natif ; boutique/monétisation à zéro ; quelques dettes connues | Très dense, complexe, économie inflationniste/spéculative, casino contestable, dépendance à Wikipédia au runtime, Turnstile à l'inscription | Gameplay peu profond (paquets + quiz), pas d'éditorial/stratégie, pas de natif, inscription sans vérification d'e-mail | Bêta très petite (37 classés), boutique masquée, sceaux d'échange frictionnants, pas de contenu éditorial | Inscription bloquée par Turnstile en automatisation, pas de stratégie/Atelier, promesse « gratuit » + abonnement Plus dans le code, peu de traction publique visible | Mobile uniquement, visite physique obligatoire, catalogue 1 322 lieux, lancement très récent, pas un TCG stratégique |

---

## 3. Fiches concurrents détaillées

### 3.1 Hexapioche — le concurrent le plus proche et le plus agressif

- **Identité** : `https://hexapioche.netlify.app/`, auteur **Titouan Courthaliac**, copyright 2026. PWA avec animations, sons et musique, interface mobile-first.
- **Chiffres clés (publics, 14/12/2026)** : 34 963 communes, 101 départements, 8 collectivités d'outre-mer, 18 régions, 252 cartes Collector ; 10 raretés + cartes en or ; **763 joueurs**, 8 801 325 écus en circulation, médiane 3 248 écus, **Gini 0,702**, meilleur joueur à **34 068 cartes** (31 440 distinctes).
- **Boucle** : booster de 5 cartes toutes les 4 h (réserve max 5), 50 écus minimum par ouverture, boosters bonus via quêtes/clubs/amis, boutique de boosters à 610 écus (lot de 5 à 2 750, cap 15 par 12 h), booster doré rare (1/5 000), cartes en or (1/100 ; 10× points ; recyclage ×20). Calendrier de l'Avent (24 cartes Collector, carte secrète), séries Ligue 1/Ligue 2 (36 clubs), monuments, Halloween.
- **Fonctionnalités sociales** : amis, messages, **fil d'activité 24 h** (tirages, enchères, modération), échanges avec écus et contre-offres, **annonces publiques d'échange** + outil « Trouver » qui croise les doublons, **enchères** (3 actives max), **âme sœur** (quêtes duo quotidiennes, cadeau du jour, complicité jusqu'à +50 % d'écus, série 30/100/365 jours), **clubs jusqu'à 10 joueurs** (défis, coupe hebdo, combats 3v3, niveau 20), **batailles** (défis avec popup 10 s, 15 manches géographiques), **quiz du jour / quiz libre** (récompenses à 10/25/50/75/100 bonnes réponses), **casino** (grande roue 8 h, machine à sous 500 écus, 10 tours/j, retour moyen ~50 %).
- **Collection** : albums personnalisés, conversion de **10 doubles d'une rareté → 1 carte aléatoire de la rareté supérieure** (20 pour Épique → Légendaire), protection du dernier exemplaire, trophées de département/région non échangeables, progression de la carte de France, classements (joueurs, territoires, cartes, valeur, collection, raretés, Collector, trophées, cartes en or).
- **Points forts** : couverture fonctionnelle exceptionnelle pour un projet solo ; rythme de livraison très rapide (17 notes de version) ; social profond ; événements saisonniers ; économie vivante ; animations et mise en scène très « pack opening » ; acquisition via codes/parrainage/réseaux.
- **Points faibles / prises pour Hexamap** : complexité et surcharge cognitive (10 raretés + or + Collector + secrète + limitée), économie très inégalitaire (Gini 0,70) et cours de l'écu flottant, casino et mécaniques de hasard qui exposent à un risque réglementaire/éthique (ANJ), dépendance à des appels Wikipédia au runtime (observés depuis le navigateur invité) alors que Hexamap a fait le choix d'un import one-shot, Turnstile qui ajoute de la friction à l'inscription (et a bloqué notre test automatisé). **À reprendre** : missions/streaks, événements saisonniers, conversion des doublons, clubs/âme sœur (version sobre), fil d'activité, révélation spectaculaire, parrainage à paliers.

### 3.2 Villadex — le plus simple et le plus « boucle courte »

- **Identité** : `https://villadex.fr/`, contact `contact@villadex.fr`. SPA construite avec Bolt.new, backend Supabase. Direction artistique rouge/crème « imprimé », très lisible.
- **Catalogue** : 34 969 communes + cartes **Patrimoine** (monuments ; 200 monuments annoncés sur Instagram). Raretés : Commune 24 465 (70 %), Peu commune 6 992 (20 %), Rare 2 496 (7,1 %), Super rare 863 (2,5 %), Ultra rare 133 (0,4 %), Légendaire 20 (0,1 %).
- **Boucle** : **1 paquet de 5 cartes toutes les 10 min**, réserve max 10 ; **10 paquets de bienvenue** ; bonus quotidien ; 60 écus au départ ; 5 défis quotidiens ; classement hebdo où chaque carte obtenue (même doublon) = 1 point, top 3 récompensé en paquets (+10/+6/+3).
- **Onglets observés** : Paquets, Ma collection (communes/patrimoine), Duels (défier un ami sur des questions de géographie), Succès, Classement, Toutes les communes (filtres rareté/région/département, recherche), Marché, Boutique du jour, Échanges, Amis (200 max), Profil.
- **Marché / échanges** : **enchères en écus** (40 enchères actives observées, durées ~4–48 h), **boutique du jour** avec cartes rares et cartes Patrimoine (ex. Légendaire 1 500 écus, Patrimoine 200, Super rare 120, renouvellement observé ~2 h), échanges de cartes + écus entre amis.
- **Profil** : avatar/photo ou initiales, bio, **commune de cœur**, vitrine de 5 cartes, carte de France coloriée, progression par département/région, partage du profil et de la carte.
- **Parrainage** : +3 paquets pour le filleul, +5 pour le parrain ; événements de parrainage dédiés.
- **Points forts** : boucle la plus généreuse et la plus simple à comprendre ; esthétique immédiatement lisible ; marché + boutique du jour + duels + vitrine couvrent beaucoup de besoins ; coût de développement faible (Bolt + Supabase) → itération rapide.
- **Points faibles** : gameplay peu profond (pas de score stratégique, pas de Tableau/Atelier, pas de grattage), pas de contenu éditorial/chroniques, pas de natif, photos et données sous licences CC BY-SA (crédits visibles), inscription sans vérification d'e-mail. **À reprendre** : réserve de paquets courte et généreuse, paquets de bienvenue, boutique du jour, wishlist/marché, duels légers, profil vitrine/commune de cœur, parrainage.

### 3.3 Atlas Draft — le plus « jeu vidéo » et le plus international

- **Identité** : `https://atlasdraft.app/`, bêta ouverte, FR/EN. Dev « Malzabar » visible dans la Taverne. Backend Supabase. Direction sombre « cabinet d'explorateur », carte du monde Leaflet.
- **Catalogue** : **34 876 lieux France · Monaco** (communes, départements, régions) ; 5 raretés (Commune, Peu commune, Rare, Épique, Légendaire) ; variantes de cartes ; d'autres pays annoncés.
- **Boucle** : paquet pays de 5 cartes toutes les **3 h**, réserve max 8 ; paquets région obtenus par missions/complétion/parrainage/bienvenue (3 offerts) ; **carnet de route** : 3 missions quotidiennes (ouvrir 3 paquets, terminer 3 duels, gagner 1 duel) → 1 paquet région, reset quotidien ; titres (« Œil du prospecteur », « Veilleur de nuit ») donnant des paquets ; **25 cartes obtenues en ouvrant 5 paquets** lors du test.
- **Jeux** : **Arène** — Duel 3 cartes contre 3 (le moins de dégâts l'emporte, butins du jour 0/5), mode solo 3 lieux au hasard, deck builder, **campagne « Le Grand Tour : France et Monaco »** (50 étapes, 5 chapitres, 1er chapitre dispo).
- **Marché / social** : échanges entre amis avec **sceaux d'échange** (1/7, +1/jour, anti-multi), marché public avec annonces « 1 carte offerte / propositions libres » ou « 1 carte offerte / 1 demandée » ; **Taverne** globale FR/EN (historique 30 jours) et messages privés entre amis ; classements (Cartes, Lieux, Niveau, Duels) ; **37 explorateurs classés** au 14/12, top niveau 19 / 1 514 cartes.
- **Recyclage** : fragments par rareté (1/2/3/4/5) ; 12 fragments = paquet pays, 20 = paquet région. C'est une réponse directe au trop-plein de doublons.
- **Parrainage** : très généreux et progressif — le filleul reçoit 3 paquets pays + 1 région ; à niveau 3 + 2 jours joués, le parrain reçoit 5 pays + 1 région ; à niveau 5 + 5 jours, 5 pays + 3 régions ; titres Éclaireur/Ambassadeur/Grand ambassadeur ; « jusqu'à 10 paquets pays et 4 paquets région par ami ».
- **Points forts** : vraie boucle de jeu (duel, deck, campagne), recyclage, parrainage, communauté (Taverne), FR/EN prêt pour l'international, identité visuelle forte.
- **Points faibles** : communauté naissante (37 classés), boutique invisible (`visible:false`), pas de contenu éditorial, pas de natif, friction des sceaux d'échange, interface dense. **À reprendre** : duels/campagne, missions quotidiennes, recyclage, parrainage progressif, Taverne (modérée), révélation des cartes, i18n si ouverture internationale.

### 3.4 TCGeo — le « couteau suisse » le plus complet après Hexapioche

- **Identité** : `https://tcgeo.fr/`, SPA sombre/teal, Supabase hébergé en France, données/mentions légales dans l'app.
- **Catalogue** : 34 969 communes ; 6 raretés avec effectifs exacts (table publique `rarities`) : Commune 17 469, Peu commune 10 500, Rare 5 000, Super rare 1 500, Ultra rare 400, Légendaire 100. Prix boutique : Rare 100, Super rare 400, Ultra rare 1 000, Légendaire 2 500 pièces ; prix d'enchère suggérés 10/15/30/60/150/800.
- **Boucle** : **1 booster de 5 cartes toutes les 1 h 30** ; boosters régionaux et thématiques ; boutique quotidienne tournante + cosmétiques + colis cadeaux ; récompense quotidienne avec série ; missions.
- **Jeux** : **mini-jeux géographiques** — Devine la population, Devine le département, Localise la commune, Compare les communes (partie du jour + entraînement limité), classement hebdomadaire récompensé, « battle royale » mentionné dans les textes de confidentialité.
- **Social / marché** : amis, échanges avec messages, **enchères + liste de souhaits**, fil d'activité des amis (cartes légendaires+, complétion de départements/collections), signalements/modération, notifications navigateur, code parrain à 8 caractères avec condition de boosters ouverts.
- **Profil** : cosmétiques (avatars, cadres, bannières), badges épinglés, vitrine de cartes épinglées, collections thématiques.
- **Points d'attention** : **abonnement « Plus » présent dans le code** (régénération de boosters accélérée, stock max, cartes épinglées/recherchées, offres d'échange, enchères actives, entraînements mini-jeux) alors que la landing dit « le tout gratuitement » ; inscription protégée par **Cloudflare Turnstile** (a bloqué notre création de compte automatisée) ; pas de mécanique stratégique type Tableau/Atelier ; pas de contenu éditorial visible ; traction publique non mesurable.
- **À reprendre** : mini-jeux géo quotidiens, wishlist, boutique tournante, série quotidienne, cosmétiques, défi de localisation sur carte muette, parrainage conditionné à l'activité.

### 3.5 Cartodeck — le concurrent adjacent (terrain, mobile, B2B)

- **Identité** : `https://cartodeck.com/`, éditeur **Marc Léger EI / ML CONSEIL** (Saint-Genis-les-Ollières). Apps iOS (`id6807426791`) et Android (`com.develogg.patrimonia`). Lancement App Store le 29/09/2026, v1.0.4 le 09/12/2026, **0 note publique** sur l'App Store FR au 14/12.
- **Concept** : collection de **cartes souvenir de lieux patrimoniaux** (monuments, musées, châteaux, sites naturels) ; **1 322 lieux** référencés en 14 régions et 7 thèmes. Carte interactive autour de soi ; connexion Google ; carte débloquée par **scan QR chez un partenaire** ou **revendication à moins de 100 m** ; notification quand une carte est à proximité ; carte recto/verso (visuel, histoire, description, liens du site) ; la rareté **évolue** en revenant sur place, en laissant un avis Google, en partageant le lieu ou en visitant pendant un événement ; albums, quêtes/défis ; FR/EN.
- **Modèle économique** : gratuit sans pub pour les explorateurs ; **B2B** — sites touristiques 10 €/carte/mois ou 100 €/carte/an (jusqu'à 15 cartes, puis devis) avec création de carte, notifications ciblées, statistiques (scans, visites uniques, profil visiteurs), présentoir QR, événements, support ; pour les hébergements (hôtels, campings, gîtes), création gratuite d'un **chevalet/affiche QR** listant les lieux autour, personnalisation payante (logo, accroche, coups de cœur, bouton avis Google, réseaux, PDF/PNG).
- **Force SEO** : 1 322 fiches lieux + pages régions/thèmes/villes indexables — bien au-dessus des 119 pages géographiques de Hexamap.
- **Ce n'est pas le même jeu** : pas de tirage, pas de stratégie, pas de marché, pas de social TCG, pas de web jouable. C'est un produit de **médiation touristique** qui peut devenir un partenaire ou un concurrent sur l'usage « collection de lieux de France ».
- **À reprendre** : mobile natif + notifications de proximité, carte recto/verso éditoriale, rareté évolutive liée à l'engagement réel, B2B/partenariats locaux, SEO par lieu, QR/terrain.

### 3.6 Cartopills — introuvable

Aucune trace publique trouvée le 14/12/2026 : domaines `.fr`, `.com`, `.app`, `.io`, `.eu`, variantes Netlify/Vercel/Cloudflare, App Store, Google Play, Instagram/TikTok, GitHub, moteurs de recherche. Soit le projet n'est pas lancé/pas indexé, soit le nom est mal orthographié ou issu d'une capture que nous n'avons pas. **À faire confirmer** (capture du résultat Google ou URL) avant de l'intégrer à la veille.

---

## 4. Ce que la concurrence fait mieux que Hexamap

Classé par impact sur l'activation, la rétention et la croissance.

| # | Manque Hexamap | Qui le fait déjà | Preuve observée | Pourquoi ça compte |
|---|---|---|---|---|
| 1 | **Essai sans compte / première récompense immédiate** | Atlas Draft, TCGeo, Hexapioche, Villadex | Atlas : paquet démo + partie solo sans compte ; Hexapioche : booster d'essai conservable (note de version) ; Villadex : 10 paquets de bienvenue ; TCGeo : aperçu de pack | Le premier écran doit donner une carte en < 60 s ; Hexamap demande un compte et un grattage plus exigeant. |
| 2 | **Boucle quotidienne structurée** (missions, série, récompense du jour) | Atlas Draft, Villadex, TCGeo, Hexapioche | Atlas : 3 missions/jour → paquet région ; Villadex : 5 défis quotidiens + bonus quotidien ; TCGeo : récompense quotidienne + série ; Hexapioche : quêtes + calendrier de l'Avent | Donne une raison de revenir chaque jour en plus des charges ; réduit la dépendance au seul rendez-vous du tableau. |
| 3 | **Social léger et compétition** | Hexapioche, Atlas Draft, Villadex, TCGeo | Atlas : duels 3v3 + Taverne + MP ; Villadex : duels de géo ; Hexapioche : batailles, quiz, clubs, âme sœur, fil ; TCGeo : mini-jeux + fil d'amis | Le social transforme la collection solitaire en jeu ; Hexamap s'arrête au troc/marché/vitrine. |
| 4 | **Profondeur du marché et des doublons** | Villadex, TCGeo, Hexapioche, Atlas Draft | Enchères (Villadex/TCGeo/Hexapioche), wishlist (TCGeo), boutique du jour (Villadex/TCGeo), recyclage en fragments (Atlas), 10 doublons → 1 carte supérieure (Hexapioche), sceaux anti-multi (Atlas) | Les doublons sont le carburant des collectionneurs ; Hexamap n'a que l'Atelier 3→1 et le marché fixe. |
| 5 | **Variantes et éditions limitées** | Hexapioche, Villadex, TCGeo, Atlas Draft | Cartes en or (Hexapioche), Collector/Avent/Ligue 1/2 (Hexapioche), Patrimoine (Villadex), full-art/cosmétiques (TCGeo), variantes (Atlas Draft) | Crée du désir de collection au-delà de la première copie ; Hexamap n'a que les 6 raretés de base. |
| 6 | **Événements saisonniers et live-ops** | Hexapioche, Atlas Draft | 17 notes de version Hexapioche ; Avent 24 cartes + carte secrète ; série Ligue 1/Ligue 2 ; campagne Grand Tour (Atlas) | La nouveauté relance l'engagement et donne des sujets de communication ; Hexamap n'a que le thème hebdo. |
| 7 | **Parrainage progressif et viralité** | Atlas Draft, Villadex, Hexapioche | Atlas : jusqu'à 10 pays + 4 région par filleul confirmé, paliers niveau 3/5, titres ; Villadex : +3/+5 paquets ; Hexapioche : boosters, codes, Instagram/TikTok/WhatsApp | Le parrainage Hexamap (50 écus + 1 charge, plafonné) est peu spectaculaire ; les concurrents offrent des paquets, pas de la monnaie abstraite. |
| 8 | **Mobile, terrain et notifications** | Cartodeck, Hexapioche, Atlas Draft, Villadex | Apps natives + géoloc/QR/push (Cartodeck), PWA mobile-first animée et sonore (Hexapioche/Atlas/Villadex), notifications navigateur (TCGeo) | Une partie des joueurs vit sur téléphone ; Hexamap a une PWA mais pas de natif ni de push attesté, et pas de couche terrain. |
| 9 | **SEO local et contenu long traîne** | Cartodeck (1 322 pages lieux), Atlas Draft (pages conditions/confidentialité mais moins), Hexamap (119 pages) | Cartodeck : pages régions/thèmes/villes/lieux ; Hexamap : 119 pages régions/départements SSR + chroniques | Cartodeck capte des requêtes « lieux à visiter + région » ; Hexamap peut gagner sur « commune / département / rue » avec son SSR et ses données uniques. |
| 10 | **Monétisation / B2B / modèle** | Cartodeck (B2B), TCGeo (Plus dans le code), Hexapioche (boutique écus/cosmétiques/casino) | Cartodeck 10 €/carte/mois + chevalets QR ; Hexapioche boutique de boosters/cosmétiques ; TCGeo abonnement Plus | Hexamap a une boutique fermée et aucun revenu ; un modèle éthique est possible (cosmétiques, soutien, B2B, partenariats) sans vendre du hasard. |
| 11 | **Méta-progression et récompense de complétion** | Atlas Draft, Villadex, TCGeo, Hexapioche | Complétion de région → paquet (Atlas) ; département complété → écus/badge (Villadex) ; niveaux/titres (Atlas/Hexapioche) ; badges (TCGeo) | Donne des objectifs intermédiaires entre « ouvrir des paquets » et « top Palmarès » ; Hexamap n'a que les médailles et le Palmarès. |
| 12 | **Mise en scène de la révélation** | Hexapioche, Atlas Draft, Villadex, TCGeo | Révélation palier par palier, carte de France, sons/musique, confettis dorés (Hexapioche) ; « Touche une carte pour la retourner » (Atlas) ; cartes à photo (Villadex/TCGeo) | Le « moment de dopamine » est travaillé chez les concurrents ; le grattage Hexamap est fort mais mérite un habillage sonore/visuel et un partage automatique. |

---

## 5. Où Hexamap garde une avance (à ne pas perdre)

1. **Les rues et odonymes (~450 000) à rareté inversée** : aucun concurrent ne couvre la rue ; c'est un catalogue inépuisable et un scoring original (unicité du nom). C'est le moat n°1.
2. **Le ticket 4×4 à gratter** : plus tactile et plus original que le simple « ouvrir un paquet » ; les panneaux (Station-Service, Belvédère, Rénovation), les Lieux jumelés et la Pépite créent de la décision à chaque ticket.
3. **Le Tableau à alignement territorial** : multiplicateur ×1 à ×5 vérifié serveur, thème hebdo alphabétique, couronne de composition, Palmarès par instantané figé et archives. C'est plus profond que les classements « nombre de cartes » des concurrents.
4. **L'Atelier 3→1 déterministe** : formule bornée, plafond Légendaire, sceau de fonte, traçabilité ; les concurrents font du recyclage aléatoire ou du fragment.
5. **La direction artistique « cabinet de cartographie »** : plus distinctive que les UI sombres/génériques ou le rouge/crème de Villadex ; c'est un actif de marque.
6. **L'engagement éditorial et de données** : chroniques Wikipédia/Wikidata, blasons, Atlas 3 niveaux avec `path_d` précalculé, dictionnaire local, crédits/licences ; les concurrents se contentent souvent d'une photo + population + département.
7. **La sobriété éthique et juridique** : pas de vente de ticket, pas de casino, boutique fermée, boutique pensée mais retenue pour raisons ANJ ; c'est un différenciateur fort face à Hexapioche.
8. **La qualité d'ingénierie** : 1 114 specs, gate Docker, serveur autoritaire, import one-shot sans appel externe au runtime, SSR des pages géo — un socle plus solide que des SPA Bolt/Supabase livrées vite.

---

## 6. Axes d'évolution pour surpasser la concurrence

Priorisés par rapport impact / effort. Chaque chantier s'inspire d'un concurrent mais doit être adapté à l'ADN Hexamap (pas de hasard payant, pas de casino, données françaises, direction artistique).

### P0 — 0 à 4 semaines : activation et rétention immédiate

| Chantier | Inspiration | Contenu concret | Garde-fous |
|---|---|---|---|
| **A. Démo sans compte + carnet de bienvenue** | Atlas Draft, Hexapioche, Villadex | Permettre de gratter un ticket de démonstration (résultat déterministe non monétisable) ou d'ouvrir un « paquet d'essai » ; à la fin, créer son compte pour conserver les cartes. Offrir un carnet de bienvenue : 3 tickets, 150 écus, 1 rénovation, 1 place au Tableau. | Anti-bot léger (limite par IP/session) ; aucune carte Mythique dans la démo ; pas de stockage définitif sans compte. |
| **B. Quêtes quotidiennes + série** | Atlas Draft, Villadex, TCGeo | 3 missions/jour : gratter 2 tickets, poser un Tableau, échanger ou visiter un ami ; récompense : 1 ticket bonus + écus plafonnés. Série de connexion 7 jours (ticket, panneau, cadre cosmétique), sans punition excessive. | Plafonner l'économie (pas d'inflation) ; réutiliser `bonus_charges` ; pas de FOMO agressif. |
| **C. Guichet + push** | Hexapioche (notifs), TCGeo (push navigateur), Cartodeck (push proximité) | Livrer le centre in-app « Le Guichet » et le push VAPID : charges pleines, vente au marché, demande d'ami, résultat Palmarès, récompense quotidienne, carte recherchée. | Opt-in explicite ; pas de spam ; lien vers réglages. |
| **D. Wishlist / « Trouver » + alertes** | TCGeo (wishlist), Hexapioche (Trouver) | Liste « cartes recherchées » ; matching automatique troc/marché : « X a un double qui te manque » ; notification quand une carte est mise en vente. | Limiter la taille de wishlist ; modération des annonces. |
| **E. Complétion récompensée** | Villadex, Atlas Draft | Département complété → écus + badge ; région complétée → cadre/titre cosmétique + charge ; affichage sur la carte de France. | Régression économique testée en spec ; récompenses non échangeables. |
| **F. Partage et parrainage progressif** | Atlas Draft, Villadex, Hexapioche | Open Graph serveur pour les images de partage ; parrainage à paliers : filleul reçoit 1 ticket + 50 écus ; à 3 tickets grattés → parrain reçoit 150 écus + 1 charge ; à 1 Tableau posé → ticket bonus ; titres de parrain. | Plafond mensuel existant à conserver ; détection multi-compte. |
| **G. Dettes bloquantes** | — | `GET /tableaux` ne doit plus recalculer le score (source unique `tableaux.score`) ; suppression de compte derrière `LEGAL_PAGES_ENABLED` ; vérifier `vivier` navigateur des features « gate verte » en attente. | Gate/ci:check vert avant chaque lot. |

### P1 — 1 à 3 mois : social léger, collection et événements

| Chantier | Inspiration | Contenu concret | Garde-fous |
|---|---|---|---|
| **H. Défi du Cadastre / duel asynchrone** | Atlas Draft (duel), Villadex (duel), TCGeo (mini-jeux) | Un défi quotidien de 3 manches : localiser une commune/département sur carte muette (réutiliser `path_d` de l'Atlas), deviner une population, comparer deux communes. Récompense : écus + fragment de ticket. Duel asynchrone contre un ami : même série de 3 lieux, comparaison des scores à la fin (pas besoin de WebSocket ; polling/notification). | Serveur autoritaire pour les questions et scores ; limite de parties/jour ; pas de temps réel obligatoire. |
| **I. Cercles de cartographes (clubs)** | Hexapioche (clubs 10 joueurs) | Groupes de 10 joueurs avec emblème, objectif collectif hebdo (ex. compléter un département, gratter X tickets, gagner X défis), classement des cercles, chat léger ou fil dédié. | Modération/rôles ; taille limitée ; pas de compétition toxique (récompenses collectives). |
| **J. Enchères / offres d'achat et protection** | Villadex/TCGeo/Hexapioche | D'abord **wishlist + offres d'achat** au prix fixe ; ensuite enchères à durée générée avec plafond (3 actives), sceaux/quotas anti-multi (inspiration Atlas), **protection du dernier exemplaire** (inspiration Hexapioche) pour éviter les erreurs. | Pas d'argent réel ; journalisation et limites ; anti-snipe simple. |
| **K. Recyclage / conversion des doubles** | Atlas Draft, Hexapioche | Au-delà de l'Atelier 3→1 (par référence), ajouter une « fonte de doublons » : 10 doubles de même rareté → 1 ticket ou 1 carte aléatoire de palier supérieur (borné, jamais Mythique) ; ou 10 doubles → écus à taux fixe. | Modéliser dans `packages/spec` ; attention à l'arbitrage achat→fonte→revente déjà identifié dans `11-atelier.md` §9 ; plafonner par jour. |
| **L. Saisons et éditions limitées** | Hexapioche (Avent, Ligue 1, monuments), Atlas Draft (campagne) | Garder le thème hebdo ; ajouter 2–3 temps forts par an : **Calendrier de l'Avent** (24 cartes « Édition limitée » à partir de lieux/départements, une par jour), **Cartes du patrimoine** (monuments français, données Wikidata/Wikimedia créditées), **Grand Tour** (parcours guidé en 5 chapitres = 5 régions, récompenses de complétion). | Ne pas rendre ces cartes indispensables au Palmarès ; pas de vente de packs aléatoires ; crédits/licences respectés. |
| **M. Collection vivante** | Hexapioche, TCGeo, Villadex | Albums personnalisés (thèmes, voyages, région), vitrine étendue, cartes épinglées, titres/cadres gagnés par complétion ; variante cosmétique « dorée »/« sceau » obtenue par exploit (pas vendue), purement visuelle ou +10 % de score plafonné. | Ne pas casser l'équilibre du Palmarès ; transparence sur l'obtention. |
| **N. Révélation et sons** | Hexapioche, Atlas Draft | Habiller le grattage et la découverte de carte : révélation progressive de la rareté, carte de France qui s'éclaire, sons courts et coupables, bouton « partager cette carte » (image 1080×1350). | Respecter `prefers-reduced-motion` ; poids des assets. |

### P2 — 2 à 6 mois : moat, mobile/terrain et modèle

| Chantier | Inspiration | Contenu concret | Garde-fous |
|---|---|---|---|
| **O. PWA mobile-first + « Atlas de terrain »** | Cartodeck, Hexapioche, Atlas Draft | Auditer l'expérience mobile (navigation, grattage tactile, taille des cibles, budget DOM) ; proposer l'installation PWA ; ajouter une couche « carnet de voyage » : commune de cœur, passeport des communes visitées/découvertes, check-in optionnel ou QR partenaires sur des lieux réels (sans obligation de géolocalisation). | Vie privée : opt-in, pas de tracking ; anti-triche serveur ; ne pas transformer Hexamap en app de tourisme. |
| **P. Partenariats B2B tourisme/éducation** | Cartodeck | Cartes partenaires clairement identifiées (office de tourisme, musée, région), événements QR sur site, packs pédagogiques pour écoles/médiathèques, licence de données/Atlas ; revenus récurrents sans toucher aux packs aléatoires. | Déontologie : pas de publicité déguisée dans le tirage ; cartes partenaires hors Palmarès ou catégorie dédiée ; NC/usage. |
| **Q. Monétisation éthique (optionnelle)** | Cartodeck B2B, TCGeo Plus, Hexapioche cosmétiques | Si la décision juridique est prise : abonnement « Membre du Cabinet » (cosmétique exclusif, albums étendus, statistiques, pas de chance, pas de tickets supplémentaires payants) ou packs cosmétiques à prix fixe ; à défaut, rester gratuit + B2B/patronage et en faire un argument de marque. | Revue ANJ/CGV obligatoire ; aucune loot box ; aucune monnaie achetable convertible en tickets. |
| **R. SEO longue traîne** | Cartodeck (1 322 pages) | Étendre les pages SSR aux communes les plus consultées (top 500/2 000), aux thèmes (monuments, stations, vignobles…) et aux rues emblématiques ; données structurées `Place`/`Article` ; Open Graph serveur ; maillage interne depuis le dictionnaire et l'Atlas ; suivre Search Console. | Qualité > volume (pas 34 900 pages pauvres) ; cache/CDN ; budget contexte/CI inchangé. |
| **S. Cadence live-ops et communauté** | Hexapioche, Atlas Draft | Un rendez-vous éditorial par mois (note de version in-app, carte/édition du mois, thème hebdo enrichi) ; réseaux sociaux actifs (format court des grattages/collections) ; Discord/WhatsApp ou fil communautaire modéré ; sondages de fonctionnalités. | Ne pas promettre plus que la capacité de livraison ; modération. |
| **T. International (option)** | Atlas Draft | Atlas Draft est déjà FR/EN ; Cartodeck aussi. Hexamap est français par choix éditorial ; si l'ouverture est décidée plus tard, prévoir l'architecture i18n et un catalogue « France + Europe » sans casser le catalogue français. | Décision produit/présidence ; ne pas violer la règle actuelle « français uniquement ». |

---

## 7. Ce qu'il ne faut pas copier

- **Le casino et les mécaniques de hasard payantes** (Hexapioche) : machine à sous, grande roue, boosters aléatoires achetés avec de la monnaie convertible — risque ANJ, risque éthique, risque de réputation pour un jeu qui se positionne sur la connaissance et le patrimoine.
- **L'inflation d'écus et la spéculation** : Gini 0,70, cours de l'écu flottant, plafond 100 000 — Hexamap doit garder une économie bornée et lisible (c'est déjà sa philosophie avec la boutique fermée et les robinets plafonnés).
- **L'illisibilité des raretés** : 10 paliers + or + Collector + secrète + limitée chez Hexapioche ; les joueurs s'y perdent. Hexamap doit rester à 6 paliers clairs, avec au plus une variante cosmétique transparente.
- **Le tout-social sans rétention** : Atlas Draft a 37 joueurs classés malgré une belle profondeur ; Hexamap doit d'abord sécuriser l'activation et la rétention J1/J7 avant d'empiler les clubs et enchères.
- **La dépendance à des API externes au runtime** : Hexapioche interroge Wikipédia à l'exécution ; Hexamap a raison de garder un import one-shot et des données maîtrisées — à mettre en avant (performance, vie privée, souveraineté).
- **La friction d'inscription excessive** : Turnstile a bloqué notre test automatisé chez Hexapioche et TCGeo ; un captcha est légitime, mais l'onboarding doit rester fluide pour un humain (fallback, explication, support).

---

## 8. Plan 90 jours et indicateurs à suivre

| Période | Focus | Livrables clés | KPI de succès |
|---|---|---|---|
| **Semaines 1–2** | Activation | Démo sans compte + carnet de bienvenue ; correction score `GET /tableaux` ; Open Graph serveur ; instrumentation funnel | Temps jusqu'à 1re carte < 60 s ; taux de création de compte après démo > 35 % ; J1 > 30 % |
| **Semaines 3–4** | Rétention quotidienne | Quêtes quotidiennes + série ; Guichet + push ; wishlist / alertes marché | J7 > 15 % ; % joueurs avec ≥ 1 ami > 20 % ; ouvertures de tickets/joueur |
| **Mois 2** | Social léger & collection | Défi du Cadastre + duel asynchrone ; complétion dép./région récompensée ; recyclage/fonte ; première édition limitée (Avent si saison) | % joueurs actifs sur le défi ; volume troc/marché ; cartes distinctes moyennes ; rétention D30 > 8 % |
| **Mois 3** | Moat & acquisition | Cercles ; enchères/offres d'achat protégées ; SEO pages communes/thèmes ; pilote B2B partenaire local ; cadence éditoriale mensuelle | Trafic organique ; inscriptions par parrainage ; revenus B2B pilotes ; NPS / retours qualitatifs |

Tableau de bord minimal à instrumenter côté serveur (événements) : `account_created`, `ticket_opened`, `card_revealed`, `tableau_created`, `market_listed`, `trade_completed`, `friend_added`, `daily_quest_claimed`, `referral_confirmed`, `push_opted_in`, `page_geo_viewed`. Comparer mensuellement aux jalons concurrents (joueurs actifs, cartes possédées, complétion, Gini de l'économie).

---

## 9. Annexes — URL et chiffres relevés

### URLs consultées
- Hexapioche : https://hexapioche.netlify.app/ ; Instagram https://www.instagram.com/hexapioche ; TikTok https://www.tiktok.com/@hexapiochegame
- Villadex : https://villadex.fr/ ; contact@villadex.fr
- Atlas Draft : https://atlasdraft.app/ ; conditions https://atlasdraft.app/conditions/ ; confidentialité https://atlasdraft.app/confidentialite/
- TCGeo : https://tcgeo.fr/
- Cartodeck : https://cartodeck.com/ ; lieux https://cartodeck.com/lieux/ ; App Store https://apps.apple.com/fr/app/cartodeck/id6807426791 ; Google Play https://play.google.com/store/apps/details?id=com.develogg.patrimonia ; CGV https://cartodeck.com/conditions-generales-de-vente.html
- Cartopills : aucune URL trouvée.

### Chiffres clés au 14/12/2026
- **Hexapioche** (RPC publiques) : 763 joueurs, 8 801 325 écus en circulation, médiane 3 248 écus, Gini 0,702, cours 1,671 (7 j) vs 1,5 officiel ; meilleur joueur 34 068 cartes / 31 440 distinctes ; 17 notes de version ; boutique booster 610 écus, lot de 5 à 2 750, cap 15/12 h.
- **Villadex** : 34 969 communes ; 24 465 Commune, 6 992 Peu commune, 2 496 Rare, 863 Super rare, 133 Ultra rare, 20 Légendaire ; 10 paquets de bienvenue ; 1 paquet / 10 min, stock 10 ; 40 enchères actives observées ; classement hebdo top 3 = +10/+6/+3 paquets ; ami max 200.
- **Atlas Draft** : 34 876 lieux France · Monaco ; paquet pays / 180 min, max 8 ; 3 paquets région offerts ; missions : 3 paquets ouverts, 3 duels terminés, 1 duel gagné → 1 paquet région ; sceaux d'échange 1/7, +1/jour ; 37 explorateurs classés ; recyclage 12/20 fragments ; campagne 50 étapes / 5 chapitres.
- **TCGeo** : 34 969 communes ; raretés 17 469 / 10 500 / 5 000 / 1 500 / 400 / 100 ; booster toutes les 1 h 30 ; prix boutique Rare 100, Super rare 400, Ultra rare 1 000, Légendaire 2 500 pièces ; enchères suggérées 10/15/30/60/150/800 ; abonnement Plus dans le code (régénération, stock, épinglés, wishlist, échanges, enchères, entraînements).
- **Cartodeck** : 1 322 lieux (14 régions, 7 thèmes) ; iOS + Android ; App Store v1.0.4 du 09/12/2026, lancement 29/09/2026, 0 note FR ; B2B 10 €/carte/mois ou 100 €/carte/an ; chevalet/affiche QR gratuit + personnalisation payante.

### Recommandation finale en une phrase
**Hexamap doit prendre à la concurrence ce qui manque à sa boucle (démo sans compte, quêtes quotidiennes, social léger, usage des doublons, live-ops, acquisition) sans abandonner ce qui la rend unique (rues, grattage, Tableau, Atelier, DA, sobriété).**
