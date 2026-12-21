# Audit technique — Hexamap

> **Lecture prioritaire : §4 (écart entre ce que l'appli prétend être et ce qu'elle fait).**
> Audit réalisé le 18/12/2026 sur l'état courant du dépôt, sans modifier aucun fichier de code, sans installer de dépendance et sans écrire hors de `audits/01-technique.md`.
> Conventions : `FAIT VÉRIFIÉ` = lu dans le code ou observé par commande non destructive ; `INFÉRENCE` = déduit du code sans exécution ; `OPINION` = jugement d'auditeur.

---

## 0. Intention reconstituée (Étape 0)

### Ce que l'appli semble être

**FAIT VÉRIFIÉ** — Hexamap se présente comme un « Cabinet de cartographie » français, avec la promesse « La France se collectionne, case par case. » (`apps/web/src/content/home.ts:5-13`). L'écran d'entrée `/` est une vitrine publique (titre, CTA « Ouvrir le cabinet », exemples de planches Bretagne/Finistère/Quimper/Rue des Écoles) qui expose aussi les règles : ticket 4×4, 6 charges dont une toutes les 20 minutes, quatre catégories (Région, Département, Commune, Rue), tableaux à quatre emplacements avec multiplicateur, Atelier de fonte des doublons, Palmarès Jour/Semaine/Thème, médailles, parrainage, marché, Atlas (`apps/web/src/content/home.ts:10-195`, `apps/web/src/routes/index.tsx:574-593`).

**FAIT VÉRIFIÉ** — Le produit s'adresse à des joueurs francophones : collecte de lieux réels de France (18 régions, 101 départements, ~34 869 communes, rues issues de la BAN), ticket gratuit à charges, économie d'écus, marché à prix fixe et enchères, troc entre amis, cercles, quêtes quotidiennes, défis géographiques et duels, médailles, parrainage, wishlist, notifications (« Le Guichet »), palmarès, Atlas de couverture, PWA et notifications push (`apps/web/src/components/layout/nav-items.ts:36-168`, `packages/db/src/schema.ts:598-653`, `apps/web/src/content/*`).

### Boucle réelle, étape par étape

