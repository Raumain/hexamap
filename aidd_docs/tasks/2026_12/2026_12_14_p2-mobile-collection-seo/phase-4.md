---
status: pending
---

# Instruction: SEO longue traîne — pages communes et Open Graph enrichi

## Architecture projection

```txt
.
├── packages/shared/src/seo-meta.ts                       ✏️ modify  (SEO_COMMUNE_LIMIT et types si besoin)
├── packages/shared/src/seo-body.ts                       ✏️ modify  (communeSeoBody + liens internes)
├── packages/shared/src/index.ts                          ✏️ modify  (exporter si nouveau modèle)
├── apps/api/src/services/geo.ts                          ✏️ modify  (listCommuneSeo, loadCommuneSeo, liste top 500)
├── apps/api/src/services/geo-seo.ts                      ✏️ modify  (index communes, reconnaissance /communes/:code, meta)
├── apps/api/src/lib/seo-body.ts                          ✏️ modify  (COMMUNE_PATH, source, modèle commune)
├── apps/api/src/routes/geo.ts                            ✏️ modify  (GET /geo/communes/:code public)
├── apps/api/src/routes/seo.ts                            ✏️ modify  (sitemap : ajouter les 500 communes)
├── apps/api/src/static.ts                                ✏️ modify  (si le repli SPA / 404 des pages géo doit reconnaître /communes)
├── apps/web/src/routes/communes_.$code.tsx               ✅ create  (page publique commune)
├── apps/web/src/lib/seo.ts                               ✏️ modify  (reconnaissance des routes SEO si nécessaire)
├── apps/web/src/content/seo.ts                           ✅ create  (libellés français de la page)
├── packages/spec/src/seo-body.spec.ts                    ✏️ modify  (modèle commune)
├── packages/spec/src/seo-meta.spec.ts                    ✏️ modify  (métadonnées commune)
├── packages/spec/src/seo.spec.ts                         ✏️ modify  (sitemap et OG page commune)
├── packages/e2e/tests/seo.spec.ts                        ✏️ modify  (page commune, OG, canonique, noindex salles privées)
├── .docs/01-architecture.md                              ✏️ modify  (§4.12)
├── DESIGN_SYSTEM.md                                      ✏️ modify  (§8 page commune si UI)
├── .docs/03-active-task.md                               ✏️ modify  (statut)
└── .docs/INDEX.md                                        ✏️ modify  (régénéré par docs:index)
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| --- | --- | --- | --- |
| Setup | `createDb`/`runMigrations`, insérer des `ref_regions` (code `99`), `ref_departements` (`99`, région `99`), `ref_communes` (`99001` population 3000, `99002` population 1000, `99003` population 500) et une `ref_chroniques` (`ref_type='COMMUNE'`, `ref_code='99001'`, `resume`, `source_url`), puis `resetSeoBodyCache()` (patron `packages/spec/src/seo-body.spec.ts`) | `GET /communes/99001` renvoie 200 HTML avec titre/description/canonique/OG et corps SSR ; le corps contient le nom, la population, le département 99, la région 99 et la chronique | api |
| Happy path | `GET /sitemap.xml` | L'URL absolue `/communes/99001`, `/communes/99002`, `/communes/99003` figure dans le sitemap (si elles sont dans le top 500) ; les pages fixes, vitrines, archives et pages géo existantes restent présentes | api |
| Edge case | `GET /communes/99999` (inexistante) ou une commune hors échantillon (limite injectée à 1 via la source de test `setGeoSeoSource` ou `SEO_COMMUNE_LIMIT` de test) | 404 propre (ou comportement 404 des pages géo existantes, à reprendre de `departements_.$code.tsx`/`static.ts`) ; aucune fuite, aucune erreur 500 ; une commune hors top 500 n'est pas dans le sitemap | api |
| Edge case | Vérifier les métadonnées de `/communes/99001` | `og:title`, `og:description`, `og:url` sont propres à la commune ; `og:image` reste `DEFAULT_OG_IMAGE_PATH` (image statique existante) ; `canonical` absolue ; le HTML est valide et sans double balise | api |
| Edge case | Page commune sans chronique ou avec population nulle | Le corps SSR reste complet et lisible sans bloc chronique vide ; aucun débordement de texte | api |
| Edge case | Salles privées (`/tableaux`, `/market/mine`, `/guichet`) et routes inconnues | Elles restent `noindex` et absentes du sitemap ; le sitemap supporte toujours la borne 50 000 URL et les pannes gracieuses (avertissements `console.warn`, sitemap réduit) | api |
| Edge case | Vérifier le câblage existant | `seo-body.ts` garde son cache 10 min/140 entrées et son injection `injectSeoBody` ; `seo-html.ts` génère déjà OG/Twitter depuis `SeoPageMeta` (aucune dépendance d'image ajoutée) ; `geo-seo.ts` garde son cache 10 min | api |
| Teardown | Supprimer les `ref_*` préfixés/recréés et appeler `resetSeoBodyCache()`, `db.destroy()` | Base et caches rendus à l'état initial | system |
| Happy path (navigateur) | Ouvrir `/communes/99001` (fixture ou commune réelle du top 500) | La page est lisible à 390 px, titre/liens internes vers département/région/dictionnaire/Atlas fonctionnels, pas de débordement horizontal | browser |

## Wireframe

```txt
Page /communes/:code — 390 px
┌──────────────────────────────────────────────┐
│ (1) En-tête : nom de la commune · département │
├──────────────────────────────────────────────┤
│ (2) Données : population, région, rareté      │
├──────────────────────────────────────────────┤
│ (3) Chronique du lieu (si disponible)         │
├──────────────────────────────────────────────┤
│ (4) Liens internes : département, région,      │
│     dictionnaire, Atlas, retour à la collection │
└──────────────────────────────────────────────┘
```

1. Titre et fil d'Ariane vers département et région.
2. Chiffres clés issus du référentiel.
3. Bloc chronique avec crédit source.
4. Liens internes et action de retour.

## Tasks to do

### `1)` Constat vérifié du dépôt à respecter

1. `apps/api/src/services/geo-seo.ts` ne reconnaît aujourd'hui que `/regions/:code` et `/departements/:code` (l. 92-111), possède un cache de 10 min (l. 17) et un index `{ regions, departements }` (l. 24-30). `apps/api/src/lib/seo-body.ts` a `REGION_PATH`/`DEPARTEMENT_PATH` (l. 32-35), `setGeoSeoSource` (l. 82), `geoModel` (l. 91), `resolveSeoBody` (l. 140) et un cache 10 min/140 entrées (l. 27-30). `packages/shared/src/seo-body.ts` fournit `regionSeoBody`/`departementSeoBody`/`regionsIndexSeoBody` et les helpers `chroniqueSection`/`communeItem` (l. 386-402) ; il n'existe ni `communeSeoBody` ni modèle commune.
2. `apps/api/src/lib/seo-html.ts` génère déjà `og:title`, `og:description`, `og:url`, `og:image` statique `DEFAULT_OG_IMAGE_PATH` (`seo-html.ts:107,114-127`) depuis `SeoPageMeta` : ne pas ajouter de génération d'image ni de dépendance ; vérifier seulement que `buildSeoHead` reçoit le descripteur de la page commune.
3. `packages/shared/src/seo-meta.ts` expose `SeoPageMeta`, `seoPageForPath`, `sitemapPaths` ; `apps/api/src/routes/seo.ts` compose le sitemap (pages fixes l. 174, vitrines l. 140-141, archives l. 199, pages géo l. 215) avec `CACHE_CONTROL` et la borne 50 000 (l. 26-30). Ne pas casser la dégradation gracieuse.
4. `apps/api/src/services/geo.ts` expose `listRegions`, `loadRegion`, `loadDepartment`, `listGeoIndex` ; il n'existe pas de `loadCommune`. `ref_communes` contient `code_insee`, `nom`, `code_departement`, `code_region`, `population`, `rarete`, `score_base`, `blason_url`, `blason_credit`, `path_d`, `view_box` ; `ref_chroniques` utilise la clé polymorphe `(ref_type='COMMUNE', ref_code=code_insee)` (`0028_chroniques.ts`, `schema.ts:364-378`).
5. `apps/web/src/routes/departements_.$code.tsx` utilise `createFileRoute('/departements_/$code')` et `useSeoHead(...)` ; `apps/web/src/lib/seo.ts` expose `seoForPath`, `publicHead`, `applySeoHead`. Les tests SEO existants sont `packages/spec/src/seo-body.spec.ts`, `seo-meta.spec.ts`, `seo.spec.ts` (fixtures documentées l. 7-21, 51, 64-65 ; cas sitemap l. 156-243) et `seo.spec.ts` E2E. `static.ts` sert le repli SPA et l'injection (`routeWeb` l. 443, `serveSpaFallback` l. 273) : lire comment `/regions/:code` et `/departements/:code` y sont reconnus pour reproduire exactement le même comportement sur `/communes/:code`.

### `2)` Contrat partagé et specs rouges

1. Étendre `packages/shared/src/seo-meta.ts` avec `SEO_COMMUNE_LIMIT = 500` (constante partagée) et les types nécessaires ; étendre `packages/shared/src/seo-body.ts` avec `GeoCommuneSeoInput` (code, nom, population, rarete, codeDepartement, nomDepartement, codeRegion, nomRegion, chronique?: SeoChronique | null) et `communeSeoBody(input): SeoBodyModel` : titre `h1` nom, section données, bloc chronique optionnel via `chroniqueSection` (aucun bloc vide), liens internes vers `/departements/:code`, `/regions/:code`, `/dictionnaire`, `/atlas`, `/`. Exporter depuis `index.ts` si nécessaire.
2. Écrire ou étendre les specs avant le code : `seo-body.spec.ts` (modèle commune avec/sans chronique, liens internes, échappement), `seo-meta.spec.ts` (descripteur page commune, `SEO_COMMUNE_LIMIT`), `seo.spec.ts` (sitemap inclut les communes éligibles, exclut les autres, borne et pannes gracieuses), et les fixtures `ref_*` avec préfixe nettoyé.
3. Définir le format d'URL : `/communes/:codeInsee` où `codeInsee` respecte `/^(?:\d{5}|2[AB]\d{3})$/` (Corse `2A/2B` + 3 chiffres, DROM inclus dans les 5 chiffres).

### `3)` API, SSR, sitemap et OG

1. Étendre `apps/api/src/services/geo.ts` : `listCommuneSeo(exec, limit = SEO_COMMUNE_LIMIT)` (top communes par population décroissante, code INSEE croissant, jointure département/région, colonnes nécessaires, aucune géométrie lourde) et `loadCommuneSeo(exec, codeInsee)` (commune + département + région + chronique si `ref_chroniques` `COMMUNE` existe, retourne `null` si inconnue) ; ajouter une route publique `GET /api/v1/geo/communes/:code` dans `apps/api/src/routes/geo.ts` (même schéma de réponse/erreur que les routes géo existantes, 404 si absente) pour la page cliente.
2. Étendre `apps/api/src/services/geo-seo.ts` : l'index garde les régions/départements et ajoute les communes éligibles (top `SEO_COMMUNE_LIMIT`, ou source injectable pour les tests) ; `communePage(commune)` produit un `SeoPageMeta` `path: '/communes/:code'`, titre `${nom} — ${departement} — Hexamap`, description avec population/région, `indexable: true` ; `geoSeoPage` reconnaît `/^\/communes\/([^/]+)$/` après décodage, valide le format et ne renvoie un descripteur que pour une commune de l'index (sinon `null`).
3. Étendre `apps/api/src/lib/seo-body.ts` : ajouter `COMMUNE_PATH = /^\/communes\/([^/]+)$/`, `COMMUNE_CODE` (même regex), étendre `GeoSeoSource` avec `loadCommuneSeo` et `listCommuneSeo` (au besoin via `geo-seo.ts`) ; dans `geoModel`, brancher `communeSeoBody` ; conserver `resolveSeoBody` et l'injection `injectSeoBody` ; vérifier que le cache 140 entrées reste acceptable pour 500 pages (sinon taille bornée explicite dans le plan de code).
4. Étendre `apps/api/src/routes/seo.ts` : ajouter au sitemap les chemins `/communes/:code` des communes éligibles (appel borné à `SEO_COMMUNE_LIMIT`, dégradation gracieuse en cas d'échec de lecture, `escapeXml` et dateOnly existants) ; ne pas dépasser 50 000 URL et ne pas ajouter de salles privées.
5. Vérifier `apps/api/src/static.ts` : lire le traitement actuel de `/regions/:code` et `/departements/:code` (reconnaissance `geoSeoPage`, `resolveSeoBody`, `buildSeoHead`, statut 404/SPA) et l'étendre à `/communes/:code` ; si les pages géographiques existantes renvoient le SPA avec `notFound()` côté client, appliquer le même patron ; sinon faire renvoyer 404 côté serveur pour une commune inconnue/hors échantillon. Ne pas modifier le comportement des routes existantes.
6. Vérifier `apps/api/src/lib/seo-html.ts` : aucun changement si `buildSeoHead` reçoit déjà `page` ; sinon adapter uniquement les balises `og:title`/`og:description`/`og:url` pour refléter `SeoPageMeta`, sans toucher à `og:image` statique.

### `4)` Route web et interface

1. Créer `apps/web/src/routes/communes_.$code.tsx` avec `createFileRoute('/communes_/$code')` (nom de route TanStack aligné sur `departements_.$code.tsx`) et `apps/web/src/content/seo.ts` (libellés français) : page commune lisible (titre, population, département/région, chronique si disponible, liens internes vers `/departements/:code`, `/regions/:code`, `/dictionnaire`, `/atlas`), état 404 non trouvé, 390 px sans débordement. Le composant doit utiliser le même patron de `useSeoHead` que `departements_.$code.tsx` et consommer les données via le client API ou les données SSR ; ne jamais éditer `routeTree.gen.ts` à la main (généré).
2. Mettre à jour `apps/web/src/lib/seo.ts` si `seoForPath` doit reconnaître la route dynamique ; sinon vérifier que `useSeoHead` couvre déjà les pages géo dynamiques.
3. Mettre à jour `DESIGN_SYSTEM.md` §8 si un nouvel écran est décrit, `.docs/01-architecture.md` §4.12 et `.docs/03-active-task.md`.

### `5)` Tests et validation

1. Compléter `seo-body.spec.ts`, `seo-meta.spec.ts` et `seo.spec.ts` avec tous les scénarios du Test Scope ; réutiliser les helpers de fixtures `ref_*` des specs SEO existantes et `resetSeoBodyCache()` ; vérifier les balises OG (`og:title`, `og:description`, `og:url`, `og:image` statique), le canonical absolu, JSON-LD, 404, l'absence des salles privées et la borne 50 000.
2. Étendre `packages/e2e/tests/seo.spec.ts` : ouvrir une page commune de test (fixture ou commune réelle), vérifier titre, corps SSR, liens internes, rendu 390 px et absence de débordement ; vérifier les cas SEO existants et `static.spec.ts`.
3. Lancer les specs, l'E2E ciblé, `bun run lint` et `bun run typecheck` dans Docker ; vérifier `static.spec.ts`, `seo-body.spec.ts`, `seo-meta.spec.ts`, `seo.spec.ts`, `geo-api.spec.ts` verts.

## Test acceptance criteria

| Task | Acceptance criteria |
| --- | --- |
| 1 | Les modèles de métadonnées et de corps de page commune sont purs et testés ; les liens internes pointent vers des routes existantes ; aucune dépendance d'image ajoutée ; les fixtures et specs rouges échouent avant le code. |
| 2 | Seules les 500 communes les plus peuplées sont reconnues et ajoutées au sitemap ; une commune hors échantillon ou inexistante renvoie 404/le comportement identique aux pages géo existantes ; le HTML SSR contient titre, description, canonique, OG et corps avec chronique optionnelle ; les pages privées restent `noindex` ; la borne de sitemap est respectée. |
| 3 | `/geo/communes/:code` est public, valide le code et renvoie 404 pour une commune inconnue ; `geo-seo.ts`, `lib/seo-body.ts`, `routes/seo.ts` et `static.ts` suivent le patron existant des régions/départements sans casser leur cache ni leur dégradation gracieuse. |
| 4 | `/communes/:code` est lisible à 390 px, avec titre, données, chronique optionnelle et liens internes ; aucun débordement ; les textes sont centralisés dans `content/seo.ts` ; `routeTree.gen.ts` n'est pas édité à la main. |
| 5 | Les specs SEO existantes et étendues sont vertes ; `seo.spec.ts` E2E est vert ; `static.spec.ts`, `geo-api.spec.ts` restent verts ; lint et typecheck verts. |
