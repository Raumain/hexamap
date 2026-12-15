---
objective: "P1 ajoute les défis géographiques et duels asynchrones, les cercles de cartographes, les enchères encadrées avec protection du dernier exemplaire, la fonte des doublons, la catégorie Monuments/Patrimoine avec éditions limitées et la mise en scène de la révélation, le tout prouvé par specs et E2E et livré gate verte."
status: pending
---

# Plan: P1 — Social léger, collection et événements

Source: `.docs/sessions/etude-concurrence/rapport.md` §6 (P1) et arbitrages utilisateur du 14 décembre 2026 : nouvelle catégorie Monuments/Patrimoine retenue pour les éditions limitées ; P0 livré au préalable.

## Phases

| #   | Phase                                                                 | File                         | Depends on |
| --- | --------------------------------------------------------------------- | ---------------------------- | ---------- |
| 1   | Défis du Cadastre et duels asynchrones                                | [`phase-1.md`](./phase-1.md) | none       |
| 2   | Cercles de cartographes                                               | [`phase-2.md`](./phase-2.md) | none       |
| 3   | Enchères encadrées et protection du dernier exemplaire                | [`phase-3.md`](./phase-3.md) | none       |
| 4   | Fonte des doublons                                                    | [`phase-4.md`](./phase-4.md) | 2          |
| 5   | Monuments/Patrimoine et éditions limitées                             | [`phase-5.md`](./phase-5.md) | 1, 4       |
| 6   | Mise en scène de la révélation et partage                             | [`phase-6.md`](./phase-6.md) | 1, 2, 3, 4, 5 |
| 7   | Clôture P1 : banc E2E, documentation, gate et vérification navigateur | [`phase-7.md`](./phase-7.md) | 1, 2, 3, 4, 5, 6 |

## External sources

| URL   | What it settled   |
| ----- | ----------------- |
| none  | Aucune documentation externe : les référentiels géographiques (`ref_regions`, `ref_departements`, `ref_communes` avec `path_d`, `view_box`, `population`), les amis (`friendships`), le marché (`market_listings`), le troc (`trade_offers`), l'Atelier (`atelier.ts`) et les fonctions SEO/SSR existent dans le dépôt. Le modèle de données des monuments est entièrement défini par ce plan. |

## Impact

| Category                                           | Verdict and evidence | Handled in         |
| -------------------------------------------------- | -------------------- | ------------------ |
| runtime | Aucun service externe : les défis reposent sur `ref_communes`/`ref_departements` déjà importés ; les monuments sont semés en base par migration et ne font aucun appel à Wikipédia ou Wikidata au runtime. Les récompenses passent par `currency_ledger`, `user_scratch_charges` et `game_config`. | 1, 2, 3, 4, 5 |
| regression | Élevé. Sont touchés : les catégories de cartes (`packages/db/src/schema.ts:5`, `packages/shared/src/rarity.ts`), les cartes/sélecteurs d'Atelier et de Tableau, le marché (`routes/market.ts`), le troc (`services/trade.ts`), les charges, les notifications, le profil/vitrine et la navigation. Filet : chaque phase écrit ses specs avant le code, ajoute une migration dédiée, et la phase 6 rejoue les specs existantes ; la catégorie `MONUMENT` est explicitement exclue des emplacements de Tableau, du thème, du Palmarès et de l'Atelier pour ne pas casser les invariants existants. | 1, 2, 3, 4, 5, 7 |
| architecture | Cinq migrations (0038 à 0042) et un module partagé par domaine ; les enchères introduisent un service de règlement paresseux + planificateur ; les monuments étendent le type `CardCategory` avec `MONUMENT` (poids de tirage 0, jamais tiré par un ticket standard) et ajoutent une monnaie de collection (`user_patrimoine`) bornée par des grants journaliers idempotents. Aucune dépendance nouvelle. | 1, 2, 3, 4, 5 |
| documentation | `.docs/01-architecture.md` §2 (défis, cercles, enchères, fonte, monuments), §4.2 (routes), §4.5/§4.9 (écrans) ; `.docs/02-database.md` §4.1 et §4.22+ ; `.docs/11-atelier.md` §5/§9 (fonte) ; `DESIGN_SYSTEM.md` §7/§8 (planche Monument, écrans) ; `.docs/03-active-task.md`, `.docs/08-journal.md`, `.docs/INDEX.md` régénéré. | 1, 2, 3, 4, 5, 6, 7 |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Ce plan suppose P0 et P0.5 livrés (migrations 0032 à 0037, quêtes quotidiennes, série, souhaits, complétion, parrainage progressif, découverte sans compte) | Les défis et les monuments consomment le service de quêtes, la série et les helpers P0 ; si P0 n'est pas encore sur la branche, l'agent rebase ou reprend les helpers nécessaires sans réécrire les contrats P0. |
| Numérotation des migrations : 0038 à 0042 ; prendre le prochain numéro libre si une migration a été ajoutée entre-temps | Dernière migration de référence après P0 et P0.5 : `0037_guest_discovery.ts`. |
| Tout passe par Docker et par `bun run gate` / `ci:check` | `AGENTS.md` règle 1 et règle 8 ; aucun Bun sur l'hôte. |
| Spec-first : les specs de domaine et d'API sont écrites avant le code, les specs existantes ne sont jamais relâchées | `AGENTS.md` règle 2 et `.docs/01-architecture.md` §4.8. |
| Serveur autoritaire : questions, scores, récompenses, enchères, soldes, fontes et tirages sont calculés ou vérifiés côté API | `AGENTS.md` règle 5 ; le client n'envoie que des choix ou des montants, jamais un gain. |
| Français uniquement, textes dans `apps/web/src/content/`, aucun i18n | `AGENTS.md` règle 3. |
| Toute table ou colonne commence par `.docs/02-database.md` §4, puis migration `NNNN_snake_case.ts`, `migrator.ts`, `schema.ts` | `AGENTS.md` règle 4 et `.docs/02-database.md` §8. |
| Aucun appel externe au runtime ; aucune image ou donnée monument chargée depuis un domaine tiers | `AGENTS.md` règle 7 ; les monuments sont semés localement avec crédits dans le référentiel. |
| Aucun état React pour le Canvas de grattage ; les animations respectent `prefers-reduced-motion` | `AGENTS.md` règle 6 et `.docs/01-architecture.md` §4.6. |
| Une phase se livre sur la branche `feat/p1-social-collection` (ou branches empilées), créée depuis la branche de base `docs/plans-concurrence` une fois P0 livré, sans commit ni fusion sans demande | `AGENTS.md` règle 8 et section Git. |
| La branche de base des trois phases est `docs/plans-concurrence`, créée depuis `main` ; elle porte l'étude concurrentielle et les plans P0, P1 et P2 | Demande explicite du 14 décembre 2026 : cette branche sert de point de départ aux trois phases d'implémentation, sans PR ouverte à ce stade. |
| `MONUMENT` est une catégorie de collection seule : jamais dans un Tableau, jamais dans le thème/Palmarès, jamais dans l'Atelier ou la Rénovation, jamais échangeable ni vendable | Invariants de `packages/shared/src/rarity.ts`, `tableau.ts`, `palmares-theme.ts`, `atelier.ts` et `routes/market.ts` ; cette règle est le garde-fou contre les régressions de sourcing et d'économie. |

