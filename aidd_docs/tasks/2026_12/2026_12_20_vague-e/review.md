# Review: vague-e

- Rounds: 3
- Started: 2026-12-21

## Round 1 · r-e1a7

- Date: 2026-12-21
- By: Raumain
- Diff: `feat/vague-e-orchestration...a68c704`
- Axes: code, functional, relevancy
- Verdict: changes-requested
- Score: 27/31 met, 1 unmet, 3 unverified at runtime, 0 out of the diff

### Criteria

- [x] E37-a — validation client du pseudo avant appel réseau (`validatePseudo`/`pseudoErrorMessage`, borne `PSEUDO_MAX_LENGTH = 24`, message explicite espaces/caractères) — `packages/shared/src/pseudo.ts:11-12,45-53`, `apps/web/src/routes/register.tsx:25-32,194-214,292-305`, `packages/spec/src/register-pseudo.dom.spec.ts:149-185`
- [x] E37-b — message serveur réel pour `BAD_REQUEST`/`PSEUDO_INVALID`, serveur autoritaire, changement de pseudo vérifié — `apps/web/src/routes/register.tsx:36-51`, `apps/api/src/auth.ts:177-220`, `apps/api/src/services/account.ts:41`, `packages/spec/src/account.spec.ts`
- [x] E37-c — tests validation partagée/inscription refusée avec message lisible, accents préservés — `packages/spec/src/account.spec.ts`, `packages/spec/src/register-pseudo.dom.spec.ts:148-238`, gate finale 1664 pass/0 fail
- [x] E38-a — décision A : 1er ticket invité = kit 4 catégories, zéro case `revealed` à la création, grattage obligatoire — `apps/api/src/services/ticket.ts:94-110,862-866,928-939`, `apps/api/src/routes/tickets.ts:610-615`, `packages/spec/src/ticket-first-kit.spec.ts:358-419,522-545`
- [x] E38-b — 2e ticket invité et 1er ticket d'un compte enregistré au régime normal (1 pré-révélation), aucun second kit à l'inscription — `apps/api/src/services/ticket.ts:662-689,928-939`, `packages/spec/src/ticket-first-kit.spec.ts:421-463,465-516`
- [x] E38-c — conservation/réclamation des cartes de la découverte, aucune fuite de grille avant grattage — `packages/spec/src/ticket-first-kit.spec.ts:188-194,358-378,465-516`, `packages/spec/src/guest-discovery.spec.ts`
- [x] E38-d — tests d'intégration kit/0 pré-révélation/inscription sans kit/réclamation verts — `packages/spec/src/ticket-first-kit.spec.ts`, `packages/spec/src/guest-discovery.spec.ts`, `packages/spec/src/tickets.spec.ts`, gate finale
- [x] E39-a — `AideDistances` repliable fermée par défaut, `aria-expanded`/`aria-controls`, clavier/SR, contenu et exemple conservés ouverts — `apps/web/src/components/aide-distances.tsx:16-78`, `packages/spec/src/aide-pepite.dom.spec.ts:83-149`
- Unverified at runtime: E39-b — grille et coups restants visibles sur mobile 375×667 sans scroll initial — preuves statiques `apps/web/src/routes/tickets.$ticketId.tsx:172,179,381-397` et assertions source `packages/spec/src/aide-pepite.dom.spec.ts:151-177` ; aucun run navigateur 375×667 enregistré
- [x] E39-c — test DOM du repli/ARIA/clavier/focus vert — `packages/spec/src/aide-pepite.dom.spec.ts:83-149`
- [x] E40-a — changement de niveau ne remonte plus le scroll (descente + retour parent) via `preventScroll`/conservation — `apps/web/src/lib/atlas-view.ts:270-284`, `apps/web/src/routes/atlas.tsx:118,141-152`, `packages/spec/src/atlas-focus.dom.spec.ts:33-91`
- [x] E40-b — focus clavier restitué sur le titre de niveau — `apps/web/src/routes/atlas.tsx:141-152,432-438`, `packages/spec/src/atlas-focus.dom.spec.ts:72-90`
- [x] E40-c — test `scrollY`/`preventScroll` (y compris repli Safari) vert — `packages/spec/src/atlas-focus.dom.spec.ts:33-91`
- [x] E41-a — décision A : `/market/mine` redirige vers `/market?tab=mine`, page/nav/salon retirés, plus de contenu « Mes Offres » — `apps/web/src/routes/market.mine.tsx:6-12`, `apps/web/src/components/layout/nav-items.ts`, `packages/spec/src/market-comptoir.spec.ts:28-51`
- Unverified at runtime: E41-b — onglet Comptoir « Mes ventes et enchères » fonctionnel (ventes + enchères, gestion/annulation) — `apps/web/src/routes/market.index.tsx:60-69,120-127,148-218`, `apps/web/src/components/market/sell-form.tsx:295-361`, `my-auctions.tsx:91-185`, spec statique `market-comptoir.spec.ts:53-63` ; e2e mis à jour mais non exécuté
- Unverified at runtime: E41-c — enchère depuis la fiche carte pour exemplaires éligibles avec les mêmes règles que l'API — `apps/web/src/routes/card.$cardId.tsx:1198-1276`, `apps/web/src/components/market/auction-form.tsx` ; règles API testées mais parcours navigateur non exécuté, et éligibilité désalignée (finding ci-dessous)
- [x] E41-d — copies/liens/SEO/tables à jour, tests marché/tableaux non régressés — `apps/web/src/content/market.ts`, `packages/shared/src/seo-meta.ts:214-218`, `packages/spec/src/market-comptoir.spec.ts:28-51`, `packages/spec/src/market.spec.ts`, `packages/spec/src/auctions.spec.ts`, gate finale
- [ ] E42-a — copie Guichet résiduelle des Défis : `apps/web/src/content/guichet.ts:118` (`DUEL_RECEIVED` : « vous a défié sur les défis du Cadastre ») toujours rendue par `apps/web/src/routes/guichet.tsx:576-577` ; le reste est retiré (route/nav/règles/SEO/e2e, migration 0049 `GEO_CHALLENGES_ENABLED=false`, API/services/tables/specs conservés)
- [x] E42-b — plus aucun fragment `CHALLENGE` émis, sources `QUESTS` + `THEME`, migration 0049 préserve l'historique `CHALLENGE` — `packages/shared/src/monuments.ts`, `apps/api/src/services/geo-challenges.ts`, `apps/api/src/services/monuments.ts:215-240`, `packages/db/migrations/0049_patrimoine_theme.ts:16-32`, `packages/spec/src/monuments.spec.ts:253,611-688`
- [x] E42-c — `settleTheme` crédite chaque ex æquo de la 1re place, idempotent au rejeu, seuil `PALMARES_MIN_ENTRIES` respecté, quêtes `QUESTS` inchangées — `apps/api/src/services/palmares-settlement.ts:195-299`, `packages/spec/src/palmares-theme-settlement.spec.ts:478-510,588+`, `packages/spec/src/monuments.spec.ts:560-576`
- [x] E42-d — tests/migration/copies à jour, knip sans code mort — `packages/spec/src/geo-challenges-api.spec.ts`, `packages/spec/src/monuments.spec.ts`, `packages/spec/src/release-notes.spec.ts`, `packages/spec/src/seo-meta.spec.ts`, gate finale (`knip — ok`)
- [x] E43-a — option 1 : `CIRCLES_ENABLED=false` unique, retrait nav/règles/notes/SEO/client-routes — `packages/shared/src/circles.ts:19`, `apps/web/src/components/layout/nav-items.ts:155,185`, `apps/web/src/components/layout/app-shell.tsx:25`, `apps/web/src/content/rules.ts:170`, `apps/web/src/content/releases.ts:43-47`, `packages/shared/src/seo-meta.ts:278-288`, `packages/shared/src/client-routes.ts:24`, `packages/spec/src/cercles-masques.spec.ts:29-45`
- [x] E43-b — `/cercles` inaccessible (404 noindex) sans lien mort — `apps/web/src/routes/cercles.tsx:67-70`, `packages/spec/src/static.spec.ts:303-318`, `packages/spec/src/cercles-masques.spec.ts:54-58`
- [x] E43-c — API/services/tables/migrations/écran conservés, tests backend inchangés verts, réactivation par un seul commutateur — `apps/api/src/routes/circles.ts`, `packages/spec/src/circles.spec.ts`, `packages/spec/src/cercles-masques.spec.ts:60-72`, gate finale
- [x] E43-d — tests spécifiques/adaptés verts — `packages/spec/src/cercles-masques.spec.ts`, `seo-meta.spec.ts:128,141`, `static.spec.ts:303-318`, `client-routes-parity.spec.ts:66,102`, `release-notes.spec.ts:53-62`, e2e adaptés
- [x] E44-a — décision A : prédicat centralisé 7 jours civils Europe/Paris (J..J+6 indisponible, J+7 disponible), bords été/hiver — `packages/shared/src/quests.ts:38-42,78-84,95-123,151-162`, `packages/spec/src/quests.spec.ts`
- [x] E44-b — filtres serveur `getDailyQuests`/`recordQuestEvent`/`applyDailyBonuses`/`claimDailyQuest` — `apps/api/src/services/quests.ts`, `packages/spec/src/quests-api.spec.ts`
- [x] E44-c — bonus « toutes les quêtes » obtenable sans `CRAFT_CARDS`, réclamation manuelle refusée 405 — `packages/spec/src/quests-api.spec.ts` (nouveau bloc E44), gate finale
- [x] E44-d — comptes existants de plus de 7 jours inchangés, tests bords — `packages/spec/src/quests-api.spec.ts:99-105`, `packages/spec/src/quests.spec.ts`
- [x] Transverse-a — gate complète + specs vertes sur le head final : Biome, typecheck, madge, knip, build, base, 1664 pass/0 fail, perf 2 pass/0 fail, gate en 95 s — `/home/raumain/Documents/code/scratch-game/hexamap-vague-e-logs/final-gate.log:456-475,633,642,3971-3993`
- [x] Transverse-b — commits atomiques Conventional Commits français, `routeTree.gen.ts` régénéré, aucun fichier généré édité à la main — commits de phases (`59e9e72`, `91a5ec6`, `f32834b`, `8d29854`, `b771785`, `48d5ee5`, `774cfe8`, `72a15e6`, `55083ec`), diff `routeTree.gen.ts`, gate build sans diff résiduel

