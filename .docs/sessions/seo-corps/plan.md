# Plan — Corps de page composé côté serveur (SEO)

> Session `seo-corps`. Suite de `seo-fond`, qui avait livré le `<head>` par URL et
> laissé le `<body>` vide. Statut : **plan validé, phase 0 non commencée**.

## 0. Diagnostic mesuré

Search Console, 13/12/2026 :

| État | Nombre | Pages |
| :--- | ---: | :--- |
| Correctement indexées | 28 | archives du Palmarès |
| Explorée, actuellement non indexée | 4 | départements |
| Exclues par `noindex` | 4 | salles du jeu — **comportement voulu** |

**36 URLs connues sur les 180 du sitemap.** Le sitemap n'a pas de `lastmod` (choix assumé)
et les archives s'indexent, donc la découverte fonctionne : c'est la **qualité** qui bloque,
pas l'accessibilité.

Mesures sur le site en production :

- `GET /` → 200, 5 853 o, `text/html`, **avec** UA Googlebot.
- `<head>` servi complet et par URL : `title`, `description`, `canonical`, Open Graph,
  `twitter:card`, JSON-LD `WebSite` + `VideoGame` + `Offer`.
- `GET /departements/75` → `<title>Paris — les communes du département et leur rareté</title>`.
- `<body>` → `<div id="root"></div>`, **vide sur toutes les pages**.
- `GET /sitemap.xml` → 200, 180 `<loc>`. `GET /robots.txt` → 200, `Sitemap:` déclaré.
- `https://www.hexamap.fr` → **échec TLS** : le certificat ne porte que `DNS:hexamap.fr`.

Conclusion : le référentiel de titres est réparé, le corps ne l'est pas. Les 4 pages
« explorée, non indexée » sont des départements : Google les a lues, a reçu un `<head>`
correct et zéro contenu, et les a écartées. Le manque est structurel et localisé.

## 1. Décisions

| # | Décision | Motif |
| :--- | :--- | :--- |
| D1 | **Pas de TanStack Start, pas de SSR React.** | Le besoin est de rendre 180 URLs de référentiel, pas des pages personnalisées. Les salles de jeu sont `noindex`. Une seconde chaîne de rendu (bundle web sous Node, hydratation, SW à réconcilier) coûte cher pour un gain nul ici. `seo-fond` avait déjà écarté le prérendu pour cette raison précise. |
| D2 | **Composition de chaînes dans l'API**, au même endroit que `buildSeoHead`. | Le mécanisme existe, il est testé (`static.spec.ts`), il est déjà servi en production. |
| D3 | **Octets identiques pour tous les agents.** Aucun branchement sur `User-Agent`. | Le contenu est le même pour le bot et pour l'humain : ce n'est pas du cloaking, c'est un prérendu. Un branchement UA serait une faute. |
| D4 | **Périmètre = les URLs indexables du sitemap.** Les 4 pages `noindex` ne reçoivent aucun corps. | Une salle derrière session n'a pas de valeur SEO ; lui donner du texte serait un signal confus. |
| D5 | **Fonctions de rendu pures dans `packages/shared`**, données injectées. | Testable sans base, réutilisable, et `packages/spec` peut l'atteindre. |
| D6 | **Données = `services/geo.ts` + `ref_chroniques`.** | `loadRegion`, `loadDepartment`, `listRegions`, `listGeoIndex` produisent déjà exactement ce que rend le front. Rien à reconstruire. |
| D7 | **Échec de base ⇒ pas de corps, 200, jamais 500.** | Même politique que le sitemap (`seo.ts:176-213`) : le SEO dégradé ne doit pas casser le service. |
| D8 | **Cache mémoire 10 min + `Cache-Control: no-cache` inchangé.** | Aligné sur `geo-seo.ts` (`CACHE_TTL_MS`). `no-cache` sur `index.html` reste correct : c'est la bonne consigne pour un HTML qui change. |

## 2. Le contrat — ce que la spec doit verrouiller

### Invariants

1. `GET <url indexable>` sert un `<body>` non vide, **sans JavaScript**.
2. **Un seul `<h1>`** dans le document servi.
3. Le `<head>` est **inchangé** : `static.spec.ts` reste vert, sans modification.
4. Les pages `noindex` servent **exactement** le `<body>` actuel (`<div id="root"></div>`).
5. Aucune réponse ne varie selon `User-Agent`, `Sec-Fetch-*`, ni l'adresse du client.
6. Base indisponible ⇒ corps absent, statut 200, `<head>` servi normalement.
7. Caractères échappés : `&`, `<`, `>`, `"` dans tout texte venu de la base.
8. Toute chronique affichée porte **son crédit et son lien source** (obligation CC BY-SA 4.0).
9. Le document servi reste sous **60 Ko** non compressé.
10. Aucun appel réseau externe ajouté au runtime.

