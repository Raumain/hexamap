# Audit Game Design — Hexamap

Date : 2026-12-18 · Périmètre : game design uniquement · Aucun fichier de code modifié.

---

## 0. Intention reconstituée (Étape 0)

### Ce que l'appli semble être
Hexamap se présente comme un « Cabinet de cartographie » : « La France se collectionne, case par case. » (`apps/web/src/content/home.ts:10`). C'est un jeu de collection géographique gratuit où l'on gratte des tickets (`Le Relevé Topographique`) pour obtenir des cartes de lieux réels — régions, départements, communes, rues — puis on les assemble en « Planches » de quatre cartes géographiquement liées pour marquer des points, on remplit une carte de France (`L'Atlas`), on concourt au `Palmarès`, on échange/vend ses doubles (`Le Comptoir`) et l'on accomplit des quêtes, défis et collections annexes (monuments, médailles, cercles). Le coût d'entrée est borné par un carnet de six charges régénérées toutes les vingt minutes (`home.ts:12,70`), avec une découverte sans compte de deux tickets (`apps/web/src/content/decouverte.ts:12-14`). Le vocabulaire et la direction artistique (cabinet, cadastre, relevé, écus, médailles, planches) visent clairement un public francophone attaché au patrimoine cartographique et aux jeux de collection de type album/scratch.

### Boucle réelle (ce que le code permet aujourd'hui)
1. **Vitrine** `/` : page statique, CTA « Ouvrir le cabinet » → `/decouverte` (`home.ts:13`, `apps/web/src/routes/index.tsx`).
2. **Essai invité** : deux tickets gratuits sans charge, cartes conservées et rattachables au compte à l'inscription (`packages/db/migrations/0037_guest_discovery.ts:39`, `apps/api/src/services/guest-discovery.ts:170-230`).
3. **Ticket** : un seul ticket actif à la fois, coût 1 charge (6 au départ, plafond 6, +1 / 20 min ; `0009_scratch_charges.ts:20-22`, `0023_scratch_regen.ts:17`). La grille 4×4 contient 1 `TREASURE` (rare ≥ RARE), 2 `TWIN`, 3 panneaux (`STATION` +2 grattages, `BELVEDERE` +1 voisin gratuit, `RENOVATION` +1 palier sur la prochaine carte), et 10 `CARD` (seulement COMMUNE/RUE, rareté COMMUNE/INHABITUELLE) (`apps/api/src/services/ticket.ts:90-93,644-651,661-668`). Une carte `CARD` est pré-révélée gratuitement ; il reste 4 grattages (`ticket.ts:686,692-719`). Chaque case révélée affiche sa distance de Manhattan à la Pépite (`services/tickets` → `apps/api/src/routes/tickets.ts:376-401`, affichage `apps/web/src/components/revealed-cell.tsx:52-59`). Quand les grattages tombent à 0, le ticket passe `EXHAUSTED` (`routes/tickets.ts:418-437`) — les cases non ouvertes sont perdues.
4. **Cadastre** (collection) : listing/filtre/tri des cartes possédées, fiche par carte ; les **monuments** y sont une catégorie d'affichage sans rareté ni score (`packages/shared/src/display-category.ts`).
5. **La Planche** : création d'un tableau de 4 cartes **distinctes**, une par catégorie (`apps/api/src/routes/tableaux.ts:625-650,703-708`). Trois liens géographiques vérifiés côté serveur (région⊃département, département⊃commune, rue∈commune) → multiplicateur ×1 / 1.5 / 2.5 / 5 (`packages/shared/src/tableau.ts`, `scoring.ts:27-41`). Le score est figé à l'écriture (`tableaux.ts`). Les cartes sont réutilisables à l'infini dans autant de tableaux que voulu (`home.ts:120`).
6. **Atlas** : carte de France en SVG construite depuis les cartes possédées (régions, départements, couverture des communes), avec un « prochain objectif » par département (`apps/api/src/services/atlas.ts`, `apps/web/src/content/atlas.ts`).
7. **Palmarès** : classements Jour (meilleure carte grattée du jour), Semaine (meilleur tableau éligible), Thème hebdomadaire (initiales imposées) ; récompenses en écus/charges/badges, couronne de composition verrouillée 1 semaine (`apps/api/src/services/palmares.ts`, `packages/shared/src/palmares.ts`).
8. **Méta quotidienne** : 5 quêtes/jour (gratter N tickets, obtenir une légendaire, obtenir des épiques, enregistrer un tableau, fondre des cartes), bonus et **fragment** si les 5 sont réclamées ; défi géo quotidien (3 questions, 5/10 écus, fragment si 3/3) ; série de 7 jours → 1 charge bonus (`packages/shared/src/quests.ts:11-70`, `apps/api/src/services/quests.ts:254-320`, `geo-challenges.ts`).
9. **Économie** : écus issus des quêtes, défis, médailles (41, total 6 480), palmarès, cercles, ventes au Comptoir/aux enchères. Seul exutoire : acheter chez un autre joueur (`market.ts` / `auctions.ts`). **La Boutique réelle est désactivée** (`SHOP_ENABLED = false`, `apps/web/src/content/boutique.ts:8`).
10. **Atelier** : deux mécaniques distinctes — (a) « fusion » 3 copies identiques → palier supérieur, plafond Légendaire, score = barème + 60 % de la moyenne (`packages/shared/src/atelier.ts:13-36,59-63`, `services/atelier.ts`), (b) « fonte des doublons » 10 exemplaires libres d'une même rareté (au-delà du 1er par référence) → **1 charge bonus**, max 2/jour (`packages/shared/src/melt.ts:13,16`, `services/melt.ts:299`).
11. **Patrimoine** : 1 fragment/jour par source (2 max), 5 fragments → 1 monument aléatoire non possédé parmi 24 ; collection sans effet de jeu (`packages/db/migrations/0042_monuments.ts:53-54`, `packages/db/src/seed/monuments.ts`, `routes/rules.ts:135-140`).
12. **Social** : amis, troc, cercles de 10 (paliers hebdo collectifs 150/300/500 cartes), duels géo asynchrones, parrainage, médailles, 10 secrets, souhaits.

### Confiance par point
| Point | Confiance | Preuve |
|---|---|---|
| Ticket = 1 Pépite + 2 jumeaux + 3 panneaux + 10 cartes, 4 grattages, 1 carte offerte | **CLAIR** | `ticket.ts:90-93,644-686` |
| Max de cases révélables = 8/16 | **CLAIR** | `routes/tickets.ts:126,253,363-401` (1 offerte + 4 + 2 + 1) |
| Carte RÉGION uniquement via la case Pépite (catégorie RÉGION 8 %) | **CLAIR** | `ticket.ts:92,638-651,661-668` ; `rarity.ts:58-63` ; aucun autre tirage de région dans `ticket.ts` |
| La Planche exige 4 cartes distinctes dont une RÉGION | **CLAIR** | `routes/tableaux.ts:625-650,703-708` |
| Poids affichés ≠ distribution effective des cartes obtenues | **CLAIR** (code) / **INFÉRENCE** (chiffres de simulation) | `rarete.ts` ; `ticket.ts:90-93` ; simulation locale |
| Deux mécaniques appelées « fonte » | **CLAIR** | `home.ts:162-168` ; `rules.ts:122-129` ; `atelier.ts:196-210` |
| Boutique désactivée | **CLAIR** | `boutique.ts:8`, `boutique.index.tsx:22` |
| Objectifs de complétion irréalistes | **INFÉRENCE** quantifiée (tirage) | `completion-rewards.ts:20-72`, `ticket.ts` |
| Fraîcheur/volume réel des données géo | **INDÉCHIFFRABLE** (aucune donnée dans le dépôt) | `scripts/import/src/gouv.ts:3-6` |

