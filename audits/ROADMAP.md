# Roadmap de correction — Hexamap

> **Date de génération** : 2026-12-18
> **État des audits utilisés** : les 4 rapports `audits/01-technique.md`, `audits/02-ui-ux.md`, `audits/03-game-design.md`, `audits/04-marketing-seo.md` (produits le 18/12/2026) ont été relus et chaque preuve a été re-vérifiée en lecture seule dans le code actuel. Aucun fichier de code n'a été modifié pendant cette étape.
> **Avertissement** : cette roadmap est un **instantané daté**. Les numéros de ligne et les tailles de bundle ont été vérifiés au 18/12/2026 sur l'état courant du dépôt ; **à re-vérifier avant d'exécuter chaque fiche** si le code a évolué depuis.
> **Contraintes transverses** :
> - **Ne pas toucher** (tous audits d'accord) : le ticket-puzzle et son masquage serveur ; l'autorité serveur sur tirages/scores ; le barème commune/rue ; le système de charges ; la PWA et le service worker ; l'architecture SEO à head injecté côté API ; le socle accessibilité du grattage (canvas DPR, pointer capture, `prefers-reduced-motion`, `<button>` + `aria-label`, safe areas, `100dvh`).
> - Les chiffres de game design issus de simulation (≈6,7 %/ticket pour une région, ≈8,4 % pour une légendaire, 83 %/33 % de découverte de la Pépite) sont des **ordres de grandeur à confirmer par télémétrie**, pas des vérités. Les fiches qui en dépendent le signalent.
> - Toute tâche touchant une probabilité, une rareté ou une règle de jeu porte la mention **`Impact joueur existant : OUI`** : elle nécessite une décision produit, pas seulement un correctif.
> - Toute tâche touchant la copie publiée et prérendue (`content/`, `seo-body`, `seo-meta`) rappelle que **le texte est aussi servi aux robots**.

---

## 1. Tableau de synthèse

| Vague | Tâches | Nombre | Effort total estimé | Définition de « vague terminée » (vérifiable) |
|---|---|---:|---|---|
| **A — avant de repartager le lien** | A1–A10 | 10 | 7 XS + 3 S | Plus aucun `'nd'` dans `legal.ts` ; contradiction analytics/confidentialité tranchée et texte prérendu aligné ; un nouveau compte possède une carte RÉGION + les 4 catégories ; l'écran de ticket explique la déduction par distances ; la quête légendaire n'est plus bloquante ; copies/labels/probabilités cohérents (grep des chaînes fautives = 0, tests de copy mis à jour) ; aucun champ de saisie < 16 px sous 768 px ; les ids d'enchères invalides renvoient 4xx et non 500 ; la pile prod démarre avec boutique fermée sans clés Stripe ; les 6 salles manquantes ont un descripteur SEO et un titre français. |
| **B — règles, argent, récupération du joueur** | B11–B23 | 13 | 10 S + 3 M | Vente/troc d'une carte présente dans un tableau refusés par test dédié (ou libération explicite testée) ; case réarmée au clavier et au pointeur après échec API ; `/decouverte` ne crée plus de session avant un clic explicite, grille avant les encarts, « Se connecter » sur `/` et liens légaux visibles ; `Sheet` a focus initial + piège de tabulation + restitution + verrou de scroll ; build frais : `Card-*.js` (art monuments) n'est plus dans le `modulepreload` initial ; Atelier rééquilibré et testé ; écus ont un exutoire ou ne sont plus promis ; complétion par paliers testée ; CI exécute `bun run build`, vérifie `routeTree.gen.ts` et un smoke e2e ; RNG CSPRNG + seed persisté + Belvédère injecté ; aucun `catch` silencieux en transaction ; rate limiting effectif (test 429) ; en-têtes CSP/HSTS/frame-ancestors et `/api/docs` protégé en prod. |
| **C — game design profond & acquisition** | C24–C34 | 11 | 3 S + 8 M | Un seul réglage « retours sonores » disponible sur ticket et `/decouverte` + repli visuel au vibreur ; grille 8/16 assumée dans la copy/état « Épuisé » (ou fin de ticket ajoutée) ; Planche avec contrainte réelle + couronne non contournable par variante ; carte RUE enrichie de lieux consultables ; vitrines joueurs soit publiques + prérendues, soit `noindex` + retirées du sitemap ; `/index.html` injecté ou redirigé, routes inconnues/codes géo/archives invalides en 404 ou `noindex` cohérent, archives prérendues ; un seul `WebSite` JSON-LD + Breadcrumb/Collection ; OG dynamiques + page partageable d'un gain ; contrastes ≥ 4,5:1, cibles ≥ 44 px, plancher typo ≥ 11 px ; génération de ticket mesurée avant/après avec requêtes groupées ; récupération de compte opérationnelle ou action retirée/masquée. |
| **D — plus tard** | D35–D36 | 2 | 2 L | Pages communes (échantillon) prérendues, liées depuis régions/départements, ajoutées à un sitemap partitionné avec index ; références `.docs` résolues ou documentation restaurée, `knip` sans `ignoreFiles`, monolithes cibles découpés (moteur canvas/audio hors `scratch-cell`, helpers de `routes/tableaux.ts` extraits, `atlas.tsx` découpé) et code mort `import-status` supprimé ou câblé. |
| **E — retours d'usage (inscription, découverte, mobile, salles)** | E37–E44 | 8 | 3 XS + 2 S + 3 M | Pseudo invalide expliqué clairement côté client et serveur ; kit 4 catégories sur le premier ticket de la découverte avant inscription, avec toutes les cases masquées à gratter ; aide de la Pépite repliée par défaut ; clic Atlas mobile sans remontée de page ; « Mes Offres » supprimée au profit d'un onglet ventes/enchères du Comptoir et des enchères depuis la fiche carte ; « Défis » retirés et fragment de patrimoine pour la 1re place du Palmarès Thème ; Cercles masqués sans suppression ; quête « Fusionner » optionnelle la première semaine après inscription. |

*Ordre de priorité conservé par défaut : A → B → C → D → E. Les dépendances réelles sont dans la section 3.*

---

## 2. Fiches de tâche

### Vague A — avant de repartager le lien

#### A1 — Renseigner les mentions légales (`nd` → coordonnées réelles)
- **Réf. audit** : `audits/04-marketing-seo.md` P1 « Mentions légales incomplètes » ; `audits/01-technique.md` P2-1.
- **Preuve re-vérifiée** : `apps/web/src/content/legal.ts:9-11` (`address: 'nd'`, `phone: 'nd'`, `email: 'nd'`) ; `:17` `LEGAL_PAGES_ENABLED = true` ; rendu `legal.ts:52-53,103,117,157` ; pages actives `apps/web/src/routes/mentions-legales.tsx:10`, `apps/web/src/routes/confidentialite.tsx:10`.
- **Ce qui est cassé** : les mentions légales et la politique de confidentialité publiées et prérendues affichent littéralement « nd » pour l'éditeur, le téléphone et le courriel, sans moyen de contact ni identification conforme.
- **Correction attendue** : renseigner les coordonnées réelles de l'éditeur dans `PUBLISHER` (ou désactiver la publication des pages tant qu'elles ne sont pas complètes), vérifier que le texte prérendu les reprend.
- **Critère d'acceptation** : `grep -n "'nd'" apps/web/src/content/legal.ts` ne retourne plus rien ; les pages `/mentions-legales` et `/confidentialite` rendues côté serveur contiennent les coordonnées ; les tests de copy/pre-render passent.
- **Effort** : XS
- **Dépendances** : aucune
- **Impact** : conformité et crédibilité immédiates ; un joueur ou un robot qui lit ces pages voit un éditeur identifiable.
- **Risque / régression possible** : snapshots/tests de texte prérendu (`seo-body`) à mettre à jour ; ne pas exposer de données personnelles non souhaitées. **Constat lié non soldé par cette fiche** : la promesse de suppression des comptes inactifs à 6 mois (`legal.ts:141`) n'a pas de job correspondant (seul l'utilisateur anonyme est purgé à 72 h) — à trancher (voir §6).
- **Décision requise ?** OUI — quelles coordonnées légales réelles publier (ou faut-il masquer les pages en attendant) ?
- **Copie publiée/prérendue** : OUI — `legal.ts` alimente aussi `packages/shared/src/seo-body.ts` servi aux robots.

#### A2 — Trancher analytics ↔ confidentialité
- **Réf. audit** : `audits/01-technique.md` P1-4 ; `audits/04-marketing-seo.md` P1 « La politique de confidentialité nie une mesure d'audience ».
- **Preuve re-vérifiée** : `apps/web/src/content/legal.ts:128,181` affirment « aucune mesure d'audience » ; `packages/shared/src/seo-body.ts:352` reprend la même phrase ; `apps/web/src/lib/analytics.ts:28-29,47-53` injecte `script.js` **et** `recorder.js` depuis `stats.hexamap.fr` ; `apps/web/src/main.tsx:6,13` appelle `installAnalytics()` ; `packages/shared/src/analytics.ts:28` restreint aux hôtes `hexamap.fr`/`www.hexamap.fr` ; aucun consentement trouvé.
- **Ce qui est cassé** : le code charge une mesure d'audience et un rejeu de session sans consentement pendant que la politique publiée déclare l'inverse et justifie l'absence de bannière.
- **Correction attendue** : choisir et appliquer une seule vérité — soit retirer `recorder.js`/`script.js` (et les événements associés) ; soit mettre à jour la politique (finalité, base légale, sous-traitant, données du rejeu), ajouter un recueil de consentement avant chargement non essentiel et aligner le texte prérendu.
- **Critère d'acceptation** : soit `analytics.ts` n'injecte plus aucun script externe (grep `recorder.js`/`script.js` = 0) ; soit un mécanisme de consentement bloque le chargement par défaut et `legal.ts` + `seo-body.ts:352` décrivent la mesure réelle ; test/pre-render de `/confidentialite` cohérent.
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : supprime un risque de conformité et une contradiction de confiance ; conditionne la CSP de B23.
- **Risque / régression possible** : perte des événements `signup`/`card_share`/`atlas_share` si on retire ; cache/de l'injection côté client du collecteur ; décision juridique externe à valider.
- **Décision requise ?** OUI — mesure d'audience conservée avec consentement/politique réécrite, ou retirée ?
- **Copie publiée/prérendue** : OUI — `legal.ts` et `seo-body.ts:352` sont servis aux robots sur `/confidentialite`.

