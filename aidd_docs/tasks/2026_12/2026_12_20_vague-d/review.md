# Review: vague-d

- Rounds: 1
- Started: 2026-12-20

## Round 1 · r-d1a7

- Date: 2026-12-20
- By: Raumain
- Diff: `feat/vague-c-orchestration...agents/vague-d-2`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 26/26 met, 0 unmet, 0 unverified at runtime, 0 out of the diff

### Criteria

- [x] D35 — route web `/communes/:code` et prise en charge prérendu/soft404 C29 — `apps/web/src/routes/communes_.$code.tsx:14-16,59-84,111-208`, `apps/api/src/services/geo-seo.ts`, `apps/api/src/lib/seo-html.ts:72,109-125,143-146`, `packages/shared/src/seo-meta.ts:405-423`
- [x] D35 — contenu de fiche : titre, description, population, rareté, score, département/région parents, voisines — `packages/shared/src/seo-meta.ts:405-423`, `packages/shared/src/seo-body.ts` (`communeSeoBody`), `apps/api/src/routes/geo.ts:100-115,165-182`, `apps/web/src/routes/communes_.$code.tsx:111-189`, `packages/spec/src/communes-seo.spec.ts:171-260`
- [x] D35 — HTML prérendu avec `<main>` réel, 200, canonical/OG corrects — `packages/spec/src/communes-seo.spec.ts:216-260`, gates enregistrées couche 1 (1589 pass) et couche 2 (1623 pass)
- [x] D35 — commune hors échantillon/inconnue/barre finale : 404/soft404 `noindex`, pas de page mince — `apps/api/src/services/geo-seo.ts`, `packages/shared/src/seo-meta.ts:426-433`, `packages/spec/src/communes-seo.spec.ts:288-313`
- [x] D35 — aucune page rue — seule route ajoutée `apps/web/src/routes/communes_.$code.tsx`, test `packages/spec/src/communes-seo.spec.ts:306-313`
- [x] D35 — échantillon borné aux villes légendaires et mythiques, aucune génération vide en masse — `packages/shared/src/geo.ts:21-25`, `apps/api/src/services/geo-seo.ts` (filtre `rarete in (LEGENDAIRE, MYTHIQUE)`), `packages/spec/src/communes-seo.spec.ts:27-80`
- [x] D35 — volume obtenu documenté — `../hexamap-vague-d-logs/session-D35.log:14386-14396` (42 codes INSEE valides : 33 LÉGENDAIRE, 9 MYTHIQUE), à renforcer par le finding ci-dessous
- [x] D35 — requête DB bornée, pas de N+1, cache — `apps/api/src/services/geo-seo.ts` (`loadCommuneIndex`), `apps/api/src/services/geo.ts` (`loadCommunePage`, voisines `LIMIT 6`), `packages/spec/src/communes-seo.spec.ts:438-455`
- [x] D35 — maillage réel depuis pages région/département vers l'échantillon, sans lien hors échantillon — `apps/web/src/routes/regions_.$code.tsx`, `departements_.$code.tsx`, `packages/shared/src/seo-body.ts` (`communeEntries`), `packages/spec/src/communes-seo.spec.ts:314-339`
- [x] D35 — `sitemap-index.xml` valide et partitionné avec `lastmod`, incluant communes et vitrines, compatibilité robots/limites — `apps/api/src/routes/seo.ts:35,59-60,192-373,377-395`, `packages/spec/src/communes-seo.spec.ts:341-435`
- [x] D35 — tests ciblés prérendu/contenu/maillage/sitemap verts — `packages/spec/src/communes-seo.spec.ts` (468 lignes), gates enregistrées 1589 puis 1623 tests passés
- [x] D35 — perf DB mesurée/encadrée — `packages/spec/src/communes-seo.spec.ts:437-468`, `session-D35.log:14408-14409` (Index Scan 0,68 ms ; ~22-27 ms à chaud) ; instabilité constatée au rerun final à froid : `atlas-load` a time outé une fois (30 s) sur la base de test froide, les mesures chaudes enregistrées restent 21,8 ms / 21,2 ms
- [x] D35 — aucune régression des specs SEO existantes — gates enregistrées couche 1 et couche 2 : 0 échec, coverage `seo.ts`/`seo-body.ts`
- [x] D35 — worktree propre et commits atomiques Conventional Commits français — commits `1505a83`, `c0efaa8`, `419b9d1`
- [x] D36 — plus aucune référence `.docs/` dans `apps`, `packages`, `scripts` — `git grep` = 0 sur `agents/vague-d-2`, commit `5f81c1b` (91 fichiers)
- [x] D36 — fichiers racine cités adaptés sans casser le fonctionnement — `compose.yml`, `tsconfig.json`, `docker-compose.*`, `AGENTS.md`, gate enregistrée verte
- [x] D36 — `scratch-cell` allégé, moteur canvas/particules/haptique extrait en modules purs testables, comportement C24 préservé — `apps/web/src/components/scratch-cell.tsx` 1000 → 501 lignes, `apps/web/src/lib/scratch-canvas.ts`, `scratch-particles.ts`, `scratch-haptics.ts`, `packages/spec/src/scratch-engine.spec.ts`, commit `c2b9174`
- [x] D36 — `routes/tableaux.ts` allégé, validation/projection extraites en modules dédiés testables, règles B11/C26 inchangées — `apps/api/src/routes/tableaux.ts` 1337 → 1066 lignes, `apps/api/src/lib/tableau-validation.ts`, `tableau-projection.ts`, `packages/spec/src/tableau-helpers.spec.ts`, commit `801cf23`
- [x] D36 — `atlas.tsx` découpé en composants/helpers cohérents, comportement et accessibilité préservés — `apps/web/src/routes/atlas.tsx` 2239 → 481 lignes, `apps/web/src/lib/atlas-view.ts`, `lib/use-atlas-gesture.ts`, `components/atlas-map.tsx`, `atlas-tables.tsx`, `atlas-level.tsx`, `atlas-objective.tsx`, `atlas-classes.ts`, `packages/spec/src/atlas-view.spec.ts`, commit `87041b9`
- [x] D36 — tests unitaires ciblés ajoutés/adaptés pour les modules extraits — `atlas-view.spec.ts` (493), `scratch-engine.spec.ts` (132), `tableau-helpers.spec.ts` (145), `ticket-grid.spec.ts` (66)
- [x] D36 — `import-status` supprimé conformément à la décision humaine : helper web + route API + test + exception `knip`, `app.ts` adapté — commits `43232b1`, suppressions `apps/api/src/routes/import-status.ts` et `apps/web/src/lib/import-status.ts`
- [x] D36 — `knip` vert sans `ignoreFiles`, entrée temporaire `scripts/agents/vague-d/dashboard.ts` conservée — `knip.json`, gate enregistrée `gate: knip — ok`
- [x] D36 — Rénovation : plus de carte tirée puis inutilisée, case sans carte, grilles antérieures tolérées/nettoyées, contrat de grille et tests à jour — commit `d407d87`, `apps/api/src/services/ticket.ts`, `packages/spec/src/ticket-grid.spec.ts:26-66`, `tickets.spec.ts`
- [x] D36 — `bun run typecheck`, Biome et specs ciblées verts — gate enregistrée couche 2 : biome ok, typecheck ok, madge ok, knip ok, 1623 pass / 0 fail, perf ok
- [x] D36 — worktree propre et commits atomiques Conventional Commits français — commits `5f81c1b`, `43232b1`, `d407d87`, `c2b9174`, `801cf23`, `87041b9`, `2c39986`