### Contenu par famille d'URL

| URL | Corps servi |
| :--- | :--- |
| `/` | Chapeau du jeu (ce qu'il est, comment on y joue), lien vers `/rarete`, `/regions`, `/register` |
| `/rarete` | Les paliers de rareté, leur nom, ce qu'ils impliquent (existe déjà en React) |
| `/regions` | Liste des 18 régions liées + chapeau |
| `/regions/:code` ×18 | `<h1>` = nom, comptes (départements, communes), chronique, liste des départements liés, `topCommunes` |
| `/departements/:code` ×101 | `<h1>` = nom, comptes (communes, région), chronique + repères, `topCommunes`, département voisins liés, lien vers la région |
| `/archives/palmares` et semaines | **hors phase 1-2** : déjà indexées, gain marginal |

Le corps géographique **doit** reprendre les textes déjà rendus par `regions_.$code.tsx` et
`departements_.$code.tsx` : même `<h1>`, mêmes comptes, mêmes listes. Pas de section
inventée (ni tableau de paliers, ni « records »).

## 3. Architecture du code

```
packages/shared/src/seo-body.ts        NOUVEAU  rendu pur : modèle → fragment HTML
apps/api/src/lib/seo-body.ts           NOUVEAU  modèle depuis la base, cache 10 min,
                                                 injectSeoBody(html, fragment)
apps/api/src/services/chronique.ts     NOUVEAU  loadChronique extrait de routes/cards.ts
apps/api/src/static.ts                 MODIFIÉ  un appel après injectSeoHead
packages/spec/src/seo-body.spec.ts     NOUVEAU  le contrat du §2
```

**Point d'insertion** : `serveSpaFallback` (`apps/api/src/static.ts:264-352`) lit
`index.html` à chaque requête et appelle déjà `injectSeoHead(…, pathname, …)` à la ligne
279. `injectSeoBody` s'applique juste après, sur le même document. Le remplacement vise
`<div id="root"></div>` et y insère le fragment **à l'intérieur** de `#root` :

```html
<div id="root"><main>…corps…</main></div>
```

React monte avec `createRoot` (`apps/web/src/main.tsx:52-58`), pas `hydrateRoot` : il
**efface** ce contenu et rend l'application. C'est le comportement d'un prérendu.

Le cache de compression (`compression-cache.ts`) a une clé qui inclut déjà le `pathname` :
deux corps différents ne peuvent pas se mélanger. `spaFallbackEtag` inclut aussi le
`pathname` (l.289).

`loadChronique` est aujourd'hui **privé à `routes/cards.ts`** (l.148-177). Il faut
l'extraire dans un service, sans changer son comportement ni son schéma de sortie.

## 4. Phases

### Phase 0 — Le document et le contrat (aucune ligne d'implémentation)

- [x] Amender `.docs/01-architecture.md` §4.12 : remplacer la limite « pas de rendu serveur
      React » par la décision D1+D2 (pas de SSR React ; corps composé par l'API).
      Distinguer explicitement les deux choses.
- [x] Écrire `packages/spec/src/seo-body.spec.ts` : les 10 invariants, en rouge.
- [x] Mettre à jour `.docs/03-active-task.md` (branche annoncée : `feat/seo-corps`).

**Sortie** : spec rouge, docs à jour, `bun run gate` encore verte hors nouveaux tests.

### Phase 1 — Le gabarit statique (prove the mechanism)

Pages sans base : `/`, `/rarete`, `/mentions-legales`, `/confidentialite`, `/register`.

- [x] `packages/shared/src/seo-body.ts` : modèle + rendu, tests unitaires.
- [x] `apps/api/src/lib/seo-body.ts` : `injectSeoBody`, sans dépendance base.
- [x] `apps/api/src/static.ts` : câblage.
- [x] Specs : navbar de liens présente, un seul `<h1>`, pages `noindex` intactes, `head` intact.

**Sortie** : `GET /` sert du texte. Petite surface, mécanique prouvée, zéro risque base.

### Phase 2 — Les pages géographiques (le vrai gain)

- [x] `services/chronique.ts` : extraction de `loadChronique`.
- [x] `lib/seo-body.ts` : `loadRegion` / `loadDepartment` → modèle, cache TTL 10 min.
- [x] `seo-body.ts` (partagé) : rendu région et département, avec les liens internes.
- [x] Specs : `/regions/84`, `/regions/11`, `2A`, `2B`, un code inconnu (404 propre),
      parité `<h1>` avec le libellé React, crédit de chronique présent, base tombée ⇒ pas de corps.

**Décisions prises seul, en implémentant :**

- **Le référentiel de la spec est semé**, pas supposé importé : aucune autre spec ne crée
  `84` ni `75`, et une base de test neuve est vide. Les lignes créées sont retirées à la fin ;
  une base déjà importée n'est pas abîmée (`on conflict` évité, on n'insère que l'absent).
- **`SeoBodySection.links`** ajouté : les départements d'une région et les voisins d'un
  département sont des liens, et `items` ne sait rendre que du texte. Champ optionnel, donc
  aucun rendu existant ne change.
- **Les entrées du rendu gardent la clé de rareté** (`GeoCommuneInput.rarity`), le libellé est
  résolu dans `packages/shared` via `RARITY_LABELS` ; `SeoGeoCommune` est la forme rendue.
- **Une panne de base est simulée par une couture explicite** (`setGeoSeoSource`, réservé aux
  specs) : `mock.module` n'existe nulle part dans le dépôt et fuiterait d'un fichier de spec à
  l'autre dans le même processus.
- **Le test « aucun corps sur `/regions` et `/departements/75` » de la phase 1 est retiré** : il
  se déclarait explicitement verrou de la phase 2 et devient faux par construction.

**Sortie** : les 119 pages ont du contenu et un maillage. C'est ce qui doit faire basculer
les 4 « explorée, non indexée ».

**Close le 13/12/2026, gate verte (1 078 specs).** Un défaut de justesse a été trouvé à la
relecture, après coup, et corrigé : ni l'ETag ni la clé du cache de compression ne portaient
le contenu, alors que le document dépend désormais de la base. Sans correctif, une chronique
modifiée n'aurait jamais atteint le client avant un redéploiement. Voir §5.

### Phase 3 — Amorçage du cache de requêtes (optionnel, recommandé)

Sans elle, l'utilisateur voit : corps serveur → `GEO.loading` (le temps des requêtes Eden)
→ même contenu. Les textes se répètent donc deux fois à l'écran sur une connexion lente.

- Émettre les données déjà chargées dans un `<script type="application/json" id="__hexamap">`.
- Dans `main.tsx`, semer le `QueryClient` avant le premier rendu.

**Sortie** : remplacement invisible, et une requête de moins par visite.

### Phase 4 — Palmarès (optionnel)

28 pages déjà indexées, corps vide. Gain marginal : à faire seulement si les phases 1-2
montrent un effet mesurable.

### Hors chantier, à traiter à part

- **`www.hexamap.fr`** : ajouter le SAN au certificat et rediriger en 301 vers l'apex.
  Aujourd'hui tout lien externe en `www` casse. C'est de l'infra, pas du code.
- `lastmod` dans le sitemap : **ne pas** l'ajouter. `ref_*` n'a pas d'horodatage.
- Communes dans le sitemap : **non**. 34 869 pages de contenu mince dilueraient le crawl (§4.12).
- Backlinks, fiche presse, Bing Webmaster Tools : hors code, mais sans eux le plafond reste bas.

## 5. Risques et parades

| Risque | Parade |
| :--- | :--- |
| Flash : le contenu serveur disparaît au montage | Phase 3 ; à défaut, mesurer et accepter (le contenu revient identique) |
| Divergence entre le texte serveur et le JSX | Spec de parité sur `<h1>` et les comptes ; textes dans `packages/shared` |
| Duplication des libellés `content/geo` (web) / `seo-body` (API) | Assumé, borné à ~6 phrases, verrouillé par la spec de parité |
| Coût base par requête HTML | TTL 10 min + volume réel : ~180 URLs crawlées, pas du trafic humain massif |
| Contenu mince malgré tout | La chronique (600 car.) est la seule prose unique disponible ; on ne peut pas inventer mieux sans rédaction |
| Perte de crédit CC BY-SA | Invariant 8, testé |
| Casser `static.spec.ts` | Invariant 3 : le `<head>` n'est pas touché par ce chantier |
| Le document dépend de la base, donc les validateurs doivent porter une empreinte du contenu | `spaFallbackEtag` et la clé de `cachedCompression` portent `htmlHash` (`apps/api/src/static.ts`) ; non-régression dans `seo-body.spec.ts` (ETag différent, pas de 304, nouveau corps gzip) |

## 6. Critère de réussite

À 6-8 semaines : les 4 pages « explorée, non indexée » passent en « indexée », et le nombre
d'URLs connues dépasse la centaine. Aucune promesse sur « hexamap » en marque : ce nom est
disputé par un acteur établi, et l'autorité se gagne par les liens, pas par le HTML.