### Findings

- `apps/web/src/components/market/auction-form.tsx:358-369` (avec `:237-243,416-418` et `apps/web/src/routes/card.$cardId.tsx:1211-1234,1255-1272`) : les formulaires d'enchère proposent des cartes simplement `locked=false`, y compris celles présentes dans un tableau ou un troc en cours, avec un dialogue d'avertissement suivi d'un `409 CARD_ALREADY_ENGAGED` systématique de l'API (`apps/api/src/services/auctions.ts:232-267,305-310`) → aligner l'éligibilité UI sur l'API (exclure cartes engagées tableau/troc/annonce/enchère) et retirer le parcours d'avertissement trompeur pour les enchères, avec test UI — 🟡 major, frontend
- `apps/web/src/routes/card.$cardId.tsx:1215-1240` : `CardAuctionForm` compte les exemplaires depuis `collectionQuery.data?.items` sans traiter `isPending`/`isError`, et affiche « dernier exemplaire » à tort pendant le chargement ou après une erreur, ainsi que pour `selected === null` → états chargement/erreur avec réessai, message distinct et « dernier exemplaire » seulement quand le décompte est fiable — 🟢 minor, error-handling
- `apps/api/src/services/ticket.ts:100-113` (avec `apps/api/src/routes/tickets.ts:613-615`) : `initialRevealCount` renvoie 0 pour toute grille à kit, y compris les anciens premiers tickets à 4 cases pré-révélées, donc `SCRATCH_TICKETS` n'est plus crédité au premier grattage de ces tickets → distinguer les anciennes grilles pré-révélées (ou se fonder sur les pré-révélations persistées) et couvrir le cas legacy — 🟢 minor, backend
- `apps/api/src/services/palmares-settlement.ts:195-218` : un échec transitoire de `grantPatrimoineFragment` est avalé dans le savepoint alors que le règlement est déjà enregistré, le leader perd son fragment `THEME` sans rattrapage → prévoir un rejeu/rattrapage idempotent ou remonter l'échec pour retenter le règlement, avec test d'échec — 🟢 minor, error-handling
- `aidd_docs/memory/navigation.md:21-22` et `aidd_docs/memory/project-brief.md:27` : la mémoire projet cite encore Défis `/defis`, Cercles en navigation et des fragments « par quêtes et défis » → retirer Défis, marquer Cercles derrière `CIRCLES_ENABLED`, remplacer « défis » par « Palmarès Thème » et simplifier le libellé du Comptoir — 🟢 minor, rot
- `apps/web/src/content/atelier.ts:82` (avec `apps/web/src/routes/atelier.tsx:239`) : le lien d'une copie retenue en vente pointe vers `/market` sans onglet, donc sur les annonces publiques et non sur « Mes ventes et enchères » → cibler `/market/mine` (redirigé) ou l'onglet `mine` — 🟢 minor, fit
- `apps/web/src/content/rules.ts:132,206` : les règles présentent « fusionner des cartes » comme mission quotidienne ordinaire sans mentionner l'absence de `CRAFT_CARDS` les 7 premiers jours (E44) → préciser l'exception de première semaine dans les deux passages — 🟢 minor, standards
- `apps/web/src/components/market/sell-form.tsx:183-290` et `apps/web/src/routes/card.$cardId.tsx:1049-1195` : deux implémentations `SellForm` dupliquent validation de prix, avertissement tableau et invalidations React Query → extraire un hook/corps partagé ou mutualiser au minimum validation et flux d'avertissement — 🟢 minor, rot
- `packages/spec/src/register-pseudo.dom.spec.ts:36-63` (et `:90-92`) : sept `mock.module` jamais restaurés et mock `@tanstack/react-router` sans `useSearch`, divergent de `password-reset-ui.dom.spec.ts:36-44` → centraliser des mocks complets par module, éviter les mocks partiels divergents et rendre l'ordre des specs indifférent — 🟢 minor, code-health
- `packages/spec/src/market-comptoir.spec.ts:27-70` et `packages/spec/src/cercles-masques.spec.ts:29-70` : tests E41/E43 essentiellement des greps de source (rendu de l'onglet, redirection, 404 non prouvés ; assertion `NOTIFICATION_KINDS.filter(kind => kind.includes('CIRCLE'))` tautologique) → ajouter des tests de comportement (DOM/routeur) ou s'appuyer sur les tests serveur existants — 🟢 minor, code-health
- `packages/spec/src/aide-pepite.dom.spec.ts:128-178` : la visibilité mobile 375 px n'est vérifiée que par des chaînes source, et le test clavier déclenche `button.click()` au lieu d'une activation clavier réelle → tester le rendu/la visibilité (DOM ou Playwright) et simuler une vraie activation clavier — 🟢 minor, code-health

## Round 2 · r-e2b4

- Date: 2026-12-21
- By: Raumain
- Diff: `feat/vague-e-orchestration...b1e545e`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 28/31 met, 0 unmet, 3 unverified at runtime, 0 out of the diff

### Criteria

- [x] E37-a — validation client partagée avant réseau (`validatePseudo`/`pseudoErrorMessage`, borne 24, message explicite) — `packages/shared/src/pseudo.ts:11-12,45-53`, `apps/web/src/routes/register.tsx:1,34-42,207`, `packages/spec/src/register-pseudo.dom.spec.ts:121-158`
- [x] E37-b — message serveur réel `BAD_REQUEST`/`PSEUDO_INVALID`, serveur autoritaire, changement de pseudo vérifié — `apps/web/src/routes/register.tsx:40-42`, `apps/api/src/auth.ts:177-220`, `apps/api/src/services/account.ts:41`, `packages/spec/src/account.spec.ts:249-265,272+`
- [x] E37-c — tests validation partagée/inscription refusée/accents verts — `packages/spec/src/account.spec.ts:220-246`, `packages/spec/src/register-pseudo.dom.spec.ts:121-238`, gate 1682 pass/0 fail
- [x] E38-a — décision A : 1er ticket invité = kit 4 catégories, zéro case pré-révélée, grattage obligatoire — `apps/api/src/services/ticket.ts:94-113,905-930`, `apps/api/src/routes/tickets.ts:610-616`, `packages/spec/src/ticket-first-kit.spec.ts`
- [x] E38-b — 2e ticket invité/1er ticket inscrit au régime normal (1 pré-révélation), aucun second kit — `apps/api/src/services/ticket.ts:113,928-939`, `packages/spec/src/ticket-first-kit.spec.ts`
- [x] E38-c — conservation/réclamation des cartes, aucune fuite de grille avant grattage — `packages/spec/src/ticket-first-kit.spec.ts`, `packages/spec/src/guest-discovery.spec.ts`, gate verte
- [x] E38-d — tests d'intégration + régression legacy `isInitialRevealSet` (kit historique 4 cases crédite `SCRATCH_TICKETS`) — `apps/api/src/services/ticket.ts:116-140`, `apps/api/src/routes/tickets.ts:613-616`, `packages/spec/src/ticket-first-kit.spec.ts:629-716`
- [x] E39-a — `AideDistances` repliable fermée par défaut, ARIA clavier/SR, contenu conservé ouvert — `apps/web/src/components/aide-distances.tsx:15-78`, `packages/spec/src/aide-pepite.dom.spec.ts:82-149`
- Unverified at runtime: E39-b — grille + coups visibles sur mobile 375×667 sans scroll initial — scénario Playwright ajouté `packages/e2e/tests/mobile.spec.ts:368-400` et preuves statiques `apps/web/src/routes/tickets.$ticketId.tsx:172,179,381-397` ; suite e2e non exécutée sur ce head
- [x] E39-c — test DOM réel du repli/ARIA/clic/focus (sans greps source) — `packages/spec/src/aide-pepite.dom.spec.ts:82-121`, gate verte
- [x] E40-a — focus titre sans remontée de scroll (descente + retour parent) — `apps/web/src/lib/atlas-view.ts:270-284`, `apps/web/src/routes/atlas.tsx:142-151`, `packages/spec/src/atlas-focus.dom.spec.ts:33-88`
- [x] E40-b — focus clavier restitué sur le titre — `apps/web/src/routes/atlas.tsx:142-151`, `packages/spec/src/atlas-focus.dom.spec.ts:72-90`
- [x] E40-c — test `preventScroll`/repli Safari vert — `packages/spec/src/atlas-focus.dom.spec.ts:33-88`, gate verte
- [x] E41-a — décision A : `/market/mine` redirige vers `/market?tab=mine`, nav/salon/copies retirés — `apps/web/src/routes/market.mine.tsx:6-12`, `apps/web/src/components/layout/nav-items.ts`, `packages/spec/src/market-comptoir.spec.ts:46-70`, `packages/spec/src/market-comptoir.dom.spec.ts`
- Unverified at runtime: E41-b — onglet Comptoir « Mes ventes et enchères » (4 panneaux, gestion/annulation) — `apps/web/src/routes/market.index.tsx:64-70,120-127,148-218`, test DOM `packages/spec/src/market-comptoir.dom.spec.ts` (panneaux mockés), `apps/web/src/lib/sell-listing.ts`, e2e non exécuté
- Unverified at runtime: E41-c — enchère depuis la fiche carte pour exemplaires éligibles selon règles API — éligibilité alignée `apps/web/src/lib/auction-eligibility.ts:1-26`, `apps/api/src/routes/cards.ts`, états `apps/web/src/lib/auction-form-state.ts:1-36`, `apps/web/src/routes/card.$cardId.tsx:1175-1320`, tests `market-auction-eligibility.spec.ts`, `market-auction-forms.dom.spec.ts`, `card-auction-form-state.spec.ts` ; parcours navigateur non exécuté
- [x] E41-d — copies/liens/SEO/tables à jour, lien Atelier vers onglet mine, marché/tableaux non régressés — `apps/web/src/content/atelier.ts:82`, `apps/web/src/routes/atelier.tsx`, `apps/web/src/content/market.ts`, `packages/shared/src/seo-meta.ts:214`, gate verte
- [x] E42-a — copie Guichet neutre (`DUEL_RECEIVED` → « duel géographique »), plus de référence publique aux Défis, route/nav/règles/SEO retirés, migration 0049 suspend l'API — `apps/web/src/content/guichet.ts:118`, `apps/web/src/routes/guichet.tsx:576-577`, `packages/spec/src/guichet-notifications.dom.spec.ts`, `packages/db/migrations/0049_patrimoine_theme.ts:27-32`
- [x] E42-b — sources `QUESTS` + `THEME`, plus d'émission `CHALLENGE`, migration préserve l'historique — `packages/shared/src/monuments.ts:14`, `apps/api/src/services/geo-challenges.ts`, `packages/db/migrations/0049_patrimoine_theme.ts:16-32`, `packages/spec/src/monuments.spec.ts:253,611-678`
- [x] E42-c — chaque ex æquo 1re place crédité, idempotent, seuil respecté ; échec de crédit n'est plus avalé (transaction rejouable testée) — `apps/api/src/services/palmares-settlement.ts:195-215`, `packages/spec/src/palmares-theme-settlement.spec.ts:479-560,584`
- [x] E42-d — tests/migration/copies à jour, knip vert — `packages/spec/src/geo-challenges-api.spec.ts`, `monuments.spec.ts`, `release-notes.spec.ts`, `seo-meta.spec.ts`, gate `knip — ok`
- [x] E43-a — option 1 : `CIRCLES_ENABLED=false` unique, retrait nav/règles/notes/SEO/routes clientes — `packages/shared/src/circles.ts:19`, `nav-items.ts:155,185`, `app-shell.tsx:25`, `rules.ts:170-172`, `releases.ts:43-47`, `seo-meta.ts:281`, `client-routes.ts:24`, `packages/spec/src/cercles-masques.spec.ts:29-45`
- [x] E43-b — `/cercles` inaccessible (404 noindex) sans lien mort — `apps/web/src/routes/cercles.tsx:67-70`, `packages/spec/src/cercles-masques.dom.spec.ts:50-75`, `packages/spec/src/static.spec.ts`, `guichet-notifications.dom.spec.ts`
- [x] E43-c — API/services/tables/migrations/écran conservés, tests backend inchangés verts, réactivation par commutateur — `apps/api/src/routes/circles.ts`, `packages/spec/src/circles.spec.ts`, `packages/spec/src/cercles-masques.spec.ts:60-72`
- [x] E43-d — tests spécifiques/adaptés verts, assertion tautologique supprimée — `packages/spec/src/cercles-masques.spec.ts`, `cercles-masques.dom.spec.ts`, `seo-meta.spec.ts`, `static.spec.ts`, `client-routes-parity.spec.ts`, `release-notes.spec.ts`
- [x] E44-a — décision A : prédicat centralisé 7 jours civils Europe/Paris (J..J+6 indisponible, J+7 disponible), bords été/hiver — `packages/shared/src/quests.ts:38-42,78-84,95-123,151-162`, `packages/spec/src/quests.spec.ts:70-101`
- [x] E44-b — filtres serveur `getDailyQuests`/`recordQuestEvent`/`applyDailyBonuses`/`claimDailyQuest` — `apps/api/src/services/quests.ts:326,399,462,497`, `packages/spec/src/quests-api.spec.ts`
- [x] E44-c — bonus toutes quêtes sans `CRAFT_CARDS`, réclamation manuelle refusée 405 — `packages/spec/src/quests-api.spec.ts:325-368,354,545-571`
- [x] E44-d — comptes existants > 7 jours inchangés, tests bords, copie règles clarifiée J+7 — `packages/spec/src/quests-api.spec.ts:99-105`, `packages/spec/src/quests.spec.ts`, `apps/web/src/content/rules.ts:132,206`
- [x] Transverse-a — gate complète et specs vertes sur le head : Biome, typecheck, madge, knip, build, base, specs et perf — `final-fixes2-gate.log` : 1682 pass / 0 fail, 137 fichiers, perf 2 pass p95 23,3 ms, gate verte en 95 s
- [x] Transverse-b — commits atomiques Conventional Commits français, `routeTree.gen.ts` régénéré, aucun fichier généré édité à la main — commits `cd8c2ef`..`d23c9a1`, build `tsr generate && tsc && vite build` vert sans diff résiduel

### Findings

- `packages/spec/src/helpers/dom-app-mocks.ts:3-5,50-52` (avec `packages/spec/src/market-comptoir.dom.spec.ts:53-75`, `cercles-masques.dom.spec.ts:12-22`, `guichet-notifications.dom.spec.ts:60-111`) : les trois nouveaux specs DOM installent encore des `mock.module` partiels et non restaurés (routeur/session/react-query tronqués), ce qui rend l'ordre des specs porteur malgré le helper partagé → faire passer ces specs par `installDomAppMocks` avec options dédiées et mocks complets — 🟢 minor, code-health
- `packages/spec/src/cercles-masques.spec.ts:64-68` : `expect(isNotificationKind(kind)).toBe(true)` dans une boucle sur `NOTIFICATION_KINDS` est tautologique → supprimer ou remplacer par l'invariant utile (aucun kind/famille `CIRCLE*`, famille déclarée) — 🟢 minor, rot
- `packages/spec/src/market-auction-eligibility.spec.ts:42-87` : les invariants UI « plus de dialogue/note tableau dans les enchères » et « conservé pour la vente » restent vérifiés par lecture de chaînes source → couvrir par un test de rendu DOM des formulaires ou limiter le contrôle — 🟢 minor, rot
- `apps/web/src/content/rules.ts:132,206` : « à partir du 8e jour après votre inscription » peut se lire J+8 alors que `minAccountDays: 7` ouvre la quête à J+7 → préciser « J+7 (7 jours calendaires écoulés, 8e jour en comptant le jour d'inscription) » — 🟢 minor, conform

## Round 3 · r-e3c9

- Date: 2026-12-21
- By: Raumain
- Diff: `feat/vague-e-orchestration...d23c9a1`
- Axes: code, functional, relevancy
- Verdict: approve
- Score: 28/31 met, 0 unmet, 3 unverified at runtime, 0 out of the diff

### Criteria

- [x] E37-a — validation client partagée avant réseau (`validatePseudo`/`pseudoErrorMessage`, borne 24, message explicite) — `packages/shared/src/pseudo.ts:11-12,45-53`, `apps/web/src/routes/register.tsx:1,34-42,207`, `packages/spec/src/register-pseudo.dom.spec.ts:121-158`
- [x] E37-b — message serveur réel `BAD_REQUEST`/`PSEUDO_INVALID`, serveur autoritaire, changement de pseudo vérifié — `apps/web/src/routes/register.tsx:40-42`, `apps/api/src/auth.ts:177-220`, `apps/api/src/services/account.ts:41`, `packages/spec/src/account.spec.ts:249-265,272+`
- [x] E37-c — tests validation partagée/inscription refusée/accents verts — `packages/spec/src/account.spec.ts:220-246`, `packages/spec/src/register-pseudo.dom.spec.ts:121-238`, gate 1682 pass/0 fail
- [x] E38-a — décision A : 1er ticket invité = kit 4 catégories, zéro case pré-révélée, grattage obligatoire — `apps/api/src/services/ticket.ts:94-113,905-930`, `apps/api/src/routes/tickets.ts:610-616`, `packages/spec/src/ticket-first-kit.spec.ts`
- [x] E38-b — 2e ticket invité/1er ticket inscrit au régime normal (1 pré-révélation), aucun second kit — `apps/api/src/services/ticket.ts:113,928-939`, `packages/spec/src/ticket-first-kit.spec.ts`
- [x] E38-c — conservation/réclamation des cartes, aucune fuite de grille avant grattage — `packages/spec/src/ticket-first-kit.spec.ts`, `packages/spec/src/guest-discovery.spec.ts`, gate verte
- [x] E38-d — tests d'intégration + régression legacy `isInitialRevealSet` (kit historique 4 cases crédite `SCRATCH_TICKETS`) — `apps/api/src/services/ticket.ts:116-140`, `apps/api/src/routes/tickets.ts:613-616`, `packages/spec/src/ticket-first-kit.spec.ts:629-716`
- [x] E39-a — `AideDistances` repliable fermée par défaut, ARIA clavier/SR, contenu conservé ouvert — `apps/web/src/components/aide-distances.tsx:15-78`, `packages/spec/src/aide-pepite.dom.spec.ts:82-149`
- Unverified at runtime: E39-b — grille + coups visibles sur mobile 375×667 sans scroll initial — scénario Playwright ajouté `packages/e2e/tests/mobile.spec.ts:368-400` et preuves statiques `apps/web/src/routes/tickets.$ticketId.tsx:172,179,381-397` ; suite e2e non exécutée sur ce head
- [x] E39-c — test DOM réel du repli/ARIA/clic/focus (sans greps source) — `packages/spec/src/aide-pepite.dom.spec.ts:82-121`, gate verte
- [x] E40-a — focus titre sans remontée de scroll (descente + retour parent) — `apps/web/src/lib/atlas-view.ts:270-284`, `apps/web/src/routes/atlas.tsx:142-151`, `packages/spec/src/atlas-focus.dom.spec.ts:33-88`
- [x] E40-b — focus clavier restitué sur le titre — `apps/web/src/routes/atlas.tsx:142-151`, `packages/spec/src/atlas-focus.dom.spec.ts:72-90`
- [x] E40-c — test `preventScroll`/repli Safari vert — `packages/spec/src/atlas-focus.dom.spec.ts:33-88`, gate verte
- [x] E41-a — décision A : `/market/mine` redirige vers `/market?tab=mine`, nav/salon/copies retirés — `apps/web/src/routes/market.mine.tsx:6-12`, `apps/web/src/components/layout/nav-items.ts`, `packages/spec/src/market-comptoir.spec.ts:46-70`, `packages/spec/src/market-comptoir.dom.spec.ts`
- Unverified at runtime: E41-b — onglet Comptoir « Mes ventes et enchères » (4 panneaux, gestion/annulation) — `apps/web/src/routes/market.index.tsx:64-70,120-127,148-218`, test DOM `packages/spec/src/market-comptoir.dom.spec.ts` (panneaux mockés), `apps/web/src/lib/sell-listing.ts`, e2e non exécuté
- Unverified at runtime: E41-c — enchère depuis la fiche carte pour exemplaires éligibles selon règles API — éligibilité alignée `apps/web/src/lib/auction-eligibility.ts:1-26`, `apps/api/src/routes/cards.ts`, états `apps/web/src/lib/auction-form-state.ts:1-36`, `apps/web/src/routes/card.$cardId.tsx:1175-1320`, tests `market-auction-eligibility.spec.ts`, `market-auction-forms.dom.spec.ts`, `card-auction-form-state.spec.ts` ; parcours navigateur non exécuté
- [x] E41-d — copies/liens/SEO/tables à jour, lien Atelier vers onglet mine, marché/tableaux non régressés — `apps/web/src/content/atelier.ts:82`, `apps/web/src/routes/atelier.tsx`, `apps/web/src/content/market.ts`, `packages/shared/src/seo-meta.ts:214`, gate verte
- [x] E42-a — copie Guichet neutre (`DUEL_RECEIVED` → « duel géographique »), plus de référence publique aux Défis, route/nav/règles/SEO retirés, migration 0049 suspend l'API — `apps/web/src/content/guichet.ts:118`, `apps/web/src/routes/guichet.tsx:576-577`, `packages/spec/src/guichet-notifications.dom.spec.ts`, `packages/db/migrations/0049_patrimoine_theme.ts:27-32`
- [x] E42-b — sources `QUESTS` + `THEME`, plus d'émission `CHALLENGE`, migration préserve l'historique — `packages/shared/src/monuments.ts:14`, `apps/api/src/services/geo-challenges.ts`, `packages/db/migrations/0049_patrimoine_theme.ts:16-32`, `packages/spec/src/monuments.spec.ts:253,611-678`
- [x] E42-c — chaque ex æquo 1re place crédité, idempotent, seuil respecté ; échec de crédit n'est plus avalé (transaction rejouable testée) — `apps/api/src/services/palmares-settlement.ts:195-215`, `packages/spec/src/palmares-theme-settlement.spec.ts:479-560,584`
- [x] E42-d — tests/migration/copies à jour, knip vert — `packages/spec/src/geo-challenges-api.spec.ts`, `monuments.spec.ts`, `release-notes.spec.ts`, `seo-meta.spec.ts`, gate `knip — ok`
- [x] E43-a — option 1 : `CIRCLES_ENABLED=false` unique, retrait nav/règles/notes/SEO/routes clientes — `packages/shared/src/circles.ts:19`, `nav-items.ts:155,185`, `app-shell.tsx:25`, `rules.ts:170-172`, `releases.ts:43-47`, `seo-meta.ts:281`, `client-routes.ts:24`, `packages/spec/src/cercles-masques.spec.ts:29-45`
- [x] E43-b — `/cercles` inaccessible (404 noindex) sans lien mort — `apps/web/src/routes/cercles.tsx:67-70`, `packages/spec/src/cercles-masques.dom.spec.ts:50-75`, `packages/spec/src/static.spec.ts`, `guichet-notifications.dom.spec.ts`
- [x] E43-c — API/services/tables/migrations/écran conservés, tests backend inchangés verts, réactivation par commutateur — `apps/api/src/routes/circles.ts`, `packages/spec/src/circles.spec.ts`, `packages/spec/src/cercles-masques.spec.ts:60-72`
- [x] E43-d — tests spécifiques/adaptés verts, assertion tautologique supprimée — `packages/spec/src/cercles-masques.spec.ts`, `cercles-masques.dom.spec.ts`, `seo-meta.spec.ts`, `static.spec.ts`, `client-routes-parity.spec.ts`, `release-notes.spec.ts`
- [x] E44-a — décision A : prédicat centralisé 7 jours civils Europe/Paris (J..J+6 indisponible, J+7 disponible), bords été/hiver — `packages/shared/src/quests.ts:38-42,78-84,95-123,151-162`, `packages/spec/src/quests.spec.ts:70-101`
- [x] E44-b — filtres serveur `getDailyQuests`/`recordQuestEvent`/`applyDailyBonuses`/`claimDailyQuest` — `apps/api/src/services/quests.ts:326,399,462,497`, `packages/spec/src/quests-api.spec.ts`
- [x] E44-c — bonus toutes quêtes sans `CRAFT_CARDS`, réclamation manuelle refusée 405 — `packages/spec/src/quests-api.spec.ts:325-368,354,545-571`
- [x] E44-d — comptes existants > 7 jours inchangés, tests bords, copie règles clarifiée J+7 — `packages/spec/src/quests-api.spec.ts:99-105`, `packages/spec/src/quests.spec.ts`, `apps/web/src/content/rules.ts:132,206`
- [x] Transverse-a — gate complète et specs vertes sur le head : Biome, typecheck, madge, knip, build, base, specs et perf — `final-fixes2-gate.log` : 1682 pass / 0 fail, 137 fichiers, perf 2 pass p95 23,3 ms, gate verte en 95 s
- [x] Transverse-b — commits atomiques Conventional Commits français, `routeTree.gen.ts` régénéré, aucun fichier généré édité à la main — commits `cd8c2ef`..`d23c9a1`, build `tsr generate && tsc && vite build` vert sans diff résiduel