### Trous (ce que le produit ne définit nulle part)
- **Aucune explication de la déduction par distances** sur l'écran de jeu : l'information existe (`home.ts:62`, `regles.ts:28-31`) mais l'écran `/tickets/$ticketId` n'en donne aucun mode d'emploi ni retour sur « ce que vous auriez pu faire ».
- **Aucun chemin d'accès garanti à la première carte RÉGION** : ni tutoriel, ni carte offerte, ni quête, ni échange avec le jeu. Le premier tableau est un événement aléatoire.
- **Aucun objectif de progression intermédiaire atteignable** entre « commencer » et « compléter tout un département / 18 régions / 500 rues ». Les seuls paliers visibles sont soit immédiats (tickets), soit hors d'atteinte (complétion).
- **Aucun rôle défini pour la monnaie** hors marché joueur, et pas de garantie de liquidité du marché.
- **Identité de la carte RUE non définie** : c'est un odonyme abstrait (nom de voie, sans commune ni position), pas un lieu ; rien ne dit si le joueur collectionne « des lieux » (promesse) ou « des noms de rues » (données).
- **Pas de règle de conversion ou de rattrapage** pour les doubles bas de gamme, ni de « pity timer » sur la Pépite / les catégories rares.

---

## 1. Périmètre réellement couvert

**Inspecté (lecture directe, lignes vérifiées)** :
- Copy et premier écran : `apps/web/src/content/{home,decouverte,tickets,collection,tableau,rarete,atelier,atlas,achievements,quetes,defis,cercles,patrimoine,boutique,market,guichet,referral}.ts`, `apps/web/src/routes/{index,releve,decouverte,tickets.$ticketId}.tsx`, `apps/web/src/components/layout/nav-items.ts`.
- Règles du jeu : `packages/shared/src/{rarity,scoring,charges,tableau,atelier,melt,achievements,quests,geo-challenges,palmares,palmares-theme,secrets,display-category}.ts`, `apps/web/src/content/{rules,regles}.ts`.
- Cœur de jeu : `apps/api/src/services/{ticket,draw,charges,quests,geo-challenges,tableaux,atelier,melt,completion-rewards,atlas,monuments,card-detail,secrets}.ts`, `apps/api/src/routes/{tickets,tableaux}.ts`.
- Data/seed : `packages/db/migrations/{0004_reference,0009_scratch_charges,0023_scratch_regen,0025_palmares_competitif,0032_daily_quests,0033_welcome_gift,0035_completion_rewards,0037_guest_discovery,0039_circles,0041_duplicate_melt,0042_monuments,0044_monuments_collection}.ts`, `packages/db/src/seed/monuments.ts`, `scripts/import/src/{gouv,ban,normalize,index,args}.ts`.
- Vérifications quantitatives : comptage/somme des médailles par lecture du catalogue ; **simulation Monte-Carlo locale hors dépôt** (100 000 tickets) reproduisant `generateTicket` et une stratégie qui déduit la case Pépite depuis les distances.

**Non inspecté / ignoré (et pourquoi)** :
- `apps/web/src/routes/atlas.tsx` (2 276 lignes) : parcouru par greps ciblés seulement ; le rendu SVG/géométrie n'est pas un sujet game design.
- Toutes les couches sécurité/Stripe/push/SEO/perf/UI ne sont pas auditées ici.
- Pas de base de données accessible ni de données de référence dans le dépôt : les volumes réels (communes, odonymes, blasons, géométries) ne peuvent pas être comptés.
- Les autres fichiers `audits/*.md` n'ont pas été lus (consigne).

---

## 2. Verdict en 5 lignes max