1. **Arrivée et vitrine** — `/` rend `HomePage` avec CTA principal vers `/decouverte` (ou `/releve` si session enregistrée), CTA « Reprendre la partie » si connecté (`apps/web/src/routes/index.tsx:64-101`, `routes/index.tsx:13-15`). `/home` redirige vers `/`, `/assemblage` vers `/atlas` (`apps/web/src/routes/home.tsx:8-12`, `apps/web/src/routes/assemblage.tsx:5-8`).
2. **Découverte sans compte** — `/decouverte` ouvre une session Better Auth anonyme (`signInAnonymously`, `apps/web/src/lib/guest.ts:120-134`) et affiche l'état invité : deux tickets d'essai, sans charge, TTL 24 h (`packages/db/migrations/0037_guest_discovery.ts:37-40`, `apps/api/src/services/guest-discovery.ts:174-232`). Chaque carte grattée est stockée dans `user_cards` du compte anonyme ; à l'inscription, `POST /api/v1/guest/claim` transfère les cartes puis supprime l'invité (`apps/api/src/routes/guest.ts:131-166`, `services/guest-discovery.ts:245-333`).
3. **Inscription / connexion** — `/register` crée un compte email/mot de passe + pseudo via Better Auth (`apps/web/src/routes/register.tsx:58-74`, `apps/api/src/auth.ts:75-119`), puis réclame les cartes invitées et redirige vers `/releve` (`register.tsx:37-49`).
4. **Le Relevé** — `/releve` lit le ticket actif (`GET /api/v1/tickets/current`) et le carnet (`GET /api/v1/charges`) ; « Obtenir un ticket » appelle `POST /api/v1/tickets`, qui consomme une charge (bonus avant normal) puis génère un ticket serveur dans une transaction (`apps/web/src/routes/releve.tsx:327-390`, `apps/api/src/routes/tickets.ts:448-465`).
5. **Grattage** — `/tickets/$ticketId` envoie uniquement `{ cellIndex }` à `POST /api/v1/tickets/:id/scratch` (`apps/web/src/lib/tickets.ts:73-74`, `apps/web/src/routes/tickets.$ticketId.tsx:79-82`). Le serveur verrouille le ticket (`FOR UPDATE`), vérifie statut/expiration/grattages restants/case non déjà révélée, puis applique l'effet : `STATION` +2 grattages, `BELVEDERE` révèle un voisin gratuit, `RENOVATION` arme une élévation de rareté de la prochaine carte, les cases carte créent une ligne `user_cards` avec score calculé serveur ; la réponse masque les cases non révélées et ne renvoie que la distance de pas (`apps/api/src/routes/tickets.ts:158-200,239-402,551-641`, `services/ticket.ts:185-223,246-325`). La grille stockée est `grid jsonb` + `treasure_index` (`packages/db/migrations/0003_game.ts:34-47`).
6. **Collection** — `/collection` (Le Cadastre) lit `GET /api/v1/cards` (pagination/filtres), statistiques et détail carte (`GET /api/v1/cards/:id` accessible au propriétaire, aux annonces ouvertes et aux contreparties de troc) (`apps/api/src/routes/cards.ts:195-284,285-317,318-439`).
7. **Planche (tableau)** — `/tableau` compose 4 emplacements (Région, Département, Commune, Rue) à partir de cartes possédées non verrouillées ; `GET /tableaux/preview` puis `POST /tableaux` calculent serveur les 3 liens géographiques et le score figé (`score = round(somme × multiplicateur 1/1,5/2,5/5)`), avec possibilité de réutiliser une carte dans plusieurs tableaux (`apps/api/src/routes/tableaux.ts:733-990,1003-1104`, `packages/shared/src/scoring.ts:1-54`, `packages/shared/src/tableau.ts:60-140`).
8. **Atelier** — `/atelier` liste les grappes de doublons, `POST /atelier/craft` consomme 3 exemplaires identiques libres pour produire le palier supérieur (jusqu'à Légendaire, jamais Mythique), `POST /atelier/melt` fond des doublons contre des charges bonus plafonnées par jour (`apps/api/src/routes/atelier.ts:205-314`, `services/atelier.ts:240-760`, `services/melt.ts:150-260`).
9. **Marché, enchères et troc** — `/market` liste/achète/annule des annonces à prix fixe avec grand-livre `currency_ledger` et verrous de lignes ; `/market/mine` gère ses annonces ; `/market/auctions/*` expose les enchères ; `/friends` et `/trades` portent troc et amis (`apps/api/src/routes/market.ts:328-725`, `routes/auctions.ts:164-343`, `routes/trades.ts:94-289`, `services/auctions.ts:231-710`).
10. **Salles annexes** — `/quetes` (quêtes quotidiennes), `/defis` (défi géo quotidien + duels), `/cercles`, `/patrimoine` (fragments → monuments), `/souhaits` (wishlist), `/guichet` (notifications), `/achievements` (41 médailles, catalogue `packages/shared/src/achievements.ts:59+`), `/palmares` (Jour/Semaine/Thème), `/atlas` (couverture), `/regions`, `/departements_/$code`, `/rarete`, `/regles`, `/players/$id` (vitrine publique), `/compte` (pseudo, email, mot de passe, export, suppression, parrainage), mentions légales/confidentialité (`apps/web/src/components/layout/nav-items.ts:36-168`, `apps/web/src/routes/*`, `apps/api/src/app.ts:67-146`).
11. **Boutique** — codée (packs Stripe, webhooks, `currency_ledger`) mais **désactivée côté front** (`SHOP_ENABLED = false`) : `/boutique` et `/boutique/succes` lèvent `notFound()` et la navigation filtre `/boutique` (`apps/web/src/content/boutique.ts:5-8`, `apps/web/src/routes/boutique.index.tsx:21-22`, `boutique.succes.tsx:22`, `nav-items.ts:166-168`). L'API `/shop/checkout`, `/shop/orders/:id`, `/shop/webhook` reste montée (`apps/api/src/app.ts:72,121`, `routes/shop.ts:290-423`).

### Modèles de données et règles encodées

- **Tables principales** (`packages/db/src/schema.ts:20-653`) : `user` (pseudo, currency, isAnonymous, last_seen_at), `session/account/verification/rateLimit`, `user_cards` (category, ref_code, rarity, score, source, kind, locked), `tickets` (grid jsonb, treasure_index, scrapes_remaining, renovation_pending, expires_at), `ticket_reveals` (snapshot score/ref/rarity/category + distance), `tableaux` (4 FK cartes + score figé), `market_listings`, `market_auctions`, `market_bids`, `trade_offers`, `currency_ledger`, `friendships/blocks`, `user_profiles`, `notifications`, `push_subscriptions/preferences`, `tableau_compositions`, `palmares_settlements`, `user_badges`, `user_referral_codes/referrals/referral_milestones`, `user_secrets`, `ref_chroniques`, `palmares_themes`, `user_daily_quests/bonuses/streaks`, `user_welcome_grants`, `wanted_cards`, `completion_rewards`, `guest_discovery_state/claims`, `geo_challenge_attempts`, `geo_duels`, `circles/circle_members/circle_weekly_claims`, `duplicate_melt_events`, `ref_monuments`, `user_patrimoine/grants`, référentiels `ref_regions/ref_departements/ref_communes/ref_odonymes/commune_odonymes`, `game_config`, `user_scratch_charges`, `user_achievements`.
- **Règles centrales** : poids de rareté 55/25/13/5/1,8/0,2 % (`packages/shared/src/rarity.ts:34-41`) ; poids de catégorie RUE 40, COMMUNE 35, DÉPARTEMENT 17, RÉGION 8 (`rarity.ts:58-63`) ; barème d'édition 200→3500 (`rarity.ts:43-50`) ; multiplicateur `[1, 1.5, 2.5, 5]` (`rarity.ts:52`) ; rareté commune par seuils de population et rareté rue inversée par nombre de communes (`rarity.ts:65-81`) ; formules `100 × log10(max(P,10))²`, `3000 / (1 + log10(max(N,1)))`, bonus département `round(20 × log10(max(P,10)))` (`packages/shared/src/scoring.ts:1-34`) ; composition d'un ticket = 1 Pépite (Rare+), 2 jumelés (INHABITUELLE/RARE), 3 panneaux, 10 cartes (`services/ticket.ts:90-93,628-668`) ; charges : plafond 6, régénération 1 200 000 ms via migration 0023 (`packages/db/migrations/0009_scratch_charges.ts:19-24`, `0023_scratch_regen.ts:15-19`), bonus hors plafond consommés d'abord (`services/charges.ts:149-191`).
- **Aléatoire et gains** : intégralement côté serveur. Le client n'envoie jamais de score, de prix, de rareté ni de tirage : pour le ticket uniquement `cellIndex` ; pour l'Atelier uniquement `{category, refCode, rarity}` ; pour une enchère uniquement `{amount}` ; le serveur lit le référentiel, calcule la carte, le score, les liens et le grand-livre (`apps/api/src/routes/tickets.ts:565-600,624-625`, `routes/atelier.ts:88-95,223-256`, `routes/auctions.ts:138-141,282-313`, `services/draw.ts:248-325`). En revanche le PRNG de production par défaut est `Math.random` (voir constat P2-2).

### Niveau de confiance global

| Point | Niveau | Pourquoi |
|---|---|---|
| Produit, écrans, parcours réalisables | **CLAIR** | Routes, composants, schémas et services cohérents ; correspondance copy ↔ écrans lue ligne à ligne. |
| Règles de tirage, scores, multiplicateurs, charges | **CLAIR** | Constantes et fonctions pures dans `packages/shared`, services serveur explicites, migrations de config. |
| Autorité serveur des gains | **CLAIR** | Aucun champ de gain/prix/score accepté des corps de requête ; calcul dans les services et transactions. |
| Intégrité économique (marché/troc/tableaux) | **CLAIR** (le code tranche le bug) | Les requêtes de création d'annonce et d'offre de troc ne interrogent pas `tableaux`, contrairement aux enchères. |
| Contenu réel de la base de production / performances réseau | **INDÉCHIFFRABLE** | Aucune base ni télémétrie accessible ; seul `apps/web/dist` local et le code ont été inspectés. |
| Intention produit sur la boutique, l'analytics et la rétention | **AMBIGU** | Le code porte deux récits contradictoires (front « pas encore ouvert/interdit » vs compose prod `:?` Stripe ; politique « aucune mesure » vs scripts Umami/`recorder.js`). Listé en lectures concurrentes plutôt que tranché. |

### Trous (ce que le produit devrait définir et qui n'est nulle part)

- **Traçabilité/équité des tirages** : aucune colonne de seed/version d'algorithme dans `tickets`, aucun journal de tirage exploitable au-delà des cases révélées ; `tickets` ne garde que `grid` et `treasure_index` (`schema.ts:91-101`).
- **Récupération de compte** : aucune route ni écran de réinitialisation de mot de passe (grep `reset-password|forgot|resetPassword` : seule mention en commentaire `auth.ts:95`) ; le changement d'email ne passe par aucun transport réseau réel (`lib/mailer.ts:1-12`).
- **Rétention des comptes enregistrés** : aucun job de purge/anonymisation des comptes inactifs (seul `guest-cleanup-scheduler` 72 h existe, `services/guest-cleanup-scheduler.ts:12-28`).
- **Observabilité/ops** : pas de métriques, tracing, alerting, health détaillée ; `/api/v1/health` renvoie juste `{status:'ok'}` (`app.ts:225-234`) ; pas de back-office de modération/signalement.
- **Limites d'abus** : pas de quotas/rate limiting sur `/api/v1` hors Better Auth (`auth.ts:213-230` est le seul `rateLimit` du dépôt).
- **Consentement / préférence analytics** : aucun mécanisme de refus ou d'information dans l'interface pour les scripts chargés (`analytics.ts:40-54`).
- **Paiement** : la boutique n'a pas d'issue cohérente entre front désactivé et production qui l'exige (`boutique.ts:8` vs `docker-compose.prod.yml:115-120`).

### Critique séparée (a) réalisation vs intention / état de l'art, (b) intention comme choix de produit

- **(a) Réalisation** (`OPINION` étayée par les faits ci-dessous) : l'exécution est techniquement sérieuse pour un projet solo — transactions Postgres verrouillées, schéma contraint, 44 migrations, tests d'intégration réels, validation TypeBox abondante, PWA maîtrisée. Mais l'état de l'art « prêt à produire » est contredit par un bundle initial de 894 Ko JS dominé par des SVG de monuments (`Card-*.js`), un CI qui ne construit pas la SPA ni ne joue les E2E, une incohérence d'intégrité marché/tableaux, des en-têtes de sécurité réduits à deux lignes, et des promesses légales non alignées sur le code.
- **(b) L'intention comme choix de produit** (`OPINION`) : l'ambition est très large pour un jeu de collection (ticket, marché à prix fixe, enchères, troc, atelier, fonte, cercles, duels, quêtes, parrainage, palmarès Jour/Semaine/Thème, monuments, boutique Stripe, Umami + rejeu de session). Chaque ajout multiplie les invariants croisés (une carte peut être vendue, enchérie, échangée, affichée dans un tableau, fondue, posée dans un monument...). Le code en paie déjà le prix par des trous d'intégrité (marché/troc vs tableau) et par une charge de maintenance/discovery élevée. L'intention « collection gratuite sans gain réel » (`content/legal.ts:108-110`) est de plus en tension avec la présence d'une boutique d'écus et d'un rejeu de session : soit le produit assume le service gratuit sans traqueur, soit il assume un modèle monétisé/analysé avec consentement et CGV, mais pas les deux en même temps.

---

## 1. Périmètre réellement couvert

**Zone inspectée** : l'intégralité de la structure du dépôt (arborescence, `package.json` racine et workspaces, `biome.json`, `knip.json`, `tsconfig*.json`, `.github/workflows/ci.yml`, `Dockerfile`, `compose.yml`, `docker-compose.prod.yml`, `docker-compose.dokploy.yml`, scripts `gate.sh`, `ci-check.ts`, `bootstrap.sh`, `backup.sh`, `prod-entrypoint.sh`, `docker-entrypoint.sh`). Côté applicatif : `apps/api/src` (env, app, auth, middleware, routes et services principaux, libs), `apps/web/src` (routes principales, composants carte/monuments/grille, libs api/session/guest/analytics/share, service worker, vite config, dist présent), `packages/shared/src` (rarity, scoring, tableau, analytics, achievements, seo-body, charges, reveal), `packages/db` (schéma, migrations 0003/0009/0019/0023/0037/0042 et grep global des contraintes), `packages/spec/src` (échantillon représentatif `tickets.spec.ts`, `market.spec.ts`, `trade.spec.ts`, `atelier-api.spec.ts`, `charges.spec.ts`, `geo-challenges-api.spec.ts`, `perf/atlas-load.spec.ts`, décompte global), `packages/e2e` (décompte des 42 specs Playwright et configuration générale).

**Commandes non destructives exécutées** :
- `bunx tsc --noEmit` (racine) → **exit 0**.
- `bunx @biomejs/biome check .` → **exit 0**, 37 warnings (pas d'erreur), warnings notamment `lint/style/noDescendingSpecificity` sur `apps/web/src/styles.css:933-1114`.
- `bunx knip` → **exit 0**, aucune sortie.
- `gzip -c` sur les assets de `apps/web/dist/assets` (mesures ponctuelles).
- `git ls-files`, `git show --stat 7f8074e`, `grep`/`wc` ciblés.

**Fichiers ignorés et pourquoi** :
- `packages/e2e/tests/*.spec.ts` : non exécutés (nécessitent la stack Docker/DB complète) et non lus intégralement (42 fichiers) ; seuls des décomptes et noms ont servi.
- `scripts/import/src/*` (pipeline Open Data/BAN/blasons) : non audité en détail — hors boucle de jeu à l'exécution ; seuls les appels de `bootstrap.sh` ont été lus.
- `apps/web/src/components/ui/cards/monument-art/set-*.tsx` : non lus intégralement (15 325 lignes de JSX SVG) ; leur taille et leur import statique ont été vérifiés.
- `apps/web/src/content/*`, `routes/*.tsx` : lus par extraits ciblés (copy d'entrée, règles, écran Relevé, Découverte, Boutique, compte) ; pas chaque écran secondaire ligne à ligne.
- Migrations : lues par grep de contraintes/index et quelques fichiers ciblés, pas les 44 fichiers intégralement.
- `apps/api/dist/index.js` (4,1 Mo) : présent mais non audité (artefact de build ignoré par git).
- `.env` local : vérifié comme non suivi par git ; contenu non reproduit dans ce rapport.
- `packages/spec` : suite non exécutée (pas de `TEST_DATABASE_URL` migrée fournie dans l'environnement d'audit) ; conclusions sur les tests limitées à l'inspection statique.

**Ce que je n'ai pas fait** : aucune exécution de `bun run build` (écrirait dans `dist`), aucun lancement de serveur, aucune connexion Postgres, aucun scan Semgrep/Docker, aucun `bun install`.

---

## 2. Verdict en 5 lignes max

1. **C'est un vrai jeu, complet et persistant** — pas un prototype : boucle ticket → collection → tableaux → atelier → marché/classements, auth, économie et 44 migrations, avec des tests d'intégration réels ; les tirages et gains sont **entièrement calculés côté serveur** (pas de gain falsifiable côté client).
2. **Ce n'est pas un produit fini** : c'est un **MVP/bêta avancée pré-lancement déguisée en vitrine finie** — la vitrine, les 41 médailles et les 1326 cas de test donnent l'illusion du produit fini, mais la boutique est masquée tout en étant obligatoire au démarrage prod, les mentions légales sont contradictoires avec le code (analytics, rétention), et le bundle initial est plombé par 894 Ko de JS dont 15 325 lignes d'illustrations de monuments.
3. **Le plus grave est l'intégrité économique** : une carte posée dans un tableau peut être vendue ou échangée (le marché et le troc ne consultent pas `tableaux`, contrairement aux enchères), ce qui casse l'appartenance des tableaux et la promesse « déjà verrouillée (vente en cours ou tableau) ».
4. **La sécurité de base est plutôt bonne** (schémas Elysia, env Zod, secrets non commités, CORS prod fermé, cookies Secure, webhooks signés, gardes de chemin), mais il manque le rate limiting sur `/api/v1`, un id d'enchère invalide provoquait un 500 Postgres, et les en-têtes de sécurité s'arrêtent à `nosniff` + `Referrer-Policy`.
5. **La chaîne de livraison n'est pas au niveau** : le CI ne construit pas la SPA, ne régénère pas `routeTree.gen.ts` et ne lance aucun des 42 tests Playwright ; le PRNG serveur est `Math.random` sans seed conservé, et les `catch` silencieux dans des transactions Postgres peuvent faire échouer toute l'action au lieu de l'ignorer.

---

## 3. Constats

### P1 — Bloquants / graves

#### [P1-1] Une carte posée dans un tableau peut être vendue ou échangée, contrairement aux enchères, à la fonte et aux doublons
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - `apps/api/src/routes/market.ts:429-470` : `POST /market/listings` vérifie `card.locked`, l'absence d'annonce ouverte, l'absence d'offre de troc ouverte (`findOpenOfferForCard`), puis crée l'annonce et met `locked = true`. **Aucune requête sur `tableaux`**, alors que le message d'erreur à la ligne 433 parle de « vente en cours ou tableau ».
  - `apps/api/src/services/trade.ts:450-473` et `:596-611` : `proposeTrade` et `acceptTrade` ne testent que `offered.locked || requested.locked` et les offres de troc ouvertes ; aucune lecture de `tableaux` dans tout le fichier (grep `tableaux` sur `services/trade.ts` : 0 résultat).
  - `apps/api/src/routes/tableaux.ts:632-653` : `lockWritableCards` fait un `SELECT ... FOR UPDATE`, filtre `locked = false`, mais **n'écrit jamais `locked = true`** ; la création/modification de tableau (`routes/tableaux.ts:1019-1069`, `1114-1176`) ne pose aucun verrou persistant sur les cartes.
  - Seuls écrivains de `user_cards.locked = true` : `apps/api/src/routes/market.ts:466-470` et `apps/api/src/services/auctions.ts:710`.
  - Incohérence interne : `apps/api/src/services/auctions.ts:230-262` (`isCardEngaged`) interdit explicitement une enchère sur une carte présente dans `tableaux`, et `services/melt.ts:123-131` exclut les cartes présentes dans un tableau des exemplaires libres pour la fonte.
  - `apps/api/src/services/tableaux.ts:175-190` (`loadPlayerCards`, filtre `user_id`) et `routes/tableaux.ts:909-913` (`loadOwnedCardRows`) : la lecture des tableaux revérifie la possession, donc après vente la carte disparaît du tableau du vendeur alors que la ligne `tableaux` la référence toujours et que `tableaux.score` reste figé.
- **Conséquence concrète** : un joueur peut poser une carte dans un tableau, l'annoncer au Comptoir (le verrou `locked` est posé **par l'annonce**, pas par le tableau), la vendre ; l'acheteur possède la carte, la ligne de l'ancien propriétaire continue de la référencer (`tableaux.region_card_id` etc.), l'ancien tableau devient hors acquisition dans `GET /tableaux` tout en conservant un score figé et une composition (`tableau_compositions`) éligible au Palmarès. Le troc produit le même transfert croisé. De plus, `PATCH /tableaux/:id` avec uniquement `{ name }` recharge les 4 cartes et échoue en 403 `CARD_NOT_OWNED` si l'une est verrouillée (`routes/tableaux.ts:1105-1130` + `632-653`), donc renommer un tableau devient impossible dès qu'une de ses cartes est mise en vente.
- **Correction** : refuser (409 `CARD_IN_TABLEAU` ou équivalent) la création d'annonce et la proposition/acceptation de troc d'une carte référencée dans `tableaux`, comme le fait déjà `isCardEngaged` pour les enchères ; ou, si la règle produit est qu'un tableau doit lâcher sa carte à la vente/troc, libérer explicitement les emplacements et recalculer le score dans la même transaction. Découpler aussi le renommage des cartes verrouillées.
- **Effort** : **S** (une requête `exists` partagée dans `market.ts` et `trade.ts` + tests ciblés).

#### [P1-2] Le chunk JS initial embarque 15 325 lignes d'illustrations de monuments : 894 Ko / 115 Ko gzip préchargés sur toutes les pages
**Statut : FAIT VÉRIFIÉ** (sur le build présent ; build non rejoué)

- **Preuve** :
  - `apps/web/src/components/ui/Card.tsx:7` importe statiquement `MonumentCard` ; `monument-card.tsx:8` importe statiquement `MonumentEngraving` depuis `./monument-art` ; `monument-art/index.tsx:2-65` importe les 8 modules `set-1..4` et `set-1..4-day` et les place dans deux registres statiques (`:73-130`). Total `monument-art/*.tsx` : **15 325 lignes** (`wc -l`, fichiers jusqu'à 2 764 lignes).
  - `Card` est utilisé sur la page d'accueil (`apps/web/src/routes/index.tsx:115-123`) et dans l'écran Relevé (`routes/releve.tsx:194-200`) ainsi que dans la plupart des salles.
  - Build présent : `apps/web/dist/assets/Card-DcM741Ta.js` = **894 Ko** brut (`ls -lhS`), **115 323 octets gzip** (`gzip -c | wc -c`) ; `apps/web/dist/index.html:80` contient `<link rel="modulepreload" ... href="/assets/Card-DcM741Ta.js">`, donc le navigateur télécharge et parse ce chunk dès l'entrée, avant toute navigation.
  - Autres chunks du build : `vendor-react` 401 Ko (123 Ko gz), `vendor-tanstack` 255 Ko (76 Ko gz), `index` 101 Ko (31 Ko gz), `index.css` 116 Ko (21 Ko gz), `atlas` 67 Ko.
- **Conséquence concrète** : chaque premier visiteur (mobile 3G/4G, PWA incluse) télécharge ~115 Ko gz et parse ~894 Ko de JS contenant 48 illustrations SVG de monuments (24 nuit + 24 jour) qu'il ne verra presque jamais sur son premier écran. C'est le poste dominant du temps de chargement et un gaspillage massif de bande passante et de mémoire JS. `apps/web/vite.config.ts:61` fixe `chunkSizeWarningLimit: 500` mais Vite n'échoue pas au-delà, et le build n'est pas joué en CI (constat P2-6) : la régression n'est signalée nulle part.
- **Correction** : rendre `MonumentEngraving` chargeable à la demande (`React.lazy`/import dynamique dans `MonumentCard`, éventuellement par code monument ou par set) et sortir `MonumentCard` du graphe statique de `Card` ; à défaut, découper `monument-art` par lots/route Patrimoine et ne précharger le chunk que sur `/patrimoine`, la fiche carte monument ou le tableau contenant un monument. Vérifier ensuite la taille du chunk `Card` dans un build rejoué.
- **Effort** : **S/M** (2-4 h, sans changement d'API).

#### [P1-3] La boutique est masquée côté front mais son compte Stripe est exigé au démarrage de la production ; l'API reste montée
**Statut : FAIT VÉRIFIÉ** (config/stack), conséquence prod non exécutée `INFÉRENCE`

- **Preuve** :
  - `apps/web/src/content/boutique.ts:5-8` : commentaire « la boutique dépend d'une immatriculation (SIREN) et d'un compte Stripe qui n'existent pas encore » puis `export const SHOP_ENABLED = false;`.
  - `apps/web/src/routes/boutique.index.tsx:21-22` et `boutique.succes.tsx:22` : `if (!SHOP_ENABLED) throw notFound();` ; `components/layout/nav-items.ts:166-168` retire `/boutique` de la navigation.
  - `docker-compose.prod.yml:115-120` : six variables `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` et les quatre `STRIPE_PRICE_PACK_*` déclarées avec `${VAR:?VAR est obligatoire (boutique ouverte au lancement)}` ; docker compose refuse donc de démarrer la pile de production si l'une manque.
  - L'API n'est pas conditionnée à `SHOP_ENABLED` (qui n'existe que côté web) : `apps/api/src/app.ts:72,121` monte `shopWebhookRoutes` et `shopCheckoutRoutes` ; `services/stripe-payments.ts:32-40` active la boutique dès que les variables d'environnement existent ; `routes/shop.ts:290-423` expose checkout, orders et webhook.
  - `apps/api/src/routes/shop.ts:306-322` (shop checkout) construit les URLs de retour vers `/boutique/succes` et `/boutique`, routes qui répondent aujourd'hui 404 côté SPA (`boutique.succes.tsx:22`).
- **Conséquence concrète** : dans l'état livré, deux scénarios également incohérents : (1) l'opérateur n'a pas de compte Stripe → `docker compose -f docker-compose.prod.yml up` échoue avant tout démarrage alors que la fonctionnalité est censée être « pas encore ouverte » ; (2) l'opérateur fournit les six clés → l'API accepte `POST /api/v1/shop/checkout` et peut encaisser des paiements alors que l'interface n'expose aucune boutique et que l'URL de retour Stripe pointe sur une 404. C'est une fonctionnalité codée mais jamais atteignable par le joueur, tout en bloquant le déploiement.
- **Correction** : choisir un seul état de vérité. Si la boutique est réellement fermée : rendre les six variables Stripe optionnelles dans `docker-compose.prod.yml` (comme VAPID) et laisser l'API répondre 503 `SHOP_DISABLED`, ou mieux désactiver le montage des routes shop derrière le même interrupteur ; si la boutique doit ouvrir : passer `SHOP_ENABLED` par une variable d'environnement, aligner les routes de retour et les CGV.
- **Effort** : **XS/S** (quelques lignes de compose/config).

#### [P1-4] La politique de confidentialité affirme « aucune mesure d'audience » alors que le code installe Umami et un rejeu de session sur le domaine public
**Statut : FAIT VÉRIFIÉ** (code) ; activation réelle en prod **INDÉCHIFFRABLE** (dépend du hostname servi)

- **Preuve** :
  - `apps/web/src/content/legal.ts:128` : « Ne sont pas collectés : aucune mesure d'audience, aucun traceur publicitaire. » ; `:181` : « Aucun autre traceur n'est employé : ni mesure d'audience, ni publicité, ni bouton de réseau social. Aucune bannière de consentement n'est donc nécessaire. »
  - `apps/web/src/main.tsx:12` appelle `installAnalytics()` au chargement ; `apps/web/src/lib/analytics.ts:28-29,40-53` injecte **deux** scripts externes depuis `https://stats.hexamap.fr` : `script.js` **et `recorder.js`** (rejeu de session), avec un `data-website-id` en dur (`7e7ae756-b061-483e-b979-a0d76e5710a5`).
  - `packages/shared/src/analytics.ts:27-36` restreint l'injection aux hôtes `hexamap.fr` et `www.hexamap.fr`. `apps/web/.env` n'est pas lu par le build ici ; le déploiement réel peut servir un autre domaine (`docker-compose.prod.yml:100` lit `PROD_APP_URL`), auquel cas `installAnalytics()` ne charge rien.
  - Aucune bannière ni préférence de refus n'existe dans les routes/components (grep consentement/analytics côté web : seul `track`/`installAnalytics`).
- **Conséquence concrète** : si le site est servi sur `hexamap.fr` ou `www.hexamap.fr`, les navigateurs exécutent une mesure d'audience et un rejeu de session (données de navigation, clics, formulaire éventuellement capté par le recorder selon sa configuration Umami) tout en publiant une politique qui déclare le contraire et se dispense de consentement au motif qu'aucun traceur n'existe. C'est un risque de conformité (information/consentement) et une rupture de confiance ; sur un autre domaine, la fonctionnalité analytics est du code mort.
- **Correction** : trancher le choix produit : soit retirer le chargement de `recorder.js` et `script.js` (ou les conditionner à un consentement explicite et à une mise à jour préalable de la politique), soit réécrire la section « Cookies et stockage local »/« Ce qui est collecté » et prévoir le consentement requis. Rendre l'activation dépendante d'une configuration de déploiement plutôt que d'un hostname codé en dur.
- **Effort** : **XS** pour couper les scripts / mettre à jour la copie ; **S** pour un vrai choix de consentement.

### P2 — Importants

#### [P2-1] Aucune suppression des comptes enregistrés inactifs à 6 mois malgré la promesse de la politique de confidentialité
**Statut : FAIT VÉRIFIÉ** (absence de code) / `INFÉRENCE` sur l'écart légal

- **Preuve** :
  - `apps/web/src/content/legal.ts:141` : « Le compte et les données de jeu sont supprimés six mois après la dernière connexion. Un courriel d'avertissement est adressé trente jours avant cette suppression. »
  - Seul nettoyage périodique existant : `apps/api/src/services/guest-cleanup-scheduler.ts:12-28` appelle `cleanupInactiveGuests` (`guest-discovery.ts:340-354`), qui supprime uniquement `where u."isAnonymous" = true` et dont le cutoff est 72 h (`guest-discovery.ts:13,344-351`). Aucun scheduleur ni job ne purge les comptes `isAnonymous = false` ; grep `deleteFrom('user')` / `delete from "user"` ne trouve que la suppression d'invité après claim (`guest-discovery.ts:326-330`) et le nettoyage invité (`:345-353`).
  - `apps/api/src/index.ts:3-6,14-26` ne démarre que push/palmarès/enchères/invités.
  - Aucun envoi d'avertissement 30 jours : `lib/mailer.ts` n'a aucun appel depuis un scheduler et ne fait aucun envoi réseau.
  - Publication des pages actives : `content/legal.ts:17` `LEGAL_PAGES_ENABLED = true` ; de plus l'éditeur affiche `address: 'nd'`, `phone: 'nd'`, `email: 'nd'` (`legal.ts:6-12`) sur des pages présentées comme engageantes (`legal.ts:14-16`).
- **Conséquence concrète** : les données de jeu et comptes inactifs s'accumulent indéfiniment, en contradiction avec la durée annoncée ; de plus les mentions légales publiées contiennent des coordonnées « nd » et un contact inopérant. Risque de conformité RGPD et de crédibilité.
- **Correction** : soit implémenter un job de rétention (sélection `last_seen_at < now() - 6 months`, email J-30, suppression/anonymisation transactionnelle avec trace), soit corriger la politique pour refléter la rétention réelle. Renseigner ou masquer les coordonnées éditeur avant publication.
- **Effort** : **M** (job + emails nécessitent un transport) ou **XS** pour aligner la politique.

#### [P2-2] Tirages et gains côté serveur (non falsifiables client), mais PRNG non cryptographique et non auditable ; un tirage Belvédère contourne même le RNG injectable
**Statut : FAIT VÉRIFIÉ** pour le code ; exploitation pratique `INDÉCHIFFRABLE`

- **Preuve** :
  - **Réponse à la question directe** : le client n'envoie que des index/identifiants. `POST /api/v1/tickets/:id/scratch` n'accepte que `{ cellIndex: integer 0..15 }` (`routes/tickets.ts:624-625`) et le serveur choisit la case, la rareté, le score, l'insertion `user_cards` (`routes/tickets.ts:565-600`, `services/ticket.ts:299-353`). Le tirage du ticket est dans `services/ticket.ts:631-670` (`drawCard`, `weightedCategory`, `weightedRarity`, `shuffle`). L'Atelier ne reçoit que `{category, refCode, rarity}` et calcule score/consommation côté serveur (`routes/atelier.ts:88-95,223-256`, `services/atelier.ts:680-760`). Un gain décidé côté client n'existe pas dans ce que j'ai lu.
  - **Mais** le générateur par défaut est `Math.random` : `apps/api/src/services/ticket.ts:634`, `services/draw.ts:223`, `services/guest-discovery.ts:230`, `services/monuments.ts:344`, `packages/shared/src/circles.ts:209`, `services/rng.ts:22-29`. Les routes appellent `generateTicket` / `createGuestTicket` sans injecter de `crypto` RNG (`routes/tickets.ts:463`, `services/guest-discovery.ts:230`).
  - Aucune seed/nonce n'est conservée dans `tickets` (`schema.ts:91-101`), donc aucun rejeu ni audit indépendant d'un tirage contesté n'est possible.
  - `apps/api/src/routes/tickets.ts:363-372` : `revealAdjacentBelvedere` appelle `pickIndex(candidates.length)` **sans argument `rng`**, donc utilise `Math.random` direct (`services/rng.ts:22-23`) même quand un RNG déterministe a été injecté pour le reste du ticket.
- **Conséquence concrète** : côté joueur, impossible de forger un gain en modifiant une requête (bon point). Côté exploitation, les tirages ne sont ni reproductibles ni auditables (aucune preuve en cas de litige sur une Mythique), et reposent sur un PRNG non cryptographique ; la prédictibilité pratique dépendrait d'une fuite de sorties brutes non observée ici (`INFÉRENCE`, non démontrée). Le Belvédère échappe au déterminisme des tests et aux hooks d'audit.
- **Correction** : utiliser un RNG CSPRNG (`crypto.getRandomValues`/`randomInt`) pour la production, persister par ticket un `seed`/`rng_version` (ou au moins un identifiant de tirage auditable) et passer explicitement le RNG à `pickIndex` dans `revealAdjacentBelvedere`. Garder les tests déterministes par injection.
- **Effort** : **S** (RNG + colonne seed/migration) ; **M** si l'on veut un mécanisme de preuve vérifiable.

#### [P2-3] Des `catch` silencieux à l'intérieur de transactions Postgres promettent de « ne pas faire échouer l'action » mais peuvent l'annuler entièrement
**Statut : FAIT VÉRIFIÉ** pour le motif de code ; conséquence `INFÉRENCE` (sémantique Postgres connue)

- **Preuve** :
  - `apps/api/src/services/geo-challenges.ts:560-565` : dans `submitDailyChallenge`, `try { await grantPatrimoineFragment(exec, userId, 'CHALLENGE', now); } catch { /* no-op volontaire */ }`. Or la route enveloppe tout dans `db.transaction().execute(...)` (`apps/api/src/routes/geo-challenges.ts:213-215`).
  - `apps/api/src/services/quests.ts:244-248` (`awardReferralMilestone` dans `applyDailyStreak`) et `:311-315` (`grantPatrimoineFragment` dans `applyDailyBonuses`), appelés dans la transaction de `POST /api/v1/quests/daily/:key/claim` (`routes/quests.ts:105-116`) et dans `recordQuestEvent` appelé lui-même dans des transactions (`routes/tickets.ts:593`, `routes/tableaux.ts:1051`).
  - `grantPatrimoineFragment` et `awardReferralMilestone` exécutent des écritures SQL (`services/monuments.ts:213-239`, `services/referral.ts:292+`).
  - `apps/api/src/routes/tableaux.ts:1073-1076` : `.catch(() => {})` sans aucun log sur l'attribution du palier de parrainage (`FIRST_TABLEAU`) hors transaction.
- **Conséquence concrète** : en PostgreSQL, une erreur SQL dans une transaction sans `SAVEPOINT` avorte la transaction (`25P02`) ; le `catch` JS l'avale, la fonction retourne un succès, puis le `COMMIT` échoue/rollback → l'action entière (défi du jour, réclamation de quête, ticketing) échoue en 500 alors que le commentaire affirme qu'elle reste réussie. Et si le `catch` englobe une erreur non SQL, la récompense annexe est perdue sans aucune trace. Le `.catch(() => {})` de `tableaux.ts` masque totalement un échec de parrainage.
- **Correction** : sortir les récompenses annexes de la transaction principale (nouvelle transaction après commit, ou file de retry) ou utiliser un `SAVEPOINT` explicite si l'on veut vraiment ignorer l'échec sans avorter le reste ; au minimum logger l'erreur avant de l'ignorer.
- **Effort** : **S** (déplacer les blocs ou ajouter savepoint + log).

#### [P2-4] La création d'un ticket exécute ~30 à 40 requêtes SQL séquentielles tout en tenant le verrou du carnet de charges
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - `apps/api/src/routes/tickets.ts:461-464` : dans la même transaction, `consumeCharge(trx, userId)` puis `generateTicket(trx, userId)`.
  - `apps/api/src/services/charges.ts:79-84` : `consumeCharge` verrouille la ligne `user_scratch_charges` avec `.forUpdate()` ; ce verrou est tenu pendant toute la génération.
  - `apps/api/src/services/ticket.ts:638-668` : 1 tirage Pépite, 1 `drawTwins`, 1 tirage Rénovation, puis **boucle de 10 `drawCard` séquentiels**. Chaque `drawCard` fait au moins 2 requêtes séquentielles (`count(*)` puis `select ... offset ... limit 1`) : `services/draw.ts:83-107` (région), `:111-138` (département), `:148-179` (commune avec boucle de repli), `:181-211` (rue).
  - `drawTwins` ajoute `collectGeographicTwins` (plusieurs requêtes), `shuffle`, et un repli national qui charge toutes les communes/rue éligibles (`services/ticket.ts:451-507,585-624`). `loadMaskedTicket` relit en plus le ticket deux fois (`services/ticket.ts:251-270`).
- **Conséquence concrète** : chaque clic « Obtenir un ticket » enchaîne des dizaines d'allers-retours DB dans une transaction ; le verrou sur `user_scratch_charges` reste tenu tout ce temps, ce qui sérialise les actions du même joueur et allonge la latence sur réseau DB. Le repli national peut charger des milliers de lignes en mémoire. Impact exact non mesuré ici (`INDÉCHIFFRABLE` sans benchmark).
- **Correction** : sortir la consommation de charge de la transaction longue ou la limiter à une mise à jour atomique courte ; précharger les pools par rareté par requêtes groupées/indexées (`draw_bucket` existe dans le schéma) et tirer les 10 cartes en mémoire/requêtes batch plutôt qu'en 20+ requêtes unitaires.
- **Effort** : **M** (refonte du tirage avec batch ou index).

#### [P2-5] Les identifiants d'enchères ne sont pas validés comme entiers : une chaîne arbitraire remonte une erreur Postgres (500) au lieu de 404/422
**Statut : FAIT VÉRIFIÉ** (validation), comportement DB `INFÉRENCE` — **corrigé (A8)**

- **Preuve** :
  - `apps/api/src/routes/auctions.ts:273,303,333` : `params: t.Object({ id: t.String() })` pour `GET /:id`, `POST /:id/bids`, `DELETE /:id` — aucune contrainte, contrairement aux autres routes à id.
  - `apps/api/src/services/auctions.ts:951-990` (`getAuction`), `:168` (`loadAuctionViews`, `where('ma.id', 'in', [...auctionIds])`), `:371` (`lockOpenAuctionForBid`, `where('id','=', auctionId)`), `:766,794,826` passent la chaîne telle quelle à des colonnes `bigint` (`migrations/0040_market_auctions.ts:18,36` : `market_auctions.id bigserial`, `market_bids.auction_id bigint` ; l'audit initial les disait à tort `uuid`).
  - Aucun `parseAuctionId` n'existe, contrairement à `parseDuelId` (`services/geo-challenges.ts:156-159`).
- **Conséquence concrète** : `GET /api/v1/market/auctions/abc` ou `POST /api/v1/market/auctions/abc/bids` déclenche une erreur Postgres `22P02 invalid input syntax for type bigint` non mappée → 500 générique (fuite de log/5xx) au lieu d'un 404 `AUCTION_NOT_FOUND` propre. Un id numérique démesuré déclenche `22003`.
- **Correction** : contraindre `id` à un entier numérique (`t.String({ pattern: '^[0-9]+$' })`) sur les trois routes et mapper `22P02`/`22003` en 404 `AUCTION_NOT_FOUND` uniquement sur ces routes.
- **Effort** : **XS**.

#### [P2-6] Le CI ne construit ni ne teste la SPA : ni `vite build`, ni `tsr generate`, ni les 42 tests Playwright
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - `.github/workflows/ci.yml:42-58` : seules étapes = checkout, setup Bun 1.4.4, `bun install --frozen-lockfile`, `bun run gate`.
  - `scripts/gate.sh` exécute biome, `tsc --noEmit`, `madge`, `knip`, `semgrep`, `db:prepare`, `bun test packages/spec/src --coverage`, `bun test packages/spec/perf` (`gate.sh:88-175`). Aucune ligne `build`, aucune ligne `tsr generate`, aucun appel Playwright.
  - `package.json:15` définit `build` (`bun run --cwd apps/api build && bun run --cwd apps/web build`) mais n'est jamais appelé par la gate ; `apps/web/package.json:8` : le build web est `tsr generate && tsc --noEmit && tsc -p tsconfig.sw.json && vite build`. `apps/web/package.json:10` `typecheck` lance `tsr generate` mais la gate n'appelle pas `bun run typecheck` (elle appelle `bunx tsc --noEmit` racine).
  - `packages/e2e/tests/` contient **42 fichiers `*.spec.ts`** (`ls packages/e2e/tests/*.spec.ts | wc -l`) ne tournant via aucun job CI ; `packages/e2e/package.json` a un script `test: playwright test` non invoqué.
  - `apps/web/src/routeTree.gen.ts:1-7` est généré et versionné ; un nouveau fichier de route non régénéré passerait le typecheck (le fichier n'est pas importé) mais ne serait pas routé.
- **Conséquence concrète** : un commit qui casse `vite build`, ajoute une route sans mettre à jour `routeTree.gen.ts`, casse le build du service worker ou régresse une parcours navigateur peut passer la CI verte. Le dépassement du plafond de 500 Ko (`vite.config.ts:61`) n'est qu'un warning local et n'a jamais été vu par la CI (le chunk de 894 Ko est présent dans le dist local). L'unique garde sérieuse de la gate est les specs TypeScript.
- **Correction** : ajouter à la gate/CI un job `bun run build` (ou au minimum `bun run --cwd apps/web build`), vérifier l'absence de diff sur `routeTree.gen.ts` après `tsr generate`, et brancher les specs Playwright (au moins un smoke/core-loop) sur une stack compose e2e.
- **Effort** : **S** pour le build + diff routeTree ; **M** pour intégrer Playwright en CI.

#### [P2-7] Le banc de tests ne couvre pas le couplage tableaux ↔ marché/troc, laissant passer le bug P1-1
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - La suite est réelle et sérieuse : ~1 326 occurrences de `it(` dans 92 fichiers `*.spec.ts`, avec base Postgres migrée et `app.handle` sans serveur (`packages/spec/src/tickets.spec.ts:1-16,97-143`), tests de concurrence (deux grattages, deux achats : `tickets.spec.ts:864`, `market.spec.ts:473`), et non-fuite de la grille (`tickets.spec.ts:572-606`).
  - En revanche, `packages/spec/src/market.spec.ts:301-316` ne teste que le refus d'une carte dont `locked = true`, et `packages/spec/src/trade.spec.ts:506` ne teste que l'exclusion d'une carte « engagée » dans un troc/verrou ; aucune occurrence de `tableaux`/`tabled` dans `market.spec.ts` ni `trade.spec.ts` (grep ciblé). Aucun test ne pose une carte dans un tableau puis tente `POST /market/listings` ou `POST /trades`.
  - Aucun test ne vérifie la cohérence après transfert d'une carte référencée par `tableaux` (propriétaire ≠ `tableaux.user_id`).
- **Conséquence concrète** : le scénario P1-1 (vente/troc d'une carte de tableau, score figé conservé, tableau devenu incohérent) passe toute la suite verte. La correction du bug doit être verrouillée par des cas dans `market.spec.ts` et `trade.spec.ts` (refus 409) et un test de non-incohérence `tableaux`/`user_cards`.
- **Correction** : ajouter dans `packages/spec/src/market.spec.ts` et `packages/spec/src/trade.spec.ts` les cas précis « carte utilisé dans un tableau → création d'annonce / offre de troc refusée », et dans `packages/spec/src/tableaux.spec.ts` un cas de renommage d'un tableau dont une carte est verrouillée. (Pas de demande générique de couverture.)
- **Effort** : **S** (tests ciblés sur la base existante).

#### [P2-8] Aucune limitation de débit sur `/api/v1` en dehors des routes Better Auth
**Statut : FAIT VÉRIFIÉ** (absence), impact chiffré `INDÉCHIFFRABLE`

- **Preuve** :
  - La seule configuration `rateLimit` du dépôt est celle de Better Auth (`apps/api/src/auth.ts:213-230`), qui ne s'applique qu'aux handlers Better Auth (`/api/auth/*`).
  - `apps/api/src/app.ts:186-243` monte CORS, compression, openapi, health, routes publiques et protégées sans middleware de limitation. Grep `rateLimit` dans `apps/api/src` : uniquement `auth.ts:213`.
  - Routes publiques non authentifiées coûteuses : `GET /api/v1/geo/regions`, `/geo/regions/:code`, `/geo/departements/:code` (`routes/geo.ts:113-145`), `/api/v1/players/:id` (`routes/players.ts:127-156`) ; route authentifiée à forte extraction : `GET /api/v1/cards?limit=5000` autorisé (`routes/cards.ts:203`, `:273`).
  - `/api/v1/geo/departements/:code` peut renvoyer un département dense (~900 communes ; `packages/spec/perf/atlas-load.spec.ts` tolère 512 Kio par réponse).
- **Conséquence concrète** : un client automatisé (ou une boucle de navigation) peut marteler les endpoints publics de géographie et les routes coûteuses sans plafond applicatif ; la seule protection est Better Auth pour l'authentification. Risque de coût DB/CPU et déni de service, non mesuré faute de charge réelle.
- **Correction** : ajouter un limiteur par IP/session sur les routes publiques et authentifiées (au moins par route : géographie, cards, tableaux, marché, écritures), en réutilisant éventuellement le stockage `rateLimit` existant ou un middleware Elysia ; définir des budgets distincts lecture/écriture.
- **Effort** : **M**.

#### [P2-9] Aucun parcours de récupération de mot de passe ; le changement d'email ne peut pas aboutir dans la stack de production fournie
**Statut : FAIT VÉRIFIÉ** (code/config) ; contournement ops éventuel `INDÉCHIFFRABLE`

- **Preuve** :
  - Grep `resetPassword|sendResetPassword|forgot|reset-password|mot de passe oublié` dans `apps/api/src`, `apps/web/src`, `packages/shared/src` : seule occurrence = commentaire `apps/api/src/auth.ts:94-99` (« `sendResetPassword` n'existe nulle part dans le dépôt, aucune route de réinitialisation n'est montée »). Aucun écran `/login` associé (grep `forgot` dans `routes/login.tsx` : 0).
  - `apps/api/src/services/account.ts:74-80` : `requestEmailChange` refuse (503 `EMAIL_VERIFICATION_DISABLED`) si `!mailTransportConfigured()`.
  - `apps/api/src/lib/mailer.ts:1-12,24-33,40-61` : même quand `MAIL_OUTBOX_DIR` est défini, aucun courriel n'est envoyé sur le réseau ; le message est journalisé et écrit dans un fichier JSON local (permissions 600) ; sans ce répertoire, aucun transport.
  - `apps/api/src/env.ts:83` : `MAIL_OUTBOX_DIR` est optionnel ; `docker-compose.prod.yml:88-141` ne le transmet pas (grep `MAIL_OUTBOX_DIR` : uniquement `.env.example:68` et `env.ts:83`).
  - `apps/api/src/auth.ts:100-106` : `emailVerification.sendVerificationEmail` appelle ce même `mailer`, donc enregistre le lien sans l'expédier.
- **Conséquence concrète** : un joueur qui oublie son mot de passe n'a aucun moyen de récupérer son compte (perte définitive des cartes/écus). Dans la stack prod livrée, un joueur qui tente de changer d'email reçoit 503 ; même avec `MAIL_OUTBOX_DIR` activé, il ne reçoit jamais le lien (il faudrait qu'un opérateur lise le fichier JSON sur le serveur). Le flux `emailVerified` reste inutilisable de bout en bout.
- **Correction** : brancher un vrai transport SMTP/API derrière `mailer.ts` (ou acter que le changement d'email est indisponible et retirer l'UI/route associée), ajouter un flux mot de passe oublié Better Auth (`sendResetPassword` + routes/écrans) ou documenter l'absence dans l'UI sans promettre l'inverse.
- **Effort** : **M** (transport + parcours) ; **XS** pour masquer l'action email en attendant.

### P3 — Confort / dette

#### [P3-1] Assertions TypeScript non prouvées et validation de grille incomplète
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - `apps/api/src/services/ticket.ts:109-119` : `hasCardRef` vérifie seulement `typeof card.category === 'string'`, `typeof ref_code === 'string'`, `typeof rarity === 'string'` ; `parseGrid` (`:127-145`) valide la longueur 16, la présence de `kind` dans `CELL_KINDS` et la présence d'un `card` pour les cases à carte, puis `return value as TicketCell[]` (`:144`) sans vérifier que `category ∈ {REGION, DEPARTEMENT, COMMUNE, RUE}` ni `rarity ∈ RARITY`, ni la cohérence `treasure_index`/grille. Une grille corrompue avec `category: 'MONUMENT'` passerait `parseGrid` et atteindrait `resolveCardMeta` (`services/draw.ts:326-346`, score 0) / `insertUserCard`, pouvant violer le schéma de réponse ou insérer une carte invalide.
  - Autres assertions non prouvées : `apps/api/src/routes/tableaux.ts:175` (`requireGameCardFields(row) as CardRow`), `:658-661` (`cards.region as CardRow` x4), `apps/api/src/services/palmares-archive.ts:199,223` (double cast `as unknown as Record<string,string|null>`), `apps/api/src/services/circles.ts:324` (`row.tier as CircleTierId`).
  - `biome.json:46` interdit `noExplicitAny: error` ; aucun `any` explicite hors `routeTree.gen.ts` (généré et exclu), mais les `as` restent invisibles au linter.
- **Conséquence concrète** : la garantie de type sur les frontières DB/jsonb repose sur des assertions non vérifiées à l'exécution ; le risque est faible tant que seuls les services écrivent la grille, mais il devient réel en cas de migration/altération de données ou de réutilisation de `parseGrid` sur une entrée externe (défense en profondeur). Les casts de `tableaux.ts` masquent une possible valeur `null` si `assertSlotsMatch`/`selectionOf` évoluent.
- **Correction** : valider `category` et `rarity` par listes fermées dans `parseGrid` et faire retourner un type discriminé sans cast ; remplacer les `as` de `tableaux.ts`/`palmares-archive.ts`/`circles.ts` par des gardes locales ou des schémas Zod/Kysely typés.
- **Effort** : **S**.

#### [P3-2] En-têtes de sécurité incomplets (pas de CSP, HSTS, X-Frame-Options) et OpenAPI exposé sans auth
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - `apps/api/src/static.ts:48-51` : `SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' }` seulement ; aucune `Content-Security-Policy`, `Strict-Transport-Security` ni `frame-ancestors`/`X-Frame-Options`.
  - Les réponses binaire/compressées de blasons n'incluent pas ces deux en-têtes : `apps/api/src/routes/blasons.ts:114-124` et `:171-175`.
  - `apps/api/src/app.ts:186-205` : les réponses API ne reçoivent que `x-robots-tag: noindex` (aucun en-tête de sécurité global) ; `:224` monte `openapi({ path: '/api/docs' })` sans garde, en production aussi.
  - `apps/web/src/lib/analytics.ts:47-53` charge des scripts cross-origin (stats.hexamap.fr) sans politique CSP qui restreindrait les sources.
- **Conséquence concrète** : pas de défense en profondeur contre une injection XSS (même si les échappements SEO et React sont présents), pas de protection anti-clickjacking/anti-MIME-sniffing sur `/blasons`, pas de HSTS géré par l'application ; la documentation OpenAPI complète est publique en prod. Impact réel modéré car aucune faille XSS directe n'a été trouvée.
- **Correction** : définir une CSP adaptée (self + stats.hexamap.fr uniquement si conservé, scripts inline du JSON-LD gérés par hash/nonce), ajouter `frame-ancestors 'none'`/`X-Frame-Options: DENY`, HSTS au niveau de la bordure TLS, et appliquer les en-têtes aux réponses blasons/API ; protéger `/api/docs` ou le réserver hors production.
- **Effort** : **S**.

#### [P3-3] 106 références à une documentation supprimée dans 112 fichiers source
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - `git log --oneline -5` : commit `7f8074e chore(docs): supprimer toute la documentation du dépôt` ; `git show --stat 7f8074e` supprime `.docs/*` (dont `01-architecture.md`, `02-database.md`, `05-deploiement.md`).
  - Sur disque `.docs`, `AGENTS.md`, `GATE-NOTES.md`, `ROADMAP.md`, `DESIGN_SYSTEM.md` n'existent plus (`ls -d` : No such file).
  - Pourtant `grep -rho "\.docs/"` sur `apps packages scripts` : **106 occurrences** ; 112 fichiers contiennent au moins une référence `.docs/`, `ROADMAP.md`, `DESIGN_SYSTEM.md`, `GATE-NOTES.md` ou `AGENTS.md`. Exemples : `apps/api/src/services/melt.ts:23`, `services/profile.ts:56`, `services/auctions.ts:13`, `scripts/gate.sh:150` (« voir .env / GATE-NOTES.md »).
- **Conséquence concrète** : les invariants et contrats sont expliqués par renvoi à des fichiers introuvables ; un nouvel intervenant ne peut pas vérifier les intentions sans lire le code, et certaines corrections futures risquent de casser des règles non écrites.
- **Correction** : soit restaurer une documentation minimale (ou un `docs/` versionné), soit remplacer les renvois par des commentaires autoportants ou supprimer les références mortes.
- **Effort** : **S/M** (nettoyage mécanique possible).

#### [P3-4] Fichiers monolithiques et mélange logique/rendu/audio/canvas
**Statut : FAIT VÉRIFIÉ** (tailles) ; impact maintenabilité `OPINION`

- **Preuve** :
  - `apps/web/src/routes/atlas.tsx` : **2 276 lignes** ; `apps/web/src/routes/defis.tsx` : 1 072 ; `apps/web/src/routes/card.$cardId.tsx` : 1 141 ; `apps/web/src/routes/tableau.tsx` : 941 ; `apps/api/src/routes/tableaux.ts` : **1 240 lignes** ; `apps/web/src/components/scratch-cell.tsx` : **903 lignes** (canvas 2D, rendu métal/grain, PRNG `mulberry32` `:77-86`, particules, audio `:12`, gestion pointeur) ; modules `monument-art` : 15 325 lignes dont 8 fichiers de 1 519 à 2 764 lignes.
  - `packages/spec/src/circles.spec.ts` (1 398 lignes), `tickets.spec.ts` (1 292), `geo-challenges-api.spec.ts` (1 274) sont aussi volumineux mais restent des suites de tests.
  - `routes/tableaux.ts` mélange helpers de validation, chargement de référentiels, projection, routes et schémas de réponse ; `scratch-cell.tsx` mélange moteur de rendu canvas, synthèse audio et logique de rappel.
- **Conséquence concrète** : revue et refactor risqués, re-renders/cycles plus difficiles à raisonner, tests unitaires du rendu/geste difficiles sans monter React, et `monument-art` unique responsable du bundle P1-2.
- **Correction** : extraire le moteur canvas/audio de `scratch-cell` dans des modules purs, découper les helpers de `routes/tableaux.ts` (projection/validation) dans un service, et découper `monument-art` par composant lazy ou fichier par monument.
- **Effort** : **M/L**.

#### [P3-5] Code mort / fonctionnalité orpheline : helper de suivi d'import jamais importé et masqué dans knip ; pas de route web de suivi
**Statut : FAIT VÉRIFIÉ**

- **Preuve** :
  - `apps/web/src/lib/import-status.ts` définit `importStatusQueryKey`, `fetchImportStatus`, `importStatusQueryOptions` (`:20,37-61`), mais `grep -rn "import-status" apps/web/src` ne trouve que le fichier lui-même (aucun composant/route ne l'importe).
  - `knip.json:4` : `"ignoreFiles": ["apps/web/src/lib/import-status.ts"]` — le seul fichier explicitement ignoré par l'analyse de code mort, ce qui confirme qu'il n'est pas câblé.
  - L'API expose pourtant la route protégée `GET /api/v1/import-status` (`apps/api/src/routes/import-status.ts:97`, montée dans `app.ts:120`), sans écran web correspondant.
  - Autres éléments codés mais inatteignables : la boutique (déjà P1-3) ; les routes `/home` et `/assemblage` sont volontairement des redirections (`home.tsx:8-12`, `assemblage.tsx:5-8`), donc pas du code mort.
- **Conséquence concrète** : surface de maintenance et de sécurité inutile (route `import-status` exposant des erreurs brutes réservée aux sessions ouvertes, `app.ts:118-120`), et dérive entre API et front.
- **Correction** : soit créer l'écran d'admin/suivi qui consomme ce helper (protégé par un rôle admin), soit supprimer le helper et la route API ; retirer l'exception `knip.json`.
- **Effort** : **XS** pour supprimer, **M** si un écran admin est voulu.

---

## 4. Écart entre ce que l'appli prétend être et ce qu'elle fait

> **Section à lire en premier.** Tous les faits ci-dessous sont vérifiés dans le code ; la « lecture concurrente » est conservée quand la codebase ne tranche pas.

| Ce que le code/copy suggère | Ce qui se passe vraiment | Où est la cassure |
|---|---|---|
| « Ne sont pas collectés : aucune mesure d'audience, aucun traceur publicitaire » et « Aucun autre traceur n'est employé : ni mesure d'audience… Aucune bannière de consentement n'est donc nécessaire » (`apps/web/src/content/legal.ts:128,181`) | Au démarrage, sur `hexamap.fr`/`www.hexamap.fr`, `installAnalytics()` injecte `script.js` **et `recorder.js`** (rejeu de session) depuis `stats.hexamap.fr` (`apps/web/src/main.tsx:12`, `apps/web/src/lib/analytics.ts:28-53`, `packages/shared/src/analytics.ts:27-36`). Aucun consentement/refus n'existe. | `apps/web/src/lib/analytics.ts:40-53` + `content/legal.ts:128,181`. Lecture concurrente : si le domaine déployé n'est pas `hexamap.fr`, le code ne charge rien — le déploiement réel est à vérifier. |
| « Le compte et les données de jeu sont supprimés six mois après la dernière connexion. Un courriel d'avertissement est adressé trente jours avant cette suppression. » (`legal.ts:141`) | Seul le nettoyage des invités (`isAnonymous = true`) après 72 h inactivité est programmé (`services/guest-cleanup-scheduler.ts:12-28`, `services/guest-discovery.ts:340-354`). Aucun job ni email pour les comptes enregistrés. | `apps/api/src/services/guest-cleanup-scheduler.ts:12-28` et `guest-discovery.ts:340-354` ; absence de routeur/job dans `apps/api/src/index.ts:3-26`. |
| « Mentions légales » et « Politique de confidentialité » publiées et engageantes (`legal.ts:14-17`, `LEGAL_PAGES_ENABLED = true`) | L'identité de l'éditeur est `address: 'nd'`, `phone: 'nd'`, `email: 'nd'` (`legal.ts:6-12`) ; les segments contact/éditeur affichent donc « nd » en production. | `apps/web/src/content/legal.ts:6-17`. |
| « La boutique dépend d'un SIREN et d'un compte Stripe qui n'existent pas encore » (`content/boutique.ts:5-8`) ; `/boutique` et `/boutique/succes` renvoient 404 (`boutique.index.tsx:21-22`, `boutique.succes.tsx:22`), la nav la retire (`nav-items.ts:166-168`) | `docker-compose.prod.yml:115-120` **exige les six variables Stripe au démarrage** (`:?`), sinon la pile ne démarre pas ; l'API `/api/v1/shop/checkout`, `/orders/:id`, `/webhook` est montée et active dès que les clés existent (`app.ts:72,121`, `routes/shop.ts:290-423`, `services/stripe-payments.ts:32-40`), et redirige vers des routes front 404. | `docker-compose.prod.yml:115-120` vs `apps/web/src/content/boutique.ts:5-8`. |
| « Cette carte est déjà verrouillée (vente en cours ou tableau) » (`routes/market.ts:433`) ; les enchères vérifient explicitement `tableaux` (`services/auctions.ts:230-262`) ; la fonte exclut les cartes en tableau (`services/melt.ts:123-131`) | Une carte posée dans un tableau n'a pas `locked = true` (`routes/tableaux.ts:632-653` ne pose aucun verrou persistant) ; elle peut être mise en vente au Comptoir et proposée/acceptée en troc, car ces deux flux ne consultent pas `tableaux` (`routes/market.ts:429-470`, `services/trade.ts:450-473,596-611`). Après transfert, `tableaux` garde la référence mais `GET /tableaux` la masque faute de possession (`routes/tableaux.ts:909-913`). | `routes/market.ts:429-470`, `services/trade.ts:450-473`, `routes/tableaux.ts:632-653` vs `services/auctions.ts:230-262`. |
| « Chaque case révélée annonce la distance de pas… Le serveur ne transmet jamais sa position ni le contenu des cases non révélées » (`content/regles.ts:31`) | **Promesse tenue** : `maskTicket` ne met `distance`/`kind`/`card` que pour les cases présentes dans `ticket_reveals`, les autres sont `null` (`services/ticket.ts:185-223`) ; `loadMaskedTicket` ne sélectionne pas `grid`/`treasure_index` dans la ligne renvoyée (`ticket.ts:261-270`), testé par `tickets.spec.ts:572-606`. | Non — exemple de promesse vérifiée (à préserver). |
| « Le ticket gratuit reste la seule source de cartes » / « aucun gain en argent réel » (`boutique.ts:22`, `legal.ts:108-110`) | Aucun ticket ne s'achète directement, mais la boutique achetait des écus via Stripe (code présent, UI masquée) ; les écus servent au marché/aux enchères, ce qui peut indirectement acheter des cartes et des positions au Palmarès. | `apps/api/src/routes/shop.ts`, `routes/market.ts`, `routes/auctions.ts`, `services/palmares.ts` ; l'écart est potentiel tant que la boutique est éteinte, structurel si elle est rallumée. |
| Politique « un unique cookie de session » et « préférence son stockée localement » (`legal.ts:169-181`) | Cookies/localStorage supplémentaires : cookie `hexamap_guest_claim` (HttpOnly) pour la session invité (`services/guest-discovery.ts:11,73-87`), clés de stockage pour la découverte invitée et les notes de version (`lib/guest.ts:15`, `lib/release-notes.ts`), `sessionStorage`, préférence son, etc. | `apps/web/src/content/legal.ts:169-181` vs `apps/api/src/services/guest-discovery.ts:11,73-87`, `apps/web/src/lib/guest.ts:15`. |
| « 41 médailles… 6 480 écus » (`content/home.ts:179`) et « 34 869 communes » (`content/home.ts:91`) | **Vérifié conforme pour les médailles** : `ACHIEVEMENTS.length = 41`, somme des payouts = 6480 (calculé depuis `packages/shared/src/achievements.ts`). En revanche l'écran Relevé affiche « Communes : 34 900 » (`routes/releve.tsx:84`), soit un libellé différent de la vitrine/référentiel annoncé « 34 869 ». | `apps/web/src/routes/releve.tsx:84` vs `content/home.ts:91` (incohérence cosmétique P3 non listée en constat). |

---

## 5. Ce qui est déjà bon — ce qu'il ne faut PAS toucher

- **Autorité serveur et transactions** : les révélations de tickets, scores de cartes, évaluations de tableaux, fonte/atelier, achats/ventes, enchères et soldes sont calculés et écrits côté serveur sous verrou (`forUpdate`) dans des transactions ; le client n'envoie jamais de score/prix/gain. Exemples : `apps/api/src/routes/tickets.ts:551-641`, `services/ticket.ts:148-171,299-353`, `services/charges.ts:149-191`, `routes/market.ts:515-651`, `services/auctions.ts:711-850`, `services/trade.ts:588-651`, `services/atelier.ts:680-760`.
- **Idempotence et concurrence** : index uniques partiels (`tickets_one_active_per_user`, `market_listings_open_card_idx`, `currency_ledger_purchase_uniq`, `trade_offers_*_pending_idx`), clés primaires d'idempotence, tests de concurrence (`packages/db/migrations/0003_game.ts:139`, `0006_market_relist.ts:13`, `0013_shop.ts:18`, `0017_trade_offers.ts:34-39`, `tickets.spec.ts:864`, `market.spec.ts:473`, `charges.spec.ts:398`).
- **Validation d'entrée** : quasi toutes les routes utilisent des schémas Elysia/TypeBox fermés (`additionalProperties: false` sur réponses/entrées critiques), validation Zod de l'environnement (`apps/api/src/env.ts:3-133`) avec refus de `change-me`, de `FRONTEND_URL` absent en prod et de `AUTH_COOKIE_SECURE=false` en prod ; seules exceptions repérées : params d'enchères (P2-5, corrigé par A8) et quelques corps `t.Object` sans `additionalProperties` (impact nul car Elysia ne recopie que les champs lus).
- **Auth/sessions/cookies** : Better Auth avec cookies `Secure` forcés en prod (`auth.ts:48,231-232`), scopes invité restrictifs (`middleware/auth.ts:10-34`), claim invité signé HMAC-SHA256 avec `timingSafeEqual` (`services/guest-discovery.ts:32-66`), mot de passe courant obligatoire pour changer le mot de passe (`services/account.ts:106-139`), suppression de compte avec confirmation du pseudo et mot de passe (`services/account.ts:534-579`), rate limiter Better Auth persistant en base (`auth.ts:213-230`).
- **CORS et frontière HTTP** : liste blanche stricte en production (`app.ts:54-65,206-220`), `noindex` sur toutes les réponses API (`app.ts:161-183,201-205`), gardes anti-traversée de chemin robustes (`static.ts:127-150`, `routes/blasons.ts:50-71`), refus SPA sur `/api`/`/blasons` inconnus (`static.ts:443-472`), bons ETag/Vary/compression et cache immuable des assets (`static.ts:89-105,173-235`), service worker réseau-d'abord et `NetworkOnly` sur `/api/` (`apps/web/src/sw.ts:40-85`).
- **Échappement HTML/SEO** : toutes les valeurs injectées dans `<head>`, JSON-LD et corps prérendu sont échappées (`lib/seo-html.ts:24-33,89-142`, `packages/shared/src/seo-body.ts:64-104`) ; aucun `dangerouslySetInnerHTML`/`innerHTML` dans l'application (seul `scripts/agents/dashboard.ts` l'utilise hors produit) ; requêtes SQL paramétrées via Kysely/sql tag (pas de concaténation trouvée).
- **Paiement Stripe (quand activé)** : vérification de signature asynchrone (`constructEventAsync`), corps brut préservé (`parse: 'text'`), refus des paiements non encaissés (`paymentStatus !== 'paid'`), idempotence par index partiel, écriture grand-livre + solde dans la même transaction, remboursement plafonné par le grand-livre (`routes/shop.ts:73-194,380-423`, `services/stripe-payments.ts:82-166`).
- **Base de données** : 44 migrations idempotentes pour beaucoup, contraintes `CHECK`, clés étrangères `ON DELETE`, index ciblés, données de référence non embarquées dans le front (pas de gros GeoJSON client ; `france-outline.ts` est un tracé schématique de 2 lignes), `game_config` centralise les réglages.
- **Tests** : suite d'intégration réelle conséquente (~1 326 cas, 92 fichiers) sur Postgres migré via `app.handle`, couvrant masquage, concurrence, robustesse de tirage, chargement/perf Atlas ; `bunx tsc --noEmit` et `biome check` passent au vert aujourd'hui (Biome : 37 warnings, 0 erreur) ; `knip` ne signale rien hors fichier ignoré (P3-5).
- **Copie et cohérence de jeu vérifiées** : 41 médailles / 6 480 écus exacts, poids de rareté totalisant 100, règles du ticket (4×4, 4 grattages + case offerte) implémentées dans `generateTicket`/`createTicket`.

---

## 6. Ce que je n'ai pas pu vérifier

- **Exécution des tests** : la suite `packages/spec` exige `TEST_DATABASE_URL`/Postgres migré ; je ne l'ai pas exécutée. Les tests Playwright e2e (42 fichiers) exigent la stack Docker complète et n'ont pas été joués. `semgrep`, `madge` et Docker n'ont pas été lancés. Je n'ai donc pas de rapport de couverture réel ni de preuve d'exécution verte de la gate complète (seuls `tsc`, `biome`, `knip` ont été exécutés).
- **Build frais** : `bun run build` n'a pas été joué (il écrirait dans `dist`). Les tailles de bundle mesurées viennent du `apps/web/dist` déjà présent (horodatage 18/12 11:12) ; la source a pu évoluer après ce build. L'import statique de `monument-art` depuis `Card.tsx` est vérifié dans la source actuelle, donc la cause du chunk volumineux est certaine ; le chiffre exact du prochain build peut varier.
- **Base et données de production** : état réel de `game_config`, volumes des référentiels, existence éventuelle de lignes incohérentes (ex. tableaux référençant des cartes d'un autre joueur à la suite de ventes/trocs, grilles corrompues) — non vérifiable sans accès SQL en lecture à la base de prod. Requêtes à faire : jointures `tableaux`/`user_cards` où `user_cards.user_id <> tableaux.user_id`, comptage des tableaux incomplets, etc.
- **Déploiement réel et secrets** : quelles variables sont réellement injectées en prod (notamment `PROD_APP_URL`, `MAIL_OUTBOX_DIR`, clés Stripe, `TRUSTED_PROXIES`), si le site tourne sur `hexamap.fr` (donc si l'analytics/recorder s'active vraiment), si Traefik/Dokploy est effectivement la bordure, et si les clés Stripe locales sont des clés de test. Le `.env` local non suivi n'est pas une preuve de production.
- **Performance réelle** : temps de chargement réseau, Core Web Vitals/TTI mobile, latence SQL réelle des ~30-40 requêtes de génération de ticket, charge sur `/api/v1/geo/*` et `/api/v1/cards?limit=5000` non mesurés ; le benchmark `packages/spec/perf/atlas-load.spec.ts` n'a pas été exécuté.
- **Sécurité offensive** : pas de pentest, pas de scan de dépendances/CVE (pas de réseau/installation), pas de test d'abus réel du rate limiting ou des permissions (les contrôles d'autorisation ont été lus statiquement sur les routes échantillonnées, pas chaque route).
- **Conformité juridique** : je ne me prononce pas sur la conformité légale (RGPD/consommation) ; je signale seulement les contradictions factuelles entre la copie publiée et le code.
- **Import Open Data et blasons** : non exécuté, non audité ligne à ligne ; la qualité/le degré de sanitisation des SVG servis dépend du pipeline offline `scripts/import`.
- **Autres salles UI** : les routes `cercles`, `patrimoine`, `souhaits`, `palmares`, `quetes`, `defis`, `atlas`, `compte`, `dictionnaire` n'ont été lues que par extraits/content ; des bugs d'affichage ou de logique front propres à ces salles pourraient m'échapper.

---

## 7. Plan d'action — top 10 ordonné par `impact / effort`

1. **P1-2 — Découper le chargement de `monument-art`** (retirer l'import statique `Card.tsx:7` → `MonumentCard`/`MonumentEngraving` lazy) — **effort S/M**, impact très élevé sur tous les visiteurs (~115 Ko gz et 894 Ko JS en moins au premier chargement).
2. **P1-1 — Verrouiller l'intégrité tableaux ↔ marché/troc** (refuser vente/troc d'une carte présente dans `tableaux` comme `isCardEngaged` le fait pour les enchères ; corriger le renommage des tableaux verrouillés) — **effort S**, impact élevé sur l'économie, le Palmarès et la confiance dans les collections.
3. **P1-4 — Aligner analytics et politique de confidentialité** (retirer `recorder.js`/`script.js` ou mettre en place consentement + texte conforme) — **effort XS/S**, impact légal/trust fort, quick win.
4. **P1-3 — Rendre la boutique cohérente** (variables Stripe optionnelles en prod si `SHOP_ENABLED=false`, ou activer réellement la boutique avec routes de retour et CGV) — **effort XS/S**, débloque le déploiement au lieu de l'échouer sur une fonctionnalité cachée.
5. **P2-5 — Valider `id` numérique (bigint) sur les routes d'enchères** (`routes/auctions.ts:273,303,333` + mapping 22P02/22003) — **effort XS**, supprime des 500 triviaux et des logs d'erreur Postgres.
6. **P2-3 — Corriger les `catch` silencieux en transaction** (`geo-challenges.ts:560-565`, `quests.ts:244-248,311-315`, logger `tableaux.ts:1073-1076`) — **effort S**, évite des rollbacks inexpliqués et des récompenses perdues silencieusement.
7. **P2-2 — Passer les tirages sur un RNG cryptographique + traçabilité** (CSPRNG, seed/version persisté, RNG injecté dans `revealAdjacentBelvedere`) — **effort S/M**, indispensable pour un jeu à économie et litiges de rareté.
8. **P2-4 — Réduire la génération de ticket à quelques requêtes groupées** (sortir le verrou de carnet de la génération ou batcher les tirages par rareté) — **effort M**, améliore la latence du cœur de boucle et la concurrence.
9. **P2-6 — Ajouter `bun run build` + contrôle `routeTree.gen.ts` + smoke e2e au CI** — **effort S** pour le build/routeTree, **M** pour Playwright ; empêche les régressions de bundling et de routage que le CI actuel laisse passer.
10. **P2-1 / P2-9 — Rétention des comptes et récupération d'accès** (job 6 mois + email, ou corriger la politique ; transport mail réel pour changement d'email/mot de passe oublié) — **effort M** ; à défaut, quick fix **XS** : corriger la politique et masquer l'action de changement d'email/renseigner les mentions légales.

*Juste après* : P2-7 (tests ciblés marché/troc/tableaux) et P2-8 (rate limiting) ; puis P3-1 (garde `parseGrid`/casts), P3-2 (CSP/en-têtes), P3-3 (références `.docs`), P3-5 (supprimer `import-status` orphelin), P3-4 (découpage des gros modules).