### Findings

- `apps/web/src/content/geo.ts:25` : `notFoundDescription` annonce encore « Seules les régions et les départements ont une page », alors que D35 ouvre les fiches communes → mettre à jour la copie pour inclure les communes ou la rendre neutre — 🟢 minor, fit / code-health
- `apps/api/src/services/geo-seo.ts:186` : le JSDoc de `resolveGeoSeoPage` a été laissé au-dessus de `resolveCommuneSeoPage`, laissant `resolveGeoSeoPage` sans documentation → replacer le JSDoc sur sa fonction et documenter `resolveCommuneSeoPage` — 🟢 minor, code-health
- `apps/api/src/services/geo-seo.ts:102` : le volume exact de l'échantillon (villes légendaires/mythiques) n'est pas documenté dans le code ou les specs, seulement « quelques dizaines de lignes » → documenter le volume mesuré (42 codes INSEE valides : 33 LÉGENDAIRE, 9 MYTHIQUE dans `session-D35.log`) sans assertion fragile sur la base de test — 🟢 minor, fit
- `packages/shared/src/geo.ts:32` : `COMMUNE_PAGE_PATH = '/communes/:codeInsee'` diverge de la route réelle `/communes/:code` (`communes_.$code.tsx`) et des descripteurs voisins `/regions/:code`, `/departements/:code` → aligner sur `/communes/:code` et vérifier les consommateurs — 🟢 minor, rot
- `apps/web/src/lib/atlas-view.ts:242` et `apps/web/src/lib/scratch-canvas.ts:62` : `prefersReducedMotion()` est dupliqué avec des gardes divergentes (`window.matchMedia` direct vs garde `typeof window`) → extraire un helper partagé unique avec garde commune et réutiliser dans les deux modules — 🟢 minor, rot
- `AGENTS.md:62` : le nouveau piège affirme que le dossier `.docs` et `GATE-NOTES.md` « ont été retirés (phase D36) », alors qu'ils étaient déjà absents avant D36 → parler du nettoyage des références, pas d'une suppression de documentation — 🟢 minor, rot
- `packages/e2e/tests/friends.spec.ts:10` : le nettoyage `.docs` laisse « et la même section interdit de proposer un lien mort » sans antécédent → réécrire le commentaire de façon autoportante — 🟢 minor, code-health
- `packages/db/migrations/0043_p1_schema_catchup.ts:6` : la référence `§4.24` reste orpheline après le retrait de la doc et la phrase est coupée sur deux lignes → retirer la référence de section ou nommer explicitement le document, et reformer la phrase — 🟢 minor, code-health
- `apps/api/src/routes/seo.ts:324` : `[...base, ...showcases].slice(0, MAX_URLS_PER_SITEMAP)` tronque silencieusement le plan si `base` dépasse un jour la borne, contrairement au commentaire « aucune borne ne tronque le plan en silence » → traiter explicitement le dépassement ou garantir la borne par construction — 🟢 minor, code-health
- `apps/api/src/routes/seo.ts:281` (et `:359`) : `countPublicShowcases()` exécute à chaque requête de `/sitemap-index.xml` et de chaque partition `showcases-*` un `COUNT` complet avec `EXISTS` corrélé, sans cache serveur → mémoriser brièvement le compte (ou les pages) côté processus — 🟢 minor, performance