#### A3 — Garantir une carte RÉGION et le kit 4 catégories à l'inscription ; rendre « Enregistrer un tableau » conditionnel
- **Réf. audit** : `audits/03-game-design.md` P0 « La Planche ... verrouillée par un tirage à ~6,7 %/ticket ».
- **Preuve re-vérifiée** : `apps/api/src/services/ticket.ts:90-93` (`CARD_CATEGORIES = ['COMMUNE', 'RUE']`, pas de RÉGION hors Pépite) ; `:638-640` seule la Pépite tire `weightedCategory` ; `packages/shared/src/rarity.ts:62` `REGION: 8` ; `apps/api/src/routes/tableaux.ts:625-629,1091-1094` exigent 4 cartes distinctes dont `regionCardId` ; `apps/api/src/services/welcome.ts:84-100` ne crédite qu'écus + charges ; aucun cadeau/quête/fallback n'offre de RÉGION (`ticket.ts:585-608` ne complète qu'en COMMUNE/RUE).
- **Ce qui est cassé** : un nouveau joueur n'a aucune voie garantie vers une carte RÉGION, donc ne peut ni créer de Planche, ni valider la quête quotidienne « Enregistrer un tableau », ni atteindre le bonus 5/5 ; ~6,7 %/ticket est une simulation à confirmer par télémétrie.
- **Correction attendue** : offrir au premier palier d'onboarding / cadeau d'accueil une carte RÉGION et de quoi couvrir les 4 catégories (ou une quête de première semaine ciblée) ; rendre la quête « Enregistrer un tableau » conditionnelle à la possession d'une RÉGION.
- **Critère d'acceptation** : test d'intégration : un compte neuf reçoit au moins une carte RÉGION et au moins une carte de chaque catégorie ; peut créer un tableau ; la quête « Enregistrer un tableau » n'est pas proposée/imposée sans région ; aucun contournement du tirage serveur.
- **Effort** : S
- **Dépendances** : A5 (mêmes fichiers `shared/quests.ts`/`services/quests.ts`, à sérialiser)
- **Impact** : ouvre la Planche, le Palmarès et la méta quotidienne dès le premier jour.
- **Risque / régression possible** : économie des cartes et des quêtes modifiée ; prévoir migration/attribution rétroactive ou non ; tests de quêtes ; chiffre de rareté à re-mesurer par télémétrie.
- **Décision requise ?** OUI — quelles cartes sont offertes, à quel palier, et faut-il rattraper les comptes existants ?
- **Impact joueur existant** : OUI — cadeau de cartes et règle de quête modifiés.

#### A4 — Expliquer la déduction par distances sur l'écran du ticket + bilan de la Pépite manquée
- **Réf. audit** : `audits/03-game-design.md` P1 « Onboarding : le cœur du jeu ... n'est expliqué ni montré sur l'écran de ticket ».
- **Preuve re-vérifiée** : `apps/web/src/routes/tickets.$ticketId.tsx:667-671` et `:576-577` n'affichent que « N pas » ; `apps/web/src/content/tickets.ts:100-108` ne donne que les libellés de distance ; `apps/web/src/components/revealed-cell.tsx:64-69` affiche le badge ; l'explication n'existe que dans `apps/web/src/content/regles.ts:27-32` et `packages/shared/src/seo-body.ts:239-243`.
- **Ce qui est cassé** : le joueur ne découvre pas sur l'écran de jeu que la distance de Manhattan permet de localiser la Pépite ; la simulation (~33 % au hasard vs ~83 % avec déduction) est un ordre de grandeur à confirmer par télémétrie.
- **Correction attendue** : ajouter sur l'écran de ticket une aide courte (phrase + exemple visuel) expliquant comment recouper les distances ; au bilan du ticket, montrer la case de la Pépite manquée pour transformer l'échec en apprentissage.
- **Critère d'acceptation** : l'écran `/tickets/$ticketId` affiche l'aide avant/avec la grille ; le bilan affiche le résultat de la Pépite (gagnée ou localisation manquée) ; test de rendu/texte ; pas de fuite de position avant révélation.
- **Effort** : XS
- **Dépendances** : aucune (compatible avec A3 et C25)
- **Impact** : transforme l'incompréhension des premières minutes en maîtrise du vrai micro-jeu.
- **Risque / régression possible** : surcharge visuelle mobile ; ne jamais divulguer la position de la Pépite dans une réponse/API avant grattage ; copy à décliner aussi dans `content/tickets.ts`.
- **Décision requise ?** NON (sauf arbitrage de formulation).
- **Impact joueur existant** : NON (aide d'onboarding, pas de changement de règle).

#### A5 — Quête quotidienne « légendaire » → « RARE ou mieux » ou découpler le bonus 5/5
- **Réf. audit** : `audits/03-game-design.md` P1 « La quête quotidienne « Obtenir une légendaire » est une loterie qui bloque le bonus 5/5 et le fragment ».
- **Preuve re-vérifiée** : `packages/shared/src/quests.ts:45-50` (`FIND_LEGENDAIRE`, cible 1, toujours dans `DAILY_QUESTS`) ; `apps/api/src/services/quests.ts:282` `allClaimed` exige les 5 quêtes ; `:284-306` bonus écus ; `:308-315` fragment Patrimoine.
- **Ce qui est cassé** : une quête quotidienne dépend d'un tirage estimé à ~8,4 %/ticket (simulation à confirmer par télémétrie), ce qui empêche plus de la moitié des jours le bonus 5/5 et le fragment même pour un joueur régulier.
- **Correction attendue** : changer la cible en « RARE ou mieux », ou garantir une légendaire via Rénovation, ou découpler le bonus 5/5 et le fragment de cette quête ; décider aussi du sort des récompenses.
- **Critère d'acceptation** : test : la quête quotidienne est réalisable avec une carte RARE+ (ou la règle décidée) ; le bonus 5/5 n'est plus conditionné à un tirage légendaire non garanti ; copie de `/quetes` et `shared/quests.ts` alignées ; télémétrie ajoutée pour mesurer le taux de complétion réel.
- **Effort** : XS
- **Dépendances** : aucune (à exécuter avant A3)
- **Impact** : rend la méta quotidienne crédible et récompense la régularité plutôt que la loterie.
- **Risque / régression possible** : économie des quêtes/bonus modifiée ; tests de quêtes et snapshots ; ne pas casser les streaks.
- **Décision requise ?** OUI — nouvelle cible de la quête et sort du bonus 5/5/fragment ?
- **Impact joueur existant** : OUI — règle de quête et récompenses quotidiennes modifiées.

#### A6 — Corriger les copies qui mentent (communes/rues, Pépite, fusion/fonte, 34 869, probabilités, heure Palmarès)
- **Réf. audit** : `audits/03-game-design.md` P1 « poids de rareté affichés », P2 « dix Routes communales », P2 « Pépite garantie », P2 « Fonte », P3 « comptage de communes », P3 « fuseau ».
- **Preuve re-vérifiée** :
  - `apps/web/src/content/home.ts:62` « dix Routes communales » et « Pépite garantie Rare ou mieux » ; reprises `content/regles.ts:18` et `packages/shared/src/seo-body.ts:133,230` ;
  - `content/rarete.ts:22` et `home.ts:193` « Les six poids se partagent le tirage » ; `seo-body.ts:301` ; or `services/ticket.ts:90-93` + `services/draw.ts:49-64` renormalisent par sous-ensemble (Pépite : RARE/EPIQUE/LEGENDAIRE/MYTHIQUE ; CARD : COMMUNE/INHABITUELLE ; TWIN : INHABITUELLE/RARE) ;
  - `home.ts:162` « La fonte des doublons » pour le craft 3:1, alors que `content/atelier.ts:184` et `content/rules.ts:129,244` disent « Fusion » et que `content/atelier.ts:197`/`content/rules.ts:123` réservent « Fonte des doublons » au melt 10:1 ;
  - `home.ts:91,114` et `seo-body.ts:143` « 34 869 » vs `apps/web/src/routes/releve.tsx:84` « 34 900 » ; test `packages/spec/src/seo-body.spec.ts:206-207` verrouille 34 869 et interdit 34 900 ;
  - `apps/api/src/services/palmares.ts:683,740` `utcDay(now)` vs `packages/shared/src/quests.ts:87-99` `parisDayKey` et `services/melt.ts:84` (`Europe/Paris`) ; `home.ts:142,147` annonce 1 h du matin.
- **Ce qui est cassé** : plusieurs textes publiés contredisent le code réel (contenu des cases, probabilités, nom des mécaniques, compteurs, fuseau horaire).
- **Correction attendue** : réécrire les passages fautifs sur la base du code existant : « dix cartes communes ou rues (Peu commune au mieux) », « une Pépite Rare ou mieux se cache dans chaque grille », un seul verbe par mécanique, afficher la distribution réellement tirée par type de case (avec mention « simulation/à confirmer » si chiffres), source unique pour le nombre de communes, aligner Palmarès sur Europe/Paris (ou corriger la copie). Mettre à jour les snapshots/tests de copy et pré-rendu.
- **Critère d'acceptation** : grep des chaînes fautives (`dix Routes communales`, `six poids se partagent`, `34 900`, `utcDay` non aligné) = 0 ou remplacées ; tests `seo-body.spec.ts` mis à jour ; les pages `/`, `/regles`, `/rarete`, `/releve` affichent les mêmes chiffres ; test de changement de jour UTC/CEST.
- **Effort** : S
- **Dépendances** : aucune (à coordonner avec A5 pour la copie des quêtes et A4 pour le ticket)
- **Impact** : rétablit la confiance dans les règles et supprime des contradictions visibles entre vitrine, règles et jeu.
- **Risque / régression possible** : copie présente dans plusieurs bundles/test snapshots ; ne pas modifier les règles de tirage sans décision (voir « Décision requise »).
- **Décision requise ?** NON pour aligner les textes sur le code ; OUI si vous préférez au contraire modifier les règles de tirage pour que les six poids s'appliquent réellement (impact joueur existant).
- **Copie publiée/prérendue** : OUI — `home.ts`, `regles.ts`, `rarete.ts`, `seo-body.ts` sont servis aux robots (vitrine, règles, raretés, pages géo).

#### A7 — Champs de saisie ≥ 16 px sous 768 px
- **Réf. audit** : `audits/02-ui-ux.md` P1-4.
- **Preuve re-vérifiée** : `apps/web/src/components/text-field.tsx:25` `text-[15px]` ; `routes/compte.tsx:508` `text-[15px]` ; `routes/friends.tsx:193` `text-[15px]` ; `components/account/secrets-section.tsx:117` `text-[15px]` ; `routes/collection.tsx:302`, `routes/market.index.tsx:49`, `routes/market.mine.tsx:49`, `components/card-picker.tsx:30` `text-[13px]`.
- **Ce qui est cassé** : sur iOS, un champ < 16 px déclenche le zoom automatique au focus et décale la mise en page à chaque saisie/filtre.
- **Correction attendue** : porter la taille de police de tous les champs, textarea et filtres à 16 px minimum sous 768 px (ou partout), sans `maximum-scale=1`.
- **Critère d'acceptation** : grep des `text-[13px]`/`text-[15px]` sur les inputs/filters cités = 0 ; contrôle visuel iOS/375 px sans zoom ; tests de style éventuels mis à jour.
- **Effort** : XS
- **Dépendances** : aucune
- **Impact** : supprime un irritant mobile majeur sur tous les formulaires et filtres.
- **Risque / régression possible** : léger changement de hauteur/largeur des filtres ; vérifier les grilles mobiles.
- **Décision requise ?** NON

#### A8 — Valider les ids d'enchères numériques (bigint)
- **Réf. audit** : `audits/01-technique.md` P2-5.
- **Preuve re-vérifiée** : `apps/api/src/routes/auctions.ts:273,303,333` déclarent `params: t.Object({ id: t.String() })` sans contrainte ; le schéma réel est `market_auctions.id bigserial` et `market_bids.auction_id bigint` (`packages/db/migrations/0040_market_auctions.ts:18,36`), alors que le body à `:129` valide `userCardId` (une carte) en `format: 'uuid'` — l'audit initial confondait l'id d'enchère avec un UUID.
- **Ce qui est cassé** : `GET /api/v1/market/auctions/abc`, `POST /:id/bids` ou `DELETE /:id` passent la chaîne à des colonnes `bigint` Postgres → erreur 22P02 non mappée, donc 500 générique au lieu de 404/422.
- **Correction attendue** : contraindre `id` à un entier numérique (`t.String({ pattern: '^[0-9]+$' })`) sur les trois routes ; mapper les erreurs Postgres `22P02` et `22003` (dépassement `bigint`) en 404 `AUCTION_NOT_FOUND` sur ces trois routes uniquement.
- **Critère d'acceptation** : tests : GET/POST/DELETE avec un id non numérique retournent 400/422 ou 404, jamais 500 ; un id numérique inexistant ou démesuré retourne 404 `AUCTION_NOT_FOUND` ; lint, typecheck et gate verts.
- **Effort** : XS
- **Dépendances** : aucune
- **Impact** : supprime des 500 triviaux, du bruit de logs et une petite surface d'erreur non maîtrisée.
- **Risque / régression possible** : format d'erreur de validation Elysia à vérifier côté client (`auctions` UI) ; tests existants d'enchères.
- **Décision requise ?** NON

#### A9 — Cohérence boutique : Stripe optionnel en compose si `SHOP_ENABLED=false`
- **Réf. audit** : `audits/01-technique.md` P1-3 ; `audits/03-game-design.md` P1 « Les écus n'ont plus d'exutoire ».
- **Preuve re-vérifiée** : `apps/web/src/content/boutique.ts:8` `SHOP_ENABLED = false` ; `apps/web/src/routes/boutique.index.tsx:22` et `boutique.succes.tsx:22` `notFound()` ; `docker-compose.prod.yml:115-120` exige six variables Stripe (`:?`) ; `apps/api/src/app.ts:72,121` monte les routes shop ; `apps/api/src/routes/shop.ts:265,280,303,386-387` renvoient 503 `SHOP_DISABLED` sans clés.
- **Ce qui est cassé** : la production refuse de démarrer si les clés Stripe manquent, alors que la boutique est masquée côté front et que les routes de retour `/boutique/succes` sont en 404 ; si les clés sont fournies, l'API peut accepter des paiements sans interface ni retour valide.
- **Correction attendue** : si la boutique reste fermée, rendre les six variables Stripe optionnelles en prod et laisser l'API en 503/route non montée ; si la boutique doit ouvrir, activer l'UI (`SHOP_ENABLED` piloté par configuration), aligner les routes de retour et les CGV.
- **Critère d'acceptation** : `docker compose -f docker-compose.prod.yml config` (ou équivalent) ne requiert plus les clés Stripe quand la boutique est fermée ; un appel checkout sans clés répond 503/404 ; ou si ouverte : `/boutique` et `/boutique/succes` répondent et le flux de test Stripe se termine.
- **Effort** : XS
- **Dépendances** : aucune
- **Impact** : débloque le déploiement et clarifie l'état réel de la monétisation.
- **Risque / régression possible** : configuration de déploiement/Dokploy ; ne pas laisser des routes shop publiques inutiles en prod ; tests compose.
- **Décision requise ?** OUI — boutique fermée (Stripe optionnel) ou ouverte (synchroniser front, API, CGV et retours) ?
- **Copie publiée/prérendue** : NON (routes privées/404).

#### A10 — Ajouter les 6 salles manquantes à `SEO_PAGES`
- **Réf. audit** : `audits/04-marketing-seo.md` P2 « Six salles de navigation affichent « Page introuvable — Hexamap » comme titre ».
- **Preuve re-vérifiée** : `packages/shared/src/seo-meta.ts:34-214` ne contient ni `/atelier`, `/quetes`, `/defis`, `/cercles`, `/patrimoine`, `/souhaits` ; `apps/web/src/lib/seo.ts:112-115` retourne `noindexHead({ title: 'Page introuvable — Hexamap' })` pour tout chemin inconnu ; les six salles sont dans `apps/web/src/components/layout/nav-items.ts:78-120` et les fichiers de route existent.
- **Ce qui est cassé** : un joueur connecté qui ouvre l'Atelier, les Quêtes, les Défis, les Cercles, le Patrimoine ou les Souhaits voit « Page introuvable — Hexamap » dans l'onglet et l'historique ; le serveur sert un titre de marque générique `noindex`.
- **Correction attendue** : ajouter les six descripteurs dans `SEO_PAGES` en `indexable: false` avec leurs titres français (mêmes conventions que les autres salles derrière session) ; aligner côté serveur et client.
- **Critère d'acceptation** : test sur `SEO_PAGES` : chaque route de `nav-items.ts` possède un descripteur ; visiter les six salles affiche le bon `<title>` et `noindex` ; aucun titre « Page introuvable » pour ces routes.
- **Effort** : XS
- **Dépendances** : aucune
- **Impact** : corrige titres/historique pour tous les joueurs connectés et supprime une incohérence serveur/client.
- **Risque / régression possible** : ajouter des titres avec accents (échappement HTML déjà en place) ; vérifier que `noindex` reste posé (salles privées) ; tests SEO existants.
- **Décision requise ?** NON
- **Copie publiée/prérendue** : OUI — `seo-meta.ts` alimente le `<head>` servi par l'API (à servir en `noindex`).

### Vague B — règles, argent, récupération du joueur

#### B11 — Verrouiller l'intégrité tableaux ↔ marché/troc (+ tests ciblés)
- **Réf. audit** : `audits/01-technique.md` P1-1 et P2-7.
- **Preuve re-vérifiée** : `apps/api/src/routes/market.ts:429,448,466-470` ne vérifie que `card.locked` et les offres de troc ouvertes, aucune requête `tableaux` ; `apps/api/src/services/trade.ts:450-456,605-611` idem ; `apps/api/src/routes/tableaux.ts:632-653` `lockWritableCards` fait `forUpdate` sans poser `locked=true`, insertion `:1035-1047` sans verrou ; en revanche `apps/api/src/services/auctions.ts:250-262` et `apps/api/src/services/melt.ts:128-131,231-234` excluent déjà les cartes présentes dans `tableaux` ; tests `packages/spec/src/market.spec.ts:301-308` et `trade.spec.ts:289-294,332` ne couvrent que `locked`, aucune occurrence de tableau.
- **Ce qui est cassé** : une carte engagée dans un tableau peut être mise en vente ou échangée ; après transfert, la ligne `tableaux` référence encore l'ancien propriétaire et garde un score figé, tandis que le tableau disparaît de l'affichage du vendeur ; renommer un tableau dont une carte est verrouillée échoue aussi (audit `routes/tableaux.ts:1105-1130`, à re-vérifier lors de l'exécution).
- **Correction attendue** : dans la même règle que les enchères/la fonte, refuser (409 dédié) la création d'annonce et la proposition/acceptation de troc d'une carte présente dans `tableaux` ; ou, si la règle produit est que le tableau libère sa carte, libérer explicitement les emplacements et recalculer le score dans la même transaction ; découpler le renommage du verrouillage des cartes. Ajouter les cas de test correspondants dans `market.spec.ts`, `trade.spec.ts` et un test de cohérence `tableaux`/`user_cards`.
- **Critère d'acceptation** : tests : carte utilisée dans un tableau → `POST /market/listings` et `POST /trades` refusés avec le code décidé, aucune ligne d'annonce/offre créée ; si transfert autorisé, `tableaux` et scores restent cohérents ; renommer un tableau avec carte verrouillée reste possible ; la suite spec passe.
- **Effort** : S
- **Dépendances** : aucune (précède C26)
- **Impact** : protège l'appartenance des collections, l'intégrité des scores et la confiance dans le marché/les classements.
- **Risque / régression possible** : données existantes déjà incohérentes à auditer en prod (requête proposée dans l'audit technique §6) ; impact sur la liquidité du marché ; décider le comportement exact (refus vs libération).
- **Décision requise ?** OUI — interdire vente/troc d'une carte de tableau (409) ou libérer l'emplacement à la vente ? -> On autorise mais on avertit avant que la carte est utilisé dans un tableau
- **Impact joueur existant** : OUI — règle de possession/vente des cartes modifiée.

#### B12 — Réarmer la case et réautoriser le clavier après échec de grattage
- **Réf. audit** : `audits/02-ui-ux.md` P1-3.
- **Preuve re-vérifiée** : `apps/web/src/components/scratch-cell.tsx:63-69` n'a pas de prop de reset/onError ; `:689-694` `dissolveAndReveal` pose `firedRef.current = true` puis appelle `onReveal` ; `:768-773` seul le pointeur réarme ; `:846-852` clavier fait `if (firedRef.current) return;` ; `apps/web/src/routes/tickets.$ticketId.tsx:97-99` et `routes/decouverte.tsx:853-854` ne font que supprimer l'index de l'ensemble côté route.
- **Ce qui est cassé** : sur erreur API, la case est visuellement vide, l'erreur s'affiche, mais le composant reste `firedRef = true` ; au clavier elle est définitivement inerte et au doigt il faut retoucher sans indication.
- **Correction attendue** : exposer un mécanisme d'échec/reset qui remet `firedRef` à faux et restaure le canvas (métal + débris) ; traiter le clavier comme le pointeur (réarmer puis révéler) ; utiliser le mapping d'erreur dédié au ticket.
- **Critère d'acceptation** : test/comportement : simuler un échec de `scratch` → la case reste réactivable au pointeur et à Entrée/Espace, sans rechargement ; aucun état visuel vide bloqué.
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : répare une impasse d'accessibilité et rend l'erreur réseau récupérable.
- **Risque / régression possible** : état du canvas/particules après reset ; éviter double requête ; vérifier aussi le flux `/decouverte`.
- **Décision requise ?** NON

#### B13 — Retour explicite sur `/decouverte` (grille au premier écran, vrai bouton, « Se connecter » sur `/`, liens légaux)
- **Réf. audit** : `audits/02-ui-ux.md` P1-1, P1-2, P2-11, P2-12.
- **Preuve re-vérifiée** : `apps/web/src/routes/decouverte.tsx:865-871` ouvre une session anonyme dans un `useEffect` ; `:873-879` crée le premier ticket automatiquement ; `:153-158` le bouton `startCta` n'apparaît qu'en cas d'erreur (`content/decouverte.ts:13` « Essayer gratuitement ») ; `:635-668` rend `<header>` puis `<DiscoveryHighlights />` puis la grille ; `routes/index.tsx:46-62` `HomeHeader` n'a aucun lien `/login` ; `:79-91` pied de `DecouverteShell` sans liens légaux ; `components/layout/app-shell.tsx:114-121` court-circuite la coquille sur `/` et `/decouverte`.
- **Ce qui est cassé** : arriver sur `/decouverte` crée un compte anonyme/cookie et un ticket sans clic ni information ; sur mobile la grille est sous les encarts de promesse ; la vitrine n'offre pas de connexion et la page où un cookie est posé n'a pas les liens légaux.
- **Correction attendue** : rendre le démarrage explicite (bouton réellement rendu) et ne créer la session qu'au clic ; remonter la grille au-dessus des encarts (ou premier écran) ; ajouter « Se connecter » dans l'en-tête de `/` ; ajouter les liens légaux au pied de `/decouverte`.
- **Critère d'acceptation** : premier visiteur de `/decouverte` sans clic → aucune session anonyme/cookie créé ; clic sur le bouton → session + ticket ; ordre DOM mobile : grille avant `DiscoveryHighlights` ; `HomeHeader` contient un lien `/login` ; `DecouverteShell` contient les liens mentions/confidentialité ; tests e2e mis à jour (voir contradiction §5 sur le choix auto/explicite).
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : réduit le temps avant le premier geste et supprime la création de compte silencieuse ; raccourcit le retour des joueurs existants.
- **Risque / régression possible** : les tests e2e/spec peuvent supposer l'auto-start ; le texte est prérendu et annonce deux tickets ; la vitrine longue fait l'objet d'une contradiction d'audit (§5).
- **Décision requise ?** OUI — confirmer le passage en essai explicite (vs auto-start actuel) et le sort de la vitrine longue. -> Oui confirmer le passage et remonter la grille
- **Copie publiée/prérendue** : OUI — `content/decouverte.ts` et le corps prérendu `/decouverte` (`packages/shared/src/seo-body.ts:190-218`) sont servis aux robots.

#### B14 — Focus trap + focus initial + verrou de scroll dans `Sheet`
- **Réf. audit** : `audits/02-ui-ux.md` P1-5.
- **Preuve re-vérifiée** : `apps/web/src/components/ui/sheet.tsx:193-198` seul écouteur clavier (Échap) ; `:307-308` `role="dialog" aria-modal="true"` ; `:290-326` aucun `inert`, piège de Tab, sauvegarde/restauration du focus ni verrou `overflow` du body ; le motif existe déjà dans `apps/web/src/components/welcome-gift-dialog.tsx:83-97,122-160,173-179`.
- **Ce qui est cassé** : ouvrir `MoreSheet`, le détail d'une case (`RevealedCellModal`) ou la célébration de Pépite laisse le focus derrière la modale et permet de tabuler dans la page masquée ; le fond défile sous la feuille sur mobile.
- **Correction attendue** : centraliser dans `Sheet` le focus initial, le piège de Tab/Shift+Tab, la restitution du focus et le verrou de scroll (option pour le dialogue de bienvenue déjà pourvu), puis l'utiliser pour `MoreSheet`, `RevealedCellModal` et la célébration.
- **Critère d'acceptation** : test clavier : ouverture → focus sur le premier élément focusable, Tab boucle dans la modale, Échap/fermeture restitue le focus à l'élément déclencheur ; `document.body` ne défile pas sous la modale ; tests existants du dialogue de bienvenue passent.
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : accessibilité clavier/lecteur d'écran et confort mobile sur toutes les modales.
- **Risque / régression possible** : gestes tactiles de la feuille (glissement bas), modales imbriquées, `OverlayPortal` ; ne pas casser le dialogue de bienvenue.
- **Décision requise ?** NON

#### B15 — Sortir `monument-art` du bundle initial (lazy)
- **Réf. audit** : `audits/01-technique.md` P1-2 ; `audits/04-marketing-seo.md` P2 « Poids du chargement initial ».
- **Preuve re-vérifiée** : `apps/web/src/components/ui/Card.tsx:7` importe statiquement `MonumentCard` ; `components/ui/cards/monument-card.tsx:8` importe `MonumentEngraving` ; `components/ui/cards/monument-art/index.tsx:2-65` importe statiquement les 8 sets (`set-1..4` et `set-1..4-day`) ; total mesuré **15 564 lignes** (index 196 + 8 sets + monument-card 239) ; build présent : `apps/web/dist/assets/Card-DcM741Ta.js` = **914 859 octets**, préchargé dans `apps/web/dist/index.html:80` (build antérieur aux sources, cf. §4).
- **Ce qui est cassé** : chaque premier visiteur télécharge et parse le chunk contenant les illustrations de 24 monuments (jour/nuit) et le composant `Card` sur toutes les routes, alors que ces illustrations ne servent qu'aux cartes monuments/Patrimoine.
- **Correction attendue** : rendre `MonumentEngraving`/`MonumentCard` chargeable à la demande (import dynamique par set/monument) et sortir `MonumentCard` du graphe statique de `Card` ; ne précharger le chunk monuments que sur les routes/fiches qui en ont besoin. Vérifier par un build frais (cf. B19).
- **Critère d'acceptation** : build frais : `apps/web/dist/index.html` ne contient plus de `modulepreload` vers le chunk monuments/`Card` lourd ; charger `/` ou `/regions/...` ne télécharge pas les sets de monuments avant ouverture d'une carte monument ; taille du chunk initial mesurée avant/après (pas de seuil arbitraire tant que le budget n'est pas fixé) ; rendu des cartes monuments avec fallback de chargement.
- **Effort** : S
- **Dépendances** : aucune (B19 recommandé pour automatiser la mesure)
- **Impact** : allège le premier chargement mobile et améliore LCP/INP potentiels ; débloque les ajouts visuels demandés ailleurs.
- **Risque / régression possible** : flash/CLS au chargement d'une carte monument, suspense/erreur réseau, tests visuels, chunk `Card` partagé avec d'autres usages ; vérifier que le lazy ne recrée pas les 8 sets en mémoire.
- **Décision requise ?** NON
- **Copie publiée/prérendue** : NON

#### B16 — Rééquilibrer l'Atelier
- **Réf. audit** : `audits/03-game-design.md` P1 « L'Atelier est économiquement mort ».
- **Preuve re-vérifiée** : `packages/shared/src/melt.ts:13` `MELT_SIZE = 10` ; `apps/api/src/services/melt.ts:294,299` crédite `1` charge ; `packages/shared/src/atelier.ts:13` `CRAFT_THRESHOLD = 3` ; `apps/api/src/services/atelier.ts:397-399` exige le même `category` + `ref_code` + `rarity` pour fusionner.
- **Ce qui est cassé** : la fonte détruit 10 cartes pour une charge de 20 minutes (troc très défavorable) et la fusion 3:1 est quasi impossible sur les viviers immenses de communes/rues ; la salle est en pratique morte pour l'essentiel du parcours.
- **Correction attendue** : décider et appliquer un rééquilibrage : inverser le rapport de fonte (ex. 5 doubles → 1 charge ou 10 → 2 charges, plafond journalier à revoir), limiter/redéfinir la fusion aux catégories où le vivier le permet ou fusionner les deux mécaniques ; afficher un motif chiffré quand une action est impossible.
- **Critère d'acceptation** : tests des nouveaux seuils/rendements et du plafond ; une fusion 3:1 reste refusée si non éligible avec message clair ; copie `/atelier` et `/regles` alignée ; coût/bénéfice expliqué.
- **Effort** : S
- **Dépendances** : aucune (à coordonner avec A6 sur les noms fusion/fonte)
- **Impact** : rend une salle entière utile au lieu d'un musée ; redonne un usage aux doublons.
- **Risque / régression possible** : économie des charges et des cartes modifiée ; migration des événements de fonte ; abus si ratio trop généreux ; tests d'atelier/melt.
- **Décision requise ?** OUI — nouveaux seuils de fonte/fusion et plafond journalier ? -> la salle n'est pas morte en prod, les joueurs s'en servent pour fusionner leur carte, propose moi un équilibrage 
- **Impact joueur existant** : OUI — règles de fusion et de fonte modifiées.

#### B17 — Exutoire aux écus ou retirer la monnaie trompeuse
- **Réf. audit** : `audits/03-game-design.md` P1 « Les écus n'ont plus d'exutoire ».
- **Preuve re-vérifiée** : `apps/web/src/content/boutique.ts:8` `SHOP_ENABLED = false` ; crédits d'écus dans `services/quests.ts:80-93`, `welcome.ts:84-98`, `achievements.ts:365-377`, `completion-rewards.ts:232-241`, `secrets.ts:280-294`, `circles.ts:713-722`, `referral.ts:241-256,335-344`, `geo-challenges.ts:420-430`, `palmares-settlement.ts:74-88` ; seuls débits : marché joueur `routes/market.ts:532` et enchères `services/auctions.ts:429` ; aucun puits PvE.
- **Ce qui est cassé** : depuis la fermeture de la Boutique, les écus (dont 100 à l'accueil, 6 480 via médailles) n'ont aucun usage hors marché entre joueurs, qui est vide au lancement.
- **Correction attendue** : soit créer un puits non marchand à prix fixe (fragments, charges, cartes/références) ; soit assumer que la monnaie est secondaire et retirer les promesses de gains d'écus (médailles/quêtes) ou masquer le solde tant qu'aucun achat n'existe.
- **Critère d'acceptation** : si puits : parcours d'achat testé et débit du grand-livre ; si retrait : plus de récompense en écus trompeuse et copie/soldes cohérents ; tests de récompenses mis à jour.
- **Effort** : M
- **Dépendances** : A9 (décision boutique fermée/ouverte)
- **Impact** : reconnecte la récompense monétaire à un usage concret et supprime une promesse vide.
- **Risque / régression possible** : équilibre économique (création de valeur, inflation), migration des soldes existants, tests de médailles/quetes.
- **Décision requise ?** OUI — puits PvE à créer ou retirer la monnaie des récompenses ? (si Boutique rouverte, ce puits peut être la Boutique) -> La boutique servait à acheter des écus donc je ne vois pas le rapport. Les joueurs dépenses leurs écus en achetant des cartes à d'autres joueurs et en gagne grâce aux quetes, médailles, ventes. On laisse comme ça
- **Impact joueur existant** : OUI — économie/récompenses modifiées.

#### B18 — Complétion par paliers (1/5/10/25 communes)
- **Réf. audit** : `audits/03-game-design.md` P1 « Les objectifs de complétion ... sont mathématiquement irréalistes ».
- **Preuve re-vérifiée** : `apps/api/src/services/completion-rewards.ts:37-39` ne compte que `category = 'COMMUNE'` ; `:67,72` exige `owned_communes = total_communes` ; `packages/db/migrations/0035_completion_rewards.ts:23-25` `COMPLETION_DEPARTMENT_ECUS = 50`, `COMPLETION_REGION_ECUS = 250` ; objectif Atlas `apps/web/src/content/atlas.ts:93-101` et `apps/web/src/routes/atlas.tsx:1506-1523` « Il vous manque N communes dans X ».
- **Ce qui est cassé** : « toutes les communes d'un département » (dont des MYTHIQUE à ~0,006 %/ticket simulé, à confirmer par télémétrie) pour 50 écus est un faux objectif, impraticable et décourageant.
- **Correction attendue** : remplacer la complétion unique par des paliers atteignables (1/5/10/25 communes ou seuils décidés → 5/10/25/50 écus), aligner le compteur et les textes Atlas, décider si le palier « toutes » est conservé comme titre rare re-tarifé.
- **Critère d'acceptation** : tests : posséder 1/5/10/25 communes débloque les paliers et crédite les écus correspondants une seule fois ; le compteur Atlas affiche le prochain palier ; aucun test/copy n'annonce un objectif impossible sans le dire.
- **Effort** : S
- **Dépendances** : A3 (logique de quête/onboarding liée) ; A6 pour la copie
- **Impact** : donne une vraie courbe de progression géographique au lieu d'un objectif mort.
- **Risque / régression possible** : récompenses déjà versées (idempotence), équilibre des écus (lié à B17), migration des paliers, snapshots Atlas.
- **Décision requise ?** OUI — quels paliers/seuils et quels montants, et que faire de la complétion totale ? -> fait des palliers de pourcentage de complétion
- **Impact joueur existant** : OUI — barème de récompenses de complétion modifié.

#### B19 — CI : `bun run build` + diff `routeTree.gen.ts` + smoke e2e
- **Réf. audit** : `audits/01-technique.md` P2-6 ; `audits/04-marketing-seo.md` P3 « build dist antérieur ».
- **Preuve re-vérifiée** : `.github/workflows/ci.yml:42-58` n'exécute que `checkout`, `setup-bun`, `bun install --frozen-lockfile`, `bun run gate` ; `scripts/gate.sh:107-175` = biome, tsc, madge, knip, semgrep, db:prepare, tests spec/perf, aucun `build` web, aucun `tsr generate`, aucun Playwright ; `packages/e2e/tests/*.spec.ts` = 42 fichiers ; `apps/web/dist/index.html` daté 2026-12-18 11:12 alors que 78 fichiers sources sont plus récents (jusqu'à 22:51).
- **Ce qui est cassé** : une casse de `vite build`, une route ajoutée sans `routeTree.gen.ts` régénéré ou une régression de parcours navigateur peut passer la CI verte ; le build local présent est déjà antérieur aux sources.
- **Correction attendue** : ajouter à la CI/gate un `bun run build` (au minimum build web), un contrôle d'absence de diff sur `routeTree.gen.ts` après génération, et au moins un smoke e2e Playwright sur le parcours cœur (stack compose e2e) ; si le build est produit en CI, refuser un dist antérieur aux sources.
- **Critère d'acceptation** : une PR qui casse le build ou oublie `routeTree.gen.ts` échoue en CI ; le smoke e2e tourne dans le job ; le build CI est vert sur la branche de correction ; le dist livré provient du dernier build.
- **Effort** : M
- **Dépendances** : aucune (B15 utilisera ce build pour vérifier le chunk)
- **Impact** : empêche les régressions de bundling/routage/E2E et garantit que le dist testé correspond aux sources.
- **Risque / régression possible** : temps de CI et coût Docker/Playwright ; flakiness e2e ; secrets/DB de test ; ne pas rendre la gate inutilisable localement.
- **Décision requise ?** OUI — accepte-t-on le coût CI d'un smoke Playwright (et quelle profondeur de stack) ? -> non rajoute pas les tests playwright
- **Copie publiée/prérendue** : NON (infrastructure).

#### B20 — RNG cryptographique + seed persisté + RNG injecté dans Belvédère
- **Réf. audit** : `audits/01-technique.md` P2-2.
- **Preuve re-vérifiée** : `apps/api/src/services/rng.ts:22,29,51` défauts `Math.random` ; `services/ticket.ts:634` `generateTicket(..., rng = Math.random)` ; `services/draw.ts:223` `drawCard(..., rng = Math.random)` ; `services/guest-discovery.ts:230` passe `Math.random` ; `services/monuments.ts:344` ; `packages/shared/src/circles.ts:209` ; `apps/api/src/routes/tickets.ts:363-367` `revealAdjacentBelvedere` appelle `pickIndex(candidates.length)` sans `rng` (ligne 367) ; `:462-463` `generateTicket(trx, userId)` sans rng ; `packages/db/src/schema.ts:91-101` `tickets` n'a pas de colonne `seed` (seul `GeoDuelTable.seed` existe).
- **Ce qui est cassé** : les tirages de production reposent sur un PRNG non cryptographique et non reproductible/auditable (aucune seed conservée), et le Belvédère contourne le RNG injecté.
- **Correction attendue** : utiliser un CSPRNG en production, persister par ticket une seed/version d'algorithme (ou identifiant de tirage auditable), injecter explicitement le RNG partout y compris `revealAdjacentBelvedere`, garder l'injection déterministe pour les tests.
- **Critère d'acceptation** : migration de colonne seed/version ; grep des `Math.random` dans les chemins de tirage de production = 0 (hors tests) ; test avec RNG stub vérifie que le Belvédère l'utilise aussi ; un tirage enregistré est rejouable à partir de la seed (si mécanisme de preuve retenu).
- **Effort** : S
- **Dépendances** : aucune (B20 précède C33 sur les mêmes fichiers)
- **Impact** : équité et auditabilité des tirages, base pour litiges/transparence ; pas de falsification client (déjà acquise).
- **Risque / régression possible** : migration et tests existants qui supposent la reproductibilité via rng injecté ; aucun changement de distribution attendu mais à vérifier ; ne pas exposer de seed permettant de prédire les tirages futurs.
- **Décision requise ?** NON pour CSPRNG ; OUI si vous voulez exposer publiquement un mécanisme de preuve/seed auditable.
- **Impact joueur existant** : OUI (coché) — mécanique d'aléatoire touchée, même à distribution inchangée.

#### B21 — `catch` silencieux en transaction → savepoint ou hors transaction + log
- **Réf. audit** : `audits/01-technique.md` P2-3.
- **Preuve re-vérifiée** : `apps/api/src/services/geo-challenges.ts:561-565` `try { await grantPatrimoineFragment(exec, ...) } catch { /* no-op */ }` dans `submitDailyChallenge` sur l'`exec` de transaction ; `services/quests.ts:245-248` `awardReferralMilestone(exec, ...)` catch ; `:311-315` `grantPatrimoineFragment(exec, ...)` catch ; contexte documenté `quests.ts:327` (dans la transaction de l'action métier) ; `routes/tableaux.ts:1071-1076` transaction séparée `.catch(() => {})` silencieuse.
- **Ce qui est cassé** : en PostgreSQL, une erreur SQL dans une transaction sans SAVEPOINT avorte toute la transaction (`25P02`) ; le `catch` JS l'avale, l'action prétend réussir puis le COMMIT échoue/rollback, ou la récompense annexe se perd sans trace.
- **Correction attendue** : sortir les récompenses annexes de la transaction principale (transaction séparée après commit ou file de retry) ou utiliser un `SAVEPOINT` explicite si l'échec doit être ignoré sans avorter le reste ; au minimum logger l'erreur, y compris le `.catch` de `tableaux.ts`.
- **Critère d'acceptation** : tests forçant l'échec de `grantPatrimoineFragment`/`awardReferralMilestone` : l'action principale réussit et est commitée, l'échec annexe est loggé ; aucun `catch {}` muet dans ces chemins ; tests de quête/défi/tableau verts.
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : élimine des rollbacks inexpliqués (500) et des récompenses perdues silencieusement.
- **Risque / régression possible** : frontières transactionnelles, doublons de récompense si retry, logs à ne pas exposer/PII ; tests transactionnels.
- **Décision requise ?** NON

#### B22 — Rate limiting sur `/api/v1`
- **Réf. audit** : `audits/01-technique.md` P2-8.
- **Preuve re-vérifiée** : seule occurrence de rate limiting dans `apps/api/src` : `apps/api/src/auth.ts:213` (Better Auth, `storage: 'database'`, limites `/get-session`) ; aucune occurrence dans `apps/api/src/app.ts` ni middleware monté sur `/api/v1`.
- **Ce qui est cassé** : les endpoints publics coûteux (géo, joueurs) et authentifiés (`/cards?limit=5000`, etc.) peuvent être martelés sans plafond applicatif ; seul Better Auth est protégé.
- **Correction attendue** : ajouter un limiteur par IP/session avec budgets distincts lecture/écriture sur les routes publiques et authentifiées les plus coûteuses, en réutilisant le stockage/le middleware existant si possible et en tenant compte des proxies de confiance.
- **Critère d'acceptation** : tests : au-delà du quota sur une route géo publique et une route authentifiée → 429 avec en-têtes de limite ; les limites `/api/auth` existantes ne régressent pas ; configuration des proxies documentée dans le code.
- **Effort** : M
- **Dépendances** : aucune
- **Impact** : protège la DB/CPU contre les boucles et abus ; conditionne une exposition publique sereine.
- **Risque / régression possible** : fausses IP derrière Traefik/proxy, blocage de tests e2e, charge du store ; ne pas limiter agressivement les assets/blasons.
- **Décision requise ?** OUI — budgets par route et stratégie de stockage (DB vs mémoire/redis) ?
- **Copie publiée/prérendue** : NON

#### B23 — CSP + HSTS + X-Frame-Options, `/api/docs` protégé
- **Réf. audit** : `audits/01-technique.md` P3-2.
- **Preuve re-vérifiée** : `apps/api/src/static.ts:48-51` `SECURITY_HEADERS` = seulement `X-Content-Type-Options: nosniff` et `Referrer-Policy: strict-origin-when-cross-origin` ; `apps/api/src/app.ts:224` monte `openapi({ path: '/api/docs' })` sans garde ; les réponses blasons/API n'héritent pas de ces deux en-têtes (audit `routes/blasons.ts:114-124,171-175`, à re-vérifier à l'exécution) ; `x-robots-tag: noindex` global sur `/api/*` (`app.ts:201-205`).
- **Ce qui est cassé** : pas de défense en profondeur XSS/clickjacking/HSTS, documentation OpenAPI complète exposée en prod, en-têtes absents sur certaines réponses binaires.
- **Correction attendue** : définir une CSP adaptée (`self` + `stats.hexamap.fr` seulement si A2 conserve la mesure ; gérer les scripts inline JSON-LD par hash/nonce), ajouter `frame-ancestors 'none'`/`X-Frame-Options`, HSTS (au niveau bordure TLS ou app selon l'architecture), appliquer les en-têtes aux réponses blasons/API ; protéger `/api/docs` (auth admin ou désactivation hors dev).
- **Critère d'acceptation** : tests d'en-têtes sur HTML, assets, blasons, API ; CSP sans violation sur `/`, `/decouverte`, `/regions/:code` ; `/api/docs` répond 401/403/404 en prod ; HSTS présent sur HTTPS.
- **Effort** : S
- **Dépendances** : A2 (sources autorisées dans la CSP selon analytics conservé/retiré)
- **Impact** : réduit la surface XSS/clickjacking et ferme une documentation interne publique.
- **Risque / régression possible** : CSP qui casse polices/scripts/JSON-LD/Partage Web ; HSTS si domaine pas prêt ; docs utilisées par des outils internes ; tests HTML.
- **Décision requise ?** NON (hors choix A2 sur les scripts analytics).
- **Copie publiée/prérendue** : NON

### Vague C — game design profond & acquisition

#### C24 — Unifier le son en un réglage (ticket + `/decouverte`) + repli visuel au vibreur
- **Réf. audit** : `audits/02-ui-ux.md` P2-9.
- **Preuve re-vérifiée** : `apps/web/src/routes/decouverte.tsx:281-285` rend `ScratchCell` sans prop `sound` ; `components/scratch-cell.tsx:519` `sound = false` par défaut ; `:677-680` son seulement si `soundRef` ; `:681-684` `navigator.vibrate(8)` sans réglage (support détecté `:482`) ; deux préférences : `lib/preferences.ts:15` `hexamap.scratch.sound` et `packages/shared/src/reveal.ts:12` `hexamap.reveal-sound` ; bouton son seulement dans `routes/tickets.$ticketId.tsx:59,419,425-451` ; second réglage dans `components/account/account-section.tsx:52-78`.
- **Ce qui est cassé** : la découverte sans compte est muette (aucun son de grattage/révélation, aucun réglage) ; les deux sons sont deux préférences séparées, désactivées par défaut, cachées l'une dans le ticket et l'autre dans `/compte` ; sur iOS, pas de vibreur en repli.
- **Correction attendue** : unifier les préférences en un seul réglage « Retours sonores » (avec éventuelle migration des deux clés existantes), l'exposer sur l'écran de jeu et `/decouverte`, activable avant/pendant le grattage ; ajouter un retour visuel au vibreur (pulsation du badge) quand `navigator.vibrate` est indisponible.
- **Critère d'acceptation** : une seule clé/UI de préférence (ou migration transparente des deux) ; `/decouverte` peut activer le son ; activer le réglage déclenche grattage + révélation ; test de préférence ; repli visuel vérifié sur navigateur sans Vibration API.
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : rend audible le plaisir du grattage dès le tunnel d'acquisition et supprime la confusion des réglages.
- **Risque / régression possible** : autoplay audio WebKit, préférences existantes utilisateurs, accessibilité (`prefers-reduced-motion`/son), tests UI.
- **Décision requise ?** OUI — le son unifié est-il désactivé par défaut (comme actuellement) ou activé par défaut ?
- **Copie publiée/prérendue** : NON (libellés compte/ticket privés, vérifier `content/account.ts` si prérendu).

#### C25 — Assumer la grille 8/16 et renommer « Épuisé »
- **Réf. audit** : `audits/03-game-design.md` P2 « La grille de 16 cases n'en montre jamais plus de 8 ».
- **Preuve re-vérifiée** : `apps/api/src/services/ticket.ts:128` valide 16 cases et `:628-629,643-668` compose 1 Pépite + 2 jumelés + 3 panneaux + 10 CARD = 16 ; `:686` 4 grattages initiaux ; `:692-719` 1 case offerte ; `apps/api/src/routes/tickets.ts:126,253` Station +2 ; `:281-296,362-373` Belvédère révèle un voisin ; `:257-279` Rénovation ne révèle pas de case ; `:425-428` passe `EXHAUSTED` à 0 ; aucune route de révélation du reste (`POST /:id/scratch`, `GET /current`, `POST /` seulement).
- **Ce qui est cassé** : au mieux 8 cases sur 16 sont révélables (1 offerte + 4 + 2 + 1) ; l'état « Épuisé » survient avec la moitié de la grille scellée, ce qui ressemble à un bug face à la promesse « seize cases sans aucun trou ».
- **Correction attendue** : soit assumer le format dans la copy et l'état (expliquer que les cases non ouvertes sont abandonnées, renommer « Épuisé »/« Terminé »), soit ajouter une fin de ticket révélation à coût réduit/conservation du ticket — décider le design.
- **Critère d'acceptation** : test/texte : l'état de fin ne dit plus « Épuisé » sans explication ou une route de fin de ticket est testée ; la copie prérendue (`home.ts` / `seo-body`) ne promet plus « seize cases sans aucun trou » sans nuance ; pas de fuite de grille avant révélation.
- **Effort** : S
- **Dépendances** : aucune (à coordonner avec A4 et A6)
- **Impact** : supprime l'impression de bug et clarifie la valeur réelle d'un ticket (≈3,96 cartes gagnées/ticket simulées, à confirmer par télémétrie).
- **Risque / régression possible** : si ajout de révélation, économie des cartes/charges modifiée ; tests de ticket et de masquage ; snapshots SEO.
- **Décision requise ?** OUI — assumer 4 actions/1 trésor sur une grille 4×4, réduire la grille, ou ajouter une fin de ticket ?
- **Impact joueur existant** : OUI — format/état du ticket et éventuelle révélation modifiés.
- **Copie publiée/prérendue** : OUI — `home.ts` et `seo-body.ts` décrivent la grille aux robots.

#### C26 — Tension sur la Planche + faille de couronne
- **Réf. audit** : `audits/03-game-design.md` P2 « La Planche est un calculateur » et « Le verrou de couronne ... contournable ».
- **Preuve re-vérifiée** : `apps/web/src/content/home.ts:120`, `content/regles.ts:46`, `packages/shared/src/seo-body.ts:157,255` disent qu'une carte sert dans autant de tableaux que voulu ; `apps/api/src/routes/tableaux.ts:1003-1076` POST insère sans consommer/limiter, `lockWritableCards` `:631-653` ne pose rien ; `packages/shared/src/palmares.ts:149-171` `compositionEligible` par signature ; `packages/shared/src/tableau-signature.ts:24-39` signature `CATEGORIE:ref:rareté` ; `apps/api/src/services/palmares.ts:255-270` couronne par `user_id\0signature`.
- **Ce qui est cassé** : l'optimum de la Planche est un calcul trivial sans coût ni choix (créer 20 variantes gratuites), et le verrou de couronne se contourne en changeant une carte pour modifier la signature.
- **Correction attendue** : décider une contrainte réelle (une carte ne peut être engagée que dans un seul tableau actif, ou quota de tableaux soumis/coût) et appliquer le verrou de couronne à une combinaison de références/joueur ou plafonner les soumissions hebdo ; à défaut, cesser de présenter la Planche comme un jeu de combos et l'assumer comme un tableau d'honneur.
- **Critère d'acceptation** : tests : la contrainte choisie bloque les variantes abusives/duplications ; une composition couronnée ne peut pas être rejouée par simple variante cosmétique ; le score/classement reste correct ; copie « Constructeur de combos »/règles mise à jour.
- **Effort** : M
- **Dépendances** : B11 (même zone tableaux/verrous ; décider la règle d'engagement avant)
- **Impact** : transforme La Planche en vrai choix de jeu et rend le Palmarès équitable.
- **Risque / régression possible** : tableaux existants utilisant plusieurs fois la même carte, impact sur les joueurs actuels, data migration ; tests palmarès/tableaux ; copie prérendue.
- **Décision requise ?** OUI — contrainte retenue (carte unique dans un tableau actif / quota / coût) et nouvelle règle de couronne ?
- **Impact joueur existant** : OUI — règles de composition et de Palmarès modifiées.
- **Copie publiée/prérendue** : OUI — `home.ts`, `regles.ts`, `seo-body.ts` décrivent ces règles aux robots.

#### C27 — Incarner la carte RUE
- **Réf. audit** : `audits/03-game-design.md` P2 « L'échelle « rue » est la plus fréquente et la moins incarnée ».
- **Preuve re-vérifiée** : `apps/api/src/services/card-detail.ts:105-114` cas RUE ne retourne que `nbCommunes` ; `services/draw.ts:316-324` commentaire « Une rue n'a pas de blason » ; `services/atlas.ts:36-40,61-64,242` ne suit que les communes, les rues ne sont qu'un compteur ; `packages/db/migrations/0004_reference.ts:49-63` `ref_odonymes` = nom normalisé/affichage, `nb_communes`, rareté, score, draw_bucket, aucune image ; `:67-75` `commune_odonymes` relie communes ↔ odonymes.
- **Ce qui est cassé** : la rue est un odonyme global sans commune ni position dans la fiche/Atlas ; le joueur ne sait pas où elle existe, ce qui contredit « des milliers de lieux réels » alors que c'est la catégorie la plus tirée.
- **Correction attendue** : exposer sur la fiche rue les communes/départements où elle existe (ou au moins un échantillon + compteur) avec lien vers Cadastre/Atlas ; ou redéfinir la carte rue comme « nom + commune » pour en faire un lieu ; décorréler les rues des communes dans les tirages si le design le décide.
- **Critère d'acceptation** : API fiche rue retourne une liste de communes/départements exploitables ; UI l'affiche sans `title` seul ; test d'intégration ; mise à jour éventuelle du schéma/import si redéfinition ; pas de régression du lien `commune_odonymes` des tableaux.
- **Effort** : M
- **Dépendances** : aucune (D35 dépend de cette définition pour d'éventuelles pages rues)
- **Impact** : donne une valeur géographique à la majorité des cartes tirées et reconnecte la 4e échelle au Atlas/Cadastre.
- **Risque / régression possible** : volume de commune_odonymes (requêtes lourdes), performances fiche/Atlas, définition produit de la rue, téléchargement/affichage mobile.
- **Décision requise ?** OUI — la rue reste un odonyme global enrichi de communes, ou devient un lieu « rue + commune » ?
- **Impact joueur existant** : OUI — identité/usage de la carte RUE et éventuellement tirage modifiés.

#### C28 — Vitrines joueurs : ouvrir aux anonymes + prérendre, ou noindex + retirer du sitemap
- **Réf. audit** : `audits/04-marketing-seo.md` P1 « Les vitrines joueurs sont indexables et au sitemap, mais inaccessibles aux anonymes ».
- **Preuve re-vérifiée** : `packages/shared/src/seo-meta.ts:254-260,267-270` `PLAYER_PAGE` `indexable: true`, titre générique « La Vitrine — Hexamap » pour tout `/players/*` ; `apps/api/src/routes/seo.ts:30,142,145-148,220` sitemap liste jusqu'à 5 000 `/players/<uuid>` ; `apps/web/src/routes/players.$playerId.tsx:56-58` redirige `session.status === 'anonymous'` vers `/login` ; `apps/api/src/lib/seo-html.ts:99-101` titre/description génériques ; `packages/shared/src/seo-body.ts:121-384` et `apps/api/src/lib/seo-body.ts:32-33` aucun modèle `/players`.
- **Ce qui est cassé** : des milliers d'URL de vitrines sont indexables et au sitemap mais sans corps prérendu, avec titre/OG génériques ; un humain anonyme qui clique est redirigé vers `/login`.
- **Correction attendue** : soit rendre la consultation anonyme de la vitrine accessible (l'API est déjà publique) et prérendre pseudo/bio/compteurs/meilleur tableau avec titre/description/OG par joueur ; soit passer `PLAYER_PAGE` en `noindex` et retirer les vitrines du sitemap tant que le prérendu n'existe pas.
- **Critère d'acceptation** : selon l'option : un anonyme voit `/players/:id` sans redirection ET le HTML servi contient pseudo+contenu ; ou `/players/*` est `noindex` et absent du sitemap ; test de non-régression SEO ; respect des préférences de confidentialité du joueur.
- **Effort** : M
- **Dépendances** : aucune (C29/B19 utiles pour le prérendu/tests)
- **Impact** : rend les liens de vitrine partageables réellement exploitables ou supprime des milliers de pages creuses du budget de crawl.
- **Risque / régression possible** : vie privée/exposition de pseudos/collections (décider opt-in/opt-out), coût DB/sitemap, tests SEO, page anonyme qui charge des données publiques.
- **Décision requise ?** OUI — vitrines publiques aux anonymes (avec prérendu) ou privées `noindex`/retirées du sitemap ?
- **Copie publiée/prérendue** : OUI — `seo-meta.ts`/`seo-body.ts` servis aux robots.

#### C29 — Soft 404, `/index.html`, archives prérendues, libellés validés
- **Réf. audit** : `audits/04-marketing-seo.md` P2 « L'indexabilité repose entièrement sur l'API », « archives ... sans corps prérendu », « Soft 404 indexables ».
- **Preuve re-vérifiée** : `apps/api/src/static.ts:273-372` `serveSpaFallback` retourne toujours 200 (lignes 345,369) ; `:241-256` `serveExplicitAsset` sert `/index.html` brut sans `injectSeoHead`/`injectSeoBody` ; `:287,292` `geoSeoPage(pathname)` null retombe sur `seoPageForPath` indexable (`apps/api/src/lib/seo-html.ts:90` + `seo-meta.ts:238-252`) ; archives absentes de `packages/shared/src/seo-body.ts:381-383` et `apps/api/src/lib/seo-body.ts:92-131` ; archive invalide indexable côté serveur (`seo-html.ts:93-106`) vs `noindex` client (`apps/web/src/lib/seo.ts:102-110`) ; routes inconnues désormais `noindex, nofollow` (`seo-html.ts:101,113`) mais toujours HTTP 200.
- **Ce qui est cassé** : `/index.html` est une URL 200 sans canonical/OG/JSON-LD ni contenu ; les routes inconnues et codes géo invalides sont des soft 404 (200) ; les pages d'archives au sitemap n'ont aucun corps prérendu et un libellé invalide envoie des signaux contradictoires serveur/client.
- **Correction attendue** : faire passer `/index.html` par l'injecteur ou rediriger 301 vers `/` ; servir 404 (ou au minimum `noindex` cohérent) pour routes inconnues et codes géo invalides ; prérendre l'index et les semaines d'archives (liste, podium, liens) et valider le libellé côté serveur (format+existence) avec `noindex`/404 si inconnu ; aligner décision client/serveur.
- **Critère d'acceptation** : tests HTTP : `/index.html` contient le head injecté ou redirige ; `/route-inconnue` et `/regions/ZZ` → 404 ou `noindex` sans canonical indexable ; `/archives/palmares` et une semaine valide ont un corps `<main>` prérendu ; libellé invalide → `noindex`/404 des deux côtés.
- **Effort** : M
- **Dépendances** : aucune (précède C30 et D35)
- **Impact** : nettoie l'hygiène d'indexation et rend les archives crawlables sans JS.
- **Risque / régression possible** : fallback SPA des routes clientes valides, statut 404 pour routes front inconnues, cache/CDN, tests de static/SEO, snapshots de corps prérendu.
- **Décision requise ?** NON (choix 404 strict à confirmer avec le comportement SPA attendu).
- **Copie publiée/prérendue** : OUI — `seo-body.ts` des archives + `seo-meta.ts` servis aux robots.

#### C30 — Dédupliquer JSON-LD + Breadcrumb/Collection
- **Réf. audit** : `audits/04-marketing-seo.md` P2 « JSON-LD dupliqué et incomplet ».
- **Preuve re-vérifiée** : `apps/web/index.html:29-46` bloc JSON-LD statique `Organization` + `WebSite` ; `apps/api/src/lib/seo-html.ts:53-56` injecte un autre `WebSite` ; `:147-162` `injectSeoHead` ne retire pas ce bloc statique ; `:70-78` `BreadcrumbList` seulement si `pathname === '/rarete'` ; aucun `ItemList`/`CollectionPage` dans `jsonLd` (`:52-82`).
- **Ce qui est cassé** : le HTML servi sur `/` contient deux `WebSite` concurrents et un `Organization` sans `url` ; les pages géo/archives n'ont pas de fil d'Ariane structuré et `/regions` ne signale pas sa nature de collection.
- **Correction attendue** : supprimer/retirer le JSON-LD statique ou ne produire qu'un seul graphe côté API ; enrichir `Organization` (`url`, `logo`, `@id`), `WebSite` unique, ajouter `BreadcrumbList` sur `regions/:code`, `departements/:code`, archives et `CollectionPage`/`ItemList` sur `/regions` et `/archives/palmares`.
- **Critère d'acceptation** : test/validateur : un seul `WebSite` par HTML servi ; `Organization` avec `url` ; Breadcrumb présent sur les pages géo/archives ; `ItemList` sur `/regions` ; tests de `seo-html` mis à jour.
- **Effort** : S
- **Dépendances** : C29 (archives prérendues pour le schéma associé)
- **Impact** : rich results/compréhension des collections par les moteurs, suppression d'entités en double.
- **Risque / régression possible** : échappement du JSON-LD inline, snapshots HTML, CSP (B23) si hash/nonce, ne pas casser le JSON-LD statique avant remplacement.
- **Décision requise ?** NON
- **Copie publiée/prérendue** : OUI — `index.html` et `seo-html.ts` sont servis aux robots.

#### C31 — OG dynamiques + page partageable d'un gain
- **Réf. audit** : `audits/04-marketing-seo.md` P2 « Open Graph / Twitter : une seule image de marque » et « partage d'un gain ».
- **Preuve re-vérifiée** : `apps/api/src/lib/seo-html.ts:107,120,127` `og:image`/`twitter:image` toujours `DEFAULT_OG_IMAGE_PATH` ; `apps/web/src/lib/seo.ts:161-170` `applySeoHead` ne met à jour que title/description/robots/canonical, pas OG ; `apps/web/src/lib/share.ts:20-33` `navigator.share({ files, text, title })` sans URL (repli `:44-58`) ; canvas `lib/card-share.ts` et `lib/atlas-share.ts` non exposés en URL/OG ; routes `card.$cardId.tsx:5`, `atlas.tsx:11` ; pas de page publique de carte gagnée (`/card/:id` session/noindex selon audit).
- **Ce qui est cassé** : tout lien Hexamap collé sur un réseau affiche la même image de marque ; une image de carte générée partagée n'a aucun aperçu riche si on colle ensuite l'URL ; pas de page publique partageable d'une carte/région gagnée.
- **Correction attendue** : générer des images OG par type d'entité (au moins régions/départements puis cartes/gains), les servir via une route API/cache ; créer une page publique partageable d'une carte ou région gagnée (ou réutiliser une page géo/collection avec carte) ; rattacher l'URL canonique au partage ; mettre à jour les métadonnées OG côté serveur pour les joueurs (si C28 ouvre les vitrines).
- **Critère d'acceptation** : tests/curl : `/regions/:code` a une `og:image` dédiée différente de l'accueil ; une page partagée de carte/région gagnée répond 200 avec OG dédiée et est accessible sans session selon la décision ; `share` transmet une URL ; mesure de cache/performance documentée.
- **Effort** : M
- **Dépendances** : C29 (pages publiques/injection), C28 pour OG joueur ; C27 pour partage d'une rue si inclus
- **Impact** : donne un vrai levier viral aux partages de gains et améliore les aperçus sociaux.
- **Risque / régression possible** : coût CPU/cache des images, sécurité/accès aux données de carte d'autrui, performances, tests OG, droit à l'image des blasons.
- **Décision requise ?** OUI — quelles entités ont une page publique partageable (carte possédée, région gagnée, tableau) et les cartes partagées sont-elles visibles sans session ?
- **Copie publiée/prérendue** : OUI — balises OG/title servies aux robots.

#### C32 — Accessibilité : contrastes, cibles ≥ 44 px, plancher typo 11 px
- **Réf. audit** : `audits/02-ui-ux.md` P2-6, P2-7, P2-8 (et P3-16 pour l'info Édition inaccessible sur tactile).
- **Preuve re-vérifiée** : `apps/web/src/styles.css:11-12,18,29,31,49` jetons (`--color-cabinet #0c1210`, `--color-cabinet-raised #131b17`, `--color-vellum #efe7d7`, `--color-brass-deep #8a6a2f`, `--color-oxide #8e3b2e`, `--color-danger #b4463a`) ; `routes/releve.tsx:321` `text-oxide` ; `components/form-error.tsx:11` `text-danger` (NB : pas `text-oxide`, cf. §4) ; `routes/index.tsx:103` `text-vellum/45`, `:559` `text-vellum/35` ; occurrences mesurées : **76 `text-[9px]`** et **378 `text-[10px]`** dans `components`+`routes` (ex. `bottom-tab-bar.tsx:66,87`, `collection.tsx:667`) ; cibles < 44 px : `notification-bell.tsx:27` (`h-9 w-9`), `pwa-update-prompt.tsx:34-47`, `collection.tsx:305,312`, `market.index.tsx:52,55`, `market.mine.tsx:52,55`, `card-picker.tsx:36` (`min-h-8`), `app-shell.tsx:86-91`, `decouverte.tsx:60-65` ; `revealed-cell.tsx:57,61-62` n'affiche l'édition qu'en `title`.
- **Ce qui est cassé** : plusieurs textes/erreurs échouent au contraste WCAG AA, la typo 8–10 px est généralisée sur des infos fonctionnelles, de nombreux contrôles du quotidien font moins de 44 px et l'édition d'une carte n'est pas consultable au tactile.
- **Correction attendue** : éclaircir les jetons texte sombres (`oxide`, `danger`, `vellum/35-45`) et corriger `brass-deep` sur vélin ; fixer un plancher typo (≥ 11 px métadonnées, ≥ 12–13 px interactif) ; porter les cibles interactives à ≥ 44 px (ou zone cliquable équivalente) ; afficher l'info Édition dans le détail accessible au tap/aria.
- **Critère d'acceptation** : calculs de contraste des combinaisons texte/fond utilisées ≥ 4,5:1 (texte normal) ; grep/comptage : `text-[9px]`/`text-[10px]` réservés aux sur-titres décoratifs selon la règle ; contrôles ciblés mesurent ≥ 44×44 px (ou padding cliquable) ; test clavier/lecteur d'écran de l'édition ; audit visuel 375 px.
- **Effort** : M
- **Dépendances** : aucune (à coordonner avec B13/B14 sur les liens/boutons)
- **Impact** : lisibilité et utilisabilité mobile réelles, conformité accessibilité de base.
- **Risque / régression possible** : refonte visuelle extensive et régressions de mise en page, tokens partagés dans tout `styles.css`, tests visuels ; ne pas casser `prefers-reduced-motion`/styles existants.
- **Décision requise ?** NON (sauf arbitrage éventuel de la direction artistique si le contraste impose de changer la palette).
- **Copie publiée/prérendue** : NON

#### C33 — Génération de ticket : sortir le verrou carnet, batcher les tirages
- **Réf. audit** : `audits/01-technique.md` P2-4.
- **Preuve re-vérifiée** : `apps/api/src/routes/tickets.ts:459-464` enchaîne dans la même transaction `await consumeCharge(trx, userId)` puis `generateTicket(trx, userId)` ; `apps/api/src/services/charges.ts:79-84` `lockLedger` fait `.forUpdate()` (ligne 83) ; `services/ticket.ts:631-675` : 1 drawCard Pépite, `drawTwins`, 1 drawCard Rénovation, puis boucle séquentielle `for (let i = 0; i < 10; i++) await drawCard(...)` (`:647-650`), soit 12 drawCard minimum ; chaque `drawCard` (`services/draw.ts:219-239`) appelle `drawRegion`/`drawDepartement`/`drawCommune`/`drawRue` avec au moins 2 SELECT séquentiels (`draw.ts:84-103,111-131,148-176,181-209`), minimum ≈ 24 SELECT hors `drawTwins`.
- **Ce qui est cassé** : chaque « Obtenir un ticket » exécute des dizaines de requêtes séquentielles tout en tenant le verrou `user_scratch_charges`, sérialisant les actions du joueur et allongeant la latence.
- **Correction attendue** : sortir la consommation de charge de la transaction longue ou la limiter à une mise à jour atomique courte ; précharger/batcher les pools par rareté (requêtes groupées/indexées, bucket existant) et tirer les 10 cartes sans 20+ allers-retours unitaires.
- **Critère d'acceptation** : mesure avant/après (nombre de requêtes SQL et latence p95 sur un ticket) ; tests de concurrence existants conservent un seul ticket actif et la non-fuite de grille ; aucune régression de distribution (tests déterministes via rng injecté de B20).
- **Effort** : M
- **Dépendances** : B20 (mêmes fichiers ticket/draw, RNG déjà injecté)
- **Impact** : accélère le cœur de boucle et réduit les verrous/latences en période de charge.
- **Risque / régression possible** : logique de tirage complexe (twins, fallback, pools), tests de distribution/concurrence, index manquants, migration éventuelle de requêtes.
- **Décision requise ?** NON
- **Copie publiée/prérendue** : NON

#### C34 — Récupération de compte ou masquer l'action
- **Réf. audit** : `audits/01-technique.md` P2-9.
- **Preuve re-vérifiée** : aucune route de reset (grep `resetPassword|forgot|reset-password|requestPasswordReset` : seule mention commentaire `apps/api/src/auth.ts:95`) ; `apps/api/src/routes/account.ts:161,190-199,233` expose email/mot de passe/capabilities mais pas de reset ; `apps/api/src/services/account.ts:69-79` `requestEmailChange` renvoie 503 `EMAIL_VERIFICATION_DISABLED` si `!mailTransportConfigured()` ; `apps/api/src/lib/mailer.ts:7-12,31-33,40-67` ne fait aucun appel réseau, écrit seulement dans `MAIL_OUTBOX_DIR` (optionnel, non transmis par `docker-compose.prod.yml`).
- **Ce qui est cassé** : un joueur qui oublie son mot de passe n'a aucun moyen de récupérer son compte ; le changement d'email échoue en 503 en prod et, même avec `MAIL_OUTBOX_DIR`, aucun courriel n'est envoyé.
- **Correction attendue** : soit brancher un vrai transport mail et ajouter le parcours mot de passe oublié + vérification d'email (Better Auth `sendResetPassword` + routes/écrans) ; soit assumer l'absence : masquer/désactiver l'action de changement d'email et indiquer clairement dans l'UI qu'aucune récupération n'est possible (sans laisser une action morte).
- **Critère d'acceptation** : selon l'option : un test de bout en bout (ou avec outbox/transport de test) prouve l'envoi et la réinitialisation ; ou les actions email/mot de passe non supportées ne sont plus exposées et testées absentes ; aucun 503 non géré dans le parcours.
- **Effort** : M
- **Dépendances** : aucune
- **Impact** : supprime une perte définitive de compte/collection ou une promesse d'UI inopérante.
- **Risque / régression possible** : sécurité des tokens, configuration SMTP/secrets et délivrabilité, phishing/spam, tests Auth, migration Better Auth.
- **Décision requise ?** OUI — investir dans un transport mail + récupération, ou masquer les actions non supportées ?
- **Copie publiée/prérendue** : NON (compte privé).

### Vague D — plus tard

#### D35 — Pages communes long-tail + sitemap partitionné
- **Réf. audit** : `audits/04-marketing-seo.md` P2 « Stratégie de contenu géographique plafonnée à 119 pages » ; P3 « sitemap borné à 5 000 vitrines ».
- **Preuve re-vérifiée** : `apps/api/src/routes/seo.ts:202-213` sitemap géo limité aux régions + départements (18 + 101 = 119 URL) ; `:30` `PUBLIC_SHOWCASES_LIMIT = 5000` ; `apps/api/src/lib/seo-body.ts:32-33` modèles prérendus seulement `/regions` et `/departements` ; aucune route `commune*` dans `apps/web/src/routes` ; dictionnaire complet dev-only `apps/web/src/routes/dictionnaire.index.tsx:51` et `dictionnaire_.$category.$refCode.tsx:40` (`if (!import.meta.env.DEV) throw notFound()`).
- **Ce qui est cassé** : le produit annonce 34 869 communes et des rues mais n'a aucune URL de commune/rue, aucun maillage vers des fiches commune, et le sitemap est borné en silence à 5 000 vitrines avec un seul `<urlset>`.
- **Correction attendue** : ouvrir une famille d'URL `/communes/:codeInsee` (échantillon limité d'abord, décidé avec l'humain) alimentée par le référentiel avec titre/description/corps prérendus (population, rareté, score, département/région parents, voisines) ; rendre les « communes les plus cotées » cliquables depuis les pages région/département ; ajouter les nouvelles URL à un sitemap partitionné avec `sitemap-index.xml` et `lastmod` lorsque le volume approche les bornes ; ne lancer les pages rues que si C27 a défini leur identité.
- **Critère d'acceptation** : échantillon de communes répond 200 avec `<main>` prérendu et canonical/OG ; liens réels depuis les pages département/région ; sitemap index valide et partitionné ; aucune page vide/thin générée en masse ; perf DB mesurée ; tests de pre-render et de contenu.
- **Effort** : L
- **Dépendances** : C29 (infrastructure de prérendu/soft404), C27 (définition de la rue si pages rues), C28 pour le partitionnement des vitrines
- **Impact** : seul levier long-tail significatif à l'échelle du référentiel ; transforme les 119 pages en vraie couverture géographique.
- **Risque / régression possible** : explosion du crawl/charge DB, contenu mince/dupliqué, coût de génération, indexation incontrôlée ; prévoir échantillon et seuils de qualité.
- **Décision requise ?** OUI — périmètre initial (quelles communes/seuil) et inclusion ou non des rues ? -> Décision : pas de pages rues ; périmètre initial limité aux villes légendaires et mythiques.
- **Copie publiée/prérendue** : OUI — les pages et le sitemap sont servis aux robots.

#### D36 — Refacto des monolithes, références `.docs` orphelines, code mort
- **Réf. audit** : `audits/01-technique.md` P3-3, P3-4, P3-5 ; `audits/03-game-design.md` P3 « Rénovation : une carte est tirée puis jamais utilisée » (quick fix lié au code mort).
- **Preuve re-vérifiée** : `grep` `.docs/` hors `node_modules`/`audits` : **114 occurrences dans 89 fichiers** (ex. `apps/api/src/lib/push-endpoint.ts:27`, `apps/api/src/services/push-scheduler.ts:12`, `apps/api/src/services/config.ts:67`) ; tailles : `apps/web/src/routes/atlas.tsx` **2 276 lignes**, `apps/web/src/routes/tableau.tsx` 941, `apps/web/src/components/scratch-cell.tsx` **903** (audit : `apps/api/src/routes/tableaux.ts` 1 240, à remesurer) ; `apps/web/src/lib/import-status.ts` n'est importé nulle part et est ignoré dans `knip.json:4` alors que l'API monte la route (`apps/api/src/app.ts:27,120`) ; carte Rénovation : `services/ticket.ts:644,666` tire une carte stockée, `routes/tickets.ts:257-279` `revealRenovation` ignore `target.card` et `:389-392` ne la lit pas.
- **Ce qui est cassé** : contrats et invariants renvoient vers une documentation supprimée, les gros modules mélangent logique/rendu/audio/canvas et rendent les revues risquées, un helper/route orphelin subsiste et une carte est tirée puis jetée sur Rénovation.
- **Correction attendue** : remplacer les références `.docs` mortes par des commentaires autoportants ou restaurer une doc minimale ; extraire le moteur canvas/audio de `scratch-cell` dans des modules purs ; scinder les helpers de validation/projection hors des routes/serveurs monolithiques et découper `atlas.tsx` ; soit câbler un écran admin protégé pour `import-status`, soit supprimer helper + route protégée + exception `knip` ; retirer le `card` inutilisé de la case `RENOVATION` (ou l'octroyer si c'était l'intention, décision produit).
- **Critère d'acceptation** : `grep -rn "\.docs/" apps packages scripts` = 0 (ou docs restaurées et valides) ; `knip` passe sans `ignoreFiles` d'exception ; tests existants verts ; modules extraits testables isolément ; `scratch-cell`/routes allégés selon le découpage convenu ; Rénovation : plus de tirage de carte inutilisé (test/contrat de grille mis à jour).
- **Effort** : L
- **Dépendances** : à exécuter après les tâches fonctionnelles touchant les mêmes fichiers (B12/C24 pour `scratch-cell`, B11/C26 pour tableaux, A4/C25 pour tickets)
- **Impact** : réduit la dette de maintenance et les risques de régression ; supprime du code mort et une ambiguity de règle.
- **Risque / régression possible** : refactor large sans filet immédiat, tests de rendu/geste à préserver, changement de format de grille pour Rénovation (migration/parseGrid) ; découper en PR séparées à l'exécution.
- **Décision requise ?** OUI pour `import-status` (écran admin ou suppression) et pour Rénovation (retirer la carte morte ou l'octroyer) ; NON pour le nettoyage mécanique `.docs`.
- **Impact joueur existant** : OUI si l'on choisit d'octroyer la carte Rénovation (changement de règle/récompense).

### Vague E — retours d'usage (inscription, découverte, mobile, salles)

#### E37 — Expliquer clairement le refus d'un pseudo invalide à l'inscription
- **Réf. audit** : retour d'usage humain (2026-12-20) ; `audits/02-ui-ux.md` P2-13 (messages génériques) ; règle unique `packages/shared/src/pseudo.ts`.
- **Preuve re-vérifiée** : `apps/web/src/routes/register.tsx:60-73` ne mappe que le statut 422/`USER_ALREADY_EXISTS` et affiche « L'inscription a échoué. Veuillez réessayer. » pour toute autre erreur ; le validateur client `:170-180` ne vérifie que la longueur 3–20 sans contrôler les caractères ; `packages/shared/src/pseudo.ts:18-19,38-41,45-53` interdit les espaces et fournit déjà `validatePseudo`/`pseudoErrorMessage` ; `apps/api/src/auth.ts:199-205` renvoie ce message serveur.
- **Ce qui est cassé** : un pseudo contenant un espace passe la validation client puis l'API renvoie une erreur `BAD_REQUEST` que le formulaire remplace par un message générique, sans expliquer que seuls lettres, chiffres, tirets et traits de soulignement sont acceptés (et la borne client 20 diverge de `PSEUDO_MAX_LENGTH = 24`).
- **Correction attendue** : brancher le champ pseudo sur `validatePseudo`/`pseudoErrorMessage` (au changement et à la soumission) et afficher le message serveur réel pour `BAD_REQUEST`/`PSEUDO_INVALID` ; supprimer la borne locale dupliquée au profit de `PSEUDO_MAX_LENGTH` ; appliquer le même contrôle au changement de pseudo si concerné.
- **Critère d'acceptation** : saisir « Jean Dupont » affiche sous le champ un message explicite (espaces interdits + caractères autorisés) avant tout appel réseau, le serveur restant autoritaire ; tests de validation partagée et d'inscription refusée avec message lisible ; aucun pseudo valide (accents compris) n'est régressé.
- **Effort** : XS
- **Dépendances** : aucune
- **Impact** : supprime un blocage silencieux au premier écran du tunnel d'inscription.
- **Risque / régression possible** : duplication de règles si la validation n'est pas centralisée sur `packages/shared/src/pseudo.ts` ; caractères Unicode/accents ; tests Better Auth.
- **Décision requise ?** NON — règle existante : lettres Unicode, chiffres, `-`, `_`, 3 à 24 caractères, aucun espace.
- **Copie publiée/prérendue** : NON

#### E38 — Premier ticket de la découverte avant inscription : kit 4 catégories et cases non pré-révélées
- **Réf. audit** : retour d'usage humain (2026-12-20) ; ajuste A3 (kit du premier ticket) et le tunnel `/decouverte`.
- **Preuve re-vérifiée** : `apps/api/src/services/ticket.ts:94-110,934` réserve le kit `FIRST_TICKET_CATEGORIES` uniquement quand `!isGuest && existingTicket === undefined` ; `:1075-1077` et `:860-862` pré-révèlent d'emblée les quatre cases du kit (`initialRevealCount` = 4) ; `apps/api/src/routes/tickets.ts:609-618` et `apps/api/src/services/guest-discovery.ts:232` créent le ticket invité via le même `generateTicket` sans kit ; `apps/web/src/routes/decouverte.tsx` affiche la grille de la découverte.
- **Ce qui est cassé** : le « premier ticket » garanti avec une carte de chaque catégorie est celui créé après inscription, pas le premier gratouillé pendant la découverte ; ses cases sont déjà dévoilées, donc le joueur ne découvre pas lui-même les cartes pourtant tirées à l'avance.
- **Correction attendue** : porter le kit de 4 catégories (RÉGION, DÉPARTEMENT, COMMUNE, RUE) sur le premier ticket de la découverte (invité, avant création de compte) ; ne pré-révéler aucune case de ce premier ticket (cartes générées à l'avance mais masquées, grattage obligatoire pour les révéler) ; ne pas offrir un second kit au premier ticket d'un compte enregistré ; préserver la conservation/réclamation des cartes de la découverte lors de l'inscription.
- **Critère d'acceptation** : test d'intégration : le premier ticket créé par un invité contient au moins une carte de chaque catégorie dans ses 10 cases CARD, avec zéro case `revealed` à la création ; chaque carte est révélée par `scratch` par le joueur ; le premier ticket d'un compte enregistré ne redonne pas de kit ; les cartes découvertes sont conservées après inscription ; aucune fuite de grille dans les charges utiles avant grattage.
- **Effort** : M
- **Dépendances** : aucune (touche `services/ticket.ts`, `services/guest-discovery.ts`, `routes/tickets.ts`, `routes/guest.ts`, `packages/spec/src/ticket-first-kit.spec.ts`)
- **Impact** : rend le premier ticket de découverte réellement conforme à la promesse et au geste de découverte personnel.
- **Risque / régression possible** : invariants de première révélation (`initialRevealCount`, comptage `SCRATCH_TICKETS`, quêtes, réclamation invité), déterminisme/grid seed (B20/C33), tests A3 ; comptes existants ayant déjà consommé leur premier ticket.
- **Décision requise ?** NON sur le principe (précisé par l'humain : kit au ticket de découverte, aucune case déjà dévoilée) ; à confirmer à l'implémentation : suppression de toute pré-révélation sur ce ticket (pas seulement des 4 cases du kit).
- **Impact joueur existant** : OUI pour les nouveaux invités/comptes ; pas de rétroaction sur les comptes existants sauf décision contraire.
- **Copie publiée/prérendue** : NON (vérifier `content/decouverte.ts`/`content/tickets.ts` si la promesse y est citée)

#### E39 — Ticket : replier l'aide de la Pépite par défaut (collapsible) pour garder grille et coups visibles sur mobile
- **Réf. audit** : retour d'usage humain (2026-12-20) ; `audits/02-ui-ux.md` P1-2 (action centrale enterrée sous le contenu sur mobile) et A4.
- **Preuve re-vérifiée** : `apps/web/src/routes/tickets.$ticketId.tsx:171-179` place `IndicateurCoups` puis `AideDistances` avant `GrilleGratte` ; `AideDistances` `:437-475` rend en permanence le titre, le texte explicatif et l'exemple 4×4 ; `IndicateurCoups` `:380-399` n'est pas collant et défile hors écran quand la grille est visible.
- **Ce qui est cassé** : sur mobile, l'explication de la Pépite occupe tout le haut de l'écran, oblige à scroller pour voir la grille, puis à re-scroller pour revoir le nombre de coups de grattoir restants.
- **Correction attendue** : transformer `AideDistances` en bloc repliable fermé par défaut (`<details>` ou bouton `aria-expanded`/`aria-controls` + résumé « Repérer la Pépite »), accessible clavier/lecteur d'écran ; conserver l'exemple et le texte dans le panneau ouvert ; garantir qu'à l'ouverture du ticket sur un écran mobile étroit (ex. 375×667), la grille et l'indicateur de coups restants sont visibles sans scroller.
- **Critère d'acceptation** : l'aide est fermée par défaut ; un clic/touche/clavier l'ouvre et la referme ; l'état ouvert/fermé est annoncé (aria-expanded) ; test DOM du repli et vérification mobile 375 px que grille + coups restants tiennent sans défilement initial.
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : supprime un aller-retour de scroll pénible à chaque ticket sur mobile et remet le geste au premier plan.
- **Risque / régression possible** : accessibilité du disclosure, tests DOM existants de `tickets.$ticketId.tsx`, hauteur de la grille sur petits écrans ; ne pas masquer l'information nécessaire à la déduction une fois ouverte.
- **Décision requise ?** NON
- **Copie publiée/prérendue** : NON

#### E40 — Atlas mobile : ne plus remonter en haut au clic sur une région, un département ou une commune
- **Réf. audit** : retour d'usage humain (2026-12-20) ; `audits/02-ui-ux.md` (parcours mobile Atlas).
- **Preuve re-vérifiée** : `apps/web/src/routes/atlas.tsx:144-148` appelle `levelTitleRef.current?.focus()` à chaque changement de niveau ; le titre focusable est en haut de page (`apps/web/src/components/atlas-level.tsx:37-61`), ce qui déclenche un défilement vers le haut sur mobile ; les navigations `openRegion`/`openDepartement`/`toggleCommune` (`atlas.tsx:275-321`) passent déjà `resetScroll: false`.
- **Ce qui est cassé** : sur mobile, ouvrir une région, un département ou sélectionner une commune remonte la page tout en haut, alors que la carte et la table sont plus bas.
- **Correction attendue** : conserver le focus clavier sur le titre sans déplacement du viewport (`focus({ preventScroll: true })`) ou préserver explicitement la position de scroll avant/après descente et remontée de niveau ; couvrir aussi le retour parent ; ne pas casser la navigation clavier/lecteur d'écran.
- **Critère d'acceptation** : test DOM/vérifiable : changement de niveau ne change pas `window.scrollY` (ou `focus` appelé avec `preventScroll: true`) ; parcours tactile mobile région → département → commune → retour conserve la position de lecture ; focus clavier toujours restitué sur le titre de niveau.
- **Effort** : XS
- **Dépendances** : aucune
- **Impact** : rend l'exploration de l'Atlas au pouce enfin utilisable sans perdre sa place.
- **Risque / régression possible** : accessibilité du focus, tests `atlas-view.spec.ts`/e2e mobile, comportement Safari iOS sur `preventScroll`.
- **Décision requise ?** NON
- **Copie publiée/prérendue** : NON

#### E41 — Supprimer « Mes Offres », activer les enchères depuis la fiche carte et regrouper ventes/enchères perso dans un onglet du Comptoir
- **Réf. audit** : retour d'usage humain (2026-12-20) ; `audits/02-ui-ux.md` P2-8 (cibles/comptoir/mes offres).
- **Preuve re-vérifiée** : `apps/web/src/routes/market.mine.tsx:69-104` porte la page « Mes Offres » avec `SellForm`, `MyListings`, `CreateAuctionForm` et `MyAuctions` ; `apps/web/src/components/layout/nav-items.ts:18,129-130,202,228` expose `/market/mine` ; le Comptoir `apps/web/src/routes/market.index.tsx:99-160` n'a que deux onglets (`listings`, `auctions`) ; la fiche carte `apps/web/src/routes/card.$cardId.tsx:1020-1165` permet la vente mais renvoie vers `/market/mine` pour gérer (`:1175-1198`) et n'a aucun formulaire d'enchère alors que `apps/web/src/lib/auctions.ts:179` expose déjà `useCreateAuctionMutation`.
- **Ce qui est cassé** : la page « Mes Offres » est redondante avec la vente depuis le Cadastre et la fiche carte, la mise aux enchères n'est pas possible depuis la fiche détail d'une carte, et les ventes/enchères personnelles sont isolées du Comptoir.
- **Correction attendue** : supprimer la page/route/nav/salon `/market/mine` (ou rediriger selon décision) ; ajouter un onglet supplémentaire dans le Comptoir regroupant les ventes et enchères personnelles (listes + annulation/gestion) ; ajouter l'action/formulaire de mise aux enchères depuis la fiche détail d'une carte pour les exemplaires éligibles (mêmes règles que l'API : dernier exemplaire protégé, avertissement tableau, durée/limite) ; corriger les liens `listedManage` et les CTA du Comptoir qui pointent vers `/market/mine`.
- **Critère d'acceptation** : plus d'entrée de navigation ni de page « Mes Offres » accessible (hors redirection décidée) ; le Comptoir possède un onglet « Mes ventes et enchères » fonctionnel avec gestion/annulation ; la fiche carte permet vente ET mise aux enchères d'une carte éligible avec les mêmes validations que l'API ; tests UI/API et non-régression marché/tableaux.
- **Effort** : M
- **Dépendances** : aucune (à coordonner avec E42/E43 sur `nav-items.ts`, `content/rules.ts` et `content/guichet.ts`)
- **Impact** : simplifie la navigation et met les enchères au même niveau que la vente là où l'on consulte la carte.
- **Risque / régression possible** : anciens favoris `/market/mine`, doublons de formulaires vente/enchère, règles d'éligibilité et avertissements tableaux, tests `market.spec.ts`/`auctions.spec.ts`, copies `content/market.ts`/`content/card-detail.ts`.
- **Décision requise ?** OUI pour la modalité de retrait de `/market/mine` (page supprimée → 404 ou redirection vers l'onglet du Comptoir) et le libellé exact de l'onglet ; NON sur le principe.
- **Impact joueur existant** : OUI (emplacement des actions ventes/enchères déplacé).
- **Copie publiée/prérendue** : NON (vérifier `content/rules.ts`/`content/home.ts` si la vente y est décrite)

#### E42 — Supprimer « Les Défis » et remplacer le fragment de patrimoine par la 1re place du Palmarès Thème
- **Réf. audit** : retour d'usage humain (2026-12-20) ; `audits/03-game-design.md` (bruit de navigation / complexité) ; `audits/02-ui-ux.md` (salles secondaires).
- **Preuve re-vérifiée** : `apps/web/src/routes/defis.tsx:35,59` porte la page (onglets défi quotidien/duels) ; `apps/web/src/components/layout/nav-items.ts:84-85,197`, `content/rules.ts:83-93,208-215`, `content/guichet.ts:73,119` et `content/releases.ts:64` la référencent ; l'API `apps/api/src/routes/geo-challenges.ts`/`services/geo-challenges.ts` accorde un fragment de patrimoine pour un sans-faute au défi quotidien (`services/geo-challenges.ts:558-566`, source `CHALLENGE`) ; `packages/shared/src/monuments.ts:11` ne liste que `['QUESTS', 'CHALLENGE']` et `packages/db/migrations/0042_monuments.ts:45-47` contraint `source in ('QUESTS', 'CHALLENGE')` ; `apps/api/src/services/palmares-settlement.ts:194-262` (`settleThemeInside`) récompense le podium thématique (écus, charges, badges, couronne) sans fragment de patrimoine.
- **Ce qui est cassé** : la page « Les Défis » ajoute du bruit et des questions trop dures pour un usage secondaire, tandis que le second moyen d'obtenir un fragment de patrimoine dépend justement de ce défi quotidien.
- **Correction attendue** : retirer la page `/defis`, son entrée de navigation, ses liens de règles/guichet/notifications (et décider du sort de l'API/des duels/des données/des achievements liés) ; conserver exactement deux sources de fragments : quêtes complètes (`QUESTS`) et **1re place du Palmarès par thème** (nouvelle source `THEME`, créditée une seule fois par règlement thématique, en traitant les ex æquo du sommet comme le règlement actuel) ; ajouter la migration de contrainte `user_patrimoine_grants` et adapter `grantPatrimoineFragment`, `settleThemeInside`, les copies du Patrimoine et les tests.
- **Critère d'acceptation** : `/defis` n'est plus accessible ni référencée (nav/règles/guichet) ; plus aucun fragment `CHALLENGE` n'est émis ; `settleTheme` crédite un fragment au(x) premier(s) du classement Thème, idempotent au rejeu, sans double crédit ; les quêtes complètes créditent toujours `QUESTS` ; la contrainte de base et les tests de règlement/copies sont à jour ; `knip` ne signale plus de code mort.
- **Effort** : M
- **Dépendances** : aucune (touche `services/palmares-settlement.ts`, `services/monuments.ts`, `packages/shared/src/monuments.ts`, migration ; coordonner les retraits de nav/copies avec E41/E43)
- **Impact** : allège l'application et remplace une source de fragments trop exigeante par une récompense de compétition lisible.
- **Risque / régression possible** : joueurs ayant des fragments `CHALLENGE`/quêtes en cours, historique/notifications de duels, contrainte SQL de migration, équité des ex æquo du thème, tests palmarès/quêtes/monuments.
- **Décision requise ?** OUI — retirer uniquement la page Défis (garder API/duels suspendus) ou supprimer toute la fonctionnalité (API, duels, données, achievements) ? Et confirmer qu'un fragment est bien crédité à chaque ex æquo de la 1re place du thème.
- **Impact joueur existant** : OUI (retrait des Défis, seconde source de fragments déplacée vers le Palmarès Thème).
- **Copie publiée/prérendue** : NON (vérifier `content/regles.ts`/`content/releases.ts` si les Défis y sont décrits aux robots)

#### E43 — Masquer la page Les Cercles (fonctionnalité conservée)
- **Réf. audit** : retour d'usage humain (2026-12-20) ; `audits/01-technique.md` P3-4 / complexité produit.
- **Preuve re-vérifiée** : `apps/web/src/routes/cercles.tsx:66` expose `/cercles` ; `apps/web/src/components/layout/nav-items.ts:91-93,198` l'affiche dans la navigation ; `content/rules.ts:96-105,215`, `content/releases.ts:46` et `content/guichet.ts` la citent ; l'API/les tables des cercles restent présentes (`apps/api/src/routes/circles.ts`, migration `0039_circles`).
- **Ce qui est cassé** : la fonctionnalité Cercles est trop en avance pour le nombre de joueurs actifs et n'a pas d'intérêt immédiat, mais elle ne doit pas être supprimée.
- **Correction attendue** : masquer l'entrée de navigation, les liens de règles et les renvois de guichet/notifications vers `/cercles`, et rendre la route inaccessible (404 ou redirection selon décision) ou derrière un feature flag désactivé par défaut ; conserver intactes API, services, tables, migrations et écrans pour une réactivation ultérieure simple ; vérifier qu'aucun lien mort ne subsiste.
- **Critère d'acceptation** : `/cercles` n'est plus atteignable depuis l'UI ni ne figure dans la navigation/les règles ; aucun lien mort vers Cercles ; API/tables/migrations conservées et tests backend inchangés ; réactivation possible par un seul commutateur ou un revert ciblé.
- **Effort** : XS
- **Dépendances** : aucune (coordonner `nav-items.ts`/`content/rules.ts` avec E41/E42)
- **Impact** : retire du bruit et une promesse sociale prématurée sans perdre le travail déjà fait.
- **Risque / régression possible** : liens morts dans notifications `CIRCLE_*`/guichet, références SEO/règles, tests de navigation ; ne pas supprimer de données.
- **Décision requise ?** OUI pour la modalité de masquage (route 404/redirection ou feature flag côté UI/API) ; NON sur le principe de conservation.
- **Impact joueur existant** : OUI (les cercles existants deviennent inaccessibles pendant le masquage).
- **Copie publiée/prérendue** : NON (vérifier `content/rules.ts` et `seo-body` si les Cercles y sont décrits)

#### E44 — Quête « Fusionner x fois » optionnelle la première semaine après l'inscription
- **Réf. audit** : retour d'usage humain (2026-12-20) ; A3/C26 et `packages/shared/src/quests.ts`.
- **Preuve re-vérifiée** : `packages/shared/src/quests.ts:12-17,71-77` définit `CRAFT_CARDS` (« Fusionner des cartes ») sans condition d'ancienneté ; `:84-89` `dailyQuestAvailable` ne filtre que sur `requiresCategory` ; `apps/api/src/services/quests.ts:158-159,310-311,439` filtre les quêtes et le bonus « toutes les quêtes » uniquement par catégories possédées ; `user.createdAt` existe dans `packages/db/src/schema.ts:22-27`.
- **Ce qui est cassé** : un nouveau joueur qui n'a pas encore de quoi fusionner dès la première semaine est bloqué par la quête quotidienne `CRAFT_CARDS` et ne peut pas valider toute sa journée de quêtes (ni le bonus associé).
- **Correction attendue** : rendre `CRAFT_CARDS` indisponible (non affichée, non exigée pour le bonus « toutes les quêtes », non réclamable) pendant les 7 premiers jours suivant `user.createdAt`, puis la réintroduire automatiquement ; centraliser la règle dans `packages/shared/src/quests.ts` (prédicat d'ancienneté) et faire passer la date d'inscription/âge aux filtres serveur (`getDailyQuests`, progression, `applyDailyBonuses`, réclamation).
- **Critère d'acceptation** : tests de quêtes : pour un compte de moins de 7 jours, `CRAFT_CARDS` est absente des quêtes du jour et le bonus toutes quêtes peut être obtenu sans elle ; à partir du 8e jour (ou borne décidée), elle réapparaît ; aucun contournement possible en réclamant `CRAFT_CARDS` manuellement ; comptes existants de plus de 7 jours inchangés.
- **Effort** : S
- **Dépendances** : aucune
- **Impact** : rend la première semaine jouable sans blocage artificiel sur les quêtes quotidiennes.
- **Risque / régression possible** : bord de fenêtre (fuseau Europe/Paris, date de création modifiée/import), bonus toutes quêtes et séries, tests de quêtes existants, copies `content/quetes.ts`.
- **Décision requise ?** NON — fenêtre de 7 jours après la création du compte (préciser jours calendaires Europe/Paris ou 7×24 h à l'implémentation).
- **Impact joueur existant** : OUI pour les comptes de moins de 7 jours.
- **Copie publiée/prérendue** : NON

---

## 3. Graphe de dépendances

**Parallélisables immédiatement (vague A)** : A1, A2, A4, A5, A7, A8, A9, A10 — puis A3 (après A5, mêmes fichiers quêtes) et A6 (peut suivre A4/A5 pour éviter les conflits de copy).

**Vague B** :
- B11, B12, B13, B14, B15, B16, B18, B20, B21, B22 : parallélisables entre eux (fichiers disjoints, sauf B11↔C26 plus tard).
- B17 ← **A9** (décision boutique fermée/ouverte conditionne l'exutoire des écus).
- B23 ← **A2** (la CSP dépend du maintien ou retrait d'Umami/recorder).
- B19 : parallèle, mais à faire tôt pour que B15 s'appuie sur un build fiable.
- B18 : profite de A3/A6 (ordres logiques, non bloquants).

**Vague C** :
- C26 ← **B11** (décider d'abord l'engagement des cartes tableaux).
- C33 ← **B20** (même zone ticket/draw ; RNG déjà injecté).
- C28, C29, C30, C31 : séquence SEO recommandée **C29 → C30 → C31** ; C28 peut précéder/paralléliser mais C31 utilise C28 pour l'OG joueur.
- C24, C25, C27, C32, C34 : parallélisables (C24↔B12 pour `scratch-cell` ; C25↔A4/A6 ; C32↔B13/B14 pour UI).

**Vague D** :
- D35 ← **C29** (infrastructure prérendu/soft404) + **C27** (identité rue si pages rues) + **C28** (partitionnement vitrines).
- D36 ← recommandé en dernier, après B12/C24 (`scratch-cell`), B11/C26 (tableaux), A4/C25 (tickets), pour ne pas refactorer des fichiers en cours de modification.

**Vague E** :
- E37, E38, E39, E40, E44 : parallélisables entre eux (fichiers distincts : inscription, ticket/découverte, page ticket, Atlas, quêtes).
- E41 ↔ E42 ↔ E43 : touches UI/API distinctes mais fichiers partagés `nav-items.ts`, `content/rules.ts`, `content/guichet.ts` → retirer/regrouper les entrées de navigation et copies ensemble, ou sérialiser ces trois phases.
- E42 ← aucune dépendance fonctionnelle, mais ajoute une migration/contrainte pour la source `THEME` du fragment de patrimoine et suppose acté le sort des Défis (page seule ou feature complète).
- E38 ajuste A3 et touche les mêmes tests/génération de ticket que B20/C33 ; à relire avec les specs de tirage.
- Aucune dépendance bloquante vers les vagues A–D : la vague E peut être exécutée en priorité sur A/B/C/D selon l'arbitrage produit.

**Chaînes critiques** : A2 → B23 ; A9 → B17 ; A5 → A3 → B18 ; B11 → C26 ; B20 → C33 ; C29 → C30 → C31 → D35 ; B19 → B15 (recommandé) ; E38 → (specs A3/B20/C33).

---

## 4. Écarts constatés

> Re-vérification effectuée le 18/12/2026, code inchangé (`git status --short` = seul `?? audits/`). **Aucun des constats majeurs des 4 audits n'était déjà corrigé.** Les écarts ci-dessous sont des mises à jour de preuve, de numéros de ligne ou de chiffres.

- **Numéros de ligne / formulations actualisés dans les fiches** :
  - `apps/web/src/content/legal.ts:9-11` pour `PUBLISHER` (l'audit citait `:6-12` ; les trois `'nd'` sont bien aux lignes 9-11).
  - `apps/web/src/routes/tickets.$ticketId.tsx:667-671` et `content/tickets.ts:100-108` pour l'affichage distance (au lieu des lignes citées par l'audit).
  - `apps/web/src/components/revealed-cell.tsx:57,61-62` pour le libellé `Éd.`/`title` et `:64-69` pour le badge de distance.
- **Monuments / bundle** : l'audit technique comptait `monument-art/*.tsx` = 15 325 lignes et `Card-DcM741Ta.js` = 894 Ko. Mesure actuelle : **15 564 lignes** (index 196 + 8 sets + `monument-card.tsx` 239) et **914 859 octets** pour `apps/web/dist/assets/Card-DcM741Ta.js` (build présent du 18/12 11:12, antérieur aux sources jusqu'à 22:51). La conclusion (chunk préchargé sur toutes les pages) reste vraie ; le chiffre exact changera au prochain build.
- **Références `.docs`** : l'audit technique annonçait 106 occurrences dans 112 fichiers ; le grep actuel en trouve **114 occurrences dans 89 fichiers** (selon périmètre de fichiers interrogé). La conclusion « documentation supprimée mais référencée partout » reste vraie.
- **UI — comptages et ciblage** : 76 occurrences de `text-[9px]` (inchangé) et **378** occurrences de `text-[10px]` (au lieu de 376). `apps/web/src/components/form-error.tsx:11` utilise `text-danger` et non `text-oxide` : le constat de contraste sur `danger` reste valide (3,24:1 sur `cabinet-raised`), mais ne pas citer `form-error.tsx` comme occurrence de `text-oxide` ; seule occurrence citée vérifiée de `text-oxide` : `apps/web/src/routes/releve.tsx:321`.
- **Game design — onboarding (G2)** : le constat est **PARTIEL** dans sa formulation : l'explication de la déduction par distances existe bien dans `content/regles.ts:27-32` et `packages/shared/src/seo-body.ts:239-243`, et la distance est affichée dans `revealed-cell.tsx:64-69` ; ce qui manque est l'explication **sur l'écran du ticket** (`tickets.$ticketId.tsx`) et au bilan de fin. La fiche A4 est écrite avec cette preuve à jour.
- **Game design — récompenses/quotas** : les exclusions de cartes de tableaux dans les enchères (`services/auctions.ts:250-262`) et la fonte (`services/melt.ts:128-131,231-234`) sont bien présentes dans le code ; l'audit les citait déjà comme la référence correcte, donc rien d'« déjà corrigé » ici, mais ne pas les compter comme des tâches à refaire.
- **SEO — routes inconnues** : une route inconnue reçoit désormais `noindex, nofollow` dans le `<head>` (`apps/api/src/lib/seo-html.ts:101,113`) mais toujours un **statut HTTP 200** (`apps/api/src/static.ts:345,369`). Le constat « soft 404 » reste donc valide ; la fiche C29 vise le statut 404 et la cohérence.
- **Déploiement/build** : `apps/web/dist` existe toujours (mtime 18/12 11:12, contient `Card-DcM741Ta.js`) et 78 fichiers sources sont plus récents. Le constat « build antérieur aux sources » est confirmé ; ce n'est pas une preuve que la prod utilise ce dist (Dockerfile reconstruit), seulement un risque de process.
- **Boutique** : l'API shop renvoie bien `503 SHOP_DISABLED` quand Stripe n'est pas configuré (`apps/api/src/routes/shop.ts:265,280,303,386-387`) ; le constat P1-3 reste valide sur le compose prod qui exige les clés et sur le front masqué.
- **Commits récents vérifiés** : `7f8074e` (suppression docs), `8fa3b39`, `bfd2b5d` (monuments : ne corrige aucun des constats G1–G11), `d3ed3f7` (retrait de la carte cachée du Belvédère : ne change ni la carte morte de RÉNOVATION ni le plafond de 8 cases ni la partie `pickIndex` sans rng de B20).

---

## 5. Contradictions entre audits

1. **Vitrine `/` : richesse (game design) vs concision (UI/UX)**
   - *Ce que dit le game design* : la vitrine est riche, structurée, cohérente avec le barème et les sources ; c'est « ce qui est déjà bon, à ne pas toucher ».
   - *Ce que dit l'UI* : vitrine de 11 sections interminable, dilue la promesse, pas de tutoriel in situ ; à réduire à un premier écran promesse + aperçu + CTA et déplacer le détail vers `/regles`.
   - *Options* : (a) garder la vitrine telle quelle (B13 ne touche que `/decouverte`) ; (b) compacter le premier écran de `/` et déporter les sections détaillées vers `/regles` / « En savoir plus » ; (c) version intermédiaire : garder les sections mais replier les détails par accordéon.
   - *Question à trancher* : **quelle est la longueur cible de `/` et accepte-t-on de déplacer des sections vers `/regles` ?**

2. **Essai sans compte : tunnel d'acquisition (game design) vs création de compte silencieuse (UI/UX)**
   - *Game design* : la découverte sans compte avec 2 tickets conservés est un bon tunnel d'acquisition.
   - *UI/UX* : l'auto-ouverture de session anonyme et le ticket automatique à l'arrivée sur `/decouverte`, sans clic ni consentement, contredisent le bouton « Essayer gratuitement » jamais rendu.
   - *Options* : (a) essai explicite par bouton (recommandé par la base B13) ; (b) conserver l'auto-start mais informer clairement et ajouter liens légaux/consentement ; (c) auto-start conservé uniquement après clic depuis la vitrine.
   - *Question à trancher* : **l'essai doit-il être explicite (aucune session avant clic) ou l'auto-start est-il assumé avec information ?**

3. **Budget de performance vs enrichissements demandés**
   - *Technique/Marketing* : chargement initial déjà lourd (~1,76 Mo brut / ~357 Ko gzip préchargés selon l'audit, chunk `Card` 914 859 octets préchargé) ; B15 doit alléger avant d'ajouter.
   - *Marketing* : demande des images OG dynamiques (C31) et des pages communes/rues long-tail (D35), coûteuses en rendu/DB.
   - *UI* : demande plus de feedback/plaisir au grattage (C24 son unifié + repli vibreur ; B13 animations/ergonomie).
   - *Options* : (a) faire B15 (lazy monuments) + mesurer un budget initial avant C31/D35 ; (b) autoriser les ajouts au coup par coup avec mesure ; (c) renoncer aux pages communes si le budget n'est pas tenu.
   - *Question à trancher* : **fixe-t-on un budget de bundle initial (et lequel) avant d'ajouter OG dynamique/pages long-tail/feedback ?**

4. **La rue : entité à incarner (game design) vs matière à pages SEO (marketing)**
   - *Game design* : la rue est un odonyme global sans commune ni lieu ; la catégorie la plus tirée est la moins incarnée, il faut l'enrichir (C27).
   - *Marketing* : veut ouvrir des pages communes/rues pour le long-tail (D35) ; publier des milliers de pages rues sans lieu défini amplifierait des pages pauvres.
   - *Options* : (a) incarner d'abord la rue (C27) puis n'ouvrir des pages rues que si contenu réel suffisant ; (b) limiter D35 aux communes et ne pas faire de pages rues ; (c) ouvrir les pages rues en parallèle en assumant des pages courtes.
   - *Question à trancher* : **la rue devient-elle un lieu (« rue + commune ») avant toute page SEO, et D35 se limite-t-il aux communes ?**

5. **Rendu SEO : « pas une SPA pure » (marketing) vs coquille vide / CI sans build (technique)**
   - *Marketing* : l'API injecte head + corps prérendu, donc ce n'est pas une SPA pure ; l'appareil SEO est réel.
   - *Technique* : le `dist` statique est une coquille vide (`<div id="root">`), l'indexabilité dépend entièrement de l'API, `/index.html` est servi brut, et le CI ne construit pas la SPA.
   - *Options* : (a) garantir contractuellement que la prod passe toujours par Elysia (pas de CDN statique contournant l'API) + B19 ; (b) prérendre statiquement en sortie de build pour ne plus dépendre de l'API ; (c) garder l'injection API et traiter `/index.html`/soft 404 dans C29.
   - *Question à trancher* : **quel est le chemin de service réel en prod (Traefik/Dokploy/CDN) et accepte-t-on que l'indexabilité reste dépendante de l'API ?**

---

## 6. Points à décider par l'humain avant de commencer

**Légale / conformité**
- Quelles coordonnées réelles d'éditeur publier dans `PUBLISHER` (adresse, téléphone, courriel) — et faut-il désactiver les pages légales tant qu'elles manquent ?
- Analytics : conserver Umami + `recorder.js` avec consentement/politique réécrite, ou tout retirer ?
- La promesse de suppression des comptes inactifs à 6 mois et d'email à J-30 (`legal.ts:141`) : l'implémenter ou la retirer de la politique ?
- La création d'une session anonyme sur `/decouverte` nécessite-t-elle une information/consentement spécifique ?

**Game design / économie**
- Offre-t-on une carte RÉGION + le kit 4 catégories à l'inscription, et rattrape-t-on les comptes existants ?
- Nouvelle cible de la quête quotidienne : « RARE ou mieux », légendaire garantie, ou découplage du bonus 5/5 et du fragment ?
- Nouveaux seuils de l'Atelier (fonte 10→1 ? 5→1 ? 10→2 ? fusion 3:1 limitée ou supprimée) et plafond journalier ?
- Que faire des écus : créer un puits PvE (et lequel) ou retirer la monnaie des récompenses tant que la Boutique est fermée ?
- Paliers de complétion (1/5/10/25 communes ? montants ?) et sort de l'objectif « toutes les communes » / 250 écus région ?
- La Planche doit-elle introduire une contrainte (carte engagée dans un seul tableau actif, quota, coût) et quelle nouvelle règle de couronne ?
- Grille 4×4 : assumer 4 actions/1 trésor (renommer « Épuisé »), réduire la grille, ou ajouter une fin de ticket ?
- La rue devient-elle un lieu « nom + commune » ou reste-t-elle un odonyme enrichi de ses communes ?
- Le son unifié est-il activé ou désactivé par défaut ?

**Produit / technique / SEO**
- Boutique : fermée (Stripe optionnel en prod) ou ouverte (UI, CGV, retours synchronisés) ?
- Essai sans compte : explicite par bouton ou auto-start informé ?
- Vitrine `/` : garder longue ou réduire et déporter les sections vers `/regles` ?
- Vitrines joueurs : publiques aux anonymes avec prérendu, ou `noindex` + retrait du sitemap ?
- Quel budget de bundle initial avant d'ajouter OG dynamiques/pages long-tail/feedback ?
- Récupération de compte : brancher un vrai transport mail + mot de passe oublié, ou masquer les actions non supportées ?
- CI : accepte-t-on le coût/temps d'un build web + smoke Playwright dans la gate ?
- Pages communes : quel échantillon/seuil initial, et inclut-on les rues (après C27) ?
- `import-status` : créer un écran admin protégé ou supprimer helper + route API ?
- Rénovation : retirer la carte morte de la case ou l'octroyer au joueur (changement de règle) ?

**Retours d'usage (vague E)**
- E38 : confirmer que le premier ticket de la découverte ne montre **aucune** case pré-révélée (pas même la pré-révélation normale à une case) ; le kit est-il réservé au premier ticket invité, sans second kit au premier ticket inscrit ?
- E41 : suppression de `/market/mine` (404) ou redirection vers le nouvel onglet du Comptoir, et libellé de l'onglet ventes + enchères ?
- E42 : retirer uniquement la page Défis (API/duels suspendus) ou supprimer toute la fonctionnalité et ses données/achievements ? Un fragment de patrimoine est-il crédité à chaque ex æquo de la 1re place du thème ?
- E43 : masquage des Cercles par retrait/redirection de route ou par feature flag désactivé par défaut ?
- E44 : fenêtre de 7 jours calendaires (Europe/Paris) ou 7×24 h après l'inscription ?

---

## 7. Checklist de suivi

### Vague A — avant de repartager le lien
- [ ] **A1** — Renseigner les mentions légales (`nd` → coordonnées réelles)
- [ ] **A2** — Trancher analytics ↔ confidentialité
- [x] **A3** — Garantir une carte RÉGION et le kit 4 catégories à l'inscription ; rendre « Enregistrer un tableau » conditionnel
- [x] **A4** — Expliquer la déduction par distances sur l'écran du ticket + bilan de la Pépite manquée
- [ ] **A5** — Quête quotidienne « légendaire » → « RARE ou mieux » ou découpler le bonus 5/5
- [x] **A6** — Corriger les copies qui mentent (communes/rues, Pépite, fusion/fonte, 34 869, probabilités, heure Palmarès)
- [x] **A7** — Champs de saisie ≥ 16 px sous 768 px
- [x] **A8** — Valider les ids d'enchères numériques (bigint)
- [ ] **A9** — Cohérence boutique : Stripe optionnel en compose si `SHOP_ENABLED=false`
- [x] **A10** — Ajouter les 6 salles manquantes à `SEO_PAGES`

### Vague B — règles, argent, récupération du joueur
- [ ] **B11** — Verrouiller l'intégrité tableaux ↔ marché/troc (+ tests ciblés)
- [ ] **B12** — Réarmer la case et réautoriser le clavier après échec de grattage
- [ ] **B13** — Retour explicite sur `/decouverte` (grille au premier écran, vrai bouton, « Se connecter » sur `/`, liens légaux)
- [ ] **B14** — Focus trap + focus initial + verrou de scroll dans `Sheet`
- [ ] **B15** — Sortir `monument-art` du bundle initial (lazy)
- [ ] **B16** — Rééquilibrer l'Atelier
- [ ] **B17** — Exutoire aux écus ou retirer la monnaie trompeuse
- [ ] **B18** — Complétion par paliers (1/5/10/25 communes)
- [ ] **B19** — CI : `bun run build` + diff `routeTree.gen.ts` + smoke e2e
- [ ] **B20** — RNG cryptographique + seed persisté + RNG injecté dans Belvédère
- [ ] **B21** — `catch` silencieux en transaction → savepoint ou hors transaction + log
- [ ] **B22** — Rate limiting sur `/api/v1`
- [ ] **B23** — CSP + HSTS + X-Frame-Options, `/api/docs` protégé

### Vague C — game design profond & acquisition
- [ ] **C24** — Unifier le son en un réglage (ticket + `/decouverte`) + repli visuel au vibreur
- [ ] **C25** — Assumer la grille 8/16 et renommer « Épuisé »
- [ ] **C26** — Tension sur la Planche + faille de couronne
- [ ] **C27** — Incarner la carte RUE
- [ ] **C28** — Vitrines joueurs : ouvrir aux anonymes + prérendre, ou `noindex` + retirer du sitemap
- [ ] **C29** — Soft 404, `/index.html`, archives prérendues, libellés validés
- [ ] **C30** — Dédupliquer JSON-LD + Breadcrumb/Collection
- [ ] **C31** — OG dynamiques + page partageable d'un gain
- [ ] **C32** — Accessibilité : contrastes, cibles ≥ 44 px, plancher typo 11 px
- [ ] **C33** — Génération de ticket : sortir le verrou carnet, batcher les tirages
- [ ] **C34** — Récupération de compte ou masquer l'action

### Vague D — plus tard
- [ ] **D35** — Pages communes long-tail + sitemap partitionné
- [ ] **D36** — Refacto des monolithes, références `.docs` orphelines, code mort

### Vague E — retours d'usage (inscription, découverte, mobile, salles)
- [ ] **E37** — Expliquer clairement le refus d'un pseudo invalide à l'inscription
- [ ] **E38** — Premier ticket de la découverte avant inscription : kit 4 catégories et cases non pré-révélées
- [ ] **E39** — Ticket : replier l'aide de la Pépite par défaut (collapsible) pour garder grille et coups visibles sur mobile
- [ ] **E40** — Atlas mobile : ne plus remonter en haut au clic sur une région, un département ou une commune
- [ ] **E41** — Supprimer « Mes Offres », enchères depuis la fiche carte, onglet ventes/enchères perso dans le Comptoir
- [ ] **E42** — Supprimer « Les Défis » et remplacer le fragment de patrimoine par la 1re place du Palmarès Thème
- [ ] **E43** — Masquer la page Les Cercles (fonctionnalité conservée)
- [ ] **E44** — Quête « Fusionner x fois » optionnelle la première semaine après l'inscription