Hexamap possède un vrai bon micro-jeu (le ticket-puzzle où l'on déduit la Pépite par distances en 4 grattages) noyé dans une quinzaine de salles annexes. Mais la boucle de progression est cassée par des verrous RNG : **la Planche et le bonus quotidien exigent une carte RÉGION tirée à ~6,7 % par ticket, et la quête « légendaire » quotidienne tourne à ~8,4 % par ticket** (simulation). L'Atelier est économiquement absurde (10 cartes détruites → 1 charge) et quasi inatteignable (3 copies strictement identiques), les écus n'ont plus d'exutoire depuis que la Boutique est masquée, et les objectifs de complétion (département/region) demandent des milliers de tickets pour 50 écus. Les textes se contredisent sur ce qu'est « la fonte », sur les poids de rareté et sur la « Pépite garantie ». Au-delà de la première minute : non, pas en l'état ; le squelette d'un bon jeu de collection existe, mais la courbe et la récompense ne suivent pas le temps investi.

---

## 3. Constats

### [P0] La Planche (et le bonus quotidien 5/5) est verrouillée par un tirage à ~6,7 %/ticket : première carte RÉGION obligatoire
- **Preuve** : `apps/api/src/services/ticket.ts:90-93` — les cases `CARD` ne tirent que `COMMUNE`/`RUE` et `COMMUNE`/`INHABITUELLE` ; les `TWIN` sont `INHABITUELLE`/`RARE` ; seule la case `TREASURE` tire une catégorie parmi les quatre, avec poids `REGION: 8` sur 100 (`packages/shared/src/rarity.ts:58-63`) et il faut en plus la révéler. `apps/api/src/routes/tableaux.ts:625-650,703-708`: un tableau exige 4 cartes distinctes, une par emplacement, donc une `REGION`. `packages/shared/src/quests.ts` (catalogue `DAILY_QUESTS`, `SAVE_ONE_TABLEAU`, toujours présent chaque jour) et `services/quests.ts:282-312` (bonus + fragment seulement si les 5 sont réclamées).
- **Conséquence** : un nouveau joueur sans carte RÉGION ne peut **ni** utiliser l'une des 4 salles principales (La Planche, 1er CTA du rail), **ni** valider la quête quotidienne « Enregistrer un tableau », **ni** toucher le bonus 5/5 + fragment. Chaque ticket a ~6,7 % de chances de donner une région en jouant bien (simulation ; ~2,6 % au hasard), soit ~15 tickets attendus au mieux (plusieurs jours à 6 charges/jour, et ~38 tickets au hasard). Les cartes de région ne s'obtiennent par aucun autre canal du jeu (pas de cadeau d'accueil, pas de quête, pas de tirage en `TWIN`, un `RÉGION` jumeau donne un `DÉPARTEMENT` — `ticket.ts:540-556`). Le marché/troc est vide au démarrage.
- **Correction** : garantir une carte RÉGION (et un minimum de 4 catégories pour un premier tableau) au premier palier de l'onboarding / au cadeau d'accueil, ou permettre d'obtenir une région via une quête de première semaine et par la case Rénovation. Rendre la quête « Enregistrer un tableau » optionnelle ou remplacée tant que le joueur n'a pas de région.
- **Effort** : S

### [P1] La quête quotidienne « Obtenir une légendaire » est une loterie qui bloque le bonus 5/5 et le fragment de Patrimoine
- **Preuve** : `packages/shared/src/quests.ts:44-50` (cible 1 légendaire, tous les jours) ; `apps/api/src/services/quests.ts:282-312` (bonus et fragment subordonnés aux 5 quêtes réclamées). Or les cartes `LEGENDAIRE` ne sortent que de la `TREASURE` (9 % conditionnel parmi `RARE/EPIQUE/LEGENDAIRE/MYTHIQUE`, `ticket.ts:90` + poids `rarity.ts:34-41`) ou d'une `RENOVATION` appliquée à une `EPIQUE` ; jamais des 10 cases `CARD` (`CARD_RARITIES = COMMUNE/INHABITUELLE`).
- **Conséquence** : simulation 100 000 tickets (stratégie de déduction) : **8,4 % de chances par ticket** d'obtenir au moins une légendaire. Avec 6 charges/jour (régénération non consommée en continu), probabilité de valider la quête un jour donné ≈ **41 %** (1 − 0,916⁶) ; il faut ~12-15 tickets/jour pour approcher 65-75 %. Donc plus de la moitié des jours, un joueur régulier ne peut pas prétendre au bonus « 5/5 » (10 écus + 1 fragment), pour un aléa qu'il ne contrôle pas. La « courbe de mérite » s'arrête là.
- **Correction** : remplacer la cible par « obtenir une carte RARE ou mieux » ou ajouter une garantie (ex. la Rénovation transforme systématiquement la prochaine Pépite en palier supérieur), ou débloquer le bonus au 4/5 quêtes. Rendre le fragment de Patrimoine indépendant de cette quête.
- **Effort** : XS

### [P1] Les poids de rareté affichés (55/25/13/5/1,8/0,2) ne décrivent aucune distribution réelle de cartes obtenues
- **Preuve** : `packages/shared/src/rarity.ts:34-41` (six poids) et `apps/web/src/content/rarete.ts` (« Chaque case grattée tire d'abord une catégorie, puis un palier de rareté, puis une carte au hasard dans ce palier. Les six poids se partagent le tirage. »), `home.ts:193` (« Ces six poids se partagent le tirage »). En réalité : `ticket.ts:90-93` — la `TREASURE` renormalise sur 4 paliers (RARE 65 %, ÉPIQUE 25 %, LÉGENDAIRE 9 %, MYTHIQUE 1 %), les `CARD` renormalisent sur 2 paliers (COMMUNE 68,75 %, INHABITUELLE 31,25 %), les `TWIN` sur 2 autres (INHABITUELLE 65,8 %, RARE 34,2 %). Les six poids ne sont jamais tirés ensemble ; seul le tirage de la case `RENOVATION` (dont la carte n'est jamais donnée, cf. constat P3) utilise les six.
- **Conséquence** : la page « Le barème » ment par omission sur les probabilités. Simulation : répartition effective des cartes gagnées = **43 % Commune, 30 % Peu commune, 19 % Rare, 6 % Épique, 2,1 % Légendaire, 0,36 % Mythique**, très différente de l'affichage (55/25/13/5/1,8/0,2). Les joueurs qui calculent l'espérance (et la stratégie de collection) sont induits en erreur ; la rareté perçue des « Mythiques » (0,36 % des cartes, mais 1 % des Pépites × 83 % de découverte) n'est pas celle annoncée.
- **Correction** : afficher le tirage réel par type de case (tableau « Pépites : 65/25/9/1 ; Cartes : 68,75/31,25 ; Jumeaux : 65,8/34,2 ») sur Les Raretés et la vitrine, ou unifier la règle pour que les six poids s'appliquent réellement quelque part de lisible.
- **Effort** : XS

### [P1] L'Atelier est économiquement mort : 10 cartes détruites pour 1 charge, et la fusion 3:1 exige des triples quasi impossibles
- **Preuve** : `packages/shared/src/melt.ts:13,16` (`MELT_SIZE = 10`, plafond 2/jour) ; `apps/api/src/services/melt.ts:299` (`creditBonusCharges(trx, userId, 1, ...)`) ; `packages/shared/src/atelier.ts:13` (`CRAFT_THRESHOLD = 3`) et `services/atelier.ts:390-407` (`lockCraftCopies` exige le même `category`+`ref_code`+`rarity`). Les `CARD` tirent dans des viviers de communes (~milliers par palier) et d'odonymes (dizaines de milliers), rendant 3 exemplaires strictement identiques d'une commune/rue quasi inexistants ; seuls les `RÉGION` (18 par édition) et `DÉPARTEMENT` (101) ont des doublons — mais ne sortent que de la Pépite.
- **Conséquence** : (a) détruire 10 cartes de collection (souvent 1 500-10 000 points potentiels de tableaux) pour gagner **une charge de 20 minutes** est un troc perdant, que presque aucun joueur rationnel n'acceptera ; (b) la « fusion » 3:1, mise en avant sur la vitrine, est un objectif de plusieurs centaines de tickets pour une commune/une rue, et même pour une région (RARE : 8 % × 65 % / 18 ≈ 0,29 % par Pépite → ~3 copies par milliers de tickets). La salle L'Atelier est en pratique un musée vide pour l'essentiel du parcours.
- **Correction** : inverser le rapport de la fonte des doublons (ex. 5 doubles → 1 charge, ou 10 → 2 charges + éclats monétaires), limiter la fusion aux paliers/catégories où les viviers le permettent, ou fusionner les deux mécaniques en une seule (3 copies identiques → palier supérieur OU 10 doubles → charge selon la catégorie). Afficher un « pourquoi je ne peux pas » chiffré.
- **Effort** : S

### [P1] Les écus n'ont plus d'exutoire : Boutique masquée, seul le marché joueur peut les absorber
- **Preuve** : `apps/web/src/content/boutique.ts:8` (`export const SHOP_ENABLED = false`) et `apps/web/src/routes/boutique.index.tsx:22` (`if (!SHOP_ENABLED) throw notFound()`), `nav-items.ts:166-168` (salle retirée du rail). Les écus sont crédités par les quêtes (`services/quests.ts:89-93`), les médailles (`packages/shared/src/achievements.ts`, total 6 480), les défis (`GEO_CHALLENGE_REWARD_FULL_ECUS`), le Palmarès, les cercles, le parrainage et le cadeau d'accueil (`WELCOME_GIFT_ECUS = 100`, migration `0033:21`). Les seuls débits sont les achats/enchères au marché (`services/auctions.ts:429`) et une ligne non identifiée ailleurs ; aucune dépense PvE n'existe (`grep` des `currency` : seuls `auctions.ts` et le marché).
- **Conséquence** : dans un jeu de démarrage où le Comptoir est vide, toutes les récompenses en écus (dont 6 480 écus de médailles et le cadeau d'accueil de 100) sont **inutilisables** ; l'économie n'a ni puits ni boucle de valeur, et le joueur accumule un nombre qui ne change rien. Cela contredit aussi la vitrine (« un marché actif », `home.ts:187`) qui suppose une place de marché vivante qu'aucune mécanique de création de liquidité ne garantit.
- **Correction** : soit définir un puits non marchand (ex. achat de fragments/charges/cartes de référence à prix fixe par le cabinet, ou relancer la Boutique), soit assumer que la monnaie est secondaire et retirer les promesses de gains d'écus des quêtes/médailles pour ne garder que des charges/fragments. Au minimum, bloquer l'affichage de solde tant qu'aucun achat n'est possible.
- **Effort** : M

### [P1] Les objectifs de complétion (Atlas, récompenses département/région, Cadastre) sont mathématiquement irréalistes
- **Preuve** : `apps/api/src/services/completion-rewards.ts:20-72` — un département est « complet » quand **toutes** ses communes sont possédées en `COMMUNE` (distinct par `ref_code`) ; récompense `COMPLETION_DEPARTMENT_ECUS = 50`, `COMPLETION_REGION_ECUS = 250` (`packages/db/migrations/0035_completion_rewards.ts:23-28`). `apps/web/src/content/atlas.ts` et `routes/atlas.tsx:1477-1530` affichent « Il vous manque N communes dans [département] » comme « Prochain objectif » ; `home.ts:108` promet que « la couverture par département devient un objectif à tenir ». Or les communes `RARE`+ ne sortent que de la Pépite (catégorie COMMUNE 35 % ; 65 % des Pépites sont RARE, 25 % ÉPIQUE, 9 % LÉGENDAIRE, 1 % MYTHIQUE ; et il faut révéler la Pépite), et une commune MYTHIQUE (Paris, Lyon, Marseille…) est à 1/30 environ par tirage de palier.
- **Conséquence** : une seule commune mythique précise (Paris) ≈ 0,35 × 0,65 (Pépite COMMUNE) × 0,01 (mythique) × 1/30 × ~0,83 (découverte) ≈ **0,006 % par ticket**, soit ~15 000-20 000 tickets attendus ; compléter le département de Paris (20 arrondissements dont Paris mythique) pour **50 écus** relève du jamais vu. Les 18 régions et le secret `CADASTRE` (3 000 écus) demandent aussi une carte de chaque département (101), sachant que les départementales ne tombent qu'en Pépite DEPT (17 %) ou jumelé d'une Pépite RÉGION (8 %). L'objectif affiché est donc un faux objectif : il donne une direction impossible, pas une progression.
- **Correction** : remplacer « département complet » par des paliers atteignables (ex. 1, 5, 10, 25 communes d'un département → 5/10/25/50 écus), faire évoluer le compteur Atlas vers ces paliers, et retirer ou re-tarifer la complétion « toutes les communes » (par ex. 5 000 écus + titre rare).
- **Effort** : M

### [P1] Onboarding : le cœur du jeu (déduire la Pépite avec les distances) n'est expliqué ni montré sur l'écran de ticket
- **Preuve** : l'écran `/tickets/$ticketId` (`apps/web/src/routes/tickets.$ticketId.tsx:22-56,160-200`) affiche le sous-titre « Grattez les cases pour révéler des cartes, des panneaux et la Pépite. » (`content/tickets.ts:80`) et les distances dans un bandeau 16 px (`components/revealed-cell.tsx:40-59`), sans aucun texte expliquant ce qu'est la distance ni comment l'utiliser. Les seules explications sont dans la page publique `/regles` (`content/regles.ts:28-31`) et la vitrine (`home.ts:62`), liens non mis en avant dans le jeu. `routes/tickets.ts:376-401` ne renvoie la distance que des cases déjà révélées ; rien ne dit au joueur qu'il peut localiser la Pépite.
- **Conséquence** : simulation grille seule : un joueur qui choisit au hasard trouve la Pépite dans **~33 %** des tickets, contre **~83 %** pour un joueur qui utilise la déduction par distances (simulation complète). Le jeu repose sur un savoir tacite : les nouveautés qui ne le devinent pas perdent leur Pépite (Rare+) la plupart du temps et croient à la malchance. C'est la principale cause de frustration des premières minutes.
- **Correction** : ajouter sur l'écran de ticket (premier ticket ou panneau « ? ») une aide en une phrase + un exemple visuel (« la distance indique le nombre de cases à parcourir ; recoupe deux indices pour trouver la Pépite »), et/ou un marqueur après le premier ticket expliquant pourquoi la Pépite a été manquée.
- **Effort** : XS

### [P2] La grille de 16 cases n'en montre jamais plus de 8 : le reste est définitivement perdu et le mot « EXHAUSTED » est trompeur
- **Preuve** : `apps/api/src/services/ticket.ts:631-690` (16 cases) ; `apps/api/src/routes/tickets.ts:126,232,253,363-401` : 1 carte offerte + 4 grattages + 2 (Station) + 1 (Belvédère) = **8 cases maximum** sur 16 ; `routes/tickets.ts:418-437` passe `EXHAUSTED` dès `scrapesRemaining === 0` sans possibilité de finir la grille. Aucune route ne permet de révéler les cases restantes, même après la fin du ticket ; le contenu non révélé (dont la Pépite si manquée) n'est jamais octroyé. La vitrine dit « seize cases sans aucun trou » (`home.ts:58`) et la page règles insiste sur la grille pleine.
- **Conséquence** : 8 à 11 cases sur 16 (dont des `TWIN` et jusqu'à 10 `CARD`) sont de la décoration inatteignable. Le joueur qui trouve la Pépite au 1er grattage puis explore encore ne peut pas finir la grille ; l'état « Épuisé » (« Ce bordereau est soldé ») alors que la moitié des cases est encore scellée donne une impression de bug. Les 10 `CARD` grattables ne servent qu'à environ 2-4 cartes de collection par ticket en moyenne (simulation : **3,96 cartes gagnées/ticket**, tous types confondus).
- **Correction** : soit assumer le format « 4 actions, 1 trésor » (réduire la grille à un format lisible et afficher « cases non ouvertes = perdues »), soit ajouter une fin de ticket (révéler les cases restantes à coût réduit, ou « garder le ticket » pour un second temps). À défaut, renommer l'état « Épuisé » en « Terminé » et expliquer que les cases non grattées sont abandonnées.
- **Effort** : S

### [P2] La promesse « Pépite garantie Rare ou mieux » n'en donne pas la garantie d'obtention
- **Preuve** : `home.ts:62` et `regles.ts:18` (« Sous la grille : une Pépite garantie Rare ou mieux… ») ; `ticket.ts:639,661` : la Pépite est simplement placée dans une case aléatoire de la grille ; seule `revealCard` l'insère en collection (`routes/tickets.ts:299-361`), et un ticket sans révélation de la case ne la donne pas. Aucune compensation ou rattrapage n'existe.
- **Conséquence** : le joueur lit « garanti » comme « j'aurai une Rare+ par ticket », alors que le tirage n'en garantit que la **présence dans la grille**, pas la possession. Combiné à l'absence d'explication des distances, cela produit une attente déçue dès la première session.
- **Correction** : reformuler en « une Pépite Rare ou mieux se cache dans chaque grille » et afficher au bilan de fin de ticket la case de la Pépite manquée (non obtenue) pour transformer la frustration en apprentissage.
- **Effort** : XS

### [P2] « dix Routes communales » : près de la moitié des 10 cases de base sont des communes
- **Preuve** : `apps/api/src/services/ticket.ts:92,648-651` — `CARD_CATEGORIES = ['COMMUNE', 'RUE']` avec les poids `RUE: 40`, `COMMUNE: 35` (`rarity.ts:58-63`) → **46,7 % des 10 cases `CARD` sont des `COMMUNE`**, 53,3 % des `RUE`. La vitrine (`home.ts:62`), `/regles` (`regles.ts:18`) et `packages/shared/src/seo-body.ts:133,230` disent « dix Routes communales ».
- **Conséquence** : la copy laisse penser que les dix cases sont toutes des rues ; un joueur qui attend des rues reçoit presque autant de communes. La dénomination brouille la grammaire des 4 catégories (un ticket peut-il donner des communes hors Pépite ? oui, en Communes/Peu communes).
- **Correction** : remplacer par « dix cartes communes ou rues (Peu commune au mieux) » ou un nom neutre (« dix cartes de terrain »).
- **Effort** : XS

### [P2] « Fonte » désigne deux mécaniques différentes, et la vitrine décrit la mauvaise sous ce nom
- **Preuve** : `home.ts:161-168` : section « Salle X · L'Atelier — La fonte des doublons » décrit **3 copies → carte de palier supérieur jusqu'à Légendaire**, appelée « fonte ». `apps/web/src/content/rules.ts:122-129` : « La fonte des doublons » = **10 doubles d'une même rareté → 1 charge bonus**, et « la fusion classique reste disponible : 3 cartes identiques… ». `apps/web/src/content/atelier.ts:163-176` et `196-210` : l'action 3:1 s'appelle « Fondre » (`ATELIER_ACTIONS.craft: 'Fondre'`), la 10:1 s'appelle « Fondre les doublons » (`ATELIER_MELT.title`). `packages/shared/src/atelier.ts:13` vs `melt.ts:13`.
- **Conséquence** : un joueur qui arrive par la vitrine croit que « la fonte des doublons » donne une carte de palier supérieur ; arrivé dans la salle, la même expression désigne une destruction de 10 cartes contre une charge, et la fonction 3:1 est renommée « fusion ». Les deux mécaniques sont confondues dans le même écran (l'Atelier affiche les deux sections), et le mot « fonte » est utilisé indifféremment pour un upscale et une monétisation.
- **Correction** : réserver un seul verbe par mécanique (« Fusion » pour 3:1 ; « Fonte des doubles » pour 10:1), aligner la vitrine, `/regles`, `/rarete`, `seo-body.ts` et la salle Atelier.
- **Effort** : XS

### [P2] La Planche est un calculateur, pas un jeu : aucune contrainte de ressource ni de choix
- **Preuve** : `home.ts:120` (« une même carte peut servir dans autant de tableaux que vous le souhaitez ») ; `routes/tableaux.ts:1003-1070` : POST `/tableaux` ne consomme, ne verrouille ni ne déplace aucune carte, n'impose aucun nombre maximal de tableaux (seul l'affichage est limité à 200 entrées, `routes/tableaux.ts:441-456`) ; le score est `somme × multiplicateur` (`packages/shared/src/scoring.ts:39-41`).
- **Conséquence** : l'optimum est trivial et sans tension : prendre la région et le département les plus hauts scores compatibles, la commune du département, la rue présente dans la commune, et cliquer « Enregistrer ». Il n'y a aucune décision à prendre, aucun coût, aucun risque, aucune raison de ne pas publier 20 variantes ; « Constructeur de combos » (`content/tableau.ts:12`) est un abus de langage, c'est un afficheur de score qui récompense la collection, pas un jeu de construction.
- **Correction** : introduire une contrainte (une carte ne peut être engagée que dans un tableau actif à la fois, ou un coût par tableau, ou des emplacements limités) pour que composer devienne un choix ; à défaut, cesser de présenter la Planche comme un jeu de combos et l'assumer comme un tableau d'honneur.
- **Effort** : M

### [P2] Le verrou de couronne du Palmarès est contournable par des variantes gratuites
- **Preuve** : `packages/shared/src/palmares.ts:149-160` (`compositionEligible` s'applique à la **signature de composition**) ; `apps/api/src/routes/tableaux.ts:1003-1070` : création illimitée de tableaux, les cartes ne sont jamais consommées (`home.ts:120`).
- **Conséquence** : « une composition couronnée la semaine S reste inéligible la semaine suivante » (`home.ts:156`) se contourne en échangeant une carte (ex. une commune différente) pour changer la signature, à coût nul. La règle anti-monopole ne protège presque rien ; une même ligne de cartes peut gagner plusieurs semaines de suite avec des variantes cosmétiques.
- **Correction** : appliquer le verrou à la paire (joueur, combinaison de références principales) plutôt qu'à la signature exacte, ou marquer la couronne au niveau du joueur pour une semaine, ou plafonner le nombre de tableaux soumis par semaine (ex. 3).
- **Effort** : S

### [P2] L'échelle « rue » est la plus fréquente et la moins incarnée : un odonyme abstrait, sans carte, sans lieu, sans blason
- **Preuve** : `apps/api/src/services/ticket.ts:92,648-651` + `rarity.ts:58-63` : les `RUE` sont 40 % des Pépites et 53,3 % des 10 cases `CARD` (soit la catégorie la plus distribuée). `packages/db/src/seed/monuments` → schéma `ref_odonymes` (`0004_reference.ts:55-68`) : une rue est clé par `nom_normalise` global, avec `nb_communes`, sans commune associée ; `services/card-detail.ts:105-115` n'expose que `nbCommunes` (pas de liste de communes, pas de département, pas de coordonnées) ; `services/draw.ts:316,539` : « Une rue n'a pas de blason » ; `services/atlas.ts:24-100` : l'Atlas ne couvre que régions/départements/communes, jamais les rues. `routes/tableaux.ts` : le lien « la rue existe dans la commune » vérifie `commune_odonymes` au moment de la planche.
- **Conséquence** : « Rue de la Paix » n'est pas la rue de Paris mais le **nom** « rue de la paix », possédé une fois, valable dans toutes les communes qui l'ont. Le joueur ne voit ni où elle est, ni combien elle a de communes (sauf `nbCommunes` sur la fiche), ni sur la carte. C'est la catégorie la plus tirée et la plus pauvre en valeur cartographique : la quatrième échelle géographique est un nom, pas un lieu — ce qui contredit « des milliers de lieux réels » (`home.ts:12`) et fait de la « rue » une case de remplissage de tableau plutôt qu'une exploration.
- **Correction** : exposer sur la fiche rue les communes (ou au moins les départements) où elle existe, avec un lien vers le Cadastre/Atlas ; ou repenser la carte rue comme « nom de voie + commune  » pour en faire un vrai lieu, et différencier les rues des communes dans les tirages de base.
- **Effort** : M

### [P2] Patrimoine : 24 monuments sans aucun effet de jeu, à 5 fragments pièce et 2 fragments/jour max
- **Preuve** : `packages/db/src/seed/monuments.ts` (24 entrées) ; `packages/shared/src/monuments.ts:16` (`MONUMENTS_DRAW_FRAGMENTS_DEFAULT = 5`) ; migration `0042_monuments.ts:53-54` (`MONUMENTS_DRAW_FRAGMENTS = 5`) ; `packages/shared/src/rules.ts:135-140` (explicitement « ils ne servent ni dans les tableaux, ni dans les échanges, ni à la vente, et ne rapportent aucun bonus de jeu »).
- **Conséquence** : c'est une collection pure déconnectée du reste. Au rythme maximal de 2 fragments/jour (1 par les 5 quêtes — déjà bloqué par la légendaire quotidienne — et 1 par le 3/3 défi), il faut ~60 jours pour 24 tirages, avec un aléa uniforme parmi les monuments non possédés (donc pas de doublons, mais pas de ciblage). Le seul intérêt est le mode jour/nuit de l'affichage (cosmétique). Poids mort pour la boucle principale, qui dilue surtout les récompenses de quêtes.
- **Correction** : lier les monuments à la géographie jouée (ex. posséder la commune/le département du monument accélère son fragment, ou un tableau aligné sur son département donne un fragment), réduire le coût, ou à l'inverse assumer une collection totalement décorative et cesser d'en faire une promesse de « récompense » quotidienne.
- **Effort** : S

### [P3] Rénovation : une carte est tirée puis jamais utilisée
- **Preuve** : `apps/api/src/services/ticket.ts:644` (`const renovation = await drawCard(exec, weightedCategory(rng), undefined, rng)`) ; la case stocke cette carte (`ticket.ts:666`), mais `revealRenovation` (`routes/tickets.ts:258-280`) n'octroie aucune carte et n'expose que le panneau. `parseGrid` exige pourtant un `card` complet sur cette case (`ticket.ts:128-136`).
- **Conséquence** : aucun effet visible pour le joueur, mais un tirage de carte (catégorie + rareté, y compris légendaire/mythique) est consommé et stocké sans jamais servir. C'est du poids mort conceptuel et une dette de lisibilité (pourquoi une case panneau a-t-elle un `card` secret ?).
- **Correction** : retirer le `card` de la case `RENOVATION` (type `{ kind: 'RENOVATION' }`) et ne plus tirer de carte ; ou, si l'intention était de donner la carte, le faire.
- **Effort** : XS

### [P3] Incohérence de fuseau et d'heure de remise à zéro entre Palmarès, quêtes et fonte
- **Preuve** : `apps/web/src/content/home.ts:142,147` (« chaque nuit à 1 h du matin », « lundi à 1 h du matin ») ; `apps/api/src/services/palmares.ts:15,683,740` utilise `utcDay(now)` (défini dans `packages/shared/src/push.ts:238`) et`palmares-scheduler.ts:115-120` (J-1 en UTC) ; les quêtes et la fonte des doublons utilisent `parisDayKey` / `Europe/Paris` (`packages/shared/src/quests.ts:84-100`, `services/melt.ts:77-84`).
- **Conséquence** : en hiver, minuit UTC = 1 h à Paris (conforme au texte) ; en été (CEST), la journée du Palmarès bascule à 2 h du matin, pas à 1 h, et entre minuit et 1 h/2 h Paris les quêtes sont déjà sur le nouveau jour alors que le Palmarès est encore sur la veille. Les joueurs qui jouent le soir voient des classements « d'hier » qui changent au mauvais moment.
- **Correction** : basculer le Palmarès sur `Europe/Paris` (comme les quêtes et la fonte) ou corriger la copy pour annoncer minuit UTC.
- **Effort** : XS

### [P3] Comptage de communes codé en dur et divergent entre deux écrans
- **Preuve** : `apps/web/src/content/home.ts:91,114` : « Les 34 869 communes » / « 34 869 » ; `apps/web/src/routes/releve.tsx:84` : « 34 900 » ; `packages/shared/src/seo-body.ts:143` : 34 869. Or le référentiel est importé à l'exécution depuis `geo.api.gouv.fr` (`scripts/import/src/gouv.ts:3,91-117`) et le dépôt ne contient aucune donnée de référence.
- **Conséquence** : deux nombres différents pour la même chose à deux écrans ; les chiffres dérivent à chaque mise à jour INSEE. La crédibilité de « comptoir de géographie » prend un coup.
- **Correction** : alimenter les compteurs depuis `/geo` ou une constante de contenu unique, et vérifier la source ; ne pas coder les totaux en dur.
- **Effort** : XS

### [P3] La case « Station-service » et le « Belvédère » n'ont pas de contrepartie visible au-delà du ticket ; la carte de la Pépite est un simple déclencheur
- **Preuve** : `routes/tickets.ts:239-256` (Station +2 scrapes), `258-280` (Rénovation pending), `363-401` (Belvédère révèle un voisin, sans cascade) ; `routes/tickets.ts:433-441` : la célébration `TREASURE_FOUND` n'a aucun effet de score/récompense supplémentaire au-delà de la carte obtenue (`content/tickets.ts:105`).
- **Conséquence** : ce n'est pas un bug, mais les panneaux sont des accélérateurs sans identité propre au-delà du ticket ; la Pépite, présentée comme le trésor, ne donne « que » sa carte (Rare+) alors que le joueur la cherche comme un objectif. Le fantasme de « trésor » n'est pas traduit en récompense distincte (pas de bonus de score, pas de monnaie, pas de fragment), ce qui désamorce sa découverte.
- **Correction** : lier la découverte de la Pépite à une récompense spécifique (ex. 1 fragment de patrimoine, ou un bonus de score sur sa fiche), ou renommer la célébration pour ne pas promettre plus que la carte.
- **Effort** : XS

---

## 4. Écart entre ce que l'appli prétend être et ce qu'elle fait

| Ce que le code/la copy suggère | Ce qui se passe vraiment | Où est la cassure |
|---|---|---|
| « Une Pépite garantie Rare ou mieux » (`home.ts:62`, `regles.ts:18`) | La Pépite est une case parmi 16 ; si elle n'est pas grattée, elle n'est jamais octroyée. Aucune garantie d'obtention. | `services/ticket.ts:639-668` + `routes/tickets.ts:299-361` |
| « Seize cases sans aucun trou » + « dix Routes communales » (`home.ts:58,62`) | Max 8 cases révélables sur 16 ; le ticket passe « Épuisé » avec la moitié scellée ; 46,7 % des 10 cases sont des communes, pas des rues. | `routes/tickets.ts:126,253,363-437` ; `services/ticket.ts:92,648` |
| « Les six poids se partagent le tirage » (page Les Raretés, `home.ts:193`) | Aucun tirage n'utilise les six poids : `CARD` = 2 paliers, `TREASURE` = 4 paliers, `TWIN` = 2 paliers. Distribution effective très différente (simulation : 43/30/19/6/2,1/0,36 %). | `services/ticket.ts:90-93` ; `shared/src/rarity.ts:34-41` |
| « La fonte des doublons » = 3 copies → carte supérieure (`home.ts:161-168`) | Dans la salle, « fonte des doublons » = 10 doubles → 1 charge bonus ; la 3:1 s'appelle « fusion »/« Fondre ». Deux règles, un même mot. | `home.ts:162-168` vs `rules.ts:122-129` ; `atelier.ts:163-176,196-210` ; `shared/atelier.ts:13` vs `melt.ts:13` |
| « L'Atelier : la fonte des doublons » est une salle de progression | 10 cartes détruites pour 1 charge de 20 min (mauvais rapport) ; 3 copies strictement identiques quasi impossibles pour communes/rues (viviers de dizaines de milliers). | `services/melt.ts:299` ; `shared/atelier.ts:13` ; `services/atelier.ts:390-407` |
| « La Planche » / « Constructeur de combos » (`content/tableau.ts:12`) | 4 cartes obligatoires dont une RÉGION (~6,7 %/ticket), aucune consommation, aucune limite de tableaux, aucun choix : calcul du max + Enregistrer. | `routes/tableaux.ts:625-650,703-708,1003-1070` ; `home.ts:120` ; `ticket.ts:638` |
| Objectif Atlas « Il vous manque N communes dans X » / complétion département 50 écus (`atlas.ts`, migration 0035) | Exige toutes les communes d'un département dont les RARE+ ne tombent qu'en Pépite à ~0,006 %/ticket pour une mythique précise -> des milliers de tickets pour 50 écus. | `completion-rewards.ts:20-72` ; `migrations/0035:23-28` ; `ticket.ts` |
| « Les cinq missions du jour » sont une routine réalisable (`rules.ts:147-155`) | « Obtenir une légendaire » ≈ 8,4 %/ticket -> ~41 % de réussite avec 6 tickets/jour ; « enregistrer un tableau » verrouillé jusqu'à la 1re région. Le bonus 5/5 et le fragment sont donc aléatoires/retardés. | `shared/quests.ts:44-50` ; `services/quests.ts:282-312` ; `ticket.ts:90-93` |
| « Le marché est actif » / récompenses en écus en abondance (`home.ts:187`, 6 480 écus de médailles) | Boutique désactivée ; seul exutoire = achats entre joueurs sur un marché vide au lancement ; aucun puits PvE. | `boutique.ts:8` ; `boutique.index.tsx:22` ; `nav-items.ts:166` ; `services/auctions.ts:429` |
| « La France se collectionne… des milliers de lieux réels » / une carte « Rue » | Une rue est un odonyme global sans commune, sans blason, sans position, absent de l'Atlas ; la fiche n'affiche que `nbCommunes`. | `services/card-detail.ts:105-115` ; `services/draw.ts:316,539` ; `services/atlas.ts:24-100` ; `0004_reference.ts:55-68` |
| Palmarès : journée remise à zéro « chaque nuit à 1 h » (`home.ts:142`) | Journée UTC (`utcDay`) = 1 h Paris en hiver, 2 h en été ; divergent des quêtes en `Europe/Paris`. | `services/palmares.ts:683` ; `push.ts:238` ; `shared/quests.ts:84-100` |
| « Les 34 869 communes » / « 34 900 » (`home.ts:91,114` vs `releve.tsx:84`) | Aucune donnée dans le dépôt ; référentiel importé à chaud depuis `geo.api.gouv.fr` ; les deux chiffres se contredisent. | `home.ts:91,114` ; `releve.tsx:84` ; `scripts/import/src/gouv.ts:3,91` |

---

## 5. Ce qui est déjà bon (à ne pas toucher)

- **Le micro-jeu du ticket par distances** : 4×4, distance de Manhattan, cases qui rayonnent, 1 carte offerte, 4 grattages, panneaux (Station +2, Belvédère voisin, Rénovation palier). C'est original, lisible, il récompense la réflexion (83 % vs 33 % de découverte) et le serveur ne fuit jamais la grille (`ticket.ts` masquage, `routes/tickets.ts` distance limitée aux cases révélées). C'est le vrai actif du produit.
- **Le barème commune/rue** : rareté intrinsèque par population INSEE (`communeRarity`, `communeScore = 100·log10(P)²`) et rareté inversée des rues (`rueRarity`, `rueScore = 3000/(1+log10(N))`), exemples testés/affichés de façon cohérente (`rarity-examples.ts`, `rarete.tsx`) ; les Pépites de région/département en éditions sont une idée claire (même région en 6 éditions).
- **La géographie des planches** : trois liens réels (région⊃département, département⊃commune, rue∈commune), vérifiés côté serveur à partir des tables de référence, multiplicateurs lisibles ×1/1,5/2,5/5, score figé à l'écriture ; le tiroir de sélection trie par compatibilité (`rankCardsByCompatibility`) — la réalisation technique est solide.
- **Le système de charges** : 6 au départ, plafond 6, +1/20 min, deux seaux (normales plafonnées + bonus hors plafond consommées d'abord), calcul de régénération idempotent et correct (`packages/shared/src/charges.ts`, `services/charges.ts`). 20 min est cohérent avec la copy. Bon rythme de session (une session = quelques tickets).
- **La découverte sans compte** : 2 tickets offerts, cartes conservées et réclamables à l'inscription, TTL 72 h (`guest-discovery.ts`, `0037_guest_discovery.ts`). C'est un bon tunnel d'acquisition ; le vrai défaut est de ne pas transformer l'essai en compréhension du puzzle (cf. P1 onboarding).
- **La vitrine et l'accueil** : titre, promesse, 4 planches exemples, explication en 4 étapes, barème, règles des salles, crédits des sources (Etalab LO 2.0, BAN, INSEE, IGN, Wikimedia) — c'est riche, structuré, et la majorité des chiffres (41 médailles, 6 480 écus, 18 régions, 101 départements, 60/30/10, 75/45/25, 50 écus/6 tickets/10 filleuls) sont **confirmés par le code** (vérifié : 41 entrées `ACHIEVEMENTS`, somme `payout` = 6 480 ; `MELT_SIZE=10`, `CRAFT_THRESHOLD=3` ; `SCRATCH_REGEN_MS=1200000` via migration 0023).
- **L'anti-triche du ticket** : `grid` et `treasure_index` ne sortent jamais dans `/current` ni dans `/scratch` (seules les cases révélées avec leur distance), verrou `forUpdate`, contrainte un seul ticket actif (`routes/tickets.ts`). Très propre.
- **La variété des systèmes de collection** : Atlas SVG avec outre-mer et objectif par département, Cadastre filtrable avec code postal, fiches cartes avec détails, partage d'image carte/Atlas, médailles (41) avec primes vérifiées, 10 secrets, archives de Palmarès, mode jour/nuit du Patrimoine : la surface de produit existe et fonctionne techniquement.
- **L'orientation accessibilité** : animations de révélation atténuées sous `prefers-reduced-motion`, son désactivé par défaut (`packages/shared/src/reveal.ts`, `preferences`), libellés de distance en `aria-label`, boutons avec `aria-label` sur les cases verrouillées — bon réflexe.

---

## 6. Ce que je n'ai pas pu vérifier

1. **Volume et fraîcheur réels des données géo** : aucun CSV/GeoJSON de référence n'est dans le dépôt ; tout est importé à la volée (`scripts/import/src/gouv.ts` → `geo.api.gouv.fr`, `ban.ts` → `data.gouv.fr`/BAN, `blasons.ts` → Wikimedia Commons/IGN WFS, `chroniques.ts` → Wikipédia/Wikidata). Impossible de confirmer les 34 869 communes, le nombre d'odonymes, la couverture outre-mer (arrondissements, communes nouvelles), la présence de blasons/contours, ni la date INSEE des populations. À mesurer : `select count(*) from ref_communes/ref_odonymes/commune_odonymes`, requêtes `/geo`.
2. **Représentativité de la simulation** : les probabilités (83 % de découverte de Pépite, 8,4 % de légendaire, 6,7 % de région, 3,96 cartes/ticket) reposent sur ma simulation Monte-Carlo locale (100 000 tickets, stratégie « déduction ») et non sur un test du dépôt ; elles dépendent des viviers réels (si certains paliers sont vides, `fallbackRarities` décale) et du comportement des joueurs. À confirmer par télémétrie.
3. **Analytics, rétention, conversion réelle** : rien dans le code ne permet de mesurer l'usage (le module `analytics.ts` existe côté web/API mais aucune donnée n'est dans le dépôt) ; impossible de dire si le taux de complétion des quêtes, la découverte de la Pépite, l'usage du marché ou le temps de session correspondent à la théorie. À mesurer par télémétrie produit.
4. **Liquidité du marché et activité sociale** : dépend du nombre de joueurs réels ; non vérifiable depuis le dépôt. À mesurer : annonces ouvertes, ventes/jour, nombre de cercles actifs, duels joués.
5. **Qualité de la fiche Monument et du rendu Atlas/outre-mer** : non revue ligne à ligne (hors game design, mais impacte la valeur perçue) ; je n'ai pas vérifié le rendu réel des SVG ni les 24 fiches monuments.
6. **Configuration réellement déployée de `game_config`** : les valeurs citées proviennent des migrations (`SCRATCH_REGEN_MS=1200000`, `MELT_SIZE=10`, `COMPLETION_*`, `WELCOME_*`, `GUEST_DISCOVERY_TICKETS=2`, `GEO_CHALLENGE_*`, `CIRCLES_ENABLED=true`), mais une base de production peut les avoir modifiées ; non lisible depuis le dépôt.
7. **Contenu et fraîcheur des chroniques / blasons** : sources externes, licences affichées via crédits mais pas vérifiées pièce par pièce.

---

## 7. Plan d'action (top 10 ordonné par impact / effort)

| # | Action | Impact | Effort |
|---|---|---|---|
| 1 | **Rendre la quête « légendaire » quotidienne réalisable** : cible « RARE ou mieux », ou garantie via Rénovation, ou découpler le bonus 5/5 + fragment de cette quête. (`shared/quests.ts:44-50`, `services/quests.ts:282-312`) | Débloque la méta quotidienne pour la majorité des jours | XS |
| 2 | **Offrir une première carte RÉGION (et le kit 4 catégories) à l'inscription / au 1er palier**, ou permettre de gagner une région ciblée par quête ; rendre « Enregistrer un tableau » conditionnel à la possession d'une région. (`routes/tableaux.ts:703-708`, `ticket.ts:638`) | Ouvre la Planche, le Palmarès et le bonus 5/5 dès J1 | S |
| 3 | **Expliquer la déduction par distances sur l'écran du ticket** (aide en 1 phrase + exemple, bilan de fin de ticket montrant la case Pépite manquée). (`tickets.$ticketId.tsx`, `regles.ts:28-31`) | Transforme la frustration du 1er ticket en maîtrise (33 % → ~83 %) | XS |
| 4 | **Corriger la copy et les probabilités affichées** : « dix cartes communes ou rues », « Pépite cachée Rare ou mieux », un seul mot par mécanique (fusion vs fonte des doubles), tableau de probabilités par type de case dans Les Raretés, compteur de communes unique/non codé en dur, heures de Palmarès alignées sur Europe/Paris. (`home.ts`, `rules.ts`, `rarete.ts`, `regles.ts`, `palmares.ts:683`) | Rétablit la confiance dans les règles et supprime les contradictions visibles | XS |
| 5 | **Rééquilibrer L'Atelier** : fonte des doubles à 5 cartes → 1 charge (ou 10 → 2 charges), et/ou supprimer la fusion 3:1 pour les viviers trop grands (communes/rues) ou la remplacer par une fusion par rareté (3 cartes de même rareté → 1 du palier supérieur). (`shared/melt.ts:13`, `shared/atelier.ts:13`, `services/melt.ts:299`, `services/atelier.ts:390-407`) | Rend une salle entière utile au lieu d'un musée | S |
| 6 | **Donner un exutoire aux écus ou acter qu'ils ne sont pas une récompense** : puits PvE à prix fixe (fragments, charges, cartes du référentiel), ou retirer les 6 480 écus de médailles / 100 écus d'accueil au profit de charges/fragments tant que la Boutique est masquée. (`boutique.ts:8`, `shared/achievements.ts`, `migrations/0033:21`) | Reconnecte la récompense monétaire à un usage | S |
| 7 | **Remplacer la complétion « tout le département » par des paliers atteignables** (1/5/10/25 communes → 5/10/25/50 écus) et aligner l'objectif Atlas + les récompenses. (`completion-rewards.ts:20-72`, `atlas.ts:1477-1530`, `migrations/0035`) | Donne une vraie courbe de progression au lieu d'un faux objectif | S |
| 8 | **Assumer la grille** : soit réduire/redessiner le ticket (grille 4×4 mais 4 actions = « 4 cases sur 16 »), soit ajouter une fin de ticket qui reveal le reste à coût réduit ou permet de garder le ticket ; renommer l'état « Épuisé » et indiquer que les cases non grattées sont perdues. (`routes/tickets.ts:418-437`, `ticket.ts:686`, `home.ts:58`) | Supprime l'impression de bug et le contenu jamais accessible | S |
| 9 | **Donner de la tension à La Planche et fermer la faille de couronne** : plafonner les tableaux soumis (ou rendre une carte engageable dans un seul tableau actif) et vérifier le verrou de couronne par combinaison de références/joueur plutôt que par signature exacte. (`routes/tableaux.ts:441-456,1003-1070`, `palmares.ts:149-160`) | Transforme le calculateur en choix et rend le Palmarès équitable | M |
| 10 | **Incarner la carte RUE** : afficher les communes/départements où elle existe (lien Atlas/Cadastre), ou redéfinir la rue comme « nom + commune » pour que la 4e échelle soit un lieu réel. (`card-detail.ts:105-115`, `atlas.ts:24-100`, `services/ticket.ts:92`) | Donne une valeur perçue et géographique à 53 % des cartes tirées | M |

*Hors top 10 mais rapide : retirer le `card` mort de la case `RENOVATION` (`ticket.ts:644`, `routes/tickets.ts:258-280`) — XS.*

---

### Réponse directe à la question posée
**D'après ce que le code implémente, ce jeu a-t-il un intérêt au-delà de la première minute ?**
Le ticket-puzzle (déduire une Pépite en 4 grattages à partir de distances) est un vrai jeu, court mais intelligent, qui mérite à lui seul la première minute — et l'on y revient avec plaisir pour la recherche d'une légendaire ou d'une région rare. Au-delà, le code empile une quinzaine de systèmes (Planche, Atlas, Palmarès, Atelier, Patrimoine, Cercles, Marché, Souhaits, Médailles, Secrets…) dont la plupart sont soit bloqués par des probabilités absurdes (première région, légendaire quotidienne, 3 copies identiques, département complet), soit sans conséquence (monnaie sans puits, monuments sans effet, Planche calculateur, rue abstraction). La boucle de motivation au-delà d'une semaine n'est pas tenue par le code : le mérite s'arrête au puzzle, et la collection repose sur des dés sans filet. En l'état : non — c'est une bonne démo de mécanique avec un méta-jeu surdimensionné et déséquilibré ; avec les points 1, 2, 3, 5, 6 et 7 du plan (tous ≤ S), il devient un jeu de collection réellement jouable sur un mois.