## Round 2 · r-7e3b

- Date: 2026-12-20
- By: Raumain
- Diff: `feat/vague-c-orchestration...b3cd3df`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 19/26 met, 0 unmet, 7 unverified at runtime, 0 out of the diff

### Criteria

- [x] D35 — route `/communes/:code` + prérendu/soft404 C29 — `apps/web/src/routes/communes_.$code.tsx:14-16,59-84,111-189`, `apps/web/src/routeTree.gen.ts:223-224,839-842`, `packages/shared/src/geo.ts:32`, `packages/shared/src/seo-meta.ts:375-433`, `apps/api/src/lib/seo-html.ts:69-146`, `apps/api/src/services/geo-seo.ts:193-219`
- [x] D35 — contenu de fiche (titre, description, population, rareté, score, département/région, voisines) — `packages/shared/src/seo-meta.ts:405-423`, `packages/shared/src/seo-body.ts:728-777`, `apps/api/src/routes/geo.ts:100-112,165-182`, `apps/web/src/routes/communes_.$code.tsx:111-189`, `packages/spec/src/communes-seo.spec.ts:171-260`
- Unverified at runtime: D35 — HTML prérendu `<main>` réel, 200, canonical/OG corrects — code et test `packages/spec/src/communes-seo.spec.ts:215-260` présents, mais aucun run complet enregistré sur `b3cd3df` au moment du round (runs verts sur head antérieur)
- Unverified at runtime: D35 — commune hors échantillon/inconnue/barre finale : 404/soft404 `noindex`, pas de page mince — tracé dans `apps/api/src/services/geo-seo.ts:193-219` et `packages/shared/src/seo-meta.ts:425-433`, test `communes-seo.spec.ts:288-313` ; statut HTTP non rejoué sur le head
- [x] D35 — aucune page rue — seule route ajoutée `communes_.$code.tsx`, test `communes-seo.spec.ts:306-313`
- [x] D35 — échantillon borné légendaires/mythiques, pas de génération vide en masse — `packages/shared/src/geo.ts:21-25`, filtre `apps/api/src/services/geo-seo.ts:125,131` et `apps/api/src/services/geo.ts:441`, test `communes-seo.spec.ts:27-80`
- [x] D35 — volume documenté — `apps/api/src/services/geo-seo.ts:100-105` (42 codes INSEE valides : 33 LÉGENDAIRE, 9 MYTHIQUE, fixtures non INSEE écartées)
- [x] D35 — requête DB bornée, pas de N+1, cache — `apps/api/src/services/geo-seo.ts:107-145` (index mémorisé 10 min), `apps/api/src/services/geo.ts:418-480` (fiche + voisines `LIMIT 6`), `packages/spec/src/communes-seo.spec.ts:437-467`
- [x] D35 — maillage réel depuis régions/départements sans lien hors échantillon — `packages/shared/src/seo-body.ts:611-626,656,675`, `apps/web/src/routes/regions_.$code.tsx` et `departements_.$code.tsx` (condition `isCommunePageRarity`), `packages/spec/src/communes-seo.spec.ts:314-339`
- [x] D35 — `sitemap-index.xml` valide/partitionné avec `lastmod`, communes + vitrines, robots/limites — `apps/api/src/routes/seo.ts:31-37,51-63,138-163,294-355,359-430` (cache 30 s, troncature journalisée), `packages/spec/src/communes-seo.spec.ts:341-435`
- Unverified at runtime: D35 — tests ciblés prérendu/contenu/maillage/sitemap verts — `packages/spec/src/communes-seo.spec.ts` présent, runs verts `integration-layer-1/2.log` sur head antérieur, pas de résultat final sur `b3cd3df` au moment du round
- Unverified at runtime: D35 — perf DB mesurée/encadrée — test `communes-seo.spec.ts:437-467` et mesures `session-D35.log` sur état antérieur ; `final-check.log` a timeouté une fois `atlas-load`, `final-check-2` n'avait pas encore atteint la perf
- Unverified at runtime: D35 — aucune régression des specs SEO existantes — runs verts antérieurs (1589 puis 1623 pass, 0 fail), tests `final-check-2` en cours sur le head au moment du round
- [x] D35 — commits atomiques Conventional Commits français — `1505a83`, `c0efaa8`, `419b9d1`, corrections `8e66e37..b3cd3df`
- [x] D36 — plus aucune référence `.docs/` dans `apps`, `packages`, `scripts` — `git grep` = 0 sur `agents/vague-d-2`
- [x] D36 — fichiers racine adaptés sans casser — `AGENTS.md`, `compose.yml`, `docker-compose.prod.yml`, `docker-compose.e2e.yml`, `tsconfig.json`, `scripts/gate.sh`, `scripts/ci-check.ts`, `Dockerfile` ; `final-check-2.log` montre `build — ok` et `database — ok`
- [x] D36 — `scratch-cell` allégé, moteur canvas/particules/haptique extrait, comportement C24 préservé — `apps/web/src/components/scratch-cell.tsx` (501 lignes), `apps/web/src/lib/scratch-canvas.ts` (420), `scratch-particles.ts` (117), `scratch-haptics.ts` (39), `packages/spec/src/scratch-engine.spec.ts:36-126`, commit `c2b9174`
- [x] D36 — `routes/tableaux.ts` allégé, validation/projection extraites, règles B11/C26 inchangées — `apps/api/src/routes/tableaux.ts` (1066 lignes), `apps/api/src/lib/tableau-validation.ts` (202), `tableau-projection.ts` (110), `packages/spec/src/tableau-helpers.spec.ts:39-119`, commit `801cf23`
- [x] D36 — `atlas.tsx` découpé, comportement/accessibilité préservés — `apps/web/src/routes/atlas.tsx` (481 lignes), `apps/web/src/lib/atlas-view.ts` (637), `use-atlas-gesture.ts` (401), `components/atlas-map.tsx`, `atlas-tables.tsx`, `atlas-level.tsx`, `atlas-objective.tsx`, `atlas-classes.ts`, `packages/spec/src/atlas-view.spec.ts:154-477`, commit `87041b9`
- [x] D36 — tests unitaires ciblés ajoutés/adaptés — `atlas-view.spec.ts`, `scratch-engine.spec.ts`, `tableau-helpers.spec.ts`, `ticket-grid.spec.ts`
- [x] D36 — `import-status` supprimé conformément à la décision humaine — grep `import-status|importStatus|import_status` = 0 dans `apps packages knip.json`, commit `43232b1`
- [x] D36 — `knip` vert sans `ignoreFiles`, entrée temporaire `scripts/agents/vague-d/dashboard.ts` conservée — `knip.json`, `final-check-2.log:471-472` `gate: knip — ok`
- [x] D36 — Rénovation : plus de carte tirée inutilisée, grilles antérieures tolérées/nettoyées — `apps/api/src/services/ticket.ts:31-36,138-170,758-801,824`, `packages/spec/src/ticket-grid.spec.ts:26-66`, `tickets.spec.ts:880-893`, commit `d407d87`
- Unverified at runtime: D36 — tests existants verts — runs antérieurs verts (`integration-layer-2.log` : 1623 pass, 0 fail), `final-check-2.log` encore en cours sur la couche tests au moment du round
- Unverified at runtime: D36 — `typecheck`, Biome et specs ciblées verts — sur `b3cd3df`, `final-check-2.log` confirme biome/typecheck/madge/knip/build/database ok, couche tests/specs pas encore terminée au moment du round
- [x] D36 — commits atomiques Conventional Commits français — `5f81c1b`, `43232b1`, `d407d87`, `c2b9174`, `801cf23`, `87041b9`, `2c39986`, corrections `8e66e37..b3cd3df`