## Decisions

| Decision   | Why   |
| ---------- | ----- |
| Le Défi du Cadastre est un quiz quotidien de 3 questions à choix multiples, déterministe par date (Europe/Paris) : `DEPARTEMENT` (commune → département), `POPULATION` (commune → valeur), `COMPARE` (la plus peuplée de deux communes) ; 2/3 bonnes réponses donnent 5 écus, 3/3 donnent 10 écus, une seule tentative par jour et par joueur | Aucune géométrie à recalculer côté client, données déjà présentes dans `ref_communes`, aucune triche possible, et un rendez-vous quotidien rapide ; le serveur recalcule les réponses depuis le référentiel. |
| Un duel asynchrone se joue entre amis acceptés : le créateur envoie ses 3 réponses en même temps qu'il défie, l'adversaire joue les mêmes questions sous 72 h, le gagnant reçoit 10 écus (égalité : aucun gain), 3 défis ouverts créés par jour maximum, aucun pari | Recrée le duel social d'Atlas Draft/Villadex sans WebSocket ni temps réel ; le serveur recalcule les deux scores, les récompenses sont un robinet borné, le refus et l'expiration sont gratuits. |
| Un cercle compte 10 membres maximum, un seul cercle par joueur, avec code d'invitation à 6 caractères ; l'objectif hebdomadaire est le nombre de références distinctes découvertes par les membres depuis le lundi 00:00 (Europe/Paris), cible 50 ; chaque membre peut réclamer 10 écus une fois la cible atteinte | Reprend les clubs d'Hexapioche en version sobre et sans chat (pas de modération temps réel en P1) ; la progression est calculée depuis `user_cards` et non stockée, ce qui évite un compteur désynchronisé. |
| Les enchères utilisent un séquestre en écus : une mise débite le compte du miseur et rembourse la mise précédente dans la même transaction ; le vendeur ne peut pas enchérir, la mise minimale est `start_price` puis `current_price + min_increment` ; toute enchère dans les 2 dernières minutes prolonge de 2 minutes ; 3 enchères actives maximum par vendeur ; le règlement est paresseux (à chaque lecture/écriture d'enchère) et par un planificateur existe déjà pour le Palmarès | Permet une place de marché vivante sans risque de solde négatif ni de double vente ; le dernier exemplaire d'une référence (`category` + `ref_code`) ne peut pas être mis aux enchères (`AUCTION_LAST_COPY_PROTECTED`), ce qui protège la collection sans changer le contrat du marché à prix fixe ni du troc existants. |
| La fonte des doublons consomme 10 exemplaires libres de la même rareté, en ne prenant que les exemplaires au-delà du premier de chaque groupe `(category, ref_code, rarity)`, hors cartes verrouillées, en tableau, en annonce, en troc ou en enchère ; elle donne 1 charge bonus, dans la limite de 2 fontes par jour, derrière `DUPLICATE_MELT_ENABLED` | Répond au trop-plein de doubles sans créer de hasard payant ni d'inflation d'écus, et sans toucher aux règles existantes de l'Atelier (3→1 déterministe) ; le coût est une charge, robinet déjà maîtrisé. |
| Les Monuments/Patrimoine ajoutent `MONUMENT` à `CardCategory` (Kysely) et à un type d'affichage `DisplayCategory`, sans étendre le `CATEGORY` partagé des 4 catégories de jeu : le tirage, les poids, le Tableau, le thème, le Palmarès et l'Atelier restent sur 4 catégories. Référentiel `ref_monuments` semé de 24 monuments français (18 régions couvertes, 4 éditions 2026 avec fenêtre 2026-01-01 → 2027-01-01), planche dédiée, acquisition par fragments (1 quand les 3 quêtes du jour sont réclamées, 1 quand le Défi du Cadastre est réussi 3/3, 1 par jour/source), 5 fragments = 1 monument actif non possédé. Les records exhaustifs `Record<CardCategory, …>` sont adaptés explicitement (draw, chronique, marché, palmarès, front) et marché/troc/enchère/Atelier/fonte/Tableau refusent `MONUMENT` | Répond à l'arbitrage utilisateur « nouvelle catégorie Monuments/Patrimoine » tout en évitant de contaminer les règles de jeu existantes ; les fragments créent un pont avec les quêtes et défis P0/P1 sans toucher au tirage des tickets. |
| Les planificateurs ne sont pas montés dans `app.ts` : `apps/api/src/index.ts` démarre déjà `startPalmaresScheduler` et `startPushScheduler` ; `startAuctionScheduler` s'ajoute au même endroit. Les routes protégées s'ajoutent dans `buildProtectedRoutes` (`apps/api/src/app.ts:66-92`) | Constat vérifié dans le dépôt ; évite un montage au mauvais endroit ou un scheduler jamais démarré. |
| Les enchères réutilisent le verrou `user_cards.locked = true` des annonces marché : marché, troc et Atelier le respectent déjà (`CARD_LOCKED`/`CARD_ENGAGED`), aucune modification de ces services n'est nécessaire pour l'engagement | Réduit la surface de régression et garantit qu'une carte en enchère ne peut pas être utilisée ailleurs ; la protection du dernier exemplaire est vérifiée à la création (`AUCTION_LAST_COPY_PROTECTED`). |
| La mise en scène de la révélation est limitée à une animation CSS de révélation (respectant `prefers-reduced-motion`) et à un retour sonore synthétisé, désactivé par défaut et mémorisé localement | Améliore le « moment de dopamine » sans ajouter d'asset lourd ni de dépendance audio ; aucun autoplay, aucun son si l'utilisateur n'a pas activé le réglage. |
| La révélation vocale, les enchères d'objets cosmétiques, le chat de cercle, les cartes achetables et tout ce qui touche à l'argent réel sont hors périmètre P1 | Respecte les arbitrages : pas de monétisation en P2, pas de casino/hasard payant ; le plan garde le social léger sans modération temps réel. |
| Le cercle inclut bien un nom, un emblème court (≤ 8 caractères/glyphe), un code d'invitation et un classement hebdomadaire des cercles (top 50 paginé) en plus de la progression et de la réclamation | Le rapport P1.I demande un emblème et un classement ; ils sont dans le contrat de la phase 2, sans chat pour limiter la modération. |
| Écarts assumés avec les lots P1.H, P1.K et P1.L du rapport : le Défi du Cadastre est un QCM déterministe (département, population, comparaison) au lieu d'un placement sur carte muette (les centres/points de clic fiables n'existent pas dans le référentiel et le QCM reste 100 % vérifiable serveur sans géométrie client) ; la fonte donne 1 charge bonus au lieu d'un ticket ou d'une carte aléatoire ou d'écus (aucun hasard, aucune création de carte, aucun robinet d'écus supplémentaire) ; les Saisons/éditions limitées se limitent à la nouvelle catégorie Monuments/Patrimoine avec fenêtres de disponibilité, et le Calendrier de l'Avent et le Grand Tour ne sont pas planifiés en P1 (le premier est un événement éditorial saisonnier, le second demanderait un moteur de campagne distinct) | Chaque écart simplifie une mécanique sans perdre l'objectif produit (défi géographique, usage des doublons, éditions limitées) et reste compatible avec les invariants existants. |
| Le lot P1.M du rapport (albums personnalisés, vitrine épinglée, cadres/titres) est livré en P2 phase 3 et non en P1 | L'arbitrage utilisateur du 14/12/2026 place « collections/albums » dans P2 ; le signaler ici évite de croire à un oubli. |
| La table `Depends on` d'un plan ne peut référencer que des sous-phases du même plan ; la dépendance inter-plans est explicite dans les Rules : P1 exige P0 livré, P2 exige P1 livré | Le validateur du skill n'accepte que `none` ou des numéros de phases antérieures ; le prérequis de lancement reste écrit noir sur blanc. |
