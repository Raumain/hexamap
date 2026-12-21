# Audit 04 — Marketing / SEO / contenu

> Périmètre : part du marketing qui se joue dans la codebase (indexabilité, balises, SEO technique, données structurées, stratégie de contenu, acquisition/rétention intégrées, mesure). Inspection en lecture seule, sans exécution de build, sans modification de code.

---

## 0. Intention reconstituée (Étape 0)

### Ce que l'appli semble être

Hexamap est un jeu de collection gratuit en français : on gratte un « Relevé Topographique » de 16 cases contre des « charges » qui se rechargent toutes les 20 minutes, pour obtenir des cartes de lieux réels de France (18 régions, 101 départements, 34 869 communes, rues). Les cartes se collectionnent, se posent sur une carte de France (« L'Atlas »), se combinent en tableaux de quatre (« La Planche ») pour marquer des points, et s'échangent sur un marché entre joueurs ; des classements (« Le Palmarès ») et des archives hebdomadaires attirent le retour. L'offre publique comporte aussi un essai sans compte (« Découverte »), des pages de règles et de rareté, et des pages géographiques par région et par département. Le ton est celui d'un « cabinet de cartographie » lettré, un peu rétro, qui s'adresse à des francophones amateurs de géographie et de collection.

### Boucle réelle (parcours effectif depuis le code)

1. Arrivée sur `/` : vitrine publique avec titre « La France se collectionne, case par case. », 4 cartes d'exemple, CTA « Ouvrir le cabinet » → `/decouverte` (ou « Reprendre la partie » → `/releve` si connecté).
   - Preuves : `apps/web/src/routes/index.tsx:64-129`, `apps/web/src/content/home.ts:6-40`.
2. `/decouverte` : essai sans compte (2 tickets d'essai), puis création de compte pour récupérer ses cartes.
   - Preuves : `apps/web/src/content/decouverte.ts`, `apps/web/src/routes/decouverte.tsx`, texte prérendu `packages/shared/src/seo-body.ts:190-218`.
3. Inscription `/register` (capte `?ref=` pour le parrainage) ou connexion `/login`, puis entrée dans les salles sous session (`/releve`, `/collection`, `/tableau`, `/atlas`, `/palmares`, `/market`…).
   - Preuves : `apps/web/src/routes/register.tsx:35,81-83`, `apps/web/src/lib/referral.ts:87-105`, `packages/shared/src/seo-meta.ts:100-214`.
4. Contenu public indexable hors session : `/regions` (liste des régions), `/regions/:code`, `/departements/:code`, `/rarete`, `/regles`, `/mentions-legales`, `/confidentialite`, `/archives/palmares` et `/archives/palmares/:label`, `/players/:id`.
   - Preuves : `packages/shared/src/seo-meta.ts:34-98,224-260,267-291`, `apps/api/src/routes/seo.ts:173-221`.
5. Partage : une carte ou l'Atlas peut être exporté en image canvas (image générée, `navigator.share` fichier ou téléchargement) avec un texte d'invitation incluant un lien de parrainage `/register?ref=CODE`. Il n'existe pas de page publique par carte possédée ni par région « gagnée » : `/card/:cardId` exige une session et est `noindex`.
   - Preuves : `apps/web/src/lib/card-share.ts:585-611`, `apps/web/src/lib/atlas-share.ts:402-421`, `packages/shared/src/card-share.ts:62-66`, `packages/shared/src/atlas-share.ts:124-129`, `packages/shared/src/referral.ts:54-56`, `apps/web/src/routes/card.$cardId.tsx:102-109`, `packages/shared/src/seo-meta.ts:202-207`.

### Preuves d'ensemble et niveau de confiance

| Affirmation | Fichier(s) porteur(s) | Confiance |
|---|---|---|
| SPA React/TanStack Router servie par l'API qui injecte `<head>` + corps prérendu | `apps/api/src/static.ts:273-372`, `apps/api/src/lib/seo-html.ts:89-142`, `apps/api/src/lib/seo-body.ts:142-177`, `apps/web/src/main.tsx:52-58` | CLAIR |
| L'indexabilité dépend entièrement de l'API (le `dist` statique est une coquille vide) | `apps/web/dist/index.html:56-86`, `Dockerfile:58-76` | CLAIR |
| Pages géographiques dynamiques depuis la base (119 URL : 18 régions + 101 départements) | `apps/api/src/services/geo-seo.ts:32-111`, `apps/api/src/routes/seo.ts:202-216` | CLAIR |
| Vitrines joueurs publiques côté API et dans le sitemap, mais écran client anonyme redirigé vers `/login` | `apps/api/src/routes/players.ts:117-132`, `apps/api/src/routes/seo.ts:111-148`, `apps/web/src/routes/players.$playerId.tsx:40-59` | CLAIR (contradiction interne lisible dans le code) |
| Mesure d'audience Umami + rejeu de session chargés sur `hexamap.fr` | `apps/web/src/lib/analytics.ts:28-54`, `packages/shared/src/analytics.ts:28-34`, `apps/web/src/main.tsx:13` | CLAIR |
| La politique de confidentialité affirme l'inverse | `apps/web/src/content/legal.ts:128,181` | CLAIR |
| Identité de l'éditeur non renseignée (`nd`) dans les mentions légales | `apps/web/src/content/legal.ts:6-12,53,103,117,157` | CLAIR |
| Le dictionnaire de toutes les entités (communes, rues) n'existe qu'en dev | `apps/web/src/routes/dictionnaire.index.tsx:54-57`, `apps/web/src/routes/dictionnaire_.$category.$refCode.tsx:37-41`, `apps/web/src/content/dictionnaire.ts:3-5` | CLAIR |
| Le build `apps/web/dist` est antérieur à une partie des sources (table SEO sans `/regles` ni `/decouverte`) | `apps/web/dist/assets/index-Byv2t71s.js` (table embarquée) vs `packages/shared/src/seo-meta.ts:51-63` | CLAIR (constat de divergence) |

### Trous (ce que le produit ne définit nulle part)

- Aucune page de lieu « commune » ou « rue » : seules 119 pages géographiques existent pour 34 869 communes annoncées dans la vitrine (`apps/web/src/content/home.ts:75-90`, `packages/shared/src/seo-body.ts:143`).
- Aucune stratégie de page joueur exploitable : la vitrine est marquée indexable et mise au sitemap, mais le visiteur anonyme est renvoyé à `/login` (`players.$playerId.tsx:57`).
- Aucune image Open Graph dynamique : une seule image de marque pour toutes les URL (`apps/api/src/lib/seo-html.ts:107`).
- Aucune mesure de conversion intermédiaire (visite → `/decouverte` → premier ticket → inscription) : 3 événements seulement déclarés (`packages/shared/src/analytics.ts:21`).
- Pas de consentement ni de mention d'Umami / de rejeu de session dans la politique de confidentialité, alors que les deux scripts sont chargés sans condition sur le domaine public (`apps/web/src/lib/analytics.ts:47-53`).
- Les mentions légales ne contiennent ni adresse, ni téléphone, ni courriel exploitables (`nd`).

### Critique séparée (a) de la réalisation et (b) de l'intention

- **(a) Réalisation vs intention** : l'appareil SEO technique est élaboré (table partagée, injection serveur, sitemap base, prérendu géographique, canonical/robots cohérents sur les pages publiques), mais il est percé par des contradictions internes : vitrines joueurs inaccessibles sans session, pages d'archives indexables sans corps prérendu, JSON-LD dupliqué, et une politique de confidentialité qui contredit le code de mesure. Le build statique reste une coquille vide : toute l'indexabilité repose sur l'injection API.
- **(b) Intention elle-même** : le choix de ne prérendre que tête + corps HTML statique (effacé ensuite par `createRoot`) est un compromis raisonnable pour une SPA existante sans TanStack Start, mais il plafonne la stratégie de contenu : pas de pages communes/rues, pas de contenu joueur, pas d'OG dynamique. Le choix d'ouvrir la vitrine joueur aux moteurs tout en la fermant aux anonymes est un contresens produit.

---

## 1. Périmètre réellement couvert

**Inspecté :**
- `apps/web/index.html`, `apps/web/dist/index.html`, `apps/web/dist/manifest.webmanifest`, `apps/web/dist/og/hexamap-1200x630.jpg`, `apps/web/dist/fonts/*`, `apps/web/dist/assets/*` (tailles, préchargements, chunk `Card`).
- `apps/web/vite.config.ts`, `apps/web/package.json`, `apps/web/src/main.tsx`, `apps/web/src/routeTree` / liste des routes dans `apps/web/src/routes/`, `apps/web/src/components/seo-head.tsx`, `apps/web/src/lib/seo.ts`, `apps/web/src/lib/analytics.ts`, `apps/web/src/lib/pwa.ts`, `apps/web/src/sw.ts`, `apps/web/src/content/{home,legal,dictionnaire,not-found}.ts`, `apps/web/src/components/layout/{nav-items,app-shell}.tsx`.
- Routes clés : `index`, `home`, `regions`, `regions_.$code`, `departements_.$code`, `archives.palmares`, `archives.palmares_.$label`, `players.$playerId`, `card.$cardId`, `dictionnaire.index`, `dictionnaire_.$category.$refCode`, `cercles`, `defis`, `souhaits`, `patrimoine`, `atelier`, `quetes`, `register`.
- API : `apps/api/src/app.ts`, `apps/api/src/static.ts`, `apps/api/src/lib/seo-html.ts`, `apps/api/src/lib/seo-body.ts`, `apps/api/src/routes/seo.ts`, `apps/api/src/services/geo-seo.ts`, `apps/api/src/routes/players.ts`, `apps/api/src/env.ts`, `apps/api/src/services/profile.ts` (extraits).
- Partagé : `packages/shared/src/seo-meta.ts`, `packages/shared/src/seo-body.ts`, `packages/shared/src/analytics.ts`, `packages/shared/src/palmares-archive.ts`, `packages/shared/src/atlas-share.ts`, `packages/shared/src/card-share.ts`, `packages/shared/src/referral.ts`.
- Déploiement : `Dockerfile`, `docker-compose.prod.yml`, `.env.example` (variables SEO/origine).
- Partage : `apps/web/src/lib/share.ts`, `card-share.ts`, `atlas-share.ts`, `components/atlas-share.tsx`, `lib/referral.ts`.

**Ignoré et pourquoi :**
- `packages/e2e`, `packages/spec` : non lus (hors périmètre marketing ; aucune preuve d'exécution de tests de toute façon).
- Le contenu détaillé des salles privées (market, tickets, etc.) : non pertinent pour l'acquisition/indexation, sauf mentions ponctuelles.
- `apps/api/src/services/chronique.ts` et les données DB : non interrogées (pas de base accessible en lecture seule garantie ; présence des 18 régions / 101 départements et des semaines d'archives non vérifiée en base).
- Les autres fichiers `audits/*.md` : non lus.
- Aucune autre source (`.docs`, README, commentaires de phase) utilisée comme preuve ; les commentaires ne sont cités que comme indices, jamais comme preuve d'état.

**Séparation code / extérieur (honnête) :**
- *Se corrige dans le code* : politique de confidentialité vs scripts analytics, mentions légales `nd`, redirection login des vitrines, titres manquants, prérendu archives, ROI JSON-LD, OG dynamique, poids du bundle, soft-404, sitemap.
- *Ne se joue qu'à l'extérieur* : nom de domaine et HTTPS, déclaration Search Console/Bing, backlinks et notoriété, rédaction éditoriale hors code, comptes sociaux, hébergement du collecteur `stats.hexamap.fr`, conformité RGPD (analyse juridique du rejeu de session), succès réel des liens de parrainage.

---

## 2. Verdict en 5 lignes max

L'échafaudage SEO est sérieux (head injecté côté API, table partagée, 119 pages géo prérendues, robots/sitemap dynamiques, canonical et robots cohérents), donc **ce n'est pas une SPA pure** : le HTML servi par l'API contient du vrai contenu sur les pages publiques fixes et géographiques. Mais l'indexabilité repose entièrement sur cette couche API : `apps/web/dist/index.html` est une coquille vide et `/index.html` est servi brut sans injection. Trois contradictions majeures : la politique de confidentialité affirme « aucune mesure d'audience » alors que le code charge Umami **et** un rejeu de session ; les vitrines joueurs sont au sitemap et indexables mais renvoient tout anonyme vers `/login` avec un titre et un corps génériques ; les mentions légales affichent `nd` pour adresse, téléphone et courriel. S'ajoutent un JSON-LD dupliqué, un OG unique pour tout le site, un prérendu absent sur les archives et un bundle initial très lourd (~1,76 Mo brut / ~357 Ko gzip préchargés). Enfin, la stratégie de contenu s'arrête à 119 pages (régions + départements) alors que 34 869 communes et des rues sont annoncées.

---

## 3. Constats

### [P1] La politique de confidentialité nie une mesure d'audience que le code active

- **Preuve** :
  - `apps/web/src/content/legal.ts:128` : « Ne sont pas collectés : aucune mesure d'audience, aucun traceur publicitaire. »
  - `apps/web/src/content/legal.ts:181` : « Aucun autre traceur n'est employé : ni mesure d'audience, ni publicité, ni bouton de réseau social. Aucune bannière de consentement n'est donc nécessaire. »
  - `apps/web/src/lib/analytics.ts:28-29,40-53` : `UMAMI_ORIGIN = 'https://stats.hexamap.fr'`, chargement de `script.js` **et** `recorder.js` (rejeu de session), `websiteId = 7e7ae756-…`, sans consentement.
  - `apps/web/src/main.tsx:13` : `installAnalytics()` appelé au démarrage.
  - `packages/shared/src/analytics.ts:28-34` : actif sur `hexamap.fr` et `www.hexamap.fr`.
  - Aucun bandeau ni appel de consentement trouvé (`grep "consent|umami|stats.hexamap"` dans `apps/web/src` : seuls `analytics.ts` et `legal.ts`).
- **Conséquence** : contradiction directe entre un document juridique publié et le comportement réel du site ; risque de non-conformité RGPD (rejeu de session, information/consentement) et perte de confiance si un utilisateur inspecte le réseau. Le texte prérendu de `/confidentialite` (`packages/shared/src/seo-body.ts:352`) diffuse aussi « Aucune mesure d'audience » aux robots.
- **Correction** : soit retirer `script.js`/`recorder.js` et l'événementiel associé, soit mettre à jour la politique (finalité, base légale, sous-traitant/hébergeur du collecteur, données enregistrées par le rejeu), ajouter le recueil du consentement avant chargement non essentiel et refléter le tout dans le texte prérendu. Trancher aussi le sort du fichier `packages/shared/src/analytics.ts` et des événements.
- **Effort** : S (code) / selon décision juridique externe.

### [P1] Les vitrines joueurs sont indexables et au sitemap, mais inaccessibles aux anonymes avec un contenu générique

- **Preuve** :
  - `packages/shared/src/seo-meta.ts:254-260` : `PLAYER_PAGE` avec `indexable: true`, titre générique « La Vitrine — Hexamap » ; `seoPageForPath` renvoie ce descripteur pour tout `/players/*` (lignes 267-270).
  - `apps/api/src/routes/seo.ts:111-148` : le sitemap liste jusqu'à 5 000 `/players/<uuid>` « publics ».
  - `apps/api/src/routes/players.ts:117-132` : l'API `GET /players/:id` est publique (session optionnelle).
  - `apps/web/src/routes/players.$playerId.tsx:40-59` : côté navigateur, `session.status === 'anonymous'` → `<Navigate to="/login" />`. Le titre personnalisé n'est posé qu'après chargement du profil (`lignes 76-90`).
  - `apps/api/src/lib/seo-html.ts:90-107` : pour `/players/:id` le serveur sert le titre/description génériques `PLAYER_PAGE` (pas de résolution DB) ; `apps/api/src/lib/seo-body.ts:142-160` + `packages/shared/src/seo-body.ts:121-384` : aucun modèle de corps pour `/players/*` → `#root` vide dans le HTML servi.
- **Conséquence** : un lien de vitrine partagé sur les réseaux montre à tout le monde « La Vitrine — Hexamap » avec l'image de marque générique ; un humain qui clique est renvoyé vers `/login` au lieu de voir la collection. Les moteurs reçoivent des centaines/milliers d'URL indexables, au même titre/description, sans contenu dans le HTML : *thin content* et budget de crawl gaspillé, exactement ce que le commentaire du sitemap prétend éviter.
- **Correction** : rendre la consultation anonyme de la vitrine publique (l'API le permet déjà) et prérendre côté serveur le pseudo, la bio, les compteurs et le meilleur tableau, avec titre/description/OG par joueur ; à défaut, passer `PLAYER_PAGE` en `noindex` et retirer les vitrines du sitemap tant que le prérendu n'existe pas.
- **Effort** : M.

### [P1] Mentions légales incomplètes : adresse, téléphone et courriel valent littéralement « nd »

- **Preuve** : `apps/web/src/content/legal.ts:6-12` : `address: 'nd'`, `phone: 'nd'`, `email: 'nd'` ; rendu dans `legal.ts:52-53` (« Domicile : nd. Téléphone : nd. Adresse électronique : nd. »), `legal.ts:103` (contact), `legal.ts:117` et `legal.ts:157` (responsable de traitement / droits). Le texte est prérendu et indexé sur `/mentions-legales` et `/confidentialite` (`packages/shared/src/seo-body.ts:318-363`). `LEGAL_PAGES_ENABLED = true` (`legal.ts:17`).
- **Conséquence** : page publique indexable affichant des champs vides, aucun moyen de contact pour un joueur ou pour exercer ses droits RGPD, et mentions obligatoires (LCEN) incomplètes. C'est aussi un signal de confiance négatif pour un visiteur qui vérifie qui édite le jeu.
- **Correction** : renseigner les vraies coordonnées de l'éditeur (ou un dispositif de contact conforme) dans `PUBLISHER` et vérifier que les textes prérendus se mettent à jour en conséquence.
- **Effort** : XS (code) / décision éditoriale externe.

### [P2] L'indexabilité repose entièrement sur l'API ; le build statique est une coquille vide et `/index.html` fuit sans injection

- **Preuve** :
  - `apps/web/dist/index.html:84-86` : `<body><div id="root"></div></body>` ; aucun contenu dans les fichiers du build (`find apps/web/dist -name '*.html'` → un seul `index.html`), pas de prérendu statique.
  - `apps/api/src/static.ts:273-372` : c'est `serveSpaFallback` qui injecte `<head>` et corps dans `index.html` à chaque navigation sans extension ; ce service n'est actif que via l'API Elysia (`apps/api/src/app.ts:245-251`).
  - `apps/api/src/static.ts:241-256` et `443-473` : une requête sur `/index.html` existe comme fichier explicite et est servie telle quelle par `serveExplicitAsset`, **sans** `injectSeoHead`/`injectSeoBody` (pas de canonical, pas de `meta robots`, pas d'OG, pas de JSON-LD injecté, corps vide).
  - `apps/api/src/static.ts:273-372` : toute route inconnue reçoit `200` + HTML, pas de 404.
- **Conséquence** : (1) si le `dist` est un jour servi par un CDN/statique ou si l'API est contournée, tout le site redevient une SPA vide pour les robots ; (2) `/index.html` est une URL accessible en 200, sans canonical ni directive, qui duplique l'accueil avec un `<title>` statique et sans OG ; (3) les routes inexistantes répondent 200 (soft 404), avec simplement `noindex` dans le `<head>` quand la table reconnaît l'absence.
- **Correction** : faire passer la requête `index.html` par le même injecteur (ou rediriger 301 vers `/`), et au minimum garantir que le déploiement cible reste l'API Elysia ; traiter les chemins inconnus par un vrai statut 404 (tout en conservant le fallback SPA pour les routes clientes connues) et ajouter un test de non-régression sur `/index.html`.
- **Effort** : XS/M.

### [P2] Les archives du Palmarès, présentes au sitemap, n'ont aucun corps prérendu et les libellés invalides restent indexables

- **Preuve** :
  - `packages/shared/src/seo-meta.ts:78-84` (`/archives/palmares` indexable) et `224-230,272-274` (`/archives/palmares/:label` indexable).
  - `apps/api/src/routes/seo.ts:190-201` : toutes les semaines réglées sont ajoutées au sitemap.
  - `packages/shared/src/seo-body.ts:121-384` : `staticSeoBody` n'a aucun cas `/archives/palmares` ni `/archives/palmares/:label` ; `apps/api/src/lib/seo-body.ts:90-135` ne gère que `/regions*` et `/departements*` → `resolveSeoBody` renvoie `null`, `#root` servi vide.
  - `apps/api/src/lib/seo-html.ts:93-101` : pour un libellé d'archive invalide, `archiveTitle`/`archiveDescription` valent `null`, mais `page = seoPageForPath(...)` est `PALMARES_ARCHIVE_PAGE` (`indexable: true`) → titre générique « Le Palmarès — archives », canonical et `index: follow`, alors que le client bascule en `noindex` (« Archive introuvable ») via `apps/web/src/lib/seo.ts:102-110`.
- **Conséquence** : les pages d'archives sont dans le sitemap mais un robot sans JS ne voit ni liste des semaines, ni podium, ni liens internes (les liens vivent uniquement dans le JS). Les URL `/archives/palmares/<inexistant>` répondent 200 en `index, follow` côté serveur et `noindex` côté client : signaux contradictoires et pages vides indexables.
- **Correction** : générer un corps prérendu pour l'index et chaque semaine (la donnée est déjà en base ; `loadArchiveWeeks` / le règlement gelé peuvent alimenter un `seo-body` dédié), et valider le libellé côté serveur (format + existence) pour servir `noindex` — voire 404 — sur un libellé inconnu. Aligner la règle client/serveur dans un seul module.
- **Effort** : M.

### [P2] Soft 404 indexables sur les codes géographiques invalides et les routes inconnues

- **Preuve** :
  - `apps/api/src/static.ts:273-372` : route inconnue → `200` avec HTML de repli.
  - `apps/api/src/lib/seo-html.ts:89-101` : `page` retombe sur `seoPageForPath(pathname)` ; pour `/regions/ZZ` ou `/departements/99`, `geoSeoPage` renvoie `null` (`apps/api/src/services/geo-seo.ts:98-105`), mais `seoPageForPath` renvoie `REGION_PAGE`/`DEPARTEMENT_PAGE` indexables (`packages/shared/src/seo-meta.ts:238-252,276-277`) → titre générique « Une région — Hexamap », canonical, `index, follow`.
  - `apps/web/src/lib/seo.ts:97-99` : côté client, `seoForPath` renvoie `null` pour tout `/regions/` et `/departements/`, donc le composant de route (`regions_.$code.tsx:20-31`) ne pose rien tant que `data === null` ; en cas d'erreur, le message « introuvable » s'affiche (`lignes 42-57`) mais la balise `robots` reste `index, follow` et le titre générique.
- **Conséquence** : des URL inexistantes ou mal saisies sont indexables, avec un titre/description génériques dupliqués sur toutes les fautes de frappe, et renvoient 200 au lieu de 404. Google peut les traiter comme soft 404, mais le budget de crawl et la qualité de l'index se dégradent.
- **Correction** : lorsque `geoSeoPage` renvoie `null` pour un chemin `/regions/:code` ou `/departements/:code` valide en forme mais absent de la base, forcer `noindex` et un statut 404 ; faire de même pour les routes inconnues (au moins `noindex` déjà prévu, idéalement 404) et harmoniser la décision client/serveur.
- **Effort** : S.

### [P2] Six salles de navigation affichent « Page introuvable — Hexamap » comme titre de document

- **Preuve** :
  - `apps/web/src/lib/seo.ts:112-115` : tout chemin absent de la table tombe sur `noindexHead({ title: 'Page introuvable — Hexamap' })`.
  - `packages/shared/src/seo-meta.ts:34-214` : la table ne contient ni `/atelier`, ni `/quetes`, ni `/defis`, ni `/cercles`, ni `/patrimoine`, ni `/souhaits`.
  - Ces salles sont pourtant dans la navigation : `apps/web/src/components/layout/nav-items.ts:78,84,91,98,104,116` ; et ce sont des routes réelles (`apps/web/src/routes/atelier.tsx`, `cercles.tsx`, `defis.tsx`, `patrimoine.tsx`, `quetes.tsx`, `souhaits.tsx`), réservées aux connectés (`cercles.tsx:89`, `defis.tsx:81`, `souhaits.tsx:75`, `patrimoine.tsx:52`, `atelier.tsx:98`, `quetes.tsx:53`).
  - Côté serveur, `apps/api/src/lib/seo-html.ts:99-101` retombe sur `BRAND_TITLE` + `noindex` (donc pas « Page introuvable », mais titre de marque générique).
- **Conséquence** : un joueur connecté qui ouvre « Les Défis », « Les Cercles », « Le Patrimoine », « Les Souhaits », « L'Atelier » ou « Les Quêtes » voit dans l'onglet et l'historique « Page introuvable — Hexamap » ; le titre est également `noindex` (souhaitable pour ces salles privées, mais le libellé est faux) et diffère entre le HTML servi et le client.
- **Correction** : ajouter dans `SEO_PAGES` les descripteurs `indexable: false` de ces six salles avec leurs titres français (comme les autres salles derrière session), et idéalement un test qui vérifie que chaque route de nav possède un descripteur.
- **Effort** : XS.

### [P2] Poids du chargement initial : ~1,76 Mo brut / ~357 Ko gzip préchargés, dont un chunk `Card` de 893 Ko sur toutes les pages

- **Preuve** :
  - `apps/web/dist/index.html:57-82` : 25 préchargements (`modulepreload` + stylesheet), dont `vendor-react` (400,4 Ko), `vendor-tanstack` (254,5 Ko), `index-Byv2t71s.js` (103,4 Ko), `Card-DcM741Ta.js` (893,4 Ko), `index-qHuyiKd8.css` (116,0 Ko).
  - Total brut des fichiers préchargés mesuré dans `apps/web/dist` : 1 757,3 Ko ; gzip cumulé : 357,5 Ko.
  - `apps/web/dist/assets/index-Byv2t71s.js:2` importe statiquement `Card-DcM741Ta.js`, ce qui explique le préchargement du chunk sur **toutes** les URL (y compris `/`, `/regions`, `/regles`).
  - `apps/web/vite.config.ts:61` fixe un seuil d'avertissement à 500 Ko, largement dépassé par `Card`.
- **Conséquence** : sur mobile, le chargement initial télécharge et parse ~357 Ko gzip de JS/CSS avant même l'hydratation React, alors que le HTML prérendu est déjà affiché puis remplacé. Risque élevé sur LCP/INP ; non mesuré ici (aucun Lighthouse/WebPageTest exécuté), mais l'ordre de grandeur est défavorable pour du trafic social/mobile.
- **Correction** : charger la route `/` en `lazy` (ou sortir `Card` du chemin critique de l'entrée) pour éviter que le chunk `Card` soit préchargé partout ; réduire les `modulepreload` générés et vérifier le découpage réel (le chunk `Card` semble contenir bien plus que le composant, à inspecter). Mesurer ensuite LCP/CLS/INP sur mobile.
- **Effort** : M.

### [P2] Open Graph / Twitter : une seule image de marque pour toutes les URL, aucun OG dynamique, et l'image générée par le partage n'est pas rattachée à une URL

- **Preuve** :
  - `apps/api/src/lib/seo-html.ts:107,114-127` : `og:image` toujours `DEFAULT_OG_IMAGE_PATH` (`/og/hexamap-1200x630.jpg`, 175 Ko, 1200×630) ; `og:url` vaut `${origin}${pathname}` ; `twitter:card = summary_large_image` ; pas de `twitter:site`.
  - `apps/web/src/lib/seo.ts:161-170` : le client ne met à jour que `title`, `description`, `robots`, `canonical` — jamais les balises OG/Twitter lors des navigations SPA.
  - `apps/web/src/lib/share.ts:22-36` : `navigator.share({ files, text, title })` partage un fichier image + texte + titre, pas une URL de page ; le texte contient un lien `/register?ref=CODE` (`packages/shared/src/card-share.ts:62-66`, `shared/referral.ts:54-56`).
  - `apps/web/src/lib/card-share.ts:585-611` et `apps/web/src/lib/atlas-share.ts:402-445` : images canvas 1080×1350 générées côté client mais jamais exposées à une URL publique / OG.
  - `/players/:id` : le titre OG servi reste générique (`apps/api/src/lib/seo-html.ts:99-101`), alors que le client pose « La collection de {pseudo} » après chargement (`players.$playerId.tsx:76-90`).
- **Conséquence** : quel que soit le lien collé sur un réseau social (accueil, région, département, archive, vitrine), la carte de prévisualisation affiche la même image de marque et, pour une vitrine, un titre générique. Une image de carte gagnée partagée par téléchargement ne produit aucun aperçu riche si le joueur colle ensuite l'URL de parrainage. Le principal levier viral (montrer sa carte/région) n'a pas de page partageable avec OG dédié.
- **Correction** : générer des images OG par type de page (au minimum une image par région/département et par carte ou set de cartes) servies par une route API/cache, et une page publique partageable pour une carte ou une région gagnée (ou réutiliser `/regions/:code` avec carte). Mettre à jour les métadonnées OG côté serveur pour les joueurs. Rattacher explicitement l'URL canonique de la page au partage.
- **Effort** : M/L.

### [P2] JSON-LD dupliqué et incomplet : deux graphes `WebSite` concurrents, peu de breadcrumbs/collections

- **Preuve** :
  - `apps/web/index.html:29-46` : bloc JSON-LD statique `Organization` + `WebSite` (sans `url` ni `@id`).
  - `apps/api/src/lib/seo-html.ts:147-156` : `injectSeoHead` supprime uniquement `<title>`, `<meta name="description">` et `<link rel="canonical">` ; le `<script type="application/ld+json">` statique **n'est pas retiré**.
  - `apps/api/src/lib/seo-html.ts:53-82` : bloc injecté = `WebSite` (avec `url`) sur toutes les pages, `VideoGame` + `Offer` sur `/`, `BreadcrumbList` **uniquement** sur `/rarete`.
  - Conséquence directe : le HTML servi sur `/` contient deux `WebSite` (l'un sans `url`, l'autre avec) et un `Organization` sans `url`/`@id`. Aucun `ItemList`/`CollectionPage` sur `/regions` (qui liste 18 liens) ni `BreadcrumbList` sur les 119 pages géographiques ou les archives.
- **Conséquence** : les validateurs Rich Results signalent des entités `WebSite` en double aux propriétés divergentes ; les pages géographiques (le cœur du potentiel long-tail) n'ont pas de fil d'Ariane structuré et `/regions` ne signale pas sa nature de collection.
- **Correction** : retirer le JSON-LD statique dans `injectSeoHead` (ou le supprimer de `index.html` et tout produire côté API), enrichir le graphe : `Organization` avec `url`/`logo`/`@id`, `WebSite` unique, `BreadcrumbList` sur `regions/:code`, `departements/:code`, archives, `CollectionPage`/`ItemList` sur `/regions` et `/archives/palmares`.
- **Effort** : S/M.

### [P2] Stratégie de contenu géographique plafonnée à 119 pages : les 34 869 communes et les rues ne sont ni routées, ni prérendues, ni au sitemap

- **Preuve** :
  - `apps/web/src/content/home.ts:75-90` et `packages/shared/src/seo-body.ts:143` annoncent « Les 34 869 communes » et les rues comme contenu central du jeu.
  - `apps/api/src/routes/seo.ts:202-216` : le sitemap géographique ne liste que `regions` + `departements` (18 + 101 = 119 URL).
  - `apps/api/src/lib/seo-body.ts:90-135` : modèles prérendus uniquement pour `/regions`, `/regions/:code`, `/departements/:code`.
  - `packages/shared/src/seo-meta.ts:238-252` : seuls `/regions/:code` et `/departements/:code` ont un descripteur géographique ; aucune route `/communes/:code` ou `/rues/...` dans `apps/web/src/routes/` (liste exhaustive des fichiers de route).
  - Le dictionnaire complet des entités (régions, départements, communes, rues) existe côté API et UI mais est explicitement limité au développement : `apps/web/src/routes/dictionnaire.index.tsx:54-57` et `dictionnaire_.$category.$refCode.tsx:37-41` (`if (!import.meta.env.DEV) throw notFound()`), `apps/web/src/content/dictionnaire.ts:3-5` (« page de développement, jamais servie en production »).
  - Dans le corps prérendu d'une région, les « communes les plus cotées » sont du texte non cliquable (`packages/shared/src/seo-body.ts:551-559`, `520-529`) : pas de maillage vers des fiches commune.
- **Conséquence** : le produit possède la donnée (population, rareté, score, département, région pour chaque commune) et un vocabulaire de page géographique, mais aucune architecture d'URL long-tail pour les communes/rues. Le sitemap et le maillage ne couvrent que 119 pages géographiques + archives + vitrines. Le texte prérendu de chaque région/département reste court (stats, chronique, top communes) et sans lien vers les communes.
- **Correction** : ouvrir une famille d'URL `/communes/:codeInsee` (et éventuellement `/rues/:id`) alimentée par le référentiel, avec titre/description/corps prérendus (population, rareté, score, département/région parents, communes voisines), ajout au sitemap par lots et maillage depuis les pages département/région (les top communes deviennent des liens). Commencer par un échantillon (communes > X habitants) pour maîtriser le budget de crawl et la qualité.
- **Effort** : L.

### [P3] Le sitemap est borné en silence à 5 000 vitrines et ne gère pas le passage à l'échelle

- **Preuve** : `apps/api/src/routes/seo.ts:26-30` (`PUBLIC_SHOWCASES_LIMIT = 5000`, « hors périmètre de cette phase »), `142` (`.limit(PUBLIC_SHOWCASES_LIMIT)`), `220` (un seul `<urlset>`), `174-177` et `204-213` (pas de `lastmod` pour les pages fixes et géo). `packages/shared/src/palmares-archive.ts:12` mentionne une limite de 104 semaines pour les archives mais le sitemap utilise `loadArchiveWeeks()` (`routes/seo.ts:194`), sans borne visible dans cette route.
- **Conséquence** : au-delà de 5 000 vitrines publiques, les plus anciennes disparaissent du sitemap sans signal ; le sitemap unique restera sous les 50 000 URL quelque temps mais aucune stratégie d'index de sitemaps n'existe. Les `lastmod` absents empêchent les moteurs de prioriser les modifications.
- **Correction** : prévoir dès que le nombre de vitrines approche le seuil un index de sitemaps (`sitemap-index.xml`) et des sitemaps partitionnés (fixes/géo, archives, vitrines par plage), avec `lastmod` réel sur les entités qui en portent un. Documenter la borne côté réponse ou l'exposer dans un index.
- **Effort** : S/M.

### [P3] Balise `google-site-verification` codée en dur dans `index.html` et potentiellement dupliquée par l'injection API

- **Preuve** : `apps/web/index.html:55` : `<meta name="google-site-verification" content="6q9dlj6R0e1KRpdJbqEUXWMK31DBdqpp4vQBlniZcS8">`. `apps/api/src/lib/seo-html.ts:130-137` ajoute une balise `google-site-verification` (et `msvalidate.01`) si `GOOGLE_SITE_VERIFICATION`/`BING_SITE_VERIFICATION` sont définis. `injectSeoHead` (`lignes 147-156`) ne retire pas la balise statique.
- **Conséquence** : si la variable d'environnement est renseignée avec un autre jeton (ou le même), le HTML servi contient deux balises de vérification ; si seul le statique compte, la vérification dépend d'un jeton non configurable par déploiement. La configuration Search Console/Bing n'est pas vérifiable depuis le code (voir §6).
- **Correction** : retirer la balise statique de `index.html` et laisser l'injection API gérer uniquement la variable d'environnement (ou l'inverse, mais une seule source), et ajouter un cas de test sur les balises de vérification.
- **Effort** : XS.

### [P3] La redirection `/home` est purement cliente et répond 200 `noindex` côté serveur

- **Preuve** : `apps/web/src/routes/home.tsx:8-11` : `beforeLoad` lève `redirect({ to: '/' })` (redirection SPA). Côté API, `/home` n'est pas dans `SEO_PAGES` : `serveSpaFallback` renvoie 200 avec `noindex` via `buildSeoHead` (`apps/api/src/lib/seo-html.ts:99-101,113`) et une coquille sans corps.
- **Conséquence** : une ancienne URL partagée `/home` ne transmet pas de signal 301 vers `/` et n'affiche un contenu qu'après exécution du JS ; sans JS elle reste une page vide `noindex`.
- **Correction** : ajouter une redirection HTTP 301/308 `/home` → `/` dans les routes API (ou au niveau du serveur web) et retirer la redirection cliente devenue redondante.
- **Effort** : XS.

### [P3] Le build `dist` présent est antérieur à la table SEO source (`/regles`, `/decouverte` absentes du bundle)

- **Preuve** : `apps/web/dist/assets/index-Byv2t71s.js` contient la table `SEO_PAGES` embarquée sans les entrées `/decouverte` ni `/regles` ; la source `packages/shared/src/seo-meta.ts:51-63` les déclare pourtant. Les fichiers de `dist` datent du 18/12 11:12 et plusieurs sources de `apps/web/src` du 18/12 22:51.
- **Conséquence** : si le `dist` actuel était déployé tel quel (par exemple copié dans l'image sans rebuild), `/decouverte` et `/regles` seraient `noindex` et sans corps prérendu côté client, alors que l'API les connaît (table shared côté API). En production, le `Dockerfile` reconstruit le web (`Dockerfile:56-59`), donc le risque est un risque de déploiement/process, pas une certitude de prod.
- **Correction** : reconstruire `apps/web/dist` avant tout déploiement et ajouter une vérification de fraîcheur/CI qui compare le hash de la table au bundle (ou empêche de servir un `dist` antérieur aux sources).
- **Effort** : XS.

### [P3] Mesure limitée à 3 événements personnalisés et active seulement sur `hexamap.fr` / `www.hexamap.fr`

- **Preuve** : `packages/shared/src/analytics.ts:21` : `ANALYTICS_EVENTS = ['signup', 'atlas_share', 'card_share']` ; seuls usages trouvés : `register.tsx:83` (`signup` avec `ref`), `card-share.ts:602-609`, `atlas-share.tsx:132-148`. `packages/shared/src/analytics.ts:28-34` : installation conditionnée aux seuls hôtes `hexamap.fr` et `www.hexamap.fr`. `apps/web/src/lib/analytics.ts:43` : hors de ces hôtes, aucun script, aucun événement.
- **Conséquence** : impossible de mesurer un tunnel d'acquisition (visite → `/decouverte` → premier ticket → création de compte), ni les partages de liens ou l'ouverture d'une vitrine ; si le domaine de production n'est pas exactement `hexamap.fr`/`www.hexamap.fr`, aucune mesure n'est collectée (domaine de prod non vérifiable ici). Les événements sont par ailleurs soumis au flou juridique du P1 sur la politique de confidentialité.
- **Correction** : après clarification juridique, définir une petite liste d'événements de conversion (arrivée sur `/decouverte`, premier ticket révélé, clic vers `/register`, inscription avec/sans parrainage, partage effectué) et rendre les hôtes de mesure configurables au build (issue de la config) plutôt qu'en dur. Ne rien collecter de plus que ce qui est déclaré dans la politique.
- **Effort** : S.

---

## 4. Écart entre ce que l'appli prétend être et ce qu'elle fait

| Ce que le code / le contenu affirme | Ce qui se passe réellement | Où est la cassure |
|---|---|---|
| Politique de confidentialité : « aucune mesure d'audience, aucun traceur » | Umami (`script.js`) **et** rejeu de session (`recorder.js`) sont chargés au démarrage sur `hexamap.fr` / `www.hexamap.fr`, sans consentement | `apps/web/src/content/legal.ts:128,181` vs `apps/web/src/lib/analytics.ts:28-53`, `main.tsx:13` |
| Mentions légales : « les informations d'identification exigées » | Adresse, téléphone, courriel affichés littéralement « nd » ; aucun contact possible | `apps/web/src/content/legal.ts:6-12,53,103,117,157` |
| Vitrines joueurs « publiques » (API publique, `indexable: true`, sitemap, commentaire « la vitrine publique d'un joueur ») | Le client redirige tout visiteur anonyme vers `/login` ; le serveur sert un titre/description génériques et un `#root` vide | `apps/api/src/routes/players.ts:117-132`, `seo-meta.ts:254-260`, `routes/seo.ts:111-148` vs `apps/web/src/routes/players.$playerId.tsx:40-59`, `api/lib/seo-html.ts:90-107` |
| Pages publiques prérendues / « le document servi ne doit en porter qu'un » | Les archives du Palmarès (index + semaines) sont indexables et au sitemap mais n'ont aucun corps prérendu ; un libellé invalide reste `index, follow` côté serveur | `packages/shared/src/seo-body.ts:121-384` (aucun cas archives), `apps/api/src/lib/seo-body.ts:90-135`, `seo-html.ts:99-101` vs `seo.ts:102-110` |
| Table SEO « propriétaire unique » et « une salle oubliée ne peut pas hériter d'un index » | Six salles de navigation existantes ne sont pas dans la table : titre client « Page introuvable — Hexamap », titre serveur de marque générique | `packages/shared/src/seo-meta.ts:34-214`, `apps/web/src/lib/seo.ts:112-115`, `components/layout/nav-items.ts:78-116` |
| « La France se collectionne » : 34 869 communes, rues | Aucune URL de commune ni de rue ; seules 119 pages géo + archives ; le dictionnaire des entités est dev-only | `apps/web/src/content/home.ts:75-90`, `packages/shared/src/seo-body.ts:143` vs `routes/seo.ts:202-216`, `dictionnaire.index.tsx:54-57` |
| Partage d'un gain (image générée, « Grattez votre ticket… → url ») | L'image est partagée comme fichier ou téléchargée mais aucune URL publique de carte/région gagnée n'existe avec OG dédié ; toutes les URL affichent la même image OG de marque | `apps/web/src/lib/share.ts:22-36`, `card-share.ts:585-611`, `api/lib/seo-html.ts:107` |
| JSON-LD : identité de marque et graphe structuré | Deux graphes `WebSite` coexistent dans le HTML servi (`index.html` statique non retiré + bloc injecté), `Organization` sans `url` | `apps/web/index.html:29-46`, `apps/api/src/lib/seo-html.ts:53-82,147-156` |
| `/decouverte` et `/regles` sont indexables dans la source | Le bundle `dist` présent ne les contient pas dans sa table (build antérieur aux sources) | `packages/shared/src/seo-meta.ts:51-63` vs `apps/web/dist/assets/index-Byv2t71s.js` |
| Éditeur joignable (`Publisher.email`), droits RGPD exerçables | Aucun moyen de contact renseigné | `apps/web/src/content/legal.ts:10-11,103,117,157` |

---

## 5. Ce qui est déjà bon (à ne PAS toucher sans raison)

- **Injection `<head>` côté serveur par page** : titre, description, canonical (uniquement sur pages indexables), `meta robots`, Open Graph/Twitter de base, JSON-LD, vérification Google/Bing, stripping des balises statiques en double (`apps/api/src/lib/seo-html.ts:89-162`, `apps/api/src/static.ts:280-371`). C'est la fondation à conserver et réutiliser pour étendre le prérendu.
- **Table SEO unique partagée web/API/sitemap** (`packages/shared/src/seo-meta.ts`) : source claire, `noindex` par défaut sur l'inconnu dans `seoForPath`, canonical auto-référent absolu (`seo.ts:43-65`). À conserver en l'étendant aux routes manquantes.
- **`robots.txt` et `sitemap.xml` en routes dynamiques** (`apps/api/src/routes/seo.ts`) : origine depuis `PUBLIC_ORIGIN`, pas de `Disallow` sur les salles privées (le `noindex` porte le refus), `Disallow /blasons/`, `X-Robots-Tag: noindex` sur `/api` (`apps/api/src/app.ts:167-205`), `Cache-Control: public, max-age=3600`, échappement XML, sitemap alimenté par la base (géo, semaines réglées, vitrines filtrées sur contenu réel).
- **Prérendu des pages publiques principales et géographiques** : `/`, `/decouverte`, `/regles`, `/rarete`, `/register`, légales, `/regions`, `/regions/:code`, `/departements/:code` avec corps `<main>` lisible sans JS et liens internes réels (départements, voisins, régions) (`packages/shared/src/seo-body.ts:121-643`, `apps/api/src/lib/seo-body.ts:90-160`). C'est exactement le bon pattern à étendre aux archives/communes/vitrines.
- **Titres/descriptions géographiques dynamiques** résolus depuis la base avec validation des codes avant lecture (`apps/api/src/services/geo-seo.ts:70-111`, `apps/api/src/lib/seo-body.ts:32-35,97-131`) et repli sans 500.
- **JSON-LD de base sur les pages injectées** : `WebSite` sur toutes, `VideoGame` + `Offer` gratuit sur `/` (`seo-html.ts:53-82`) — bon point de départ, à dédoublonner.
- **PWA installable et rétention** : manifeste complet (nom, langue, icônes 64/192/512 + maskable, `display: standalone`), service worker écrit à la main (navigation réseau d'abord, précache hors ligne seulement, `/blasons` en StaleWhileRevalidate), invitation de mise à jour (`apps/web/src/sw.ts`, `apps/web/src/lib/pwa.ts`, `public/manifest.webmanifest`, `dist/manifest.webmanifest`). Événements `push` et `notificationclick` présents.
- **Partage natif avec repli** : `navigator.share` fichier + repli téléchargement/copie, sans exception non gérée (`apps/web/src/lib/share.ts`), images canvas 1080×1350 et partage carte (`card-share.ts`, `atlas-share.ts`) — bonne base sur laquelle brancher des URL partageables/OG.
- **Parrainage intégré** : liens `/register?ref=CODE` (`packages/shared/src/referral.ts:54-56`), mémorisation du code à l'inscription (`apps/web/src/routes/register.tsx:35`), événement `signup` avec `ref` boolean (`register.tsx:83`).
- **Hygiène technique de base** : `lang="fr"`, viewport, favicon ICO+SVG+apple-touch, thème, `preload` des deux polices principales en woff2, `font-display: swap`, cache immuable sur `/assets/*`, `no-cache` sur `index.html` et `sw.js`, compression br/gzip des assets et du HTML, `Vary` correct, ETag par chemin+contenu (`static.ts:89-105,173-235`, `Dockerfile`).
- **Pages légales publiques** existantes et prérendues (à compléter, pas à supprimer), page 404 en français dans le vocabulaire du produit (`components/ui/not-found.tsx`).

---

## 6. Ce que je n'ai pas pu vérifier

- **Le domaine de production réel** et la valeur effective de `PUBLIC_ORIGIN`, `FRONTEND_URL`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` (non lisibles depuis le dépôt ; `.env` local non interprété comme production). Si la prod n'est pas sur `hexamap.fr`/`www.hexamap.fr`, la mesure d'audience est silencieusement inactive.
- **L'état réel de la base** : présence des 18 régions, 101 départements, des chroniques, des semaines réglées et du nombre de vitrines publiques. Le sitemap et les pages géo en dépendent ; non vérifié.
- **Le HTML effectivement servi en production** (headers HTTP réels, TLS, éventuel CDN/Traefik qui court-circuiterait l'API pour `/index.html` ou les assets, redirections), et le contenu de la réponse de `https://…/robots.txt` et `/sitemap.xml` en ligne.
- **Les Core Web Vitals mesurés** (LCP, CLS, INP), la performance réseau réelle, le rendu mobile et l'indexation effective par Google/Bing (Search Console non accessible). Les chiffres de bundle sont mesurés sur `apps/web/dist` local, pas sur le réseau.
- **L'activité du collecteur `stats.hexamap.fr`** (propriété, données réellement reçues, conservation, politique de rétention) et la conformité RGPD exacte du rejeu `recorder.js`.
- **L'existence et le comportement de `dist` en prod** : le build local présent est daté d'avant certaines sources ; je n'ai pas pu vérifier si l'image déployée a été reconstruite après.
- **L'usage réel des partages et du parrainage** (nombre de liens ouverts, conversions), faute de données analytics accessibles.
- **Le backlink / la notoriété / la stratégie réseaux sociaux** : hors codebase.

---

## 7. Plan d'action (top 10 par impact / effort)

1. **[P1, XS]** Renseigner `PUBLISHER` dans `apps/web/src/content/legal.ts` (adresse, téléphone, courriel réels) et vérifier le rendu prérendu de `/mentions-legales` et `/confidentialite`. Impact : conformité + confiance immédiate, coût minime.
2. **[P1, S]** Trancher la contradiction analytics/confidentialité : retirer Umami + `recorder.js` **ou** mettre à jour la politique + consentement + texte prérendu + sous-traitant. Impact : risque juridique et crédibilité.
3. **[P2, XS]** Ajouter les 6 salles manquantes (`/atelier`, `/quetes`, `/defis`, `/cercles`, `/patrimoine`, `/souhaits`) à `SEO_PAGES` en `indexable: false` avec leurs vrais titres. Impact : titres corrects pour les joueurs et cohérence serveur/client.
4. **[P1, M]** Ouvrir la vitrine joueur aux anonymes et prérendre côté serveur pseudo, bio, compteurs et meilleur tableau (ou à défaut retirer les vitrines du sitemap et les passer en `noindex`). Impact : rend les liens partagés utilisables et supprime des milliers de pages creuses.
5. **[P2, S/M]** Corriger les soft-404 et les signaux contradictoires : `/index.html` passe par l'injecteur (ou redirige vers `/`), chemins inconnus et codes géo/archives invalides en `noindex` (+ statut 404), validation des libellés d'archives côté serveur. Impact : hygiène d'indexation.
6. **[P2, S/M]** Dédupliquer le JSON-LD (retirer le bloc statique dans `injectSeoHead`), ajouter `Organization` complet, `BreadcrumbList` sur les pages géo/archives et `ItemList`/`CollectionPage` sur `/regions` et `/archives/palmares`. Impact : rich results et compréhension des collections.
7. **[P2, M]** Prérendre les archives du Palmarès (index + semaines) avec liste des semaines, podium et liens internes. Impact : les URL déjà au sitemap deviennent réellement crawlables sans JS.
8. **[P2, M]** Alléger le chemin critique : sortir `Card` du bundle d'entrée / charger `/` en lazy, réduire les `modulepreload` et re-mesurer LCP/INP mobile. Impact : conversion mobile et signaux CWV.
9. **[P2, M]** Images OG dynamiques par territoire/carte + page publique partageable d'une carte ou région gagnée, en réutilisant les canvas de partage et les routes API. Impact : viralité réelle des partages sur réseaux.
10. **[P2, L]** Lancer progressivement des pages communes (échantillon puis extension) alimentées par le référentiel, avec corps prérendu, liens depuis départements/régions et ajout au sitemap partitionné (avec index de sitemaps avant la borne des 5 000 vitrines). Impact : seul levier long-tail significatif à l'échelle des 34 869 communes.

---

## Question directe — si un lien Hexamap était partagé sur les réseaux aujourd'hui

- **Lien vers `/` (accueil)** : le robot social récupère le HTML servi par l'API, avec `<title>Hexamap — Collectionnez les lieux de France</title>`, la description de la table, `og:image` = `/og/hexamap-1200x630.jpg` (175 Ko, 1200×630), `twitter:card=summary_large_image`, et le corps prérendu (donc même sans JS, du contenu lisible). C'est propre, mais l'image est la même pour tout le site et il n'y a pas de `twitter:site`.
- **Lien vers `/regions/53` ou `/departements/29`** : le titre et la description sont personnalisés (nom, nombre de communes), le corps prérendu est présent, mais l'image sociale reste l'image de marque générique. Le clic fonctionne et affiche la page publique.
- **Lien vers `/archives/palmares/2026-W49`** : titre personnalisé (« Le Palmarès — semaine 49 de 2026 »), mais aucun corps prérendu dans le HTML ; un robot sans JS ne voit ni podium ni liens. Un humain avec JS voit la page après chargement.
- **Lien vers `/players/<id>`** : le robot reçoit un titre générique « La Vitrine — Hexamap », une description générique et l'image de marque, sans contenu dans `#root` ; un humain anonyme qui clique est redirigé vers `/login` par le routeur. Le lien de vitrine est donc inutilisable en acquisition.
- **Lien vers `/card/<id>`** : `noindex`, OG générique, clic renvoyé vers `/login` (session requise). Il n'existe pas de page publique d'une carte gagnée.
- **Lien `/index.html` collé tel quel** : l'API sert le fichier brut sans injection : titre statique de marque, pas de balises Open Graph, corps vide, 200 sans canonical ni `noindex`.
- **Lien de parrainage `/register?ref=CODE`** : le HTML servi est celui de `/register` (prérendu, indexable), et le code est mémorisé à l'ouverture de la page d'inscription (`register.tsx:35`, `referral.ts:90-105`). Le partage natif d'une image de carte envoie le fichier image + le texte contenant ce lien, mais l'image n'apparaît dans aucun aperçu de lien : si le destinataire colle uniquement l'URL, il retombe sur l'image OG de marque.