### Findings

- `packages/shared/src/geo.ts:21` (avec `packages/shared/src/seo-body.ts:609-618`, `apps/web/src/routes/departements_.$code.tsx:101`, `regions_.$code.tsx:128`, `communes_.$code.tsx:31`) : la règle « ne jamais lier une URL qui n'existe pas » ne teste que la rareté alors que le prérendu, le sitemap et `loadCommunePage` exigent aussi `COMMUNE_INSEE_CODE` ; une commune légendaire/mythique à code non INSEE serait liée vers une fiche 404 → centraliser un prédicat `isCommunePage(code, rarity)` (rareté + format INSEE) et l'utiliser dans `communeEntries`, le maillage web, `loadCommuneIndex` et `listCommunePageCodes` — 🟢 minor, fit
- `audits/ROADMAP.md:491` : la décision D35 ajoutée contient des fautes (« on inclue pas les rues », « villes légéndaires et mythique ») et un style télégraphique dans un document suivi → reformuler en français propre (« Décision : pas de pages rues ; périmètre initial limité aux villes légendaires et mythiques ») — 🟢 minor, rot

## Round 3 · r-4c9a

- Date: 2026-12-20
- By: Raumain
- Diff: `feat/vague-c-orchestration...25f2f18`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 26/26 met, 0 unmet, 0 unverified at runtime, 0 out of the diff

### Criteria

- [x] D35 — route web `/communes/:code` + prise en charge prérendu/soft404 C29 — `apps/web/src/routes/communes_.$code.tsx:14-16`, `apps/web/src/routeTree.gen.ts:45,223-224`, `packages/shared/src/geo.ts:41-46`, `packages/shared/src/seo-meta.ts:375-433`, `apps/api/src/lib/seo-html.ts:72,110-125,143-146`, `apps/api/src/services/geo-seo.ts:195-213`, `apps/api/src/lib/seo-body.ts` (`communeDetailModel`)
- [x] D35 — contenu de fiche : titre, description, population, rareté, score, département/région parents, voisines — `packages/shared/src/seo-meta.ts:405-423`, `packages/shared/src/seo-body.ts:728-777`, `apps/api/src/routes/geo.ts:166-182`, `apps/web/src/routes/communes_.$code.tsx:111-208`, `packages/spec/src/communes-seo.spec.ts:262-305`
- [x] D35 — HTML prérendu avec `<main>` réel, 200, canonical/OG corrects — `packages/spec/src/communes-seo.spec.ts:262-287`, `final-check-3.log:1354-1356`
- [x] D35 — commune hors échantillon/inconnue/barre finale : 404/soft404 `noindex`, pas de page mince — `apps/api/src/services/geo-seo.ts:195-213,216-221`, `apps/api/src/services/geo.ts:419-446`, `packages/shared/src/seo-meta.ts:426-433`, `final-check-3.log:1356-1357`
- [x] D35 — aucune page rue — seule route ajoutée `communes_.$code.tsx`, test `packages/spec/src/communes-seo.spec.ts:354-359`, `final-check-3.log:1357`
- [x] D35 — échantillon borné aux villes légendaires et mythiques, aucune génération vide en masse — prédicat unique `isCommunePage` `packages/shared/src/geo.ts:21,36-37`, filtre `apps/api/src/services/geo-seo.ts:109-145`, `apps/api/src/services/geo.ts:444,488-498`, `final-check-3.log:1350,1353`
- [x] D35 — volume obtenu documenté — `apps/api/src/services/geo-seo.ts:100-106` (42 codes INSEE valides : 33 LÉGENDAIRE, 9 MYTHIQUE, 4 fixtures e2e non INSEE écartées)
- [x] D35 — requête DB bornée, pas de N+1, cache — `apps/api/src/services/geo-seo.ts:109-147` (index mémorisé 10 min), `apps/api/src/services/geo.ts:419-480` (fiche 2 lectures + voisines `LIMIT 6`), `final-check-3.log:1364-1366`
- [x] D35 — maillage réel depuis régions/départements sans lien hors échantillon — `apps/web/src/routes/regions_.$code.tsx:123-133`, `departements_.$code.tsx:101-111`, `packages/shared/src/seo-body.ts:611-626` (`communeEntries` + `isCommunePage`), `final-check-3.log:1358-1359`
- [x] D35 — `sitemap-index.xml` valide et partitionné avec `lastmod`, communes + vitrines, robots/limites — `apps/api/src/routes/seo.ts:31-33,59-60,140-163,270-355,359-430`, `final-check-3.log:1360-1363`
- [x] D35 — tests ciblés prérendu/contenu/maillage/sitemap verts — `packages/spec/src/communes-seo.spec.ts` (16 tests), `final-check-3.log:1348-1367`
- [x] D35 — perf DB mesurée/encadrée — `packages/spec/src/communes-seo.spec.ts:495-526`, `final-check-3.log:1364-1367` (fiche 2,3 ms ; froide 5,6 ms ; chaude 1,0 ms) et `final-check-3.log:3935-3949` (perf gate p95 27,3 ms)
- [x] D35 — aucune régression des specs SEO existantes — `final-check-3.log:3207` (`seo.spec.ts`), `final-check-3.log:3929-3933` (1625 pass, 0 fail, 125 fichiers)
- [x] D35 — commits atomiques Conventional Commits français, worktree propre — `1505a83`, `c0efaa8`, `419b9d1`, `864c560`, `4cc3dfa`, worktree `final-check` propre
- [x] D36 — plus aucune référence `.docs/` dans `apps`, `packages`, `scripts` — `git grep '\.docs/' agents/vague-d-2 -- apps packages scripts` = 0
- [x] D36 — fichiers racine adaptés sans casser leur fonctionnement — `AGENTS.md`, `compose.yml`, `tsconfig.json`, `docker-compose.prod.yml`, `docker-compose.e2e.yml`, `Dockerfile`, `final-check-3.log:640,649,3929-3933`
- [x] D36 — `scratch-cell` allégé, moteur canvas/particules/haptique extrait, comportement C24 préservé — `apps/web/src/components/scratch-cell.tsx` (501 lignes), `apps/web/src/lib/scratch-canvas.ts` (420), `scratch-particles.ts` (117), `scratch-haptics.ts` (39), `reduced-motion.ts:2`, `packages/spec/src/scratch-engine.spec.ts` (8 tests), `final-check-3.log:2945`
- [x] D36 — `routes/tableaux.ts` allégé, validation/projection extraites, règles B11/C26 inchangées — `apps/api/src/routes/tableaux.ts` (1066 lignes), `apps/api/src/lib/tableau-validation.ts` (202), `tableau-projection.ts` (110), `packages/spec/src/tableau-helpers.spec.ts` (7 tests), `final-check-3.log:3371`
- [x] D36 — `atlas.tsx` découpé, comportement/accessibilité préservés — `apps/web/src/routes/atlas.tsx` (481 lignes), `apps/web/src/lib/atlas-view.ts` (637), `use-atlas-gesture.ts` (401), `components/atlas-{map,tables,level,objective}.tsx`, `atlas-classes.ts`, `packages/spec/src/atlas-view.spec.ts` (15 tests), `final-check-3.log:875`
- [x] D36 — tests unitaires ciblés ajoutés/adaptés pour les modules extraits — `atlas-view.spec.ts` (15), `scratch-engine.spec.ts` (8), `tableau-helpers.spec.ts` (7), `ticket-grid.spec.ts` (5), exécutés et verts dans `final-check-3.log`
- [x] D36 — `import-status` supprimé conformément à la décision humaine — `apps/api/src/routes/import-status.ts` et `apps/web/src/lib/import-status.ts` supprimés, `apps/api/src/app.ts` sans montage, test retiré de `compression.spec.ts`, grep `import-status|importStatus|import_status` dans `apps packages knip.json` = 0
- [x] D36 — `knip` vert sans `ignoreFiles`, entrée temporaire `dashboard.ts` conservée — `knip.json`, `final-check-3.log:471-472` (`gate: knip — ok`)
- [x] D36 — Rénovation : plus de carte tirée puis inutilisée, grilles antérieures tolérées/nettoyées, contrat de grille et tests à jour — `apps/api/src/services/ticket.ts:31-36,138-175,767-830`, `apps/api/src/routes/tickets.ts:260-282`, `packages/spec/src/ticket-grid.spec.ts` (5 tests), `tickets.spec.ts`, `final-check-3.log:3489,3517`
- [x] D36 — tests existants verts — `final-check-3.log:3929-3933` : 1625 pass, 0 fail, 27862 expect(), 125 fichiers, 81,70 s, `gate: tests — ok`
- [x] D36 — `bun run typecheck`, Biome et specs ciblées verts — `final-check-3.log:458,461,469,640,649,1348-1367,875,2945,3371,3489` ; gate verte en 100 s (`final-check-3.log:3951`) ; semgrep ignoré dans cet environnement faute de binaire/service Docker dédié
- [x] D36 — commits atomiques Conventional Commits français, worktree propre — `5f81c1b`, `43232b1`, `d407d87`, `c2b9174`, `801cf23`, `87041b9`, `2c39986`, `8e66e37..25f2f18`, worktree `final-check` propre
