# 03 — Tâche active

> **Seul fichier à modifier pour donner les ordres du jour.**
> L'agent lit ce fichier en début de session, exécute la tâche, puis met à jour le statut et le journal.

---

# Les surfaces superposées montent et se referment au doigt

**Statut : implémenté sur `main` (arbre de travail), non commité.**

Huit surfaces superposées partageaient huit mécaniques recopiées, aucune animée. Elles passent
toutes par une primitive unique, `apps/web/src/components/ui/sheet.tsx` : voile, entrée, sortie,
`Échap`, appui sur le fond et **fermeture au glissement vers le bas** sur mobile.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | la primitive | `apps/web/src/components/ui/sheet.tsx` (neuf), `apps/web/src/styles.css` (`.overlay-enter`, `.overlay-enter-mobile`, `.overlay-enter-fade`, `@keyframes overlay-fade-in`, neutralisation sous `prefers-reduced-motion`) |
| 2 | les huit surfaces | `components/layout/more-sheet.tsx`, `routes/tableau.tsx`, `components/trade/propose-trade.tsx`, `components/market/confirm-buy-dialog.tsx`, `routes/tableaux.tsx`, `components/atlas-share.tsx`, `components/revealed-cell-modal.tsx`, `routes/tickets.$ticketId.tsx` |
| 3 | le câblage | `components/layout/bottom-tab-bar.tsx` (`SheetHandle`) |
| 4 | le contrat | `DESIGN_SYSTEM.md` §8.3, `.docs/01-architecture.md` §4.9 |
| 5 | le banc | `packages/e2e/tests/mobile.spec.ts` (quatre cas neufs), attentes d'arrêt dans `design-system.spec.ts` et `atlas-share.spec.ts`, hygiène de `palmares.spec.ts` |

**Ce que la primitive possède, et ce qu'elle ne possède pas.** Elle porte le châssis : voile,
panneau, entrée, sortie, `Échap`, appui sur le fond, glissement, poignée optionnelle, verrou de
fermeture pour une mutation en vol. Chaque appelant garde son **ancrage, ses classes et son
contenu** — un `panelClassName` recopié à l'identique, un `header={(close) => …}` et des enfants.
Aucune surface n'a changé de largeur, de hauteur ni de vocabulaire.

**Trois entrées, parce qu'il y a trois ancrages.** `overlay-enter` monte du bas pour un panneau
collé au bord bas à toute largeur (feuille des salles, tiroir d'emplacement). `overlay-enter-mobile`
monte sur mobile et **n'apparaît qu'en fondu au-delà de `48rem`**, là où le panneau devient centré :
une translation combattrait le `transform` qui le centre. `overlay-enter-fade` ne fait que le fondu,
pour les panneaux centrés à toute largeur.

**La sortie est une transition, jamais une animation.** Elle part d'un clic comme d'un doigt, donc
la primitive la calcule : descente de la course restante si le panneau est collé au bord bas,
fondu sinon — et **jamais un `transform` sur un panneau centré**, qui écraserait son centrage.
Sous `prefers-reduced-motion`, la fermeture est immédiate.

**Le geste écoute `window`, et n'existe que pour un panneau posé en bas.** C'est `motion` qui le
décide, jamais une mesure de géométrie (un panneau dans un conteneur rembourré n'est jamais à un
pixel du bord). Les `pointermove`/`pointerup`/`pointercancel` sont filtrés par `pointerId` ;
posés sur l'élément, ils se perdaient au premier mouvement ample — la zone de préhension fait
64 px, et **WebKit n'accorde pas la capture de pointeur**. Seuils : 28 % de la hauteur, ou
0,55 px/ms ; en deçà, retour élastique de 220 ms.

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint 466 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 588 `expect()`),
p95 du résumé d'Atlas **30,6 ms** pour un seuil de 200 ms. **Banc E2E complet : 198 cas, 0 échec,
0 instable** — `chromium` 132, `pwa` 8, `Pixel 7` 29, `iPhone 13` 29.

**Vérification visuelle (règle 10).** `.docs/sessions/feuille-montante/captures/` :
`feuille-a-mi-course-pixel7.png` et `-iphone13.png` (la feuille figée à mi-course, le texte de la
salle se lit au-dessus de son bord), et `tiroir-ouvert-390.png` (le tiroir d'emplacement au repos
à 390 px : poignée, en-tête, recherche, deux planches, aucun débordement).

# Rattrapage des scores de rénovation

**Statut : implémenté sur `fix/backfill-renovation-score` (depuis `main`), non commité.**

Les cartes COMMUNE/RUE rénovées **avant** le correctif du 2026-12-07 portaient encore `score_base`
alors que leur rareté avait déjà été élevée d'un palier. Le lot rattrape ces scores (jamais de
baisse) sans jamais payer rétroactivement : une semaine close n'est jamais réécrite, et les jours
passés concernés sont réglés **avant** la correction.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le domaine pur | `packages/shared/src/renovation-backfill.ts` (neuf), `packages/shared/src/index.ts` |
| 2 | la spec pure | `packages/spec/src/renovation-backfill.spec.ts` (neuf) |
| 3 | l'orchestration | `apps/api/src/services/renovation-backfill.ts` (neuf) |
| 4 | la CLI | `apps/api/src/scripts/backfill-renovation.ts` (neuf), `apps/api/package.json` (`backfill:renovation`) |
| 5 | la spec d'intégration | `packages/spec/src/renovation-backfill-api.spec.ts` (neuf) |
| 6 | le contrat | `.docs/01-architecture.md` §2.4 |

**Dry-run par défaut.** `bun run --cwd apps/api backfill:renovation` liste ; `--apply` écrit ;
`--card <id>` (répétable) restreint à des cartes. Aucune migration, aucune colonne.

**En production** : `docker compose -f docker-compose.prod.yml exec api bun /app/backfill-renovation.js` (dry-run), puis `--apply` ; `--no-infer` coupe la voie du barème (seules les corrections référentielles sont écrites). Le bundle est livré à côté de `db-migrate.js`.

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint 465 fichiers, typecheck sur les
six workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 586 `expect()`),
p95 du résumé d'Atlas **34,9 ms** pour un seuil de 200 ms, charge d'un département de 900 communes
**360 927 octets**. Rapport à blanc sur la base de dev : **532 cartes balayées, 0 corrigeable par
le référentiel, 3 corrigeables par le barème** (les rues dont la base du référentiel avait bougé,
jusqu'ici signalées ambiguës), **16 déjà correctes, 0 ambiguë**, 0 tableau de la semaine courante
concerné, 0 jour figé.

# L'achat du Comptoir se confirme

**Statut : livré sur `feat/market-confirmation-achat` (depuis `main`), PR #127 vers `main`.**
L'achat partait au premier clic sur
« Acquérir » : un appui par erreur débitait le solde sans retour. Le clic ouvre désormais une
feuille de confirmation ; seul le bouton « Acheter » de cette feuille envoie la requête.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | la feuille de confirmation | `apps/web/src/components/market/confirm-buy-dialog.tsx` (neuf) |
| 2 | le câblage | `apps/web/src/routes/market.index.tsx` (`buyTarget`, `buyTriggerRef`, `handleBuyOpenChange`, `onBuy(trigger)`) |
| 3 | les libellés | `apps/web/src/content/market.ts` (`buyConfirm*`, `priceLabel`, `pointsLabel`) |
| 4 | le banc | `packages/e2e/tests/market-buy.spec.ts` (neuf), `packages/e2e/tests/mobile.spec.ts` (double-appui rejoué à travers la feuille) |

**La feuille.** `OverlayPortal`, `role="dialog"`, `aria-modal="true"`, titre et avertissement liés
par `useId` (`aria-labelledby` / `aria-describedby`), fermeture par « Annuler », `Escape` et clic
sur le fond. Le focus initial va sur **« Annuler »**, jamais sur l'achat : un
Entrée réflexe ne doit pas débiter le solde ; à la fermeture, il revient au bouton « Acquérir »
d'origine (la ref de la route, ou l'élément actif capturé à l'ouverture, un appui tactile ne
focalisant pas toujours le bouton). Pendant la requête, les deux boutons sont désactivés, l'achat
porte `aria-busy` et affiche « Achat… ». Un échec laisse la feuille ouverte et affiche
`marketErrorMessage` **dans** la feuille ; le bandeau global ne sert plus qu'une fois la feuille
refermée. Aucune couleur littérale : uniquement les jetons (`cabinet`, `vellum`, `brass`, `danger`).

**Mesures, dans Docker.** `bun run lint` vert (458 fichiers), `bun run typecheck` vert sur les six
workspaces, `bun run --cwd apps/web build` vert (API, web, service worker, PWA), `bun test
packages/spec` **896 pass / 0 fail** sur 57 fichiers (6 456 `expect()`, p95 du résumé d'Atlas
103,8 ms pour 200 ms). Banc E2E ciblé sur base neuve (`down -v`, `up -d --build`), **3 cas, 0
échec** : le cas neuf `market-buy.spec.ts` et le double-appui de `mobile.spec.ts`, rejoué à travers
la feuille, sur `Pixel 7` et `iPhone 13`.

**Vérification visuelle (règle 10).** La capture du cas neuf,
`packages/e2e/test-results/market-buy-…/confirmer-achat-1280.png`, a été relue : titre, rappel de
la carte (nom, catégorie et code, sceau Rare, score), prix « 421 écus » en laiton, avertissement,
« Annuler » et « Acheter », fond voilé, aucun débordement à 1280 px. Aucune capture à 390 px n'a
été prise : le banc mobile exécute le double-appui, pas la feuille, et la feuille est en
`max-w-md` + `p-4`, donc plus étroite que la fenêtre à 390 px par construction.

---

# Correctif — Les arrondissements PLM sont une seule commune

**Statut : livré sur `fix/import-plm-arrondissements` (depuis `main`, `3d3a175`).**

**Le problème.** La BAN publie les adresses de Paris, Lyon et Marseille **par arrondissement**
(`75101-75120`, `69381-69389`, `13201-13216`). `collectOdonymes` filtrait sur les seules communes
racines connues de `ref_communes` (`75056`, `69123`, `13055`), donc **toutes** ces lignes étaient
jetées en `unknownCommunes` : `commune_odonymes` restait quasi vide pour ces trois villes, et aucune
rue du jeu n'était compatible avec une carte Paris, Lyon ou Marseille — le défaut signalé en
production (« rue Vauban » incompatible avec Lyon). Second effet, silencieux : `nb_communes`, qui
pilote `rarete` et `score_base` par `rueRarity`/`rueScore`, comptait des arrondissements — un nom de
voie porté par les neuf arrondissements de Lyon valait `9` au lieu de `1`.

**La règle.** Un arrondissement est un toponyme d'adressage, pas une commune. `resolveCommuneCode`
(`packages/shared/src/commune-code.ts`) replie un code à cinq chiffres des trois plages sur sa
commune racine, et rend toute autre entrée inchangée (commune déjà racine, code de fixture `E2E-*`,
chaîne vide, longueur non conforme). `collectOdonymes` l'applique **avant** le test d'appartenance ;
le `Set` de liens et `stats.unknownCommunes` voient donc le code replié.

**Fichiers.** `packages/shared/src/commune-code.ts` (neuf), `packages/shared/src/index.ts`,
`scripts/import/src/ban.ts`, `packages/spec/src/plm.spec.ts` (neuf), `.docs/01-architecture.md`
§4.7, `.docs/02-database.md` §5, ce fichier. Aucune migration, aucun fichier de `apps/`.

**Réimport en production** (non destructif, aucun `TRUNCATE`) :

```sh
docker compose --profile tools run --rm dev bun run --cwd scripts/import start --merge
```

**Mesures, dans Docker.** `bun run lint` vert (455 fichiers), `typecheck` vert sur les six
workspaces et sur `scripts/import`, `bun test packages/spec` **896 pass / 0 fail** sur 57 fichiers
(6 458 `expect()`), dont les cinq cas neufs de `plm.spec.ts`.

**Vérification visuelle (règle 10).** Non faite, et sans objet : le correctif est une règle pure de
pipeline d'import, sans écran ni requête runtime ; il est couvert par les cas de `plm.spec.ts`.

---

# Le troc montre toute la collection

**Statut : implémenté sur `feat/troc-collection-complete` (depuis `main`, `9300ba6`), non commité.**

La proposition de troc ne montrait que les cinquante plus hautes cartes de l'ami, sans recherche,
filtre ni tri. Elle rend désormais **toute la collection libre**, avec son vrai total, et les deux
listes du dialogue — celle de l'ami comme la sienne — partagent un sélecteur : recherche par nom ou
code public, filtres par catégorie et par rareté, cinq tris. Aucune migration.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | l'API sans plafond de cinquante | `apps/api/src/services/trade.ts` (`loadFriendTradeCards` → `{ cards, total }`, anti-join `PENDING` avant troncature, plafond 5 000), `apps/api/src/routes/trades.ts` |
| 2 | le sélecteur partagé | `apps/web/src/lib/trade-picker.ts`, `apps/web/src/components/trade/card-picker-toolbar.tsx`, `apps/web/src/components/trade/propose-trade.tsx`, `apps/web/src/content/trade.ts`, `apps/web/src/lib/trade.ts` |
| 3 | les spécifications | `packages/spec/src/trade-picker.spec.ts` (neuf), `packages/spec/src/trade.spec.ts` |
| 4 | le contrat | `.docs/01-architecture.md` §2.9 |
| 5 | le cas E2E | `packages/e2e/fixtures/trade-fixture.ts` (six cartes pour l’ami), `packages/e2e/tests/trade.spec.ts` |

**La régression que le plafond cachait.** L'ancien `LIMIT 50` s'appliquait **avant** le filtre des
offres `PENDING` : une carte engagée au score bas n'était jamais rendue, donc jamais filtrée non
plus. La spec sème soixante cartes et engage la moins bien classée pour verrouiller l'anti-join.

---

# Correctif — La Rénovation donne des points

**Statut : implémenté sur `feat/renovation-score` (depuis `main`, `121ac91`), non commité.**

Une carte COMMUNE ou RUE révélée après un panneau Rénovation montait de rareté mais gardait son
`score_base`. Elle gagne désormais le **différentiel du barème d'édition**, sans plafond :
`score_carte = score_base + renovationBonus(palierIntrinsèque, nouveauPalier)`. REGION et
DEPARTEMENT ne changent pas — leur score est déjà `EDITION_SCORE[palier]`.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le domaine | `packages/shared/src/scoring.ts` (`renovationBonus`) |
| 2 | l'API | `apps/api/src/services/draw.ts` (`resolveCardMeta`, branches COMMUNE et RUE) |
| 3 | les specs | `packages/spec/src/scoring.spec.ts`, `packages/spec/src/renovation-score.spec.ts` (neuf) |
| 4 | le contrat | `.docs/01-architecture.md` §2.4 / §2.6 / §2.10, `.docs/02-database.md` §4.2 |

Les cinq différentiels : +200, +350, +500, +750, +1 500. Nouveaux maxima : commune ≈ 4 414, rue
≈ 3 806, tableau parfait ≈ 76 740 (≈ 70 630 avant). 3 600 et 3 000 restent des exemples, jamais un
plafond.

# Phase 52 — L'Atlas au centre

**Statut : livrée sur `feat/atlas-central`, non commitée.**

**Ce que la phase ajoute.** Trois lots qui ne demandent **ni migration, ni table, ni colonne** :
le catalogue des médailles gagne quatre primes de territoire, le calcul les nourrit depuis
`user_cards`, et L'Atlas devient l'écran d'objectifs — le prochain département à compléter, les
compteurs de complétude et le lien vers les cartes manquantes du Cadastre.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le domaine | `packages/shared/src/achievements.ts` : métriques `communesOwned`, `ruesOwned` ; médailles `COLLECTION_COMMUNES_25` (60), `COLLECTION_COMMUNES_150` (180), `COLLECTION_RUES_25` (60), `COLLECTION_RUES_150` (180) |
| 2 | le calcul | `apps/api/src/services/achievements.ts` : deux `count(ref_code).distinct()` filtrés par catégorie, sur le modèle de `regionsOwned`, sans jointure sur le référentiel |
| 3 | L'Atlas au centre | `apps/web/src/routes/atlas.tsx` (panneau « Prochain objectif »), `apps/web/src/content/atlas.ts` (libellés) — **aucune requête neuve**, tout se déduit de `summary.departements[]` et `summary.regions[]` |

**L'invariant économique change, et c'est décidé.** Le catalogue ne vaut plus exactement un
`PACK_6000` : 37 médailles pour 6 000 écus deviennent **41 médailles pour 6 480 écus**, soit 8 %
au-dessus du plus gros pack. L'écart est volontaire — une médaille de territoire se collectionne,
elle ne s'achète pas ; un pack qui donnerait le catalogue complet rendrait la chasse au territoire
achetable. `ACHIEVEMENT_PAYOUT_TOTAL` reste calculé par `reduce`, jamais codé en dur.

**Deux assertions réécrites, aucune affaiblie — le contrat change.**
`packages/spec/src/achievements.spec.ts` passe à « 41 entrées » et « 6 480 écus », avec les quatre
nouvelles lignes du tableau attendu ; `packages/spec/src/packs.spec.ts` asserte que `PACK_6000`
reste à 6 000 et que le catalogue lui est **strictement supérieur**. Aucun autre cas n'a bougé.

---

# Phase 51 — Les pages géographiques (base `main`)

**Statut : livrée sur `feat/seo-pages-geo`, non fusionnée.**

**Ce que la phase ajoute.** Trois routes **publiques** (`/geo/regions`,
`/geo/regions/:code`, `/geo/departements/:code`), montées hors `authPlugin`, qui ne lisent
que le référentiel : 18 régions, 101 départements, leurs compteurs de rareté et le
classement de leurs communes. Aucune table de joueur, donc aucune question de
confidentialité et une réponse cachable.

**Le piège écarté, et c'est le cœur de la phase.** Une page par commune aurait produit
34 900 pages creuses au même titre — exactement ce que le sitemap des vitrines venait d'être
corrigé pour éviter. Le grain retenu est celui qui porte un fait unique : le classement des
communes d'un département par rareté.

**Le titre servi vient de la base, sans coûter une lecture par navigation.**
`services/geo-seo.ts` garde un index de 119 noms et de leurs compteurs pendant dix minutes,
`buildSeoHead` gagne une option `page` déjà résolue, et `static.ts` la remplit avant
l'injection. Côté navigateur, `seoForPath` rend `null` sur ces chemins : la page écrit son
titre quand la donnée est là, comme la vitrine.

**Deux détails qui auraient laissé un trou.** Le code de département accepte `2A` et `2B` ;
un `^[0-9]{2}$` aurait exclu la Corse. Et le sitemap n'écrit **aucun `lastmod`** sur ces
pages : `ref_*` n'a pas d'horodatage, on n'invente pas une fraîcheur.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base préparée,
**842 spécifications** sur 52 fichiers, 0 échec, p95 du résumé d'Atlas **39,3 ms** pour un
seuil de 200 ms. Banc E2E complet sur base neuve : **176 cas, 0 échec, 0 instable** — dont
les 2 cas neufs des pages géographiques (région → département, et tenue à 390 px).

---

# Phase 50 — Les archives du Palmarès (base `main`)

**Statut : livrée sur `feat/seo-archives-palmares`, non fusionnée.**

**Le défaut corrigé au passage.** `palmares_settlements.winners` était **écrit et jamais
relu** : la salle recalcule depuis `tableaux`, donc une fonte tardive peut réécrire
l'affichage d'une semaine déjà payée. L'archive publiée ne peut pas se permettre cette
divergence — elle cite un gagnant que le grand-livre doit confirmer.

**Ce que la phase ajoute.** Une route **publique** `GET /api/v1/archives/palmares/:label`
(montée dans `buildPublicRoutes`, hors `authPlugin`), qui lit le règlement gelé et joint le
pseudo, les quatre planches et le badge **à la lecture**, en lectures groupées. Le règlement
ne conserve que `{ rank, userId, tableauId | cardId, score }` : un tableau supprimé depuis
laisse le rang, le joueur et le score, avec `cards: []` — la page reste vraie et n'écrit
jamais « supprimé ». Une période non réglée répond `404` : c'est la ligne de règlement qui ouvre
l'archive, jamais la seule clôture de la semaine.

**Les titres ne coûtent aucune lecture.** `packages/shared/src/palmares-archive.ts` valide les
libellés (`2027-W53` a la forme, `isoWeekRange` tranche l'existence) et compose « Le Palmarès —
semaine 49 de 2026 ». Le `<head>` servi (`seo-html.ts`) et le titre du navigateur (`lib/seo.ts`)
dérivent du **même** module : aucune base interrogée à chaque navigation, donc aucun cache à
invalider.

**Le web.** `/archives/palmares` liste les semaines réglées ; `/archives/palmares/<label>` rend
le podium et les planches, sans session, et ne lie la vitrine que si `profile_public`. Les deux
routes portent le vocabulaire des archives (`content/palmares.ts`) et se lisent à 390 px.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base préparée,
**835 spécifications** sur 51 fichiers, 0 échec (6 193 `expect()`), p95 du résumé d'Atlas
**52,4 ms** pour un seuil de 200 ms. Banc E2E complet sur base neuve : **174 cas**, dont les
deux cas neufs des archives. Le premier passage a **trouvé un défaut dans mon propre cas** :
la fixture du Palmarès règle la semaine **courante**, pas la précédente, et l'assertion d'URL
échouait sur `2026-W49`. Corrigé (`currentWeekLabel()`), les deux cas repassent 2/2 ; les 173
autres cas étaient verts du premier coup. Aucune assertion n'a été retirée.

---

# Phase 49 — La mesure (base `main`)

**Statut : livrée sur `chore/analytics-evenements`, non fusionnée.**

**Le constat n'était pas « il manque un outil ».** Umami était déjà chargé par
`apps/web/index.html` (`stats.hexamap.fr`, auto-hébergé) mais **aucun événement n'était
déclaré** : on mesurait des pages vues, pas un tunnel d'acquisition. Deux événements
suffisent — `signup` et `atlas_share` — et le troisième candidat, « premier grattage »,
a été écarté : il demanderait un signal serveur que la réponse de grattage ne porte pas,
et l'inventer côté client produirait un chiffre faux.

**Le contrat est partagé, pas recopié.** `packages/shared/src/analytics.ts` ferme le
vocabulaire (`ANALYTICS_EVENTS`) et la charge utile de chaque événement. La charge utile
est une **liste blanche** : `signup` ne retient que `ref` (booléen), `atlas_share` que
`kind` et `native`. Un champ non déclaré est écarté, donc aucune adresse électronique ne
peut atteindre le collecteur par mégarde. `apps/web/src/lib/analytics.ts` n'ajoute que le
collecteur : `track()` est un no-op si `window.umami` est absent, bloqué ou en erreur.

**Décision de confidentialité.** Le second script du collecteur (rejeu de session) est
retiré de `index.html` : l'exemption qui couvre une statistique anonyme sans cookie ne
couvre pas l'enregistrement d'un parcours individuel. La mesure agrégée n'en dépend pas.

**L'attribution est une convention, pas un espoir.** TikTok ne transmet pas de référent
exploitable depuis une bio : chaque vidéo porte
`?utm_source=tiktok&utm_medium=bio&utm_campaign=<id-de-spec>`, une campagne par vidéo.
`?ref=` reste réservé au parrainage.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 432 fichiers, typecheck,
base préparée, **818 spécifications** sur 49 fichiers, 0 échec (6 125 `expect()`), p95 du
résumé d'Atlas **37,4 ms** pour un seuil de 200 ms. Le même banc E2E que la phase 50 couvre
ce lot : aucun parcours n'est cassé par un collecteur absent ou bloqué.

---

# Phase 48 — La découvrabilité SEO (base `main`)

**Statut : livrée sur `feat/seo-decouvrabilite`, non commitée.** `main` est la branche
vivante ; `v2` est obsolète (176 fichiers et 22 943 lignes en retard) et n'est pas touchée.

**Le défaut trouvé avant d'écrire une ligne.** `hexamap.fr` servait le **tableau de bord**
sur `/`, et renvoyait tout visiteur anonyme vers `/login`. La page de présentation vivait sur
`/home`, et le `sitemap.xml` annonçait `/` — une URL en `noindex`. La porte d'entrée du jeu
était un formulaire de connexion, et le seul contenu public n'était pas celui qui était
annoncé aux moteurs.

**La bascule.** `/` rend la présentation publique, `/home` redirige vers `/`, `/releve` rend
le tableau de bord, `/login` reste Le Seuil. Seize cas E2E visaient l'ancien tableau de bord
sur `/` et ont été repointés vers `/releve`, sans alléger une assertion.

**Ce que la phase ajoute.** Une table de métadonnées unique dans
`packages/shared/src/seo-meta.ts` (consommée par le web **et** par l'API), et surtout des
métadonnées **servies** : `apps/api/src/lib/seo-html.ts` retire le titre, la description et
la canonique statiques du `index.html` de repli, puis injecte titre, description, canonique
absolue, `robots`, Open Graph, Twitter et un second bloc JSON-LD (`WebSite` partout,
`VideoGame` sur `/`, `BreadcrumbList` sur `/rarete`). L'origine vient de `PUBLIC_ORIGIN`,
jamais de l'en-tête `Host`. Le repli SPA porte désormais un ETag qui inclut le hachage du
chemin : sans lui, un `If-None-Match` aurait servi la page A pour la page B.

**Origine canonique.** `PUBLIC_ORIGIN` avait pour défaut `http://localhost:8080` et n'était
pas définie en production : `robots.txt` et `sitemap.xml` auraient annoncé `localhost`. Le
défaut est désormais l'origine de `APP_URL`, et `docker-compose.prod.yml` pose
`PUBLIC_ORIGIN: ${PROD_APP_URL}`.

**Deux corrections de contrat.** Une page `noindex` ne porte plus de canonique (les deux
directives se contredisent) ; et le retour du 404, libellé « Revenir au Seuil », menait un
joueur connecté sur son tableau de bord — le libellé devient « Revenir au cabinet », et le cas
est couvert des deux côtés (connecté → `/releve`, anonyme → `/login`).

**Mesuré dans Docker.** `lint` 425 fichiers, `typecheck` six workspaces, **52 spécifications**
sur `static` + `seo` + `seo-meta` + `compression` (37 après le retrait de la canonique
`noindex`), `build` API + web + service worker + PWA. Banc E2E **complet 172 cas, 0 échec,
0 instable**, joué deux fois — avant et après la correction de la canonique. Le premier
passage avait trouvé le seul vrai défaut de la bascule (le retour du 404).

**Preuve visuelle (règle 10).** `.docs/sessions/seo-decouvrabilite/captures/accueil-1280.png`
et `accueil-390.png` : la présentation publique à la racine, sans débordement horizontal à
390 px. Le HTML servi est lu sur l'API réelle du banc : `og:image` absolu en 1200 × 630,
canonique `https://hexamap.test/`, `noindex` sur `/collection` et sur un chemin inconnu,
`sitemap.xml` limité aux pages indexables.

**Ce qui reste.** Le jeton Search Console (`GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`)
est câblé mais vide : il appartient à l'exploitant. Les archives du Palmarès et une page par
région restent à décider — ce sont des salles, pas du réglage SEO.

---

# La v2 — implémentée, non fusionnée

## Statut

- **Phase** : v2.0 et v2.1 — les douze phases (32 à 43) sont **fusionnées dans `v2`**
- **État** : `v2` est poussée à `9f8bf9c` et **vérifiée sur place** — `ci:check` vert
  (**548 spécifications**, 28 fichiers, 0 échec) et banc E2E complet (**106 cas**). Aucune pull
  request ouverte. Les huit vagues sont fusionnées (#71, #72, #76, #77, #78) ou fermées avec
  explication (#73, #74, #75, dont le contenu est arrivé par `feat/v2-wave-8`).
- **Priorité** : P1
- **Mis à jour** : 2026-12-03
- **Branche** : `v2` — c'est elle qui porte la v2 ; `main` n'a rien reçu
- **Accumulation** : `feat/v2-wave-1` … `feat/v2-wave-8` ; `feat/v2-wave-8` porte les douze
  phases et a été fusionnée dans `v2` (`ca0d0d0`)
- **Phase 44 (v2.1)** : Le Palmarès compétitif est **livré sur
  `feat/v2-44-palmares-competitif`, non fusionné** — six lots, migration `0025_palmares_competitif`,
  `ci:check` vert (730 spécifications, 43 fichiers) et banc E2E complet vert (155 cas, base neuve).
  La PR de phase appartient au lanceur.

## Objectif

Trois demandes ouvertes côté produit, et une quatrième à moitié construite : **voir sa collection
sur une carte** (L'Atlas, trois niveaux, descente guidée), **être prévenu de ce qui arrive** (Le
Guichet et sa cloche, puis La Sonnette), **gérer son compte et échanger** (Les Comptes, La Vitrine,
Le Troc, L'Atelier, Le Palmarès), avec **Le Cadastre filtrable** alimenté par la carte. Écartés et
restés écartés : enchères, guildes, objectifs hebdomadaires, partage d'image, rues sur la carte,
comparaison inter-joueurs, chat, SSE et websockets.

## Les douze phases

| Phase | Salle / objet | Branche | Migration | PR |
| --- | --- | --- | --- | --- |
| 32 | Le Socle | `feat/v2-32-socle` | `0014_ref_integrity` | #59 → `v2` |
| 33 | la donnée de l'Atlas | `feat/v2-33-assemblage-data` | `0015_atlas_paths` | #61 |
| 34 | l'API de l'Atlas | `feat/v2-34-assemblage-api` | — | #62 |
| 35 | L'Atlas (la salle) | `feat/v2-35-assemblage-salle` | — | #65 |
| 36 | Le Cadastre filtrable | `feat/v2-36-cadastre` | — | #67 |
| 37 | Les Comptes | `feat/v2-37-comptes` | — | #63 |
| 38 | La Vitrine, la planche | `feat/v2-38-vitrine-planche` | — | #60 |
| 39 | Le Guichet | `feat/v2-39-guichet` | `0016_notifications` | #64 |
| 40 | Le Troc | `feat/v2-40-troc` | `0017_trade_offers` | #66 |
| 41 | L'Atelier | `feat/v2-41-atelier` | `0018_card_source` | #68 |
| 42 | Le Palmarès | `feat/v2-42-palmares` | `0019_tableau_score` | #69 |
| 43 | La Sonnette | `feat/v2-43-sonnette` | `0020_push` | #70 |

Les douze pull requests sont **en brouillon**. Seule #59 cible `v2` ; les onze autres ciblent la
branche d'accumulation de leur vague parente, dans l'ordre des vagues. Aucune n'a été fusionnée.

## Phase 44 — Le Palmarès compétitif (v2.1)

**Statut : livrée sur `feat/v2-44-palmares-competitif`, non fusionnée.** La phase ajoute une salle
à deux onglets (La Semaine, Le Jour), la couronne de composition personnelle et inéligible deux
semaines, les badges or/argent/bronze posés sur l'objet gagné, le règlement idempotent (écus et
charges bonus) et le second seau de charges.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat | `.docs/02-database.md` §4.13, `.docs/01-architecture.md` §2.5/§2.6/§2.8, `.docs/07-roadmap-v2.md` |
| 2 | le domaine et ses specs pures | `packages/shared/src/palmares.ts`, `tableau-signature.ts`, `badges.ts`, specs |
| 3 | la migration | `0025_palmares_competitif`, `packages/db/src/schema.ts`, `migrator.ts` |
| 4 | l'API et le règlement | `routes/palmares.ts`, `services/palmares*.ts`, charges bonus, badges |
| 5 | le web | deux onglets, `PalmaresBadge`, La Planche modifiable, carnet à deux seaux |
| 6 | le banc E2E et la mesure | `packages/e2e/fixtures/palmares-fixture.ts`, `tests/palmares-competitif.spec.ts` |

Mesures du lot 6, dans Docker : `ci:check` vert (**730 spécifications**, 43 fichiers, 0 échec ;
p95 du résumé d'Atlas 21,2 ms) et banc E2E complet vert sur base neuve (**155 cas** : `chromium` 98,
`pwa` 7, `Pixel 7` 25, `iPhone 13` 25), 0 échec, 0 instable. Détail, écarts et défaut consigné dans
`.docs/sessions/palmares-competitif/{plan,review,journal}.md`.

## Phase 45 — La fonte élève l'emplacement (v2.2)

**Statut : livrée sur `feat/v2-45-fonte-eleve-tableau`, non fusionnée.** Une copie posée dans un
tableau n'est plus « engagée » pour L'Atelier : la fonte la consomme, et la carte produite — même
catégorie, même `ref_code`, rareté supérieure — reprend l'emplacement dans tous les tableaux du
joueur qui la citaient. Le score du tableau est réécrit par `evaluateTableau` dans la transaction,
la composition élevée est réenregistrée et hérite de la couronne, et un tableau d'une semaine close
est réglé (`settleWeek`) avant la réécriture.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat | `.docs/01-architecture.md` §2.5/§2.10, `.docs/02-database.md` §4.4/§7.1, `.docs/11-atelier.md` §5/§5.1/§6/§9 |
| 2 | l'API et la fonte | `services/atelier.ts`, `routes/atelier.ts` (`tableaux`), `services/palmares-settlement.ts` (garde `isTransaction`) |
| 3 | les spécifications | `packages/spec/src/atelier-api.spec.ts` (trois cas réécrits, deux cas neufs) |
| 4 | l'écran | `apps/web/src/routes/atelier.tsx`, `content/atelier.ts` |
| 5 | le banc | `packages/e2e/fixtures/atelier-fixture.ts`, `tests/atelier.spec.ts` |

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base, **740
spécifications** sur 43 fichiers, 0 échec, p95 du résumé d'Atlas **14,8 ms** pour 200 ms. Banc E2E
complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) : **157 cas, 0 échec,
0 instable** — `chromium` 100, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25.

**Défaut trouvé et corrigé.** `settleWeek(trx, …)` promettait d'exécuter en ligne dans une
transaction existante, mais son garde `exec instanceof Kysely` est vrai pour un `Transaction`
(Kysely 0.29 la fait hériter de `Kysely`) : il tentait une transaction imbriquée, que Kysely
refuse. Le garde lit désormais `!exec.isTransaction`.

**Ce qui n'est pas traité.** La vente ou le troc d'une carte posée dans un tableau n'est pas
corrigé : la carte quitte la collection, l'emplacement se vide (`on delete set null`) et
`tableaux.score` reste figé — défaut antérieur, hors périmètre de cette phase.

## Phase 46 — Le Partage de L'Atlas (v2.3)

**Statut : livrée sur `feat/v2-46-partage-atlas`, non fusionnée.**

**Objectif.** Un bouton « Partager » sur `/atlas` compose deux images PNG 1080 × 1350 dans le
navigateur — « Ma carte de France » et « Mes statistiques » — et les remet au partage natif, avec
un repli téléchargement et copie du texte. Les statistiques comptent les lieux **uniques** possédés
(`count(distinct user_cards.ref_code)`) et la complétude par région. Aucune chaîne de rendu serveur
n'est ajoutée : l'Open Graph côté serveur reste hors périmètre et fera l'objet d'une phase séparée.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat et le domaine | `.docs/01-architecture.md` §4.11, `.docs/07-roadmap-v2.md`, `.docs/03-active-task.md`, `packages/shared/src/atlas-share.ts`, `packages/shared/src/index.ts`, `packages/spec/src/share-atlas.spec.ts` |
| 2 | l'API | `apps/api/src/routes/atlas.ts` (`GET /atlas/share`), `apps/api/src/services/atlas.ts`, `packages/spec/src/atlas-api.spec.ts` |
| 3 | le web | `apps/web/src/routes/atlas.tsx`, `apps/web/src/lib/atlas-share.ts`, `apps/web/src/content/atlas.ts` |
| 4 | le banc E2E | `packages/e2e/tests/atlas-share.spec.ts` |

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint 409 fichiers, typecheck, base,
**759 spécifications** sur 44 fichiers, 0 échec (5 097 `expect()`), p95 du résumé d'Atlas **21,9 ms**
pour 200 ms. Banc E2E complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) :
**164 cas, 0 échec** — `chromium` 107, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25 — dont les 6 cas neufs
du partage et 1 cas de régression du marché.

**Preuve visuelle (règle 10).** Deux images composées à taille réelle avec le référentiel complet et
le compte de dev, dans `.docs/sessions/partage-atlas/captures/` :
`carte-reference-complete.png` et `statistiques-reference-complete.png`. Trois captures du banc :
`modale-carte-1280.png`, `modale-statistiques-1280.png`, `modale-390.png`.

**Défaut ancien corrigé au passage (règle 9).** `market-sell.spec.ts` supposait que la commune
`E2E-C-RARE-0` du combo était **unique** ; un tirage de ticket a produit une seconde copie, et deux
cas sont tombés. La règle du jeu autorise les doublons : les cas lisent désormais le compte du tiroir
et vérifient qu'une vente en retire exactement une, plus un cas de régression qui sème une seconde
copie et prouve la branche. Aucune assertion n'a été supprimée.

**Ce qui reste dehors.** L'Open Graph côté serveur, les métadonnées sociales et tout rendu d'image
hors du navigateur : un robot social n'exécute pas le JavaScript, et la chaîne de rendu serveur
n'existe pas.

## Phase 47 — Le Parrainage (v2.4)

**Statut : livrée sur `feat/v2-47-parrainage`, non fusionnée.** `ci:check` vert (**787
spécifications**, 47 fichiers, 0 échec, 6 005 `expect()`, p95 du résumé d'Atlas **36,0 ms** pour
200 ms) et banc E2E complet vert sur base neuve (**166 cas** : `chromium` 109, `pwa` 7, `Pixel 7`
25, `iPhone 13` 25), dont les deux cas neufs du parrainage.

**Objectif.** Chaque joueur reçoit un **lien de partage unique** (`/register?ref=CODE`). Quand un
filleul inscrit par ce lien a **gratté au moins 6 tickets distincts**, le parrain touche **50 écus**
et le filleul **1 charge bonus**, au plus **10 filleuls rémunérés par parrain et par mois UTC**.
Aucun achat n'est requis ; `REFERRAL_PAYOUTS_ENABLED` coupe écus et charges sans rien retirer.

**Décisions du titulaire (2026-12-04).** 50 écus par filleul (ni 25 ni 100), plafond de 10 par mois
(et non aucun), cadeau au filleul : 1 charge bonus (et non 50 écus ni rien).

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat | `.docs/02-database.md` §4.1/§4.6/§4.10/§4.14, `.docs/01-architecture.md` §2.8/§2.11, `.docs/07-roadmap-v2.md` |
| 2 | le domaine pur | `packages/shared/src/referral.ts`, `packages/spec/src/referral.spec.ts` |
| 3 | la migration | `0026_referral`, `packages/db/src/schema.ts`, `migrator.ts`, spec de rejeu |
| 4 | l'API | `services/referral.ts`, `routes/referral.ts`, `routes/tickets.ts`, `services/config.ts`, spec |
| 5 | le web | `routes/register.tsx`, `routes/compte.tsx`, `lib/referral.ts`, `lib/atlas-share.ts`, contenu |
| 6 | le banc | `packages/e2e/tests/referral.spec.ts` |

## Preuves par vague

Mesures faites **dans Docker**, sur la branche d'accumulation de chaque vague, par `ci:check`
(lint, typecheck, préparation de la base, spécifications) **et** par le banc E2E complet, avant
d'accumuler la vague suivante.

| Vague | Phases | Specs | E2E |
| --- | --- | ---: | ---: |
| 1 | 32 | 348 | 72 |
| 2 | 33 · 38 | 371 | 75 |
| 3 | 34 · 37 | 408 | 82 |
| 4 | 35 · 39 | 418 | 92 |
| 5 | 36 · 40 | 469 | 101 |
| 6 | 41 | 487 | 102 |
| 7 | 42 | 506 | 103 |
| 8 | 43 | 548 | 105 |

Le compte d'`expect()` n'est pas un invariant (certaines assertions vivent dans une boucle sur le
référentiel) : les chiffres stables sont le nombre de **spécifications** et le nombre de **cas
E2E**. Aucun `skip`, aucun `.fixme`, aucun délai relâché n'a été ajouté sur ces huit passages.

## Les huit défauts du lanceur corrigés

Aucun ne vivait dans le code du jeu ; tous venaient de l'outillage qui enchaîne les phases.

1. **Réinstallation des dépendances après une fusion** — une fusion qui touche `package.json` ou le
   verrou laissait un `node_modules` périmé, et la phase suivante échouait au typecheck.
2. **Réutilisation d'un worktree existant à la reprise** — `--keep` laissait les worktrees en
   place ; une relance retrouvait le chemin occupé et `git worktree add` échouait en `fatal: already
   used by worktree`, alors que le lanceur venait d'annoncer « reprise ». L'arbre est désormais
   réutilisé quand il est déjà monté sur la branche demandée.
3. **Migrations sérialisées et base préparée avant les workers** — `runMigrations` prend un
   `pg_advisory_lock` tenu sur une seule connexion, et la base de test est préparée une fois,
   sérialement, avant que les fichiers de spec ne s'exécutent en parallèle.
4. **`prepare` renommé `db:prepare`** — `prepare` est un crochet de cycle de vie npm : le nommer
   ainsi le faisait exécuter par tout `bun install`, et cassait le build de l'image.
5. **Refus d'une phase sans commit** — une session qui rendait la main sans avoir committé laissait
   une branche identique à sa base, où `ci:check` est vert parce qu'il n'y a rien à casser. Le
   lanceur compte désormais les commits au-delà de la branche de base et refuse la phase à zéro.
6. **Refus d'accumuler un worktree non propre** — le complément du précédent : une session peut
   aussi laisser du travail **sur le disque**. `ci:check` le voit et passe au vert, la fusion ne
   transporte que la branche, et le travail disparaît. Le contrôle a lieu **après la session et
   avant l'accumulation**, et nomme les fichiers en cause.
7. **Message de conflit de fusion corrigé** — le message annonçait une résolution qui n'avait pas
   eu lieu (voir la session, plus bas).
8. **Interdiction de finir un tour en attendant un sous-agent** — une session qui s'arrêtait en
   attendant un sous-agent rendait la main sans rien committer, et le lanceur croyait la phase
   finie.

## Ce qui reste à faire

1. **Relire `v2`** — c'est l'état de référence désormais, et il a été mesuré sur place, pas sur
   une branche. Les douze pull requests de phase sont fusionnées ou fermées ; les branches de
   phase ont été supprimées sur l'origine après fusion.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main`, sur demande explicite,
   jamais automatiquement.
3. **`GET /tableaux` recalcule encore le score** alors que `tableaux.score` existe depuis `0019` :
   deux surfaces, deux valeurs possibles pour le même tableau. Le Palmarès ne lit que la colonne
   figée ; unifier demanderait de toucher une attente gelée de `packages/spec/src/tableaux.spec.ts`.
   À trancher avant que la divergence ne devienne réelle.
4. **La suppression de compte reste derrière `LEGAL_PAGES_ENABLED`** tant que la PR #58 (documents
   légaux) n'est pas fusionnée : on ne publie pas une suppression de compte dont la politique de
   confidentialité répond `404`.
5. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`) a expiré une fois sous contention** — p95 mesuré
   **23 ms** en vague 3, **61 ms** aujourd'hui. Il faudra réduire la concurrence des fichiers de
   spec ou isoler ce test de mesure.
6. **`market — un double-appui n'achète qu'une fois` a été instable une fois** (2 appels au lieu de
   1, passé au retry) : à surveiller, non expliqué.
7. **Le service `dev` monte `./node_modules:/app/node_modules`**, donc le `bun install` du lanceur
   installe dans le `node_modules` de l'arbre principal et pas dans celui du worktree. Sans effet
   aujourd'hui, latent sinon.
8. **L'Atelier est livré sur `feat/v2-atelier`, non commité** : conception (`.docs/11-atelier.md`),
   plan (`.docs/12-plan-atelier.md`), lots A à E verts. Il attend son découpage de commits et sa
   pull request vers sa base (`main` — `v2` était 21 commits derrière et 0 devant).

---

# Journal

### 2026-12-09 — Les huit surfaces superposées passent par un seul châssis

Arbre `main`, non commité.

**La demande.** « Il faut partout » : le même geste que la feuille « Plus » pour le tiroir des
planches (ajouter une région, un département, une commune, une rue) et pour les propositions de
troc — puis pour les autres.

**Un inventaire avant une ligne de code.** Huit surfaces, quatre ancrages : collé en bas à toute
largeur (feuille des salles, tiroir d'emplacement), bas sur mobile et centré au-delà (troc,
confirmation d'achat), centré verticalement (partage de L'Atlas, suppression d'un tableau,
révélation, célébration). Chacune réécrivait son voile, son `Échap` et sa fermeture. La primitive
`components/ui/sheet.tsx` prend la mécanique, les appelants gardent leur mise en page : aucun
`panelClassName` n'a changé, et les huit surfaces se relisent à l'identique.

**Deux vrais défauts trouvés par le banc, pas par le typecheck.**
1. **Le voile passait devant les panneaux centrés non positionnés** : `fixed inset-0`, il se peignait
   au-dessus d'un panneau statique posé dans une grille de centrage, et Playwright le voyait
   intercepter chaque clic (`sheet-veil … intercepts pointer events`) sur la modale de célébration
   et sur le partage d'Atlas. Il porte désormais `-z-10` : le conteneur forme un contexte
   d'empilement, le voile reste au-dessus de la page et sous tous ses enfants.
2. **L'entrée animée faisait mesurer des panneaux en vol.** Deux cas de géométrie (tiroir dans la
   fenêtre, lignes qui ne se recouvrent pas) lisaient `boundingBox()` pendant les 240 ms de montée :
   `458,56` puis `482,27` pour un plafond de `421`. Les helpers attendent maintenant l'arrêt
   (`transform → 'none'`, ou `opacity → '1'` pour un fondu) — aucune assertion relâchée.

**Un défaut d'hygiène du banc, révélé par le même passage.** `palmares.spec.ts` a échoué une fois
sur « la salle retient le meilleur tableau du joueur » : une autre spec laissait un tableau au même
compte, de score supérieur, qui coiffait le tableau aligné soumis. Le cas nettoie désormais les
tableaux du joueur avant de soumettre, comme `palmares-competitif.spec.ts`. Le défaut était latent,
pas causé par ce lot.

**Quatre cas neufs.** « la feuille des salles secondaires monte du bas » (parcourt l'animation :
`getAnimations()`, pause, `currentTime` 0 → 120 → 240, montée strictement monotone et course égale
à la hauteur, plus une image figée à mi-course) ; « un glissement vers le bas referme la feuille » ;
« un glissement trop court laisse la feuille ouverte » (retour élastique) ; « le tiroir de sélection
se referme au glissement ». Les deux gestes sont réels sur les deux moteurs — CDP sur Chromium,
souris sur WebKit — et `dragSheetDown` part du centre de la poignée, jamais d'un décalage fixe.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 466 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 588 `expect()`), p95
du résumé d'Atlas **30,6 ms** pour 200 ms. Banc E2E complet sur base neuve (`down -v`,
`up -d --build`) : **198 cas, 0 échec, 0 instable** (`chromium` 132, `pwa` 8, `Pixel 7` 29,
`iPhone 13` 29).

**Ce qui n'est pas fait.** Un panneau centré ne se tire pas vers le bas — il n'a pas de course, et
le laisser suivre le doigt serait un mensonge ; il s'efface. La page derrière un overlay continue
de défiler (comportement antérieur, hors périmètre). Et le glissement ne part que de la poignée et
de l'en-tête : glisser la **liste** vers le bas demanderait `touch-action: none` sur elle, donc un
défilement réécrit à la main.

### 2026-12-09 — La feuille « Plus » monte et se referme au doigt

Arbre `main`, non commité.

**La demande.** Le menu du bouton « Plus » apparaissait d'un coup. Il devait monter du bas avec une
animation douce, et se fermer en le faisant descendre au doigt sur mobile.

**Deux mouvements, deux natures.** L'entrée est un `@keyframes` (`.sheet-enter`, 240 ms,
`var(--ease-cabinet)`, `backwards`) : une feuille qui naît à `translateY(100%)` n'a pas besoin
d'état pour démarrer. La sortie est une **transition écrite par le composant**, parce qu'elle part
parfois du doigt : `requestClose(fromOffset)` reprend la feuille là où le glissement l'a laissée,
calcule sa durée sur la course restante, fait fondre le voile, et n'appelle `onClose` qu'à la fin.
Sous `prefers-reduced-motion`, elle est immédiate. Le cinquième contrôle passe par la même poignée
(`MoreSheetHandle`) pour ne pas démonter la feuille d'un coup quand on rappuie dessus.

**Le défaut que le banc a trouvé n'était pas dans le test.** Le premier glissement échouait sur
Pixel 7, puis sur iPhone 13 après correction du premier. Deux sondes successives ont nommé la
cause, sans la deviner : la première a montré que la feuille était encore **en vol** au moment où
le test mesurait sa boîte (le doigt partait dans la liste) ; la seconde, sur WebKit, a montré un
`pointerdown` reçu puis **aucun** `pointermove` — le premier mouvement de 50 px sortait d'une zone
de 64 px, et WebKit n'accordait pas la capture de pointeur, donc le geste se terminait sur un `<a>`.
Le correctif est dans le composant, pas dans le cas : les `pointermove`/`pointerup`/`pointercancel`
sont écoutés sur `window` en phase de capture et filtrés par `pointerId`. Un vrai iPhone aurait eu
le même défaut.

**Trois cas neufs, dont un qui mesure le mouvement.** « la feuille monte du bas » parcourt
l'animation (`getAnimations()`, pause, `currentTime` 0 → 120 → 240), asserte que la position décroît
strictement et que la course vaut la hauteur de la feuille, puis fige une image à mi-course. « un
glissement vers le bas referme la feuille » joue un vrai geste — CDP sur Chromium, souris sur
WebKit — et vérifie le démontage et le retour du focus. « un glissement trop court laisse la feuille
ouverte » prouve le retour élastique : la feuille revient à son ordonnée d'origine. Le helper
`dragSheetDown` attend l'arrivée de la feuille et part du **centre de la poignée**, jamais d'un
décalage fixe.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 465 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 597 `expect()`), p95
du résumé d'Atlas **13,6 ms** pour 200 ms. Banc E2E complet sur base neuve : **196 cas, 0 échec,
0 instable** (`chromium` 132, `pwa` 8, `Pixel 7` 28, `iPhone 13` 28).

**Captures relues.** `.docs/sessions/feuille-montante/captures/feuille-a-mi-course-pixel7.png` et
`-iphone13.png`. Sur la première, la ligne de la salle « Chaque bordereau porte seize cases de
carbone et… » se lit au-dessus du bord de la feuille et « Mon compte » est coupé par le bas de la
fenêtre : la feuille est plus bas que son arrivée, donc elle monte. Les deux moteurs donnent la même
image.

**Ce qui n'est pas fait.** La feuille ne verrouille pas le défilement de la page derrière elle —
comportement antérieur, hors périmètre, et le voile couvre l'écran. Seuls la poignée et l'en-tête
sont saisissables : glisser la liste vers le bas ferme la feuille sur iOS, mais le permettre
demanderait `touch-action: none` sur la liste, donc un défilement réécrit à la main, ce que la
salle n'a pas.

### 2026-12-09 — Le Cartel ne déborde plus sur mobile

Arbre `main`, non commité. Deux classes Tailwind, aucun fichier de `packages/`, aucune migration,
aucune route.

**Le défaut.** Sur `/card/:id`, une carte dont le blason porte un crédit long — l'URL
`https://commons.wikimedia.org/wiki/File:Blason_département_Bouches-du-Rhône.svg` — élargissait la
page : `documentElement.scrollWidth` valait **422 px** pour un viewport de 390 px, d'où un
défilement horizontal, un vide à droite et une gouttière droite visuellement mangée.

**La cause, mesurée et non devinée.** Le crédit est un `<p>` de `text-[9px]` monospace dont le
dernier mot est une URL sans espace. Ce jeton insécable fixait le `min-content` du bloc
`CardMount` à ≈ 402 px. La colonne gauche de la grille (`div.lg:sticky…`) n'avait pas `min-w-0` :
son minimum automatique valait donc son `min-content`, et la piste unique de la grille s'élargissait
à 402 px. Les quatre autres cartes essayées (commune longue, région longue, rue CRAFT + badge,
département) ne débordaient pas : seul le crédit de blason déclenchait le défaut.

**Le correctif.** `min-w-0` sur la colonne gauche de la grille (comme la droite l'avait déjà), pour
qu'une piste puisse rétrécir quelle que soit sa donnée ; `break-words` sur le crédit du Cartel **et**
sur celui de la modale de révélation (`components/revealed-cell-modal.tsx`), qui portait la même
absence de garde. Le crédit reste lisible en entier, sur trois lignes.

**Mesuré dans Docker, au navigateur.** Quatre cartes (département à crédit long, commune au nom
long, rue CRAFT avec badge, région longue) × quatre largeurs (320, 360, 390, 414) :
`scrollWidth === clientWidth` partout, avant comme après rechargement, et le crédit replie à la
largeur de sa boîte. `ci:check` vert aux cinq étapes — **932 spécifications** sur 59 fichiers,
0 échec (6 583 `expect()`), p95 du résumé d'Atlas **38,0 ms** pour 200 ms. Banc E2E complet sur
base neuve (`down -v`, `up -d --build`) : **190 cas, 190 passés, 0 échec**.

### 2026-12-09 — Le rattrapage des scores de rénovation

Branche `fix/backfill-renovation-score`, partie de `main`. Rien n'est commité : le découpage
appartient au titulaire.

**Le défaut, sans base.** `resolveCardMeta` applique `renovationBonus` depuis le correctif du
2026-12-07 ; les cartes COMMUNE/RUE révélées avant portent encore `score_base` malgré une rareté
élevée d'un palier. Le score est donc inférieur de 200 à 1 500 points au barème.

**La décision est pure, l'écriture est gardée.** `evaluateRenovationBackfill` tranche carte par
carte : corrigeable par la voie référentielle (`score = score_base`, palier suivant exact) ou, quand
la base du référentiel a bougé, par la voie du barème (`palier(score) = rareté − 1`) ;
`ALREADY_CORRECTED` rend le rejeu idempotent ; `TIER_GAP`, `BOUNDARY` et `NOT_A_BASE`
sont signalés sans être touchés ; CRAFT, région et département sont exclus. Le service ne réécrit jamais
`tableaux.score` d'une semaine close et, avant `user_cards.score`, il règle les jours passés
concernés (le classement quotidien lit la carte, pas le tableau), tout sous
`pg_advisory_xact_lock` sur la clé de l'ordonnanceur. La CLI est en dry-run par défaut.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes : lint 465 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 586 `expect()`),
p95 du résumé d'Atlas **34,9 ms** pour un seuil de 200 ms, charge d'un département de 900 communes
**360 927 octets**. La revue indépendante n'a trouvé aucun bloquant et un défaut de robustesse,
corrigé : le `::bigint` des rues est désormais gardé dans un `case` (comme `orphan_user_cards`),
et la spec sème une rue rénovée corrigée et une rue au `ref_code` non numérique qui ne lève pas.

**Rapport à blanc sur la base de dev.** 532 cartes balayées, **0 corrigeable par le référentiel,
3 corrigeables par le barème**, **16 déjà correctes, 0 ambiguë** — les 3 s'écriraient sous
`--apply` (les rues dont la base du référentiel avait bougé, jusqu'ici signalées ambiguës), le
reste est reconnu à jour ou déjà corrigé. Aucun tableau de la semaine courante ne cite une carte
corrigée, et aucun jour passé n'est figé sur ce jeu. Le `--apply` appartient au titulaire.

**Non fait, et pourquoi.** Le banc E2E n'est pas rejoué : le lot n'ajoute ni route, ni écran, ni
chemin de données traversé par un navigateur, et le backfill n'écrit jamais sur la base E2E. La
vérification visuelle n'a pas d'objet, faute de surface.

### 2026-12-09 — L'anneau du Cartel suit l'arc de l'électrum

Branche `fix/mythique-anneau-arc`, partie de `main` (`c154c46`).

**Le défaut.** Sur une carte MYTHIQUE, `data-treatment="electrum"` courbe le vélin (`.plate-field`,
`border-radius: 36% 36% 3px 3px / 12% 12% 3px 3px`, plus le `clip-path` à chanfrein bas). Les quatre
filets guillochés de `.cartel-plate::before` restaient un rectangle : celui du haut filait droit
**sous** la courbure, et ses extrémités tombaient hors du rognage latéral. L'anneau cessait de se
lire comme un cadre sur ce seul palier.

**Le correctif** est une règle, placée juste après `.cartel-plate::before` dans `@layer utilities` :
`[data-treatment="electrum"] > .cartel-plate::before` remet `background: none` — le raccourci efface
bien les quatre bandes — et pose une bordure `1px dotted var(--plate-corner)` au **même rayon** que
la planche. La bordure est la seule forme que le navigateur fait tourner avec le rayon de bordure ;
son pas est un peu plus serré que les bandes à 1 px sur 4 px, c'est le prix d'un tracé qui tourne.
Aucune couleur littérale, aucun jeton ajouté, aucun composant TSX, aucune migration. Les autres
paliers ne bougent pas : leur sommet est droit ou chanfreiné, et les bandes y sont justes.

**Vérifié à l'œil, hors application.** Les règles réelles ont été rendues dans un banc isolé
(Chromium headless, mêmes déclarations) : le pointillé passe d'une ligne droite sous l'arc à une
courbe qui l'épouse. Aucune capture sur une vraie planche Mythique : la base de développement
n'expose ni carte Mythique ni session utilisable, et le banc E2E ne couvre pas ce cas — c'est le
seul contrôle restant, sur le Cartel d'une Mythique. `bun run lint` (Docker) est vert (459 fichiers).

Fichiers : `apps/web/src/styles.css`, `DESIGN_SYSTEM.md` §7.1, cette entrée.

### 2026-12-09 — L'achat du Comptoir passe par une confirmation

Arbre `main`, lot livré sur `feat/market-confirmation-achat` ; le découpage appartient au titulaire.

**Le défaut.** `onBuy` appelait `buyMutation.mutate(listing.id)` directement : le premier appui sur
« Acquérir » débitait le solde et transférait la carte, sans retour. Un achat par erreur était
irréversible, et le seul rempart était un second clic impossible.

**La feuille.** `components/market/confirm-buy-dialog.tsx` reprend le motif de `propose-trade`
(`OverlayPortal`, `role="dialog"`, `aria-modal`, `aria-labelledby`/`aria-describedby` par `useId`,
`Escape` dans un `useEffect`, focus rendu à la fermeture). Deux écarts voulus : le **focus initial
va sur « Annuler »** — un Entrée réflexe ne doit pas acheter —, et la fermeture rend le focus au
bouton déclencheur, capté par une ref posée dans la route (`onBuy(trigger)` transmet
`event.currentTarget`, un appui tactile ne focalisant pas toujours le bouton). L'erreur de la
mutation s'affiche **dans** la feuille (`role="alert"`, `marketErrorMessage`) ; le bandeau global de
la salle ne réapparaît qu'une fois la feuille refermée, pour ne pas doubler l'annonce aux lecteurs
d'écran.

**Aucun texte en dur.** Cinq clés et un formateur ajoutés à `MARKET` (`buyConfirmTitle`,
`buyConfirmWarning`, `buyConfirmConfirm`, `buyConfirmCancel`, `priceLabel`, `pointsLabel`). Une
sixième, `buyConfirmClose`, a été retirée avec son bouton « Fermer » : il faisait doublon avec
« Annuler » et n'ajoutait rien, le dialogue se fermant déjà par « Annuler », `Escape` et le clic sur
le fond. Aucune couleur littérale : `cabinet`, `vellum`, `brass`, `danger`, `shadow-lifted`.

**Le banc : la fixture n'est pas touchée.** `market-fixture.ts` ne porte qu'**une** annonce, que le
cas « double-appui » consomme déjà (route réelle, achat possible dès que le solde le permet) ;
l'ajouter au fixture aurait fait disputer une seule ligne à deux cas parallèles. `market-buy.spec.ts`
sème donc sa propre annonce du vendeur E2E (prix 421, nettoyage des restes puis insertion),
crédite l'acheteur du **prix exact** et restaure son solde au teardown ; il n'écrit aucun
référentiel. Il asserte les quatre temps : le clic ouvre la feuille **sans requête** et le focus est
sur « Annuler », « Annuler » ferme et rend le focus, `Escape` ferme sans acheter, puis « Acheter »
envoie exactement une requête et l'annonce quitte la salle. `mobile.spec.ts` a été **réécrit** sans
être relâché : il ouvre la feuille, vérifie que `buyCalls` vaut 0 à l'ouverture, puis double-clique
le bouton d'achat de la feuille (`/Acheter|Achat…/`, puisque son libellé change pendant l'attente)
et exige `buyCalls === 1`.

**Mesuré dans Docker.** `lint` vert (458 fichiers, après un premier passage rouge sur un seul
retour à la ligne de `market-buy.spec.ts`), `typecheck` vert sur les six workspaces, `build` web vert
(API, web, service worker, PWA), `bun test packages/spec` **896 pass / 0 fail** (57 fichiers,
6 456 `expect()`, p95 du résumé d'Atlas 103,8 ms). Banc E2E ciblé sur base neuve (`down -v`,
`up -d --build`) : **3 cas, 0 échec, 0 instable** (chromium 1, Pixel 7 1, iPhone 13 1).

**Ce qui n'est pas fait.** Le banc E2E **complet** n'a pas été rejoué, seul le sous-ensemble marché
(3 cas) l'a été ; le changement ne touche ni requête, ni donnée, ni route d'API, et le double-appui
couvre le seul cas voisin. Aucune capture à 390 px de la feuille : la feuille est en `max-w-md` et
`p-4`, donc plus étroite que la fenêtre à 390 px, et le banc mobile n'ouvre pas la feuille.


### 2026-12-08 — Retours du 2026-12-08 · angles et libellés

Branche `feat/cabinet-vivant`, **non commité**. Purement web et documentaire : aucun fichier de
`packages/`, aucune migration, aucune route, aucun nœud DOM ajouté (le retrait en **retire**).

**Les ornements sortent du papier.** `.plate-field` perdait son texte sous une bande guillochée de
10 px en tête et huit équerres de coin. L'en-tête d'une planche s'écrit à 3,5–4,5 % du papier, donc
la bande et les équerres se superposaient au libellé et au code. Ils sont **supprimés** : il reste
les deux lumières chaudes, la fibre diagonale (des matières), le gaufrage et le filet intérieur du
métal. `--plate-corner` reste déclarée, c'est le cadre du Cartel qui la consomme.

**Le Cartel garde ses ornements, son texte s'en écarte.** L'anneau guilloché est à `inset: 4px`, les
fleurons à `inset: 7px` + 10 px. Le rembourrage passe de `px-[5%] pt-[4%] pb-[4%]` à
`px-[6.5%] pt-[5.5%] pb-[5%]` : à 300 px, les fleurons occupent les 17 derniers pixels et le texte
commence à 19,5 px ; à 460 px, 17 contre 29,9 px. Aucun texte ne touche plus un ornement.

**Les textes qui n'apportaient rien disparaissent.** « Spécimen » (en-tête d'une Rue), le paragraphe
« Gravure · La vue » du Cartel, et **toute la ligne d'édition** (`Édition … · N° … · Hexamap`) qui
répétait le code déjà en en-tête et la rareté déjà au pied. Conséquence : le champ `plate` de
`CATEGORY_META` n'avait plus d'utilisateur, il est retiré du type et des quatre entrées. Le repli
« Écu » d'un Département sans blason suit la même règle et disparaît : ce n'est pas une donnée. Le
bloc CSS `.cartel-body::before` (et son `flex-wrap`) est supprimé avec `data-edition`.

**Fichiers.** `apps/web/src/styles.css`, `components/ui/cards/{detailed-plate,rue-card,
departement-card,card-shell}.tsx`/`.ts`, `lib/category-theme.ts`, `DESIGN_SYSTEM.md` §7,
`.docs/01-architecture.md` §4.9, ce journal.

**Budget DOM.** Aucun nœud ajouté : « Spécimen », « Gravure · … », la ligne d'édition et « Écu »
étaient des nœuds ou des pseudo-éléments de moins. Les planches restent à **16 / 17 / 16 / 17**
nœuds non-SVG pour Région, Département, Commune, Rue (limite 18) ; le Cartel reste sous 26.

**Le mot « rue » du Cartel suit la même règle.** La colonne du sceau affichait « rue » en italique,
en doublon de l'en-tête « RUE » (les autres catégories y portent leur blason). Elle disparaît pour
une Rue : la colonne n'est plus rendue, le titre prend toute la largeur. Un nœud de moins.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes après formatage Biome : **894
spécifications** sur 56 fichiers, 0 échec (6 430 `expect()`), p95 du résumé d'Atlas **23,6 ms**
pour 200 ms. `bun run build` vert, feuille **85,33 Ko bruts / 16,06 Ko gzip** (elle perd 2,5 Ko avec
les ornements retirés). Le budget DOM ne peut que baisser : le lot retire quatre textes et un
pseudo-élément, les planches restent **≤ 16 nœuds** pour une limite de 18.

**Ajustement de l'arc mythique (même jour).** Le sommet du vélin électrum passe de
`42% 42% … / 14% 14% …` à `36% 36% … / 12% 12% …` : la courbe est un peu moins haute, l'en-tête
et le blason restent sous l'arc (rembourrage de 12 % conservé). Capture `mythique-arc.png`.

**Filets amincis (même jour).** L'échelle `borderWidth` passe de `1/2/2/3/3/4` à **`1/1/2/2/2/3`** :
dans les listes, les cadres se lisaient trop lourds. L'anneau de métal de 2 px n'est conservé que
pour l'électrum (3 px de filet) ; les paliers à 2 px retrouvent un anneau de 1 px, sans quoi il
mangeait le motif à 56 px. La rareté reste lisible par la couleur, la lueur et la silhouette.

**Captures relues (règle 10).** `planche-1…4.png` : plus de bande ni d'équerres sur le vélin, les
libellés « RÉGION »/« RUE » et les codes ne touchent plus un ornement. `cartel-planche.png` montre
le Cartel d'une Commune réelle (Wolfgantzen, obtenue par un compte de sonde) : en-tête, gravure,
blason, cartouche et pied sont dégagés des fleurons, et il n'y a plus ni ligne d'édition, ni
« Gravure ». La branche « Rue » du Cartel (colonne du sceau retirée) est vérifiée par le typecheck
et par revue, pas par une capture : le tirage du compte de sonde n'a pas rendu de rue.

### 2026-12-08 — Les planches deviennent des objets frappés

Branche `feat/cabinet-vivant`, **non commité**. Aucun fichier de `packages/`, aucune migration,
aucune route, aucune dépendance : uniquement `apps/web` et la documentation.

**Le cadre ne ressemble plus à une bordure.** `styles.css` remplace le biseau neutre de
`.plate-edge::after` par un `conic-gradient` de douze arrêts teinté par `--plate-metal` (reflet
d'acier), à 2 px sur `email`/`or`/`electrum`, 1 px ailleurs. `.plate-field` devient du papier
gaufré : deux lumières chaudes, une fibre, une bande guillochée de 10 px, huit équerres de coin
et un gaufrage, tous en dégradés — zéro nœud. `cardShellProps` pose `data-treatment`, qui choisit
la silhouette `cqi` du vélin : rectangle (étain), chanfreins 2/3/4/5 cqi, encoches en V (émail,
or), sommet en arc (électrum, avec 12 % de rembourrage pour que l'en-tête ne soit jamais rogné).

**Les gravures sont refaites.** `components/ui/cards/engravings.tsx` centralise les quatre
dessins, partagés par la planche compacte et le Cartel : topographie avec rose des vents à huit
branches, écu avec lambrequins et couronne, village déterministe à neuf-douze bâtiments (clocher,
rivière, sillons, oiseaux), spécimen typographique avec tampon et signature. Les hachures passent
par `<pattern>` ; les traits fins restent `non-scaling-stroke`. `commune-vignette.ts` expose les
nouvelles géométries, toujours sans aléatoire au rendu.

**Le Cartel.** Cadre orné en pseudo-éléments (anneau guilloché, fleurons d'angle), ligne
d'édition lue depuis `data-edition`, double filet à fleuron, zone de gravure agrandie et grand
sceau. **Aucun nœud React ajouté** : le budget de 26 reste tenu par construction, comme celui de
18 des planches (16/17/16/17 avant, inchangés).

**Fichiers.** `apps/web/src/styles.css`, `components/ui/cards/{card-shell,engravings,
region-card,departement-card,commune-card,rue-card,detailed-plate}.tsx`,
`lib/commune-vignette.ts`, `DESIGN_SYSTEM.md` §7, `.docs/01-architecture.md` §4.9, ce journal.

**Non fait (règle 10).** Aucune exécution : `ci:check`, le budget DOM et les captures sont à
jouer dans Docker par le titulaire. Le budget est structurellement inchangé (aucun élément
ajouté), mais il n'a pas été re-mesuré ici.

### 2026-12-08 — Ajustements du 2026-12-08 : marque du ticket, halo, cadres

Branche `feat/cabinet-vivant`, **non commité**. Purement web et cosmétique : aucun fichier
de `packages/`, aucune migration, aucune route, aucun nœud DOM ajouté.

**La marque du ticket était fausse.** Le support métallique d'une case dessinait
`HEXAGONE` (`scratch-cell.tsx`) ; il porte désormais `HEXAMAP`, centré par `textAlign`
comme avant (aucune largeur calculée ni `letterSpacing`, donc rien d'autre à ajuster).
La seule autre occurrence affichable de « HEXAGONE » n'existe pas : les autres sont des
commentaires et le mot « hexagone » au sens géométrique (sceaux). La fixture
`packages/spec/fixtures/web-dist/index.html` n'a pas été touchée.

**Le halo de révélation ne se voyait jamais.** `.reveal-halo::after` était en
`z-index: -1` dans un contexte `isolation: isolate` : le fond opaque de la planche
(`bg-vellum`) le recouvrait. Il passe au-dessus du contenu (`z-index: 1`, toujours sous
le bouton d'ouverture en `z-10`) et devient un **anneau** (transparent au centre,
color-mix de laiton sur le pourtour) : 460 ms `var(--ease-cabinet)`, `scale(0.88)` →
`scale(1.12)`, crête d'opacité 0,9, `forwards`. L'animation ne touche que `opacity` et
`transform`, `pointer-events: none` reste, et la branche `prefers-reduced-motion` coupe
l'animation.

**Les planches manquaient de relief.** Quatre changements sans un nœud de plus :
l'échelle des filets (`borderWidth` 1 / 2 / 2 / 3 / 3 / 4), une lueur de métal par
traitement en `box-shadow` statique (aucun filtre, `var(--shadow-lifted)` conservée), une
bande d'édition de 3 px et un filet intérieur via `.plate-field` (métal passé par
`--plate-metal`, typé sans `any`), et un anneau de métal net dans le sceau (`::before`).
La classe `.plate-field` est posée sur le `<div>` de vélin des quatre planches **et** de
leurs variantes `decorative`. `detailed-plate.tsx` (Le Cartel) n'a pas été enrichi : sa
composition en quatre zones réservées se passerait mal d'une bande en tête qui
concurrencerait la bande de gravure.

**Assertions.** Aucune n'encode l'ancienne échelle : `design-system.spec.ts` asserte
seulement `borderTopWidth >= 1`, ce qui reste vrai. Le budget de ≤ 18 nœuds est inchangé
(classes et pseudo-éléments uniquement). Contraste : le centre de la planche reste du
vélin clair, donc le libellé de catégorie et le score gardent `text-ink`.

**Fichiers.** `apps/web/src/components/scratch-cell.tsx`,
`apps/web/src/lib/rarity-theme.ts`, `apps/web/src/components/ui/cards/card-shell.ts`,
`region-card.tsx`, `departement-card.tsx`, `commune-card.tsx`, `rue-card.tsx`,
`apps/web/src/styles.css`, `DESIGN_SYSTEM.md` §7, `.docs/01-architecture.md` §4.9, ce
journal.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes après formatage Biome : **894
spécifications** sur 56 fichiers, 0 échec (6 441 `expect()`), p95 du résumé d'Atlas **32,4 ms**
pour 200 ms. `bun run build` vert (feuille 78,94 Ko bruts / 15,09 Ko gzip ; service worker et PWA
générés).

**Le halo, vérifié pour de vrai.** La sonde de navigateur lit le pseudo calculé
(`background-image` = anneau, `opacity: 0.9`, `z-index: 1`, animation `reveal-halo` en cours) ;
l'animation figée à 40 ms et 120 ms montre l'anneau de laiton par-dessus le vélin
(`.docs/sessions/cabinet-vivant/captures/halo-fige-40ms.png`, `halo-fige-120ms.png`). Les
premières captures « manquées » venaient de la latence de la capture elle-même : à 460 ms de
fondu, l'instantané tombait après la fin. La marque du ticket (`HEXAMAP` gravé sur le support)
n'a pas pu être photographiée sans ouvrir un vrai ticket ; elle est vérifiée par le code et par
l'absence de toute autre occurrence affichable. Captures de planches :
`planche-1.png` … `planche-4.png` (Mythique, Épique, Légendaire, Rare).

**Correctifs sur captures (même jour).** Trois défauts vus sur captures réelles, plus un
typecheck rouge. Le carton devient une **plaque de métal massif** (`background-image` à cinq
arrêts sur `--plate-metal`, `p-[5px]`, gaufrage `inset` clair/sombre) : une silhouette découpée
laisse voir du métal, plus le fond noir de la salle. Les encoches en V des silhouettes sont
supprimées et l'échelle des chanfreins ramenée à 1,5–3 cqi (électrum : arc + chanfrein bas
2,5 cqi). La gravure reçoit `.plate-art`, un masque qui la dissout sous le nom et le score
(`#000 0 58% → transparent 82%`, neutralisé dans le bandeau d'une Commune et la zone du
Cartel), et son encre monte à 0,42 (hachures 0,12–0,18). Au Cartel, la ligne d'édition quitte
la gravure pour une rangée pleine largeur entre deux filets (`.cartel-body::before`), et le
libellé de pied devient « Gravure · La vue ». Le typecheck est réparé sans toucher au dessin :
deux tableaux de points passent en constantes typées `Array<[number, number]>`. Aucun nœud DOM
ajouté.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes après formatage Biome : **894
spécifications** sur 56 fichiers, 0 échec (6 439 `expect()`), p95 du résumé d'Atlas **31,2 ms**
pour 200 ms. `bun run build` vert (feuille 87,84 Ko bruts / 16,32 Ko gzip ; `Card-*.js` passe à
49,24 Ko, les gravures vivant désormais dans un module partagé). **Budget DOM mesuré au
navigateur** : 16 / 17 / 16 / 17 nœuds non-SVG pour Région, Département, Commune, Rue — la limite
est 18.

**Captures relues (règle 10).** `planche-1.png` (Mythique : plaque d'or et sommet en arc),
`planche-2.png` (Épique : plaque d'émail et chanfreins), `planche-3.png`, `planche-4.png`.
Les découpes laissent voir **du métal**, plus du noir, et
`plate-art` dissout la gravure sous le nom. Le Cartel a été photographié sur une **vraie carte**,
obtenue par un compte de sonde créé en base de développement (`sonde.<horodatage>@hexamap.local`,
un ticket, une carte) : `cartel-planche.png` montre la ligne « ÉDITION … · N° … · HEXAMAP » hors
de la gravure, le cartouche, la silhouette et le pied. Ces comptes de sonde restent en base de
développement et peuvent être supprimés sans conséquence ; ils ne touchent aucun référentiel.

### 2026-12-08 — Le Cabinet vivant : lumière, traversée et ornements

Branche `feat/cabinet-vivant`, **non commité**. Lot purement cosmétique : l'esthétique du
cabinet est conservée au pixel, seuls des ornements s'ajoutent. Aucune dépendance, aucune
migration, aucune route.

**Le constat.** Les planches, le vélin et les métaux étaient posés, mais la pièce était
statique : aucun relief sur le cadre d'une planche, aucun liseré de cire au sceau, aucune
transition entre les salles, et la barre de défilement gardait le gris du navigateur.

**Ce qui s'ajoute, sans un nœud de plus.** `apps/web/src/styles.css` reçoit la lumière de pièce
(`body::before`, deux cônes laiton/verdigris, dérive au défilement par `animation-timeline`),
la barre de défilement de laiton, les fleurons du `.brass-rule`, le trait du `.salon-eyebrow`,
le biseau de métal frappé des planches (`.plate-edge`, exclu de `.sheen` pour ne pas lui disputer
`::after`), le liseré de cire irrégulier du sceau (`.rarity-seal`) et le halo de révélation
(`.reveal-halo`). `apps/web/src/main.tsx` active `defaultViewTransition` (TanStack Router 1.171
l'accepte : `defaultViewTransition?: boolean | ViewTransitionOptions` dans `router-core`).

**Fichiers.** `apps/web/src/styles.css`, `apps/web/src/main.tsx`,
`apps/web/src/components/ui/cards/card-shell.ts` (classe `plate-edge`),
`apps/web/src/components/ui/rarity-seal.tsx` (classe + variable `--seal-metal`),
`apps/web/src/components/revealed-cell.tsx` (classe `reveal-halo`), `DESIGN_SYSTEM.md` §10.1,
`.docs/01-architecture.md` §4.9, ce journal.

**Garde-fous tenus.** Aucune couleur littérale dans les composants TSX ; aucun `filter`,
`backdrop-filter` ni `mix-blend-mode` ajouté ; budget DOM inchangé (tout est pseudo-élément) ;
`.enter-salon` neutralisé sous View Transitions, donc `main` garde `transform: none` après
l'entrée ; chaque animation est coupée sous `prefers-reduced-motion: reduce`.

**Correctifs après revue indépendante (même jour).** La traversée passe d'un défaut global à un
opt-in : `defaultViewTransition` quitte `createRouter`, et seuls les `<Link>` de salle du rail, de
la barre basse et de la feuille portent `viewTransition` — les quatre `navigate(..., { replace: true })`
de L'Atlas et les écritures de recherche du Cadastre n'en déclenchent donc plus, ce qui figeait la
carte dans un snapshot. `.vt-enabled`, posée seulement si `'startViewTransition' in document`,
remplace la règle `@supports` qui éteignait `.enter-salon`. L'ombre du sceau quitte le TSX pour
`.rarity-seal` (plus aucune couleur littérale dans `rarity-seal.tsx`), le liseré de cire revient à
`inset: -2px` pour ne pas mordre le cadre, `.plate-edge` pose `position: relative` et son pseudo
`box-sizing: border-box`, le halo de révélation passe derrière le contenu (`isolation` + `z-index:
-1`, crête à 0,7), `room-drift` reçoit `animation-duration: auto` pour que la dérive ne soit pas
résolue à `0s`, et la barre de défilement aligne Firefox et Chromium sur la même recette laiton,
un peu plus contrastée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes, par deux fois (avant et après les correctifs
de revue) : lint, typecheck, base préparée, **894 spécifications** sur 56 fichiers, 0 échec
(6 427 `expect()`), p95 du résumé d'Atlas **13,6 ms** puis **22,3 ms** pour un seuil de 200 ms.
`bun run build` vert (API 3,91 Mo ; web, service worker et PWA ; feuille 77,26 Ko bruts /
14,85 Ko gzip). Vérification navigateur : `document.startViewTransition` présent, `html.vt-enabled`
posée, un clic sur un lien de salle déclenche **exactement une** View Transition, `<main>` rend
`transform: none`, aucune erreur console. Captures relues (règle 10) dans
`.docs/sessions/cabinet-vivant/captures/` : `planche-1.png` à `planche-4.png`,
`cartel-planche.png`, `mythique-arc.png` et `halo-fige-40ms.png`. Le banc E2E complet n'a pas été rejoué :
le lot ne touche ni requête, ni donnée, ni parcours métier, et `design-system.spec.ts` (budget DOM)
reste inchangé — à jouer avant la fusion.

### 2026-12-08 — La campagne promo, quatre films verticaux

`.docs/sessions/promo-campagne/` — quatre films 1080 × 1920, 30 i/s, H.264 High, avec
voix off neuronale française, musique originale et sound design génératifs, sous-titres.
Aucun fichier de `apps/`, `packages/` ni migration n'est touché : c'est un livrable de
communication, pas une phase produit.

**Fait sans dépendance externe au runtime.** La voix vient d'`edge-tts`
(`fr-FR-YvetteNeural`, `fr-FR-YvesNeural`) ; la musique et les effets sont synthétisés en
numpy (`tools/music.py`, `tools/sfx.py`), donc **libres de tout droit tiers**. Le mix est
normalisé à −14 LUFS avec ducking de la musique par la voix (`tools/build_audio.py`).
Le rendu est une page HTML pilotée par `seek(t)` (`src/films.js`), capturée par
Chromium/Playwright en JPEG via CDP, encodée en x264 dans l'image Docker
`jrottenberg/ffmpeg` — le ffmpeg de l'hôte n'a pas libx264.

**Authenticité.** Les planches reproduisent le composant `Card` (vélin, cadre métallique
par rareté, sceau de cire, quatre gravures). Les scores affichés respectent le barème réel
(rue à 1 commune = 3 000 ; à 3 000 communes = 670 ; tableau Bretagne/Finistère/Quimper =
7 053 ×5 = 35 265). Le film « Atlas » utilise les **96 tracés réels de
`ref_departements.path_d`** exportés de la base, pas une silhouette schématique.

**Les quatre angles.** « Ta rue » (attachement, 28 s) · « Le village qui bat Paris »
(rareté inversée **des rues**, 24 s) · « Le combo » (classement, récompenses, amis, 26 s) ·
« La collection » (régions, départements, communes — **sans rues**, 23,5 s). Copies
sociales, calendrier de lancement et commandes de régénération dans le README de la
session. Rien n'est commité.

**Révision après retours (même jour).** La voix passait sous les bruitages : elle est
désormais égalisée (+3 dB à 2,6 kHz), compressée, et **musique comme effets sont duckés
sous chaque phrase** par compression de chaîne latérale, effets abaissés à 0,24–0,36.
Le film 1 troque « jamais vue en carte » contre « mais sais-tu à quel point elle est
rare ? », transition vers le film 2. Le film 2 précise que la rareté inversée ne vaut
**que pour les rues** (« Rues : rareté inversée — les rues uniquement ») : communes,
régions et départements ne suivent pas cette règle. Le film 3 finit sur le classement,
les récompenses et les amis. Le film 4 retire toute mention des rues, absentes de
l'Atlas. Durées recalculées : 28 · 24 · 26 · 23,5 s.

### 2026-12-08 — Les dépendances montent, le troc retrouve sa carte

Branche `chore/deps-majeures`, partie de `main` (`95ac5bb`). Quatre commits, un par sujet :
les montées mineures, le schéma Biome, `web-push` 4, `stripe` 23.

**Le lot mineur d'abord.** `bun update --filter '*'` monte tout ce qui reste dans sa majeure :
TanStack (`react-query` 5.108.7, `react-router` 1.171.0, `react-virtual` 3.14.32, `react-form`,
`router-cli`/`router-plugin`), Better Auth 1.7.30 sur les deux workspaces, `postgres` 4.2.0,
`vite` 8.4.2, `@vitejs/plugin-react` 6.3.1, `@types/react` 19.3.3, `@playwright/test` 1.65.2.
Le verrou ne re-résout que des versions : aucun ajout, aucun retrait, aucune majeure. Le
`$schema` de `biome.json` suit le CLI en 2.6.10, sans quoi chaque `lint` rappelait l'écart.

**Le piège de `web-push` 4 n'était pas dans les types.** Le paquet est passé en ESM pur et
n'exporte que des symboles nommés (`sendNotification`, `setVapidDetails`, `generateVAPIDKeys`),
sans défaut. `import webpush from 'web-push'` compilait encore — les `@types` sont restés en 3.x
et `esModuleInterop` accepte un défaut synthétique — mais aurait rendu `undefined` à l'exécution :
l'envoi de La Sonnette serait mort **sans qu'aucun test ne le voie**, le banc n'ayant pas de
service de push. `push-sender.ts` importe donc nominalement, et la sonde `vapid:generate` charge
réellement le module.

**`stripe` 18 → 23 sans une ligne de code.** Cinq majeures d'un coup et rien à changer :
`new Stripe()` (v22 fait de l'import une vraie classe), les paramètres de session
(`invoice_creation`, `custom_text`, `consent_collection`), `constructEventAsync`,
`checkout.sessions.create/list` et le filtre `payment_intent` sont intacts. Les deux ruptures de
la montée ne nous touchent pas : `payment_method_types` retiré de `SessionCreateParams` (jamais
employé) et l'abandon de Node 18 (sans objet sous Bun). Une sonde d'exécution a vérifié ce que
les spécifications ne peuvent pas — elles injectent un faux prestataire : constructeur de classe,
webhook signé vérifié, paramètres acceptés. Elle a aussi montré que le SDK bascule sous Bun sur
`SubtleCryptoProvider`, où `generateTestHeaderString` **synchrone** lève : c'est la confirmation
que `constructEventAsync` n'était pas un confort.

**Le banc a trouvé un défaut qui n'était pas celui du lot.** Le premier passage complet a laissé
tomber `trade.spec.ts` (« une proposition s'accepte »), deux fois de suite. Le cas passe **seul**
(2/2) : ce n'était pas la montée. Le helper `pickCard` posait la molette au centre de la modale en
pariant que ce point tombait sur la liste défilante ; avec 36 cartes dont une vingtaine à 2 500 pts,
la carte cherchée (2 000 pts) sortait du rendu virtuel et rien ne défilait — le snapshot d'échec
montre la liste restée en haut. Le défilement est désormais ancré sur la dernière ligne rendue
(`scrollIntoView`), donc indépendant de la géométrie de la modale.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes (894 spécifications, 0 échec, p95 du résumé
d'Atlas 21,4 / 28,6 / 41,6 ms selon le passage), `build` vert (API 3,54 → 3,91 Mo), et deux bancs
E2E complets sur base neuve : **189 cas, 0 échec, 0 instable** — le premier après le correctif du
troc, le second sur la branche entière.

**Ce qui reste ouvert.** Le client Stripe n'épingle pas `apiVersion` : la montée fait donc passer
le SDK de `2025-04-30.basil` à `2026-11-18.endive`. Les champs lus sont stables et la boutique est
fermée, mais sa réouverture demandera de trancher entre épingler la version ou suivre le SDK.

### 2026-12-07 — Le réimport PLM et la mémoire partagée de PostgreSQL

Le réimport `--merge` après le correctif PLM a échoué **à la toute fin**, sur le seul élagage :
`PostgresError: could not resize shared memory segment "/PostgreSQL.…" to 108 508 896 bytes:
No space left on device`, `code: '53100'`, routine `dsm_impl_posix`. Le disque de l'hôte avait
407 Go libres : la faute n'était pas là.

**La cause.** PostgreSQL alloue ses plans parallèles dans `/dev/shm`
(`dynamic_shared_memory_type = posix`, `max_parallel_workers_per_gather = 2`), et Docker ne donne
que **64 Mo** par défaut (`df -h /dev/shm` → `64.0M`). L'anti-join de
`pruneUnreferencedReferenceRows` (`packages/db/src/reference-integrity.ts`) parcourt
`ref_odonymes` (1 025 684 lignes) en parallèle et demande un segment d'environ **104 Mo**, au-delà
des 64 Mo.

**La preuve, avant.** Un script temporaire rejouant exactement l'élagage avec le `keep` complet
(aucune suppression possible) a reproduit l'échec sur la base existante :
`could not resize shared memory segment … to 108 698 624 bytes: No space left on device`, code
`53100`, sortie `1`. Les données PLM étaient déjà écrites avant l'échec — `commune_odonymes`
comptait 2 191 078 liens, `ref_odonymes` 1 025 684 lignes, **1 629 liens pour Lyon (`69123`)**,
et `rue vauban` (id 18925) était bien liée à Lyon.

**Le correctif.** `shm_size: 1gb` sur le service `db` de `compose.yml`,
`docker-compose.prod.yml` et `docker-compose.e2e.yml` (commenté, contrat au §6.1 de
`.docs/01-architecture.md`). `docker compose up -d db` recrée le conteneur ; le volume nommé
`pgdata` persiste, donc les données restent (`ref_odonymes` toujours à 1 025 684,
`commune_odonymes` à 2 191 078).

**La preuve, après.** `df -h /dev/shm` → **1.0G** (1 023 Mo disponibles). Le même script rejoué
termine en `0` : `keep 1025684` puis `result { deleted: 0, preserved: 0 }`. Le script temporaire a
été supprimé, et `git status` n'en garde aucune trace.

### 2026-12-07 — Les arrondissements PLM sont une seule commune

Branche `fix/import-plm-arrondissements`, partie de `main` (`3d3a175`). Le découpage tient en trois
commits : le correctif d'import, le `shm_size` du service `db`, puis les docs.

**Le défaut était à l'entrée du pipeline, pas dans le tirage.** `collectOdonymes` ne gardait que les
codes INSEE présents dans `communeCodes` (`geo.api.gouv.fr`), qui ne contient que les communes
racines. La BAN publiant Paris, Lyon et Marseille par arrondissement (`75101-75120`,
`69381-69389`, `13201-13216`), toutes ces lignes tombaient dans `unknownCommunes` : aucune rue PLM
n'était liée dans `commune_odonymes`, donc aucune carte Paris, Lyon ou Marseille n'avait de rue
compatible — le symptôme « rue Vauban » de la production.

**La règle.** `resolveCommuneCode` (`packages/shared/src/commune-code.ts`) replie les trois plages
sur `75056`, `69123` et `13055`, et rend toute autre entrée inchangée. Le repli est appliqué
**avant** le filtre, donc `commune_odonymes` gagne ses liens et `nb_communes` compte des communes :
les neuf arrondissements de Lyon valent `1`. `code_insee_ancienne_commune` n'est pas employé — le
dépôt n'a aucune table de successeur commune ancienne → commune nouvelle, le repli serait
inopérant.

**Mesuré dans Docker.** `lint` vert sur 455 fichiers, `typecheck` vert sur les six workspaces et sur
`scripts/import`, `bun test packages/spec` **896 pass / 0 fail** sur 57 fichiers (6 458 `expect()`),
dont les cinq cas neufs de `plm.spec.ts` (six repliements, idempotence, commune ordinaire, six
bornes hors plage, quatre entrées non conformes). Aucune assertion existante touchée.

**Ce qui reste.** Le réimport `--merge` en production est ce qui matérialise le correctif en base :
le code seul ne réécrit ni `commune_odonymes` ni `ref_odonymes.nb_communes`.

### 2026-12-07 — Le troc montre toute la collection

Branche `feat/troc-collection-complete`, partie de `main` (`9300ba6`). Rien n'est commité : le
découpage appartient au titulaire.

**La demande tenait en deux phrases : toute la collection, et de quoi s'y retrouver.** Le dialogue
ne rendait que les cinquante plus hautes cartes libres de l'ami, et rien pour chercher, filtrer ou
trier. La route ne tronque plus : elle rend toute la collection libre, ordonnée `score desc,
acquired_at desc, id asc`, et porte `total` — le vrai compte de cartes libres d'avant son garde-fou
de 5 000, le même plafond que `GET /cards`.

**L'anti-join corrige un défaut, pas seulement une limite.** Le filtre des offres `PENDING`
tournait côté JavaScript sur la page déjà tronquée : une carte engagée au score bas sortait du
`LIMIT 50` et n'était donc jamais exclue — elle n'était simplement jamais montrée. L'exclusion est
désormais un `not exists` SQL appliqué à toutes les candidates. La spec sème soixante cartes,
engage la moins bien classée, et vérifie qu'elle est absente des cinquante-neuf rendues.

**Le sélecteur est un module pur, réutilisé par les deux camps.** `trade-picker.ts` délègue le
filtrage à `collection-search.ts` du Cadastre (même normalisation des accents, même règle : une rue
ne se cherche que par son nom) et ajoute cinq tris stables sur une copie.
`card-picker-toolbar.tsx` ne porte que la présentation : recherche, `select` de tri, bouton
`aria-expanded` + `aria-controls` révélant deux `fieldset` de puces (`aria-pressed`, et
`role="checkbox"` pour la rareté comme au Cadastre), « Tout effacer », et la ligne vivante
« N cartes sur M ». L'état vit dans `propose-trade.tsx`, une instance par étape, remise à zéro à
chaque ouverture.

**Ce que le serveur ne reçoit pas.** Aucun paramètre `q`, `categorie` ou `sort` : les noms sont
déjà résolus dans la charge utile, et un filtre serveur joindrait les quatre tables de référentiel
pour rien. C'est écrit au §2.9.

**Mesuré dans Docker.** `bun run lint` vert (453 fichiers), `typecheck` vert sur les six
workspaces, `bun test packages/spec` **891 pass / 0 fail** sur 56 fichiers (6 429 `expect()`), dont
les 16 cas neufs de `trade-picker.spec.ts` et le cas des soixante cartes. p95 du résumé d'Atlas
**107,5 ms** pour 200 ms ; charge d'un département de 900 communes 360 927 octets.

Banc E2E complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) : **189 cas,
189 passés, 0 échec, 0 instable** — `chromium` 131, `pwa` 8, `Pixel 7` 25, `iPhone 13` 25. Le cas
neuf `le troc cherche, filtre et trie dans la collection de l’ami` passe du premier coup (5,0 s) :
il couvre la recherche, les puces de rareté et le tri du sélecteur sur une fixture portée à six
cartes pour l’ami, et prend ses deux captures (1280 px et 390 px). `une proposition s’accepte et les
deux cartes changent de main` reste vert, et `mobile — gratter au doigt révèle la case` passe cette
fois sans retry. Aucune assertion n’a été retirée ni relâchée.

### 2026-12-07 — La Rénovation donne aussi des points

Branche `feat/renovation-score`, partie de `main` (`121ac91`). Rien n'est commité : le découpage
appartient au titulaire.

**Le défaut.** Un panneau Rénovation élevait la rareté d'une COMMUNE ou d'une RUE d'un palier, mais
`resolveCardMeta` rendait toujours `row.score_base` : le libellé d'édition changeait, le score non.
La formule de tableau ne voyait donc aucun gain pour la carte la plus concernée par le panneau.

**La règle.** `renovationBonus(from, to)` (`packages/shared/src/scoring.ts`) vaut
`max(0, EDITION_SCORE[to] − EDITION_SCORE[from])`. `resolveCardMeta` lit désormais `rarete` dans
`ref_communes` et `ref_odonymes` et rend `score_base + renovationBonus(row.rarete, rarity)` sur les
seules branches COMMUNE et RUE. REGION et DEPARTEMENT sont intactes : leur score est déjà le barème
d'édition. Aucun plafond n'est appliqué — la commune légendaire la plus peuplée vaut ≈ 4 414, la rue
la plus rare ≈ 3 806, un tableau parfait ≈ 76 740 (contre ≈ 70 630 avant). Le commentaire normatif de
`drawCommune`/`drawRue` est réécrit.

**Les specs.** Cinq différentiels exacts, `from === to` → 0, descendant → 0 dans `scoring.spec.ts`.
Nouveau `renovation-score.spec.ts` : vrai PostgreSQL, préfixe `randomUUID`, semis et nettoyage
ciblés (aucun `TRUNCATE`), et `resolveCardMeta` importé de `@hexamap/api/services/draw` — cinq cas
(commune rénovée, commune intacte, rue rénovée, région et département en non-régression).

**Aucun autre chemin d'octroi.** `grep` des insertions `user_cards` et des `source: 'REWARD'` :
le seul écrivain de production qui élève une rareté est `routes/tickets.ts` (`rarityUp` quand
`renovation_pending`), qui passe par `resolveCardMeta`. Les médailles, le marché et les fixtures
n'élèvent aucune rareté.

**Mesuré dans Docker.** `ci:check` vert aux **cinq** étapes — lint, typecheck, base préparée,
**872 spécifications** sur 54 fichiers, 0 échec (6 366 `expect()`), p95 du résumé d'Atlas
**42,8 ms** pour un seuil de 200 ms, charge d'un département de 900 communes à 360 927 octets.

**Vérification visuelle.** Non faite : le changement est un calcul serveur figé à l'insertion, sans
surface ni mise en page modifiée ; les cinq cas d'intégration et les huit cas purs de
`renovationBonus` le couvrent, et `ci:check` est vert.

### 2026-12-06 — L'Atlas au doigt, les filets s'affinent et la carte se pilote

Sur l'arbre de travail, non commité. La carte de L'Atlas se lisait mal sur un téléphone et ne répondait à aucun geste : ses filets gardaient les valeurs du bureau, et le doigt ne pouvait ni glisser, ni pincer, ni zoomer.

**Un jeu de largeurs mobile, et pas un réglage global.** Les tracés portent `vector-effect: non-scaling-stroke` : une largeur de trait s'exprime donc en pixels écran constants, quelle que soit la taille rendue de la carte. Une valeur calibrée sur une carte de 1280 px est environ trois fois plus épaisse relativement sur une carte de 390 px. `apps/web/src/styles.css` garde donc les attributs de présentation du bureau et ajoute, sous `@media (max-width: 767px)`, un jeu propre à la carte principale (`svg.atlas-map`, jamais les encarts d'outre-mer) : région possédée **1,4** / non possédée **0,8** ; département **1,2** / **0,6** ; commune **1** /
**0,6** ; anneau de sélection **2,5** ; contour de zone ouverte et contour fantôme **2,5**. Aucune
valeur ne descend sous 0,6 px. **Le premier jeu mobile restait encore trop lourd** dans l'émulation
DevTools du titulaire : les 2 / 1,2 px de la région et les 1,7 px du département s'y lisaient comme
des traits appuyés. Les six valeurs ont donc été **halvées une seconde fois** ; seuls les nombres
ont changé, jamais le sélecteur ni les attributs de présentation du bureau. `.atlas-map { touch-action: none }` réserve le geste à la carte, le reste de la page défile normalement. Mesuré dans le navigateur, sur le banc, à 390 px : le `stroke-width` calculé vaut **1,4 / 0,8** pour
la région, **1,2 / 0,6** pour le département, **1 / 0,6** pour la commune, **2,5** pour l'anneau de
sélection, **2,5** pour le contour de zone ouverte et **2,5** pour le contour fantôme. Le banc ne
sème qu'un département sans possession, et il vit dans un **encart** (`E2E-OM-D1`, hors
`svg.atlas-map`) : la règle mobile du département manquant est donc mesurée sur un tracé réel de la
carte principale dont on bascule `data-possession` le temps d'une lecture — la largeur de l'encart,
elle, reste **1,5** aux deux tailles, et c'est le contrat (les encarts gardent les attributs du
bureau). À 1280 px, les attributs du bureau sont intacts : **3,5 / 2** pour la région, **3** pour le
département possédé, **2,5 / 1,25** pour la commune, **3,5** pour l'anneau, **5** pour le contour de
zone ouverte.

**Le geste.** Il vit dans `apps/web/src/routes/atlas.tsx`, en `ref` et `requestAnimationFrame` uniquement : aucun état React ne suit un mouvement de pointeur. Un doigt glisse au-delà de 8 px, deux pincent autour de leur milieu, un double appui (≤ 320 ms, ≤ 30 px d'écart) zoome ×2 autour du point touché, et un second double appui au plus près (`ATLAS_MAX_ZOOM`, 6) ramène le cadre. Le cadre de base est celui du niveau — `levelBaseViewBox`, la boîte de la région ou du département ouverte —, jamais le cadre national : remonter ne réutilise pas le zoom d'un autre niveau. La capture de pointeur n'est posée qu'une fois le glissement avéré, sinon elle redirigerait le clic de compatibilité et un appui simple ne sélectionnerait plus une commune ; un `click` écouté en phase de capture est étouffé après un glissement ou une pince. Sur un appui **tactile ou stylet** posé sur une entité, ce `click` est en plus différé (≈ 340 ms, voir plus bas) puis rejoué explicitement depuis `data-entity-kind`/`data-entity-code` par les mêmes `openRegion`, `openDepartement` et `toggleCommune` ; un second appui dans la fenêtre annule le report et zoome. Un clic **souris** n'est jamais différé, et le minuteur en attente est annulé au changement de niveau comme au démontage. Sous `prefers-reduced-motion: reduce`, le cadre est posé d'un coup, sans interpolation. `mapDisplaced` fait apparaître « Recentrer la carte », qui restaure le cadre du niveau et s'efface. Les maths pures — `panBox`, `zoomBoxAt`, `viewBoxToBox`, `boxToViewBox`, `clampBox`, `minBoxWidth`, `ATLAS_MAX_ZOOM` — vivent dans `apps/web/src/lib/atlas-gesture.ts` et sont verrouillées par `packages/spec/src/atlas-gesture.spec.ts` (14 cas).

**Mesuré dans Docker.** `bun run lint` vert (449 fichiers), `typecheck` vert sur les six workspaces, `bun test packages/spec` **862 pass / 0 fail** sur 54 fichiers (6 388 `expect()`), dont les 14 cas de geste. Banc E2E : `tests/atlas.spec.ts` **26/26** (24 cas + les 2 cas d'appui réel), et suite complète **188 cas passés**, 0 échec, 0 instable — `chromium` 130, `pwa` 8, `Pixel 7` 25, `iPhone 13` 25. Le cas du double appui a d'abord mesuré une largeur intermédiaire (884 sur un vol de 480 ms) : il attend désormais l'arrivée exacte (`toBeCloseTo(500, 0)`) au lieu de se contenter de « moins de 1 000 » ; aucune assertion n'a été relâchée.

**Seconde passe après l'émulation DevTools.** Les filets mobiles ont été halvés une seconde fois, et
la mesure a été refaite sur le banc reconstruit (`down -v`, `up -d --build`). `bun run lint` vert
(449 fichiers), `typecheck` vert sur les six workspaces, `tests/atlas.spec.ts` **26/26**, 0 échec.
Aucune assertion de largeur n'a bougé : les deux seules qui lisent un `stroke-width` — l'anneau
(`>= 3,5`) et le contour de zone ouverte (`>= 4`) — tournent à **1280 px** (le projet `chromium` est
`Desktop Chrome`, et le cas de l'anneau force `1280 × 1600`), donc elles gardent les valeurs du
bureau ; les cas tactiles du bloc `390 px` ne lisent que le `viewBox` et la sélection, jamais une
largeur. **Un cas E2E dépendait du tirage** : « l'objectif ouvre le département » présumait
`E2E-D[12]`, mais le `global-setup` gratte des tickets et le compte possède parfois une commune
d'outre-mer (`E2E-OM-C1`, quatre copies observées) ; `E2E-OM-D1` (1 / 2) devient alors l'objectif
légitime, plus proche de la complétude que `E2E-D1`. Le cas lit maintenant le département que le
panneau **nomme** et asserte que l'action ouvre exactement celui-là, titre compris : plus fort que
l'ancien code figé, aucune assertion retirée.

**Captures relues (règle 10)**, dans `.docs/sessions/atlas-mobile-zoom/captures/` :
`atlas-contours-390-v2.png` (département ouvert, six communes en grille 2 × 3 sous le panneau
« Prochain objectif »), `atlas-zoom-390-v2.png` (zone agrandie, « Recentrer la carte » visible) et
`atlas-contours-1280-v2.png` (référence bureau, anneau de sélection sur `E2E-C-RARE-0`). Le
référentiel du banc ne sème que 3 régions, 3 départements et 14 communes, en quads de 0,04° près du
centre : la vue nationale est donc presque vide et ne permet pas de juger la finesse sur une France
entière. **Verdict.** À 390 px, les filets de 0,6 px (communes et départements non possédés, 0,8
pour la région) se lisent désormais comme des hairlines sur les aplats sombres **sans disparaître** ;
le contour doré de la zone ouverte (2,5 px) reste le seul trait franchement appuyé, et l'anneau de
sélection (2,5 px) garde sa lisibilité. Rien n'est trop faible pour être lu, et l'écart avec la
référence bureau — 2,5 / 1,25 pour les communes, 5 px pour le contour — se voit immédiatement. Une
ancienne capture du premier jeu mobile (`atlas-contours-390.png`, 1,4 / 0,75) reste à côté pour
comparer, mais il n'existe toujours **aucune capture « avant »** aux largeurs du bureau.

**Ce qui est couvert, et ce qui reste.** Le double appui réel sur une zone remplie est désormais couvert : deux `touchscreen.tap` réels au centre d'un tracé de département zooment (la largeur du `viewBox` passe de 1 000 à 500) sans ouvrir le niveau — le titre reste « La France entière », l'adresse ne gagne pas `?departement=`, aucune commune n'est sélectionnée, et 450 ms après le geste rien n'a été rejoué ; un appui simple réel ouvre toujours le département, une fois le report écoulé. Le prix est assumé et écrit : un appui tactile isolé sur une entité répond après **≈ 340 ms** au lieu d'immédiatement, et ce report dépasse volontairement la fenêtre de double appui de 320 ms. La pince, elle, reste pilotée par des `PointerEvent` synthétiques — Chromium n'expose pas de pince à `page.touchscreen` —, mais le double appui et l'appui simple sont de vrais gestes. Il n'existe toujours pas de capture « avant » : l'affinage des filets est prouvé par les `stroke-width` calculés à 390 et 1280, pas par une comparaison d'images, et le référentiel du banc ne porte pas une France complète.

### 2026-12-06 — Le bouton « Recharger » de la PWA fonctionne

**Le défaut était dans le worker, pas dans le bouton.** `apps/web/src/sw.ts` n'écoutait aucun
message : le client postait bien `SKIP_WAITING` via `virtual:pwa-register`, mais le worker en
attente ne l'entendait pas, `skipWaiting` n'était jamais appelé, donc aucune activation, aucun
`controllerchange` et aucun rechargement. La chaîne se rompait à la dernière jonction.

**Le correctif.** Un écouteur `message` ne réagit qu'à `SKIP_WAITING`, pose un drapeau et appelle
`self.skipWaiting()` ; `clients.claim` n'est réclamé que sur `activate` quand ce drapeau est posé.
Un premier chargement n'est donc toujours pas contrôlé : l'invitation reste le seul chemin, et
l'installation reste proposée, jamais imposée. Les cinq routes `NetworkOnly`, `/blasons/` en
`StaleWhileRevalidate`, la `NavigationRoute` et les gestionnaires `push`/`notificationclick`
restent intacts.

**Mesuré dans Docker.** `lint` vert sur 447 fichiers, `typecheck` vert sur les six workspaces —
`apps/web` compile aussi `tsconfig.sw.json` —, `build` vert (API, web, service worker, PWA).
Banc E2E `pwa.spec.ts` sur la pile de production : **8 cas, 0 échec**, dont le cas neuf qui lit la
source servie de `sw.js` et y constate `SKIP_WAITING`, `skipWaiting` et `clients.claim`. Aucun
rechargement réel n'est asserté : il faudrait une seconde version compilée du worker.

### 2026-12-06 — L'Atlas au centre, quatre médailles de territoire

Branche `feat/atlas-central`, qui porte déjà les deux lots précédents (non commitée).

**La demande tenait en une phrase : L'Atlas doit dire quoi faire ensuite.** Il montrait où l'on
est ; il montre désormais ce qui manque. Le panneau « Prochain objectif » nomme le département
incomplet dont il manque le moins de communes — « Il vous manque 12 communes dans le Finistère
(34 / 46). » — avec son pourcentage de couverture, les deux compteurs de complétude
(`départements complets` / `régions complètes`) et un lien vers
`/collection?q=<code>` pour aller les chercher. **Aucune requête neuve** : `summary.departements[]`
porte déjà `communesOwned` et `communesTotal`, et `summary.regions[]` la même paire. Le panneau se
place après l'en-tête et avant la carte, donc la descente garde son titre à focus et son recadrage.

**Le catalogue gagne quatre médailles, et son total change de nature.** `communesOwned` et
`ruesOwned` rejoignent les métriques, calculées en deux `count(ref_code).distinct()` filtrés par
catégorie — mêmes requêtes que `regionsOwned`, aucune jointure sur le référentiel, les doublons ne
gonflent rien. Quatre primes `COLLECTION` de 60, 180, 60 et 180 écus portent le catalogue de 37 à
**41 médailles** et de 6 000 à **6 480 écus**. L'invariant du §2.8 change avec lui : le catalogue ne
vaut plus exactement un `PACK_6000`, il le dépasse de 8 %, parce qu'une médaille de territoire se
collectionne et ne s'achète pas.

**Deux assertions de spec réécrites, aucune supprimée.** C'est le contrat qui bouge, pas le test qui
gêne : `achievements.spec.ts` passe à « 41 entrées » et « 6 480 écus », avec les quatre lignes
ajoutées au tableau attendu (clé, seuil, montant) ; `packs.spec.ts` garde `PACK_6000 === 6000` et
asserte que le catalogue lui est strictement supérieur. Chaque réécriture porte son commentaire.

**Mesuré dans Docker.** `bun run typecheck` vert sur les six workspaces. `bun test packages/spec` :
**848 pass, 0 fail**, 6 276 `expect()`, 53 fichiers — quatre cas neufs (un par médaille du tableau
attendu), aucun cas retiré. p95 du résumé d'Atlas **50,6 ms** pour un seuil de 200 ms.

**La porte et le banc, joués après les trois lots.** `ci:check` vert aux cinq étapes — lint,
typecheck, base préparée, **846 spécifications** sur 52 fichiers, 0 échec (2 cas de mesure de
charge en sus), p95 du résumé d'Atlas **15,8 ms** pour un seuil de 200 ms, charge d'un département
de 900 communes à 360 927 octets. Banc E2E complet sur base neuve (`down -v`, `up -d --build`) :
**176 cas, 0 échec, 0 instable** — `chromium` 119, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25.

**Vérifié dans un navigateur (règle 10).** Deux captures relues,
`.docs/sessions/atlas-central/captures/atlas-objectif-1280.png` et `atlas-objectif-390.png` : le
panneau nomme « Il vous manque 1 commune dans Département E2E B (5 / 6) », affiche 83,3 %, le lien
vers les cartes manquantes et les deux compteurs (`1 / 3 départements complets`,
`1 / 3 régions complètes`). À 390 px, le rail devient la barre à quatre onglets — Relevé · Cadastre ·
Planche · **Atlas** — et « Plus » porte Le Comptoir ; le panneau se replie sans débordement
horizontal. La carte est vide dans le banc parce que ses fixtures n'ont pas de `path_d` : c'est une
limite du référentiel E2E, pas de la phase, et le tracé réel est couvert par les cas d'Atlas.

**Ce que la phase ne fait pas.** Elle n'ajoute pas de médaille « un département complété » : la
seule définition déductible des données (`communesOwned === communesTotal`) demande de posséder
jusqu'à 900 communes, et la compter exigerait une jointure sur les 34 900 lignes du référentiel à
chaque évaluation de médaille. L'objectif est donc **affiché** par l'Atlas, sans prime, et les
primes de territoire portent sur les compteurs de communes et de rues possédées.

**Correctifs après la première livraison (2026-12-06).** Trois défauts signalés par le titulaire,
tous reproduits puis corrigés :
1. **Le lien du Cadastre débordait en bureau.** La piste `nom` fait 140 px et la planche la remplit
   entièrement (`shrink-0`) ; le lien, frère du `CardLink` avec `min-w-0`, s'écrasait et sortait sous
   la catégorie de la planche. La planche et le lien sont désormais dans un `flex flex-col` de la
   largeur de la piste : le lien passe **sous** la planche, dans sa colonne, sans déborder. La
   hauteur de ligne reste fixée par le contenu et remesurée par `measureElement`.
2. **Une rue n'a plus de lien.** Une rue ne porte aucun département déductible : le lien ouvrait
   l'Atlas sur la France sans contexte. Il n'est plus rendu pour `category === 'RUE'`, ni en mobile
   ni en bureau. `atlasSearchForCard` n'a pas bougé — d'autres appelants s'en servent.
3. **La zone ouverte est teintée.** L'entité ouverte n'était marquée que par un contour de laiton.
   Un tracé `data-map-zone="open"` en `fill-indigo` à 22 % est rendu **avant** les entités, donc
   sous elles ; le contour de laiton à 5 px reste **après**. Peindre l'aplat avec le contour aurait
   masqué les communes enfants — mesuré à la première capture, corrigé avant livraison, et le cas
   E2E de contraste des communes reste vert (`atlas.spec.ts` 15/15). Le contour fantôme du zoom
   reste sans remplissage. Une cinquième ligne de légende dit la teinte.

**Mesuré après correctifs.** `ci:check` et `bun test packages/spec` : **848 pass, 0 fail**. Banc E2E
complet sur base neuve : **182 cas, 0 échec** (176 avant les six cas neufs de l'Atlas). Captures relues :
`atlas-zone-ouverte-1280.png` (département teinté, contour de laiton, communes visibles),
`cadastre-lien-1280.png` (lien sous la planche, dans la piste), `cadastre-rue-1280.png` (aucun lien
sur une rue) et `cadastre-lien-390.png` (lien dans la ligne de métadonnées, sans débordement).

**La commune devient sélectionnable (2026-12-06).** Le titulaire ne reconnaissait pas la commune
qu'il venait de cliquer : au niveau département, son nom était un **lien vers le Cadastre** — cliquer
changeait de salle — et les tracés de commune ne portaient aucun gestionnaire. Il n'existait donc
aucun état de sélection. Désormais :
- cliquer un tracé **ou** le nom d'une commune la sélectionne ; un second clic la désélectionne, et
  tout changement de niveau remet la sélection à zéro ;
- la commune sélectionnée porte `data-selected="true"` et un **anneau de vélin de 3,5 px**, qui ne
  touche pas son remplissage : la possession (or pâle ou vélin très clair) reste lisible, l'anneau
  dit seulement « c'est celle-là » ;
- une ligne `role="status"` nomme la commune (« Commune sélectionnée : … — possédée (3
  exemplaires). ») avec l'état que la carte porte déjà, et un lien Cadastre distinct ;
- la table rejoint les autres niveaux : le nom est un bouton `aria-pressed`, la ligne sélectionnée
  porte `aria-current`, et un lien « Cadastre » occupe la colonne de couverture. Aucune destination
  n'est perdue.
- Une sixième ligne de légende dit l'anneau.

**La fixture du banc était irréaliste, et c'est ce qui a caché le défaut.** `scripts/import/src/e2e-seed.ts`
posait toutes les entités sur une trame côte à côte (pas de 0,05°) : les communes n'étaient pas
*dedans* leur département mais **à côté**, donc le zoom du département les coupait, et Playwright
refusait même de cliquer un tracé hors viewport. Les six communes sont maintenant réparties en
grille 2 × 3 **dans** le quadrilatère de leur département (marge 0,0035°, écart 0,003°), contrôlé en
base : 14/14 contenues, 0 chevauchement. Le cas E2E clique désormais un tracé au **vrai pointeur**.

**Mesuré.** `bun test packages/spec` **848 pass, 0 fail** ; `atlas.spec.ts` **16/16**, `geo.spec.ts`
**2/2** (vérifiés après ré-ensemencement). Captures relues : `atlas-commune-1280.png` et
`atlas-commune-390.png` — les six communes se lisent dans le département, celle qui est sélectionnée
porte l'anneau clair, la ligne de statut la nomme et sa ligne de table est surlignée.

**Le lien profond sélectionne enfin sa commune.** « Voir sur la carte » depuis Le Cadastre ne
transmettait que `?departement=<code>` : l'Atlas ouvrait le département sans savoir de quelle commune
il parlait, donc sans anneau — le clic direct sélectionnait, le lien profond non. `AtlasSearch` gagne
`commune`, `atlasSearchForCard` transmet le `refCode` d'une commune, et l'Atlas la sélectionne **une
fois le détail du département chargé** (une `ref` consommée une seule fois, jamais rejouée par un
rendu). Une commune absente du détail ne casse rien : le département reste ouvert, rien n'est
sélectionné. Le rendu est celui du clic direct — même état, même anneau, même ligne de statut.
Capturé : `atlas-arrivee-commune-1280.png`, où `E2E-C-RARE-0` arrive entourée et nommée sans aucun
clic. Le cas E2E vérifie en plus qu'un clic ultérieur **retire** la sélection, et que le lien du
Cadastre porte bien `commune=` dans son `href`.

**La sélection vit dans l'adresse.** Cliquer une commune mettait à jour la carte mais pas l'URL, qui
n'était lue qu'au montage : impossible de recharger la vue, de la partager, ou de la retrouver. Le
`useState` de sélection et la `ref` différée sont supprimés ; la commune sélectionnée se **dérive**
de `search.commune`, et seulement si elle appartient au département affiché. Chaque clic écrit
l'adresse (`commune=`, retiré au second clic), `openRegion`/`openDepartement`/`goBack` écrivent le
paramètre de leur niveau et retirent `commune`. Tout est en `replace: true` : aucun clic ne crée
d'entrée d'historique, donc pas de pile d'URL à désynchroniser de la pile de niveaux ; la remontée
reste la commande de la salle. Une sonde E2E compte les requêtes `/atlas/departements/` et prouve
qu'un clic ne les augmente pas : écrire l'adresse ne recharge rien. Un rechargement de
`?departement=X&commune=Y` sélectionne toujours la commune (cas de lien profond conservé).

**Le clic ne remonte plus la page.** Écrire l'adresse à chaque clic déclenchait la réinitialisation
de défilement du routeur : on cliquait une commune sous la carte et on se retrouvait en haut, ce qui
rendait la salle inutilisable. Les quatre navigations internes de L'Atlas (`openRegion`,
`openDepartement`, `toggleCommune`, `goBack`) portent `resetScroll: false`. La descente conserve
donc la position de lecture, et le recadrage de la carte reste porté par le `viewBox`, jamais par la
fenêtre. Deux cas E2E mesurent `window.scrollY` avant et après un clic — l'un depuis la table,
l'autre depuis un tracé — et exigent un écart inférieur à 4 px.

**L'objectif vise un département entamé, et mène quelque part.** La règle d'origine retenait le
département dont il manquait le moins de communes, **sans regarder si le joueur y possédait quoi que
ce soit** : le plus petit département de France gagnait toujours, même jamais touché. Désormais,
parmi les départements incomplets, seuls ceux où le joueur possède **au moins une commune** sont
candidats, et le plus proche de la complétude l'emporte. Quand il n'a rien nulle part, le panneau
change de titre (« Point de départ ») au lieu de faire croire à une progression entamée.

Le lien « Chercher les communes manquantes au Cadastre » était un contresens : le Cadastre ne montre
que les cartes **possédées**, donc les manquantes n'y sont jamais. Il devient un bouton « Voir les
communes manquantes » qui **ouvre le département dans L'Atlas** — là où la table nomme chaque
commune absente — et un lien « Aller au Relevé », seule source de cartes neuves. Rien vers Le
Comptoir : la salle ne cherche que les annonces ouvertes, aucun filtre par commune, elle ne peut pas
cibler une manquante. Capturé : `atlas-objectif-panneau.png` et sa version 390 px.


### 2026-12-06 — Les pages géographiques, 119 URLs qui portent un fait

**Le grain est la décision, pas le code.** Une page par commune aurait produit 34 900 pages
au même titre — le *thin content* exact que le sitemap des vitrines venait d'être corrigé
pour éviter. 18 régions et 101 départements suffisent : chacun porte un classement réel, la
répartition des raretés et les départements voisins.

**Trois routes publiques, aucune table de joueur.** `GET /api/v1/geo/regions`,
`/geo/regions/:code`, `/geo/departements/:code`, montées dans `buildPublicRoutes`. Les
totaux viennent de `group by` : une région de 900 communes se lit en trois instructions,
jamais neuf cents.

**Le titre servi a demandé un vrai branchement.** `buildSeoHead` est synchrone et le nom de
la région vit en base : `services/geo-seo.ts` résout le descripteur **avant** l'injection,
avec un index de 119 noms gardé dix minutes, et `injectSeoHead` accepte désormais une option
`page`. Une base indisponible rend un titre générique, jamais un `500`. Côté navigateur,
`seoForPath` rend `null` sur ces chemins, comme pour la vitrine : la page écrit son titre
quand la donnée est là.

**Deux trous évités.** Le code de département accepte `2A` et `2B` — un `^[0-9]{2}$` aurait
exclu la Corse. Et le sitemap n'écrit aucun `lastmod` : `ref_*` n'a pas d'horodatage, on
n'invente pas une fraîcheur.

**Mesuré.** `ci:check` vert (842 spécifications, 52 fichiers), banc E2E **176 cas, 0 échec**.
Captures relues (règle 10) : `.docs/sessions/pages-geo/captures/geo-departement-1280.png` et
`geo-departement-390.png` — le classement dans l'ordre du serveur (3 500, 1 600, 400), la
rareté et la population lisibles, aucun débordement horizontal à 390 px.

### 2026-12-06 — La mesure déclarée, les archives publiées

**Umami était déjà là, mais mesurait des pages vues.** `apps/web/index.html` chargeait
`stats.hexamap.fr/script.js` depuis longtemps ; **aucun `umami.track()` n'existait** dans le
dépôt. Deux événements suffisent : `signup` (`ref: boolean`, lu avant la réclamation
d'invitation) et `atlas_share` (`kind`, `native`), jamais sur une annulation. Le vocabulaire est
fermé par `packages/shared/src/analytics.ts`, et la charge utile est une **liste blanche** — un
champ non déclaré est écarté, donc aucune adresse électronique ne peut atteindre le collecteur
par mégarde. `track()` est un no-op si le collecteur est absent, bloqué ou en erreur.

**Le rejeu de session est retiré.** Le second script du collecteur enregistrait des parcours
individuels : l'exemption qui couvre une statistique anonyme sans cookie ne le couvre pas. Une
ligne retirée, la mesure agrégée intacte.

**`palmares_settlements.winners` était écrit et jamais relu.** La salle recalcule, donc une
fonte tardive peut réécrire l'affichage d'une semaine déjà payée. La route publique
`GET /api/v1/archives/palmares/:label` lit désormais le **règlement gelé** et joint pseudo,
planches et badge à la lecture. Un tableau supprimé laisse le rang, le joueur et le score avec
`cards: []` — la page n'écrit jamais « supprimé ». Le web ajoute `/archives/palmares` (index) et
`/archives/palmares/<label>` (podium), indexables, sans session, et ne lie la vitrine que si
`profile_public`.

**Les titres ne coûtent aucune lecture.** `palmares-archive.ts` nomme la période (« semaine 49
de 2026 ») ; le `<head>` servi et le titre du navigateur dérivent du même module, donc aucune
base interrogée à chaque navigation.

**Mesuré.** `ci:check` vert (835 spécifications, 51 fichiers, 0 échec), banc E2E **174 cas**.
Le banc a trouvé une erreur dans mon propre cas d'archive — la fixture règle la semaine
**courante**, pas la précédente — corrigée, 2/2. Capture relue (règle 10) :
`.docs/sessions/palmares-archives/captures/archives-palmares-1280.png` — le podium, les trois
métaux et les quatre planches par rang. **Pas de capture à 390 px** : la planche et son
enroulement deux par deux sont ceux de la salle du Palmarès, déjà couverts à 390 px par
`palmares-competitif.spec.ts`, et l'archive réutilise le même composant sans changer une
largeur.

### 2026-12-06 — Le troc montre ses planches

**La demande du titulaire.** « Quand on fait ou on reçoit une demande de troc, il faudrait voir les
cartes entières et pas juste les noms, pour voir la rareté entre autres. » Les offres du Guichet
n'affichaient qu'une phrase (`« A » contre « B »`), et le dialogue de proposition une miniature
décorative de 70 px.

**Le serveur n'avait rien à changer.** `tradeCardSchema` (`routes/trades.ts`) porte déjà `category`,
`rarity`, `refCode`, `score`, `blasonUrl` et `blasonCredit`, et `toOffers` (`services/trade.ts`)
résout noms et blasons en deux lectures groupées. La modification est purement web.

**Ce qui change.**
- Les offres reçues et envoyées rendent deux `Card variant="compact"` de 120 px (140 à partir de
  `md`), chacune sous son rôle : « Il propose » / « Il demande » pour une offre reçue, « Vous
  proposez » / « Vous demandez » pour une envoyée. `TROC.against` disparaît avec la phrase qu'il
  séparait.
- Le dialogue de proposition passe de la miniature `decorative` à la planche entière ; le nom n'est
  plus écrit une seconde fois, la rareté reste dite par `RarityBadge` à côté.
- `CardChoiceList` mesure désormais ses lignes (`data-index` + `virtualizer.measureElement`,
  `ROW_ESTIMATE` 86 → 176) : une planche de 120 px fait ~150 px de haut, et l'estimation fixe aurait
  fait chevaucher les rangs.

**Un défaut trouvé par le banc, pas par le typecheck.** La planche est un `<article title="<crédit du
blason>">` : son nom accessible vient du `title`, pas de son contenu, si bien que le `<h3>` du nom
sortait du nom accessible du bouton. `getByRole('button', { name: /Commune E2E MYTHIQUE 1/ })` ne
trouvait plus rien. Le bouton porte désormais `aria-label={pickableCardLabel(card)}`, le libellé déjà
employé par Le Comptoir (« Nom — Rareté — 1 200 pts »). Aucune assertion E2E n'a été touchée.

**Mesuré dans Docker.** `lint` vert sur les fichiers modifiés (les 6 erreurs restantes sont les SVG
de `.docs/sessions/tiktok/`, artefacts non suivis, hors diff et laissés intacts), `typecheck` vert
sur les six workspaces, `bun test packages/spec` **809 pass / 1 fail** — `atlas.spec.ts` « une
géométrie absente… » expiré à 5 s sous la suite parallèle, **vert seul en 4,76 s**, la contention
déjà consignée au §5 de « Ce qui reste ». Banc E2E : le cas du troc, copié pour ajouter des captures
puis supprimé, **1 passed** sur l'image de production recompilée.

**Preuve visuelle (règle 10).** `.docs/sessions/troc-planches/captures/` : `guichet-offres-1280.png`,
`guichet-offres-390.png`, `dialogue-etape-offre.png`, `dialogue-pret.png`. Les deux planches
(Légendaire 2 000, Mythique 3 500) se lisent avec leur sceau et leur blason, côte à côte sur bureau
comme à 390 px sans débordement ; le dialogue montre la planche sélectionnée, son liseré de laiton et
le résumé « … » contre « … ».

**Reste ouvert.** Les planches d'une offre ne sont pas liées au Cartel : une offre close n'est pas
garantie visible par `/cards/:id`, et un lien mort serait pire que l'absence de lien. Rien n'est
commité : la branche `fix/troc-planches` porte le diff.

### 2026-12-05 — Le pilote TikTok, seconde version : rendu, pas filmé

**Le verdict du titulaire.** La première version — capture d'écran réelle avec des sous-titres —
était « pas folle », et pour une raison de fond : un assemblage de captures n'est pas un film.
Elle montrait aussi **deux fois Locronan**, puisque le ticket pré-révèle une case et que le
grattage retombait dessus.

**Pas de modèle vidéo.** Le catalogue expose 35 modèles de génération, **tous image**. Aucun
texte→vidéo. La pièce est donc **rendue** : une page HTML de 1080 × 1920 pilotée par une seule
fonction `seek(t)`, capturée image par image (516 images à 30 i/s) et encodée. Typographie
Fraunces du jeu, planches réelles extraites en 3× avec fond transparent, cartes en perspective,
grattage au canvas (support métallique peint, reflet qui balaie, chemin serpentin effacé en
`destination-out` à trois épaisseurs de brosse).

**Ce que la version corrige.** Le doublon disparaît par construction : rien n'est tiré au hasard.
Le support « SPÉCIMEN » de la planche Rue est hors cadre par un `clip-path` de 9,5 %. Le geste
est un vrai effacement, pas un masque qui glisse.

**Mesuré.** 17,2 s, 1080 × 1920, 30 i/s, **H.264 High@4.0 + AAC LC stéréo (silence)**, BT.709,
base 1/90000, 4,3 Mo, muet. Aucune erreur de page pendant la capture. Les 516 PNG intermédiaires
(770 Mo) sont supprimés après encodage.

**Le premier encodage ne s'ouvrait pas dans Kdenlive.** Le ffmpeg de l'hôte n'a pas `libx264` :
la sortie était un H.264 **Baseline sans piste audio**, que MLT refuse d'importer. Le livrable est
réencodé dans une image Docker (`jrottenberg/ffmpeg`) en High@4.0, yuv420p, BT.709 déclaré, avec
une piste AAC silencieuse et une base de temps standard. Vérifié par `ffmpeg -f null -` : décodage
complet, aucune erreur.

**Ce qui n'est toujours pas là.** Pas de musique (droits), pas de voix off, une seule accroche.

### 2026-12-05 — Le pilote TikTok « Le terroir » (première version, remplacée)

**Le livrable.** `.docs/sessions/tiktok/hexamap-terroir-1080x1920.mp4` : 17 s, 1080 × 1920,
30 i/s, H.264, **muet et sous-titré** (la piste se choisit dans TikTok). Six plans, un seul
message : « Ta rue existe depuis 1823. Tu ne l'as jamais vue en carte. »

**Aucune image fabriquée.** Tout vient d'une capture du jeu réel, sur le banc : accueil public,
ouverture d'un ticket, grattage au doigt, révélation de **Locronan, 900 pts**. Les métadonnées
qui rendent ce genre de chose possible — le partage, l'accueil public — sont celles des phases
précédentes.

**Deux pièges, tous deux réels.** `recordVideo.size` ne met pas la page à l'échelle : il fixe
le canevas et colle la page en 1:1 dans le coin, d'où 540 px de contenu dans 1080 px de gris.
Capture refaite en 720 × 1280 (sous le point de rupture `md:`), agrandie ×1,5 au montage. Et le
libellé d'une case révélée vit dans un `span.sr-only`, pas dans un `aria-label` : un sélecteur
par rôle ne trouve que les cases non révélées.

**Le banc a été rendu à son état d'origine.** Un référentiel réel (Bretagne, Finistère, Quimper,
Lyon, rues réelles) a été semé pour que le tirage ne rende pas « Commune E2E COMMUNE 1 » ; il
est supprimé et le `seed` rejoué, sinon les prochains cas E2E tireraient sur des communes
inattendues.

**Ce qui n'est pas couvert.** Pas de musique (droits), pas de voix off (pas d'outil ici), une
seule variante d'accroche. Les deux autres angles se découpent depuis les mêmes rushes.

### 2026-12-05 — Le sitemap ne promeut que les vitrines qui ont du contenu

**Le problème posé par le titulaire.** Le `sitemap.xml` listait **tous** les comptes dont
`profile_public` n'est pas explicitement faux, jusqu'à 5 000. Chaque inscription ouvrait donc une
URL `/players/<uuid>` qui, pour un compte neuf, ne montrait rien et portait le titre générique
« La Vitrine — Hexamap » : des milliers de pages creuses au même titre, du *thin content* qui
dilue le budget de crawl.

**La règle retenue (option A).** Une vitrine n'est annoncée que si elle possède **au moins une
carte** ou une **bio non vide** (`btrim`, sinon trois espaces suffiraient). Une vitrine vide reste
**atteignable et indexable** par ses liens — elle n'est simplement plus promue. Le contrat vit au
§2.9 de `.docs/01-architecture.md`.

**L'écart mesuré, et il compte.** Le `EXISTS` vit dans un `OR` : PostgreSQL ne peut pas en faire
un nœud de semi-jointure (il ne le peut qu'en conjonction de premier niveau), il produit un
`SubPlan` corrélé. C'est exactement l'effet voulu — une sonde d'index par candidat. Vérifié sur un
schéma jetable de 20 000 comptes et 400 000 cartes : `Index Only Scan using user_cards_owner_idx`,
`Index Cond: (user_id = u.id)`, aucun balayage complet. Le commentaire du fichier le dit tel quel
plutôt que d'affirmer une semi-jointure fausse.

**Spécifications.** `seo.spec.ts` sème deux cartes (une vitrine publique, une sans ligne de
réglages — c'est le contenu qui compte, pas le réglage) et deux comptes neufs : une vitrine vide
qui doit **sortir** du plan, une bio seule qui doit y **entrer**. Le cas « toutes les vitrines
fermées » re-sème la bio, sinon il laissait un état incohérent. **14 cas verts**, 82 `expect()`,
aucune assertion retirée.

**Mesuré dans Docker.** `lint` 425 fichiers, `typecheck` six workspaces, `build` API (3,51 Mo),
banc E2E **complet 172 cas, 0 échec**.

### 2026-12-05 — La rose des vents de l'image de partage

**Le défaut.** L'image Open Graph rendue par le modèle génératif portait « N / R / C / B » : les
quatre lettres de la rose des vents étaient fausses, et le défaut ne se voyait qu'en zoomant
l'emblème. Corrigé sur `main`, en hotfix, avant que la campagne de partage ne s'appuie dessus.

**La correction, déterministe.** Pas de seconde génération — le modèle avait déjà raté les
lettres une fois. Les trois lettres fausses ont été recouvertes par un échantillon de la gravure
voisine, puis redessinées en `Noto Serif` : **O** à l'ouest, **E** à l'est, **S** au sud, **N**
inchangé, à la graisse et à l'encre du N d'origine. Vérifié à la taille réelle : l'emblème fait
90 px sur une carte de partage, les retouches n'y sont pas visibles.

**À savoir.** `apps/web/public/og/hexamap-1200x630.jpg` est le seul exemplaire ; la fixture
`packages/spec/fixtures/web-dist/og/` (un dégradé) ne sert qu'à prouver la liste blanche MIME.
Les robots sociaux gardent l'ancienne image en cache : à rafraîchir depuis le Post Inspector de
LinkedIn (ou équivalent) après déploiement.

### 2026-12-05 — Le tiroir de La Planche trie par rareté

**Ce qui change.** Le tiroir de sélection de La Planche trie ses lignes — une par groupe catégorie / référence / rareté — par compatibilité **puis par rareté décroissante** (Mythique en tête, Commune en dernier). Sans extrémité choisie (`considered = false`), la liste est simplement triée par rareté décroissante, sans pastille. À rareté et compatibilité égales, l'ordre reçu est conservé : le tri secondaire s'applique à une copie, et `Array.prototype.sort` est stable.

**Où vit la règle.** `apps/web/src/lib/tableau-drawer.ts` trie les lignes par `RARITY.indexOf` avant de les passer à `rankCardsByCompatibility` ; le domaine partagé n'est pas touché. Le bandeau de tri (`content/tableau.ts`, `routes/tableau.tsx`) dit la vérité : « Triées par compatibilité puis par rareté » quand une extrémité est choisie, « Triées par rareté » sinon, et « Aucune carte compatible — triées par rareté » quand aucune ne l'est.

**Spécifications.** `tableau-drawer.spec.ts` gagne trois cas : compatibles d'abord et rareté décroissante dans chaque camp, liste entière par rareté sans sélection, stabilité à rareté égale. Le cas « deux éditions du même lieu » change d'ordre attendu (Mythique devant Légendaire) — la seule assertion ajustée, justifiée par le nouveau contrat, aucune supprimée. `tableau.spec.ts` (`rankCardsByCompatibility`) est inchangé et vert.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — **790 spécifications** sur 47 fichiers, 0 échec (6 030 `expect()`), p95 du résumé d'Atlas **53,8 ms** pour un seuil de 200 ms. `lint` (421 fichiers) et `typecheck` (six workspaces) verts ; cas ciblés `tableau-drawer` + `tableau` : **45 pass, 0 fail**.

**Vérification visuelle (règle 10).** Non faite. La pile de dev tourne (`api`, `db`, `web`), mais l'ordre du tiroir demande une session connectée avec un tableau contraignant et des cartes de plusieurs raretés — aucune session ni fixture de ce type n'était disponible ici. L'ordre est une fonction pure entièrement couverte par les spécifications, et le changement ne touche ni la mise en page ni le nombre de nœuds du DOM, seulement l'ordre des lignes.

### 2026-12-04 — Le Jour classe tous les joueurs

**Ce qui change.** L'onglet « Le Jour » du Palmarès ne rend plus seulement les ex æquo du sommet : il
rend **tous** les joueurs ayant gratté le jour UTC, chacun avec sa meilleure carte, triés `score
desc, revealed_at asc, card_id asc` et **sans plafond** — la route ignore `limit` pour
`period=day`. Le rang est un rang de compétition (les ex æquo partagent celui du premier : 1, 1, 3…),
jamais affiché. Le badge OR reste réservé au rang 1, et le règlement ne paie toujours que les
premiers.

**Le contrat d'abord.** `.docs/01-architecture.md` §2.5 gagne la règle d'affichage (tous les
joueurs) distincte de la règle de paiement (ex æquo du sommet), et `.docs/02-database.md` §7.1
remplace « tous les ex æquo sont premiers » par la même distinction. Aucun montant, aucune table,
aucune migration ne bouge.

**La forme qui protège `settleDay`.** `collectDayEntries` rend désormais `entries` (tous les
joueurs) **et** `winners` (les seuls ex æquo du sommet). `settleDay` consomme `collection.winners`
et jamais `entries` : la liste affichée peut grandir sans élargir un paiement. `loadPalmaresDay`
perd son paramètre `limit` (signature `(now, viewerId)`), calcule le rang de compétition côté
serveur et laisse `total` au nombre de joueurs distincts. Côté web, `DayBoard` rend la liste reçue
telle quelle et ne monte `PalmaresBadge metal="OR"` que si `entry.rank === 1` ; les libellés
deviennent « Le classement du jour » et « N joueurs en compétition » (singulier compris). La place
du badge est **réservée** (un conteneur de 20 px) : sans elle, le nom des joueurs non premiers
glisserait de 32 px vers la gauche et la liste serait en dents de scie — la capture pleine page l'a
montré avant correction.

**Spécifications.** Le cas « une entrée par joueur » vérifie désormais qu'un joueur moins bien classé
est rendu, après le sommet, avec un rang supérieur à 1 et un ordre strictement décroissant. Le cas
des ex æquo devient « le jour classe tous les joueurs, les ex æquo du sommet restent premiers » :
trois joueurs semés (3 600, 3 600, 1 200), `total === items.length` (preuve d'absence de plafond),
rang de compétition `1, 1, above+1` calculé sur la réponse. Le cas de règlement ajoute un troisième
joueur à 1 200 et prouve qu'il ne touche **ni** écu, **ni** badge, **ni** charge, et que
`palmares_settlements.winners` ne porte que les deux premiers. Aucune assertion existante n'a été
retirée.

**Banc E2E.** `packages/e2e/fixtures/palmares-fixture.ts` sème un `e2e-jour-suiveur` à 1 600 points
(suppression ciblée, idempotente) et le cas du jour asserte la liste complète : total égal au
nombre de lignes, ordre décroissant, deux ex æquo premiers, suiveur présent sans `[data-metal]`.
Le cas du badge du gagnant reste vert.

**Mesuré dans Docker, deux fois.** Le premier passage a trouvé un vrai défaut : le cas E2E réécrit
n'était pas formaté par Biome (une signature passée sur deux lignes), donc `ci:check` tombait à
l'étape 1. Corrigé par `biome format --write`, puis rejoué **vert aux cinq étapes** sur l'état final
— **787 spécifications** sur 47 fichiers, 0 échec (6 032 `expect()`), p95 du résumé d'Atlas
**50,4 ms** pour 200 ms, mesuré pendant que le banc tournait (la contention est donc déjà payée).
`bun run build` vert (API, web, service worker, PWA). Banc E2E **complet** sur la pile déjà
montée : **166 cas, 0 échec, 0 instable** — `chromium` 109, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25,
dont les 7 cas du Palmarès compétitif et le cas du jour réécrit, vert aussi en ciblé **7/7**.

**Le rang s'affiche.** À la demande du titulaire, le numéro est écrit `#N` à côté du nom, dans le
même vocabulaire que le classement de la semaine (`sr-only` « Rang N » + `#N`). Les ex æquo
partagent le numéro : deux joueurs à 3 600 pts sont `#1`, le suivant `#3`. Le contrat des deux
documents est aligné (le rang n'est plus « jamais affiché »), et le cas E2E du jour vérifie que
chaque premier porte `#1` et que le suiveur porte son propre numéro.

**Preuve visuelle (règle 10).** Capture pleine page relue, `palmares-jour` : à 1280 px, l'en-tête
annonce « 11 joueurs en compétition », les deux ex æquo du sommet portent seuls l'or à 3 600 pts,
puis les joueurs à 2 500 et le suiveur à 1 600 pts s'enchaînent sans badge, noms alignés sur ceux
des premiers. La vue en viewport seule ne montrait que le sommet : c'est la capture pleine page qui
a rendu le décalage de 32 px visible, et il a été corrigé avant le passage final.

Rien n'est commité : le découpage appartient au titulaire.

### 2026-12-04 — Le Parrainage, le lien unique qui paie au sixième ticket

Branche `feat/v2-47-parrainage`, partie de `main` (`bdc7d7b`, fusion de la phase 46). Rien n'est
commité ; le découpage appartient au titulaire.

**Trois décisions du titulaire, posées avant le code.** 50 écus par filleul qualifié — entre les 25
prudents et les 100 attractifs —, un plafond de **10 filleuls rémunérés par mois UTC** (500 écus au
plus), et **1 charge bonus pour le filleul** plutôt que 50 écus ou rien. Les trois vivent dans
`game_config` (`REFERRAL_*`) et se règlent sans migration.

**Le lien est unique parce qu'il est un code, pas une URL.** `user_referral_codes` est clé par
`user_id` et porte un `code` unique de dix caractères, tiré d'un alphabet de 32 sans `l`, `o`, `0`
ni `1` : un octet masqué à `31`, donc sans biais, et `32^10 ≈ 1,1·10^15` valeurs. Le code naît
**paresseusement** au premier `GET /api/v1/referral` — un joueur qui ne partage pas ne consomme pas
de ligne — et le lien est `/register?ref=<code>`.

**L'attribution n'est pas un crochet d'authentification.** Better Auth n'expose que
`user.create.before` ; l'inscription dépose le `?ref=` dans `sessionStorage`, puis le client appelle
`POST /api/v1/referral/claim` avec la session ouverte. `referrals` est clé par `referred_id` : le
premier code réclamé gagne, un second ne réécrit jamais l'attribution. L'auto-parrainage est refusé
par le service **et** par un `CHECK`, et un compte plus vieux que sept jours ne peut plus réclamer.

**La qualification est constatée au grattage.** `qualifyReferral` est appelée dans la transaction
de `POST /tickets/:id/scratch`, après la révélation : elle compte
`count(distinct ticket_reveals.ticket_id)` joint sur `tickets.user_id`, donc une carte achetée ou
transférée ne compte pas. `qualified_at` n'est écrit qu'une fois, sous `FOR UPDATE`, et
`rewarded_at` dans le même `update … where qualified_at is null`. La prime porte
`REFERRAL:<referred_id>` derrière `currency_ledger_referral_uniq` : un rejeu ne paie pas deux fois.
Au-delà du plafond mensuel, le filleul reste qualifié mais n'est jamais payé — pas de report, pas
de dette. `REFERRAL_PAYOUTS_ENABLED = false` coupe les écus **et** la charge bonus, sans retirer un
acquis.

**Le filleul reçoit sa charge bonus dans la même transaction**, par `creditBonusCharges` : hors
plafond, hors régénération, consommée avant le seau normal. Le parrain est prévenu dans Le Guichet
par un dixième `kind`, `REFERRAL_REWARDED`.

**Deux surfaces, aucune troisième.** La section « Parrainage » de `/compte` porte le lien, le
bouton de copie, les compteurs (invités, qualifiés, primes du mois) et les règles ; le partage de
`/atlas` remplace l'URL nue de ses deux images et de son texte par ce lien. Le filleul voit le
bandeau « Vous arrivez par une invitation » avant que son compte n'existe.

**Une seule spec existante touchée, et c'est le contrat qui a bougé.**
`notifications.spec.ts` figeait neuf `kind` ; le dixième (`REFERRAL_REWARDED`) est documenté au
§4.10 avant le code. Le test passe de neuf à dix, sans assertion affaiblie. `schema.ts`, le
contenu et le `switch` du Guichet suivent, sinon le typecheck web échoue.

**Un défaut trouvé par le test local, pas par la suite.** Le parrain ne voyait pas ses écus : la
ligne `REFERRAL:<id>` de +50 était bien dans le grand-livre, mais `"user".currency` n'avait pas
bougé (7 700 contre 7 750 de grand-livre). Or le solde affiché et le marché lisent cette colonne,
pas le grand-livre. `qualifyReferral` insère désormais la ligne avec `.returning('id')` et
n'incrémente la colonne **que si une ligne a réellement été écrite**, dans la même transaction — un
rejeu ne recrédite rien. Le même oubli existait au Palmarès (`payLedger`, phase 44) : il est corrigé
de la même façon, et deux assertions neuves prouvent que la colonne suit le grand-livre des deux
côtés. La ligne de dev a été réconciliée (7 700 → 7 750). La charge bonus du filleul, elle, était
bien versée : 7 tickets grattés en moins de deux minutes depuis 6 charges de départ prouvent qu'une
septième charge — la bonus — a été consommée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — **787 spécifications** sur 47 fichiers,
0 échec (6 005 `expect()`), p95 du résumé d'Atlas **36,0 ms** pour 200 ms. Banc E2E complet sur base
neuve (`down -v`, `up -d --build`), rejoué après le correctif : **166 cas, 0 échec** — `chromium` 109,
`pwa` 7, `Pixel 7` 25, `iPhone 13` 25 — dont « le lien unique est affiché dans le compte » et « un
compte neuf réclamé depuis le lien », rejoués `--repeat-each=2` (4/4).

**Captures relues (règle 10)**, dans `.docs/sessions/parrainage/captures/` :
`parrainage-1280.png`, `parrainage-390.png`, `inscription-ref-390.png`. Le lien complet, les trois
compteurs (« 1 filleul invité », « 0 filleul qualifié », « 0 prime sur 10 ce mois-ci ») et les
quatre règles se lisent à 1280 px ; à 390 px, le lien se replie sans débordement ; l'inscription
affiche le bandeau d'invitation au-dessus des champs.

**Écarts consignés.** L'API ne rend pas `monthlyCap` : le web le dérive de
`rewardedThisMonth + remainingThisMonth`, et le contrat ne promet que le solde restant. Une
réclamation refusée est silencieuse pour le joueur — le compte est créé, l'attribution est perdue —
parce que rien ne doit bloquer l'inscription. Enfin la récompense est en écus, alors que
`.docs/06-cadre-juridique.md` recommande cartes ou charges : la boutique est fermée, aucun achat
n'est requis, et le plafond mensuel borne l'écart.

### 2026-12-04 — Le Partage de L'Atlas

Branche `feat/v2-46-partage-atlas`, partie de `main` (`a217214`, fusion de la phase 45), pour la
même raison qu'elle : `v2` local est en retard. Rien n'est commité ; le découpage appartient au
titulaire.

**La demande contredisait la feuille de route, et c'est elle qui a bougé.** `.docs/07-roadmap-v2.md`
écartait « le partage d'image et Open Graph » (l.22 et l.599), au motif qu'un rendu côté serveur
demande une chaîne absente de la pile. La phase 46 retient la moitié qui tient dans la pile : l'image
est **composée dans le navigateur**, le serveur ne rend aucun pixel. L'Open Graph côté serveur reste
dehors et fera l'objet d'une phase séparée. `§4.11` de `.docs/01-architecture.md` fixe le contrat.

**Deux images, un endpoint, aucun pixel serveur.** `GET /api/v1/atlas/share` rend, en **une seule
instruction**, le pseudo, quatre `{ owned, total }` et les régions. `owned` est
`count(distinct user_cards.ref_code)` : un lieu possédé une fois, doublons exclus ; `total` est le
nombre de lignes du référentiel. `MAP` et `STATS` sont des PNG 1080 × 1350 composés au canvas depuis
les `pathD` et `viewBox` déjà servis — aucune géométrie recalculée, aucune API Open Data au runtime.
Les couleurs sont lues par `getComputedStyle` sur les jetons (un canvas ne résout pas une propriété
personnalisée), les polices attendues par `document.fonts.load`, et le SVG de la carte est écrit en
attributs de présentation, sans classe Tailwind.

**Le partage est progressif.** `navigator.canShare({ files })` puis `navigator.share` ; à défaut,
téléchargement du PNG et copie de l'invitation. Un `AbortError` est une annulation, jamais une erreur
affichée. L'invitation ne porte que le pseudo, les compteurs et l'URL : jamais le courriel, le solde,
un identifiant de carte, `grid` ni `treasure_index`, et un pseudo qui contient `@` n'est pas rendu.

**La carte a demandé deux reprises visuelles.** Le premier rendu laissait la France presque noire :
les départements non possédés passent de 0,16–0,48 à 0,42–0,70 d'opacité, et la possession reste
dorée. La seconde a retiré la silhouette de secours (`france-outline.ts`, une esquisse volontairement
approximative) que la première reprise avait posée sous les tracés : superposée aux `path_d` importés,
elle se décalait et faisait apparaître une France fantôme autour des zones détenues. Elle ne sert
plus que de **repli** quand aucun tracé n'existe, comme dans la salle ; la France est formée par les
départements eux-mêmes. Une preuve à taille réelle a été composée avec le
référentiel complet et les 333 cartes du compte de dev, via une interception des deux routes dans le
banc : `.docs/sessions/partage-atlas/captures/carte-reference-complete.png` et
`statistiques-reference-complete.png`. Elle a aussi révélé « 1 Régions » (accord corrigé) et des noms
de région tronqués (colonne élargie à 235 px, police 17 px).

**Défaut ancien trouvé par la suite complète (règle 9).** Le premier banc a laissé tomber deux cas de
`market-sell.spec.ts` : le compte portait **deux** `E2E-C-RARE-0`, l'une du combo (`REWARD`), l'autre
tirée par un ticket (`TICKET`). Le test supposait la commune unique, ce que la règle du jeu
n'interdit pas. Les deux cas lisent maintenant le compte du tiroir et vérifient qu'une vente en
retire exactement une ; un cas neuf sème une seconde copie et prouve la branche. Aucune assertion
n'a été effacée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 409 fichiers, typecheck, base,
**759 spécifications** sur 44 fichiers, 0 échec (5 097 `expect()`), p95 du résumé d'Atlas **21,9 ms**
pour 200 ms. Banc E2E complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) :
**164 cas, 0 échec** — `chromium` 107, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25 — dont 6 cas neufs de
partage (modale, PNG 1080 × 1350 des deux images, compteurs réels, partage natif simulé, annulation
silencieuse, 390 px) et le cas de régression du marché. Les cas du partage ont été rejoués
`--repeat-each=2` : 12 passages, 0 instable.

**Captures relues (règle 10).** Dans `.docs/sessions/partage-atlas/captures/` :
`carte-reference-complete.png`, `statistiques-reference-complete.png`, `modale-carte-1280.png`,
`modale-statistiques-1280.png`, `modale-390.png`. La carte complète montre la France, la possession
en or et les cinq encarts d'outre-mer ; les statistiques montrent les quatre tuiles, les 18 régions
et leurs barres sans troncature ; à 390 px, les onglets passent sur deux lignes sans débordement.

### 2026-12-04 — La fonte élève l'emplacement du tableau

Branche `feat/v2-45-fonte-eleve-tableau`, partie de `main` (`202a4f8`), qui porte tout le travail
v2 : `v2` local est 21 commits derrière et 0 devant, donc partir de `v2` aurait ressuscité un état
ancien. Rien n'est commité ; le découpage appartient au titulaire.

**Le diagnostic a corrigé la prémisse.** Le code ne verrouille pas les cartes d'un tableau
(`locked` reste réservé à la vente) : c'est **L'Atelier seul** qui les refusait, et le marché comme
le troc ne vérifient pas l'appartenance à un tableau. Le défaut était donc double — la fonte
bloquée, et une carte de tableau vendable qui laisse `tableaux.score` figé. La phase corrige le
premier, pas le second, sur décision explicite.

**La règle livrée.** Une copie posée dans un tableau est libre. La carte produite a la même
catégorie et le même `ref_code` que les trois copies consommées : elle reprend l'emplacement dans
tous les tableaux **du joueur** qui la citaient, `tableaux.score` est réécrit par `evaluateTableau`
dans la transaction, la composition élevée est réenregistrée et hérite de `last_crowned_period` —
sinon une fonte permettrait de rejouer le combo sans attendre `S+2`. Un tableau d'une **semaine
close** est réglé (`settleWeek`) avant la réécriture : le versement est figé, la liste historique
se relit depuis `tableaux.score`.

**Défaut trouvé par la spec.** `settleWeek(trx, …)` promettait d'exécuter en ligne dans une
transaction existante ; son garde `exec instanceof Kysely` est vrai pour un `Transaction` (Kysely
0.29 la fait hériter de `Kysely`), donc il lançait une transaction imbriquée que Kysely refuse. Le
cas de la semaine close l'a vu rouge en `500`. Le garde lit désormais `!exec.isTransaction`.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 403 fichiers, typecheck, base,
**740 spécifications** sur 43 fichiers, 0 échec (4 961 `expect()`), p95 du résumé d'Atlas **14,8 ms**
pour un seuil de 200 ms. Un premier passage a laissé l'étape 5 expirer à 30 s — le défaut de
contention déjà consigné : le test rejoué seul mesure **74,2 ms**. Banc E2E complet sur base neuve
(`down -v`, `up -d --build`, `run --rm playwright`) : **157 cas, 0 échec, 0 instable** — `chromium`
100, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25, dont le cas neuf « la fonte élève la carte d'un
tableau ».

**Vérifié dans un navigateur (règle 10).** `packages/e2e/test-results/atelier-tableau-eleve.png`,
prise par le cas neuf après la fonte à 1280 px : la règle dit qu'une copie de tableau est
consommable, le bandeau `role="status"` annonce « Fusion réussie : une carte Épique de Commune E2E
RARE 1, 1 700 pts dont 450 de fonte. » puis « **1 tableau mis à jour · 750 → 1 700 pts** », et la
grappe suivante reste lisible. La mise en page ne bouge pas ; aucun texte sous 10 px.

**Écarts consignés.** La liste historique d'une semaine close peut montrer la carte élevée alors
que son versement est figé, parce que `loadPalmares` recalcule chaque semaine depuis
`tableaux.score` et ne lit jamais `palmares_settlements.winners`. Le cas de spec de la semaine
close prouve que le règlement est écrit **avant** la réécriture. Enfin, une fonte ne touche que les
tableaux du joueur : la carte d'un tiers (après une vente) reste le trou de `on delete set null`.

### 2026-12-03 — Phase 44, Le Palmarès compétitif (lots 1 à 6)

Branche `feat/v2-44-palmares-competitif`, partie de `v2`. Six lots, une migration
(`0025_palmares_competitif`), aucune modification de `main`. Le lot 6 clôt la phase par le banc E2E
et la mesure ; les cinq premiers ont écrit le contrat, le domaine, la migration, l'API et le web.

**Ce que la phase livre.** Le Palmarès à deux onglets (`?period=week|day`) : la semaine classe **une
entrée par joueur** (son meilleur tableau éligible), le jour rend **tous les ex æquo** du sommet avec
leur planche. Une composition couronnée est inéligible en `S` et `S+1`, de retour en `S+2`, et la
couronne est **personnelle** (`(user_id, signature)`). Le règlement est idempotent
(`palmares_settlements`, `currency_ledger_palmares_uniq`) et paie 60/30/10 écus, 3 et 1 charges
bonus, 10 écus par premier du jour ; `PALMARES_PAYOUTS_ENABLED = false` garde les badges et coupe
écus et charges. Les badges or/argent/bronze sont posés sur l'objet (tableau ou carte), survivent à
sa suppression et vivent sur Le Palmarès, Le Cartel, Le Compte et La Vitrine — **jamais** dans une
planche compacte. Le carnet gagne un second seau (`bonus_charges`) hors plafond, hors régénération,
consommé en premier, et La Sonnette ne sonne plus sur un carnet qui peut encore gratter.

**Le lot 6.** `packages/e2e/fixtures/palmares-fixture.ts` sème un podium de semaine déjà réglé
(trois joueurs stables, tableaux, badges, grand-livre, règlement) et une égalité au sommet du jour,
en SQL, après le référentiel — suppression ciblée de ses seuls identifiants, aucun `TRUNCATE`.
`packages/e2e/tests/palmares-competitif.spec.ts` couvre les deux onglets (URL et retour arrière), le
podium et l'entrée unique, l'ex æquo du jour (deux planches, budget de 18 nœuds), le badge sur La
Vitrine et son absence de toute planche compacte, la modification (`PATCH`, `/tableaux/candidates`
observé, score refigé) puis la suppression confirmée avec un badge qui survit, la composition
couronnée qui affiche `retryFromPeriod` tel quel, et le seau bonus (distinct, sans compte à rebours,
consommé avant).

**Trois cas de banc réécrits, aucun relâché.** `charges.spec.ts` reçoit `bonusCharges: 0` dans ses
mocks (le second seau les rendait faux, sans toucher une assertion) ; `palmares.spec.ts` passe de
« deux tableaux, deux rangs » à « une entrée par joueur » en conservant la stabilité, le score figé,
le cartel et les règles de lien ; `core-loop.spec.ts` ouvre une case **révélée** (le tirage décidait
du résultat : une case voilée ou un Belvédère ne portent pas le titre attendu).

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 402 fichiers, typecheck six
workspaces, base de test 25 migrations, **730 spécifications** sur 43 fichiers (0 échec, 4 863
`expect()`), p95 du résumé d'Atlas **21,2 ms** pour un seuil de 200 ms. Banc E2E complet sur base
neuve (`down -v` puis `up -d --build`) : **155 cas, 0 échec, 0 instable** — `chromium` 98, `pwa` 7,
`Pixel 7` 25, `iPhone 13` 25. Le service `seed` rejoué une seconde fois ne duplique rien (3 joueurs,
3 tableaux, 3 badges, 3 lignes de grand-livre, 14 cartes, 2 tickets, 2 révélations, 2 règlements).

**Écarts assumés.** Les scores du podium sont semés au-dessus du plafond réel (72 000 / 71 000 /
70 000 pour ≈ 68 600) afin que le podium ne dépende pas des tableaux que le banc soumet lui-même.
Le règlement semé est écrit directement dans `palmares_settlements` : le cas prouve la lecture d'un
podium payé, pas le battement de l'ordonnanceur (verrouillé par `packages/spec`). Le badge ne descend
pas dans les listes de planches (la Rue est à 18 nœuds). La boutique est déjà fermée : aucune
récompense du Palmarès ne dépend d'un achat.

**Défaut consigné, non corrigé (hors périmètre du lot 6).** L'en-tête du jour dit « N joueurs au
sommet » alors que `total` compte **tous** les joueurs ayant gratté aujourd'hui : mesuré `total = 5`
pour `items = 2`. L'expression fautive vit dans `apps/web` (`palmaresDayCountLabel(palmares.total)`),
interdit à ce lot ; le cas E2E n'asserte donc pas cette égalité et le défaut est écrit dans
`review.md` plutôt que masqué.

**Captures relues (règle 10)**, dans `.docs/sessions/palmares-competitif/captures/` :
`palmares-semaine-1280.png`, `palmares-semaine-390.png`, `palmares-jour-1280.png`,
`vitrine-badge-1280.png`, `carnet-bonus-1280.png`. Le podium à trois métaux, la colonne mobile sans
débordement, les deux ex æquo à 3 600 pts avec leur planche, « Or · S49 2026 » sur la vitrine sans
badge dans les planches, et le carnet « 24 charges au total » + « 2 charges bonus » sans compte à
rebours se lisent sur les images. `palmares-jour-1280.png` est aussi ce qui a révélé le défaut
ci-dessus.

**Suite.** La phase est complète sur sa branche, non fusionnée ; la PR de phase appartient au
lanceur, qui accumule la vague.

### 2026-12-01 — Le toucher répond

Branche `feat/mobile-press`, partie de `feat/v2-atelier` (`73471e6`). Rien n'est commité : le
découpage appartient au titulaire. Demande de départ : « ajouter des micro-interactions »,
précisée sur mobile.

**Le défaut n'était pas un manque d'animation, c'était un vocabulaire inaudible.** L'audit a
trouvé **une seule** occurrence d'état d'appui dans tout `apps/web/src` (`active:translate-y-px`,
`button-classes.ts:11`) et, partout ailleurs, des `hover:` — qui ne se déclenchent jamais au
doigt. Onglets de la barre basse, lignes et pied de la feuille « Plus », rail, planches : un appui
ne rendait donc **aucun retour** avant que la navigation ne change l'écran. **Une erreur de diagnostic, corrigée par la capture.** J'avais conclu que le solde d'écus n'avait
aucune surface mobile, parce qu'il n'apparaît dans `sidebar.tsx` que sous `hidden md:flex`. C'est
faux : `app-shell.tsx:32` le rend dans l'en-tête mobile (`priceLabel(user.currency ?? 0)`), et la
capture de la feuille « Plus » à 390 px affiche bien « 0 écus » en haut à droite. Le solde est donc
un moment d'engagement **atteignable au téléphone** ; il n'a simplement pas été traité dans cette
tranche, faute de temps, et non faute de surface. C'est la prochaine micro-interaction évidente —
et la relecture visuelle est ce qui a rattrapé la conclusion, pas le raisonnement.

**Un seul propriétaire pour l'appui.** `.press` vit dans `@layer utilities` de `styles.css` :
`transform 120 ms var(--ease-cabinet)` et `scale(0.985)` sur `:active`. Elle remplace
`transition-colors duration-150` sur les éléments qui la reçoivent, donc elle transitionne aussi
`background-color`, `border-color` et `color` à 150 ms linear — un sur-ensemble de la doctrine
§10, et non un écart : sans cela, les fondus de survol de « Sortir », « Mon compte » et de la
fermeture auraient disparu. Elle est appliquée aux deux onglets de `bottom-tab-bar.tsx`, aux
lignes, au pied et à la fermeture de `more-sheet.tsx`, aux cinq éléments de `sidebar.tsx`. Le
bouton de fermeture de la feuille, qui était `px-2 py-1` avec une encre de 9 px, passe à
`min-h-11 min-w-11` : la cible devient 44 px, l'encre reste petite.

**Le survol tactile des planches était un vrai défaut, pas un manque.** `.exhibit:hover` n'était
pas protégé : sur un écran tactile, un appui laissait la carte **levée de 3 px**, de façon
collante. Le bloc est désormais sous `@media (hover: hover) and (pointer: fine)`, et
`.exhibit:active` s'enfonce (`translateY(-1px) scale(0.985)`) — avec
`transition-duration: 120ms`, parce que les 320 ms du survol sont un soulèvement, pas un appui.
`card-link.tsx` a été **laissé sans** `press` : la planche porte déjà son état, et deux
`scale(0.985)` se composaient en ≈ 0,97.

**La charge qui part.** `charges-meter.tsx` gagne une extinction d'un seul coup quand `charges`
**diminue** (jamais sur une hausse, jamais sur un refetch à valeur identique) : une `ref` de la
valeur précédente, un effet dépendant de `[charges]`, un minuteur de 260 ms nettoyé au démontage.
Le point de conception qui a demandé une reprise : `animation-fill-mode: backwards` avec des
images clés `opacity 0.35 → 1`, de sorte que **l'état final est l'état de repos**. Un premier jet
en `both` obligeait à poser `opacity-[0.35]` au repos sur les puces dépensées — il assombrissait
un composant qu'on ne demandait pas à redessiner — et retirer la classe au bout du minuteur
produisait sinon un saut. Sous `prefers-reduced-motion`, `transform: none` et `animation: none` :
le retour subsiste par le seul changement de fond, instantané.

**Un échec ancien, corrigé plutôt que toléré (règle 9).** La passe complète du banc a laissé
tomber *« une case révélée affiche nom, rareté et score sans chevauchement »* : le score débordait
de **12,5 px** sous la case. Le cas est dépendant du tirage (la catégorie de la carte révélée
varie), ce qui explique qu'il passait seul et tombait en série. Mesuré aux dimensions réelles de
la case (planche 62 px de large, 77 px de contenu) : **Région 0, Commune 0, Rue 0, Département
20 px** de débordement. La cause n'est pas le `CraftSeal` — les fixtures sont `TICKET`, le pied
mesure 17,4 px avec ou sans sceau — mais **l'écu du Département** : 18 (en-tête) + 34 (écu) +
22 (nom sur deux lignes) + 17,4 (pied) = 97 px dans 77 px.

Le correctif déplace la géométrie de l'écu dans `.plate-ecu` (`styles.css`, `@layer components`,
parce qu'un `flex` d'`@layer utilities` écraserait le `display: none`) et l'efface sous
`@container (max-width: 80px)`. **Le seuil n'est pas 110 px**, et c'est le piège : une planche de
120 px (La Planche, Le Cadastre) n'expose que **110 px** de conteneur à cause de son cadre de 3 px
et de son filet de rareté, si bien qu'un seuil de 110 px tuait l'écu partout, y compris là où il
tient. Le compte de nœuds est inchangé — le nœud reste, seul `display` bascule — donc le budget de
18 tient par construction, et il a été **re-mesuré**, pas supposé. `.docs/01-architecture.md` §4.9
remplace la phrase « le plancher de l'écu descend de 46 à 34 px », qui décrivait une correction
qui ne suffisait pas.

**Décision assumée :** la case garde l'écu **absent** sous 80 px plutôt qu'un écu rétréci,
parce que le nom, le score et le sceau de rareté sont la lecture d'identité et que l'écu, lui,
répète un code déjà porté par le pied. Le cas E2E n'a **pas** été rendu déterministe : le
correctif vaut pour les quatre catégories, ce qui est plus fort qu'une fixture figée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base de test,
**635 spécifications** sur 36 fichiers, 0 échec, p95 du résumé d'Atlas à **28,7 ms** pour un seuil
de 200 ms (32,2 ms au premier passage, avant le correctif de l'écu — la porte a été rejouée sur
l'état final, pas reprise d'un état intermédiaire). Deux cas neufs dans `packages/e2e/tests/mobile.spec.ts` (« un appui sur un onglet rend
un retour » : `transform` non nul à l'appui, `none` au relâchement, URL inchangée ; « sous
mouvement réduit, l'appui ne translate pas » : `transform: none` et fond modifié), verts sur
`Pixel 7` et `iPhone 13`. `design-system.spec.ts` **14/14**, dont le budget de 18 nœuds par planche
et l'invariant `main` sans transform après l'entrée en salle — celui que le `scale` de `.press`
aurait pu casser. Le cas du débordement, rejoué `--repeat-each=3` sur les deux projets mobiles :
**6/6**. `DESIGN_SYSTEM.md` §10 gagne un paragraphe sur le retour d'appui et sur la règle
`@media (hover: hover)` ; aucune renumérotation.

**Vérifié dans un navigateur (règle 10).** Cinq captures à 390 px, relues, pas seulement
assertées. `press-rest.png` et `press-active.png`, même cadrage sur `nav[aria-label="Salles du
cabinet"]` : au repos la barre est d'un seul tenant ; pendant l'appui, l'onglet « Cadastre » porte
une dalle sombre (`active:bg-cabinet-sunk`) et s'enfonce légèrement — le retour se lit, il n'est
pas confondu avec l'état actif, qui reste l'onglet « Relevé » souligné de laiton. C'est exactement
ce qui manquait. `sheet-390.png` montre la feuille à 390 px : les neuf salles, le pied « Mon
compte » et le bouton « Fermer » dont la boîte fait désormais 44 px sans grossir l'encre.
`cadastre-390.png` cadre une planche Rue de 120 px : en-tête, « Spécimen », nom, « Occurrences »,
« 100 PTS » et le sceau tiennent, aucun texte ne tombe sous 10 px, rien ne déborde.
`releve-390.png` est en place pour le carnet de charges.

**Banc complet :** **149 cas passés, 0 échec, 0 instable** — dont les deux cas qui vacillaient les
sessions précédentes (« market — un double-appui n'achète qu'une fois » et « une case révélée
affiche nom, rareté et score sans chevauchement »), et les deux cas neufs sur les deux projets
mobiles.

### 2026-12-01 — L'Atelier, la salle de la fonte

Branche `feat/v2-atelier`, partie de `main` (`3ba108d`). Le choix de la base n'était pas
théorique : `v2` était **21 commits derrière `main` et 0 devant** (`main..v2` vide), donc partir de
`v2` aurait ressuscité un état ancien. Rien n'est commité : le découpage est proposé, pas imposé.

**La phase 41 est rouverte comme salle, pas comme panneau** — c'est le motif exact de son retrait
du 2026-11-25. La conception vit dans `.docs/11-atelier.md`, le découpage dans
`.docs/12-plan-atelier.md`, et les deux sont écrits avant le code. Cinq arbitrages la distinguent de
la phase 41 : la **salle** `/atelier` et son lien depuis Le Cadastre ; le **score du barème plus un
bonus de fonte** ; la consommation de **trois copies exactement** au lieu de tout le groupe ; les
copies **engagées écartées** au lieu du groupe bloqué ; une **marque visuelle** sur les cartes
produites.

**Le score est le seul point qui a demandé une démonstration.** La formule est
`EDITION_SCORE[cible] + round(0,6 × moyenne des scores consommés)`, et le 0,6 n'est pas un goût :
la fenêtre utile est `(0,556 ; 0,600]`. En dessous de 0,556, une fonte `COMMUNE → INHABITUELLE`
d'une commune de 999 hab. (900 pts) rendrait moins que chacune des copies détruites ; au-dessus de
0,600, une fonte `ÉPIQUE → LÉGENDAIRE` d'une commune de 99 999 hab. (2 500 pts) dépasserait le
barème Mythique. 0,6 est la seule valeur ronde de l'intervalle, et le test de propriété le vérifie
sur les quatre bandes de score réalistes, pas sur quatre exemples choisis à la main.

L'objection de la « carte chimère » est tombée sur un fait : **le jeu produit déjà des cartes hors
référentiel depuis toujours**, et `resolveCardMeta` recalcule même le score à la nouvelle rareté
pour une région ou un département après un bonus de rénovation. L'écart restant — une commune
fondue vaut le barème de son palier, une commune rénovée garde le score de son lieu — est assumé et
écrit : *la rénovation change l'édition d'une carte, l'Atelier crée une carte*.

**Les copies engagées ne bloquent plus le groupe.** L'ancienne règle refusait tout groupe touché
par un tableau, alors que `.docs/01-architecture.md` §2.5 dit qu'une carte peut appartenir à autant
de tableaux que le joueur le souhaite. Le serveur prend désormais les **trois copies libres les
plus anciennes** et n'échoue que s'il n'en trouve pas trois ; une copie en vente, en troc ou posée
dans une planche est écartée, jamais détruite.

**Le sceau de fonte coûte un nœud.** Le premier jet était un filet de laiton et son rivet, en
pseudo-élément, plus des mentions textuelles dans l'en-tête et la ligne éditoriale du Cartel :
**zéro nœud**, et un premier défaut trouvé en relisant le CSS — le filet occupait les deux
pseudo-éléments et **éteignait le cône de lumière** de la planche exposée. Le titulaire a renversé
la décision : une carte fondue doit rester **identique à une carte normale, à un sceau près**. Le
filet, le rivet et les mentions sont donc supprimés, remplacés par un `CraftSeal` — une pastille de
cire d'oxyde et son hexagone de vélin, `role="img"` et `aria-label="Fondue à l’Atelier"` —, posé
dans le pied des quatre planches compactes et du Cartel, avant le sceau de rareté, et en absolu sur
la vignette `decorative`. L'hexagone est un `::before` : la pastille seule coûte **un** nœud. La
planche Rue était déjà à 17 sans lui et serait montée à 19 ; le filet sous son nom est donc passé
en `::after` (`.name-block`), ce qui rend exactement le nœud que le sceau consomme. Mesuré
(racine incluse, internes `<svg>` exclus, blason compris) : Région 16 → 17, Département 17 → 18,
Commune 16 → 17, **Rue 17 → 18**.

**Un défaut ancien corrigé au passage, sur la règle 9.** Sur la base de développement,
`ref-integrity.spec.ts` expirait : `orphan_user_cards()` comparait `o.id::text` côté référentiel,
ce qui interdisait la clé primaire de `ref_odonymes` — **25,5 s** sur 1 017 779 odonymes. La
migration `0024_orphan_scan` remplace la fonction par un comparateur numérique gardé
(`^[0-9]{1,18}$` puis `o.id = uc.ref_code::bigint`, dans un `case` pour que la conversion ne soit
jamais évaluée sur une référence non numérique). Mesuré : **5,0 ms**, en `Index Only Scan`.

**Mesuré dans Docker.** `typecheck` et `lint` verts ; lots A et B : **31 spécifications**
(15 pures, sans base, et 16 d'intégration) ; suite complète **637 pass / 0 fail** sur la base de
développement comme sur une base neuve. Banc E2E complet, base neuve : **145 cas, 0 échec, 0
instable, 0 ignoré** (137 auparavant, plus 5 cas d'Atelier, 2 mobiles et 1 de design system). Le
budget de 18 nœuds par planche reste asserté **sans avoir été touché** : le nouveau cas vérifie en
plus que la planche fondue porte un `[role="img"]` nommé, que son hexagone est un `::before` (avec
`clip-path`), qu'une planche ordinaire n'en porte aucun, et il mesure lui-même le budget de la
planche fondue — Rue à **18 nœuds**, la limite exacte.
Captures : `packages/e2e/test-results/atelier-1280.png` et `atelier-390.png`, relues — le rivet se
lit, rien ne déborde à 390 px, et une grappe incomplète n'offre pas d'action.

**Écarts consignés.** La marque ne suit pas encore `source` dans Le Comptoir, La Planche, Le
Palmarès ni La Vitrine : ces contrats ne le rendent pas, et l'ajouter aurait élargi la phase à
quatre schémas de réponse — le Cartel, atteignable depuis chacune de ces listes, porte la mention
écrite. Les références E2E `E2E-C-RARE-2` à `-5` n'ont pas de ligne `ref_communes` : la salle les
rend sans nom, ce qui prouve au passage qu'elle tient sur des cartes hors référentiel (BUG-002).
Enfin la commande du banc est `npx --no-install playwright test` et non `playwright test` : le
service n'a pas `node_modules/.bin` dans son `PATH`, aucun fichier n'a été modifié pour autant.

### 2026-12-01 — « Mon compte » atteignable depuis le téléphone

Branche `fix/mobile-compte`, partie de `main` (`cc43b60`). Le défaut n'était pas un écran cassé
mais une **porte absente** : sur un téléphone, `/compte` n'était atteignable par aucune
affordance. Le seul lien de l'application vivait dans le pied du rail (`sidebar.tsx`), et ce pied
est rendu sous `hidden … md:flex` — masqué exactement là où il aurait servi. La feuille « Plus »
(`more-sheet.tsx`), seule porte mobile vers les salles secondaires, n'itérait que
`SECONDARY_NAV`, où `/compte` n'a jamais figuré. Un `grep` le confirmait : **un seul**
`to="/compte"` dans `apps/web/src`, dans un conteneur masqué sous `md`. Le compte existait, la
route existait, il manquait le chemin.

**Le compte n'est pas une salle, et c'est ce qui décide de l'emplacement.** `SECONDARY_NAV` et
`SalonPath` décrivent des salles : un titre de salon, une entrée de liste, une notion de salle
courante. Le compte n'en est pas une — pas de titre, pas de nav-item, aucune raison d'entrer dans
l'énumération des salles. Le titulaire a donc tranché pour un **lien en pied de feuille**, séparé
de la liste par un filet, là où le rail de bureau place déjà le sien ; pas une entrée de liste de
plus, qui aurait mélangé deux vocabulaires et laissé croire que le compte est une salle
secondaire.

**Le correctif.** `nav-items.ts` gagne `ACCOUNT_NAV = { to: '/compte', label: 'Mon compte' }` —
seul endroit du libellé, désormais consommé par les deux pieds — et `isAccountPath`, appelée en
tête de `isSecondaryRoom` pour que `/compte` sache qu'il a été atteint depuis la feuille : c'est
ce qui allume le contrôle « Plus ». `more-sheet.tsx` rend le lien **hors de l'`<ul>`**, en pied,
avec `aria-current="page"`, fermeture au clic et `min-h-[44px]` ; l'`<ul>` reçoit
`min-h-0 flex-1 overflow-y-auto` pour que le pied ne pousse jamais la liste hors du
`max-h-[76vh]` de la feuille. `sidebar.tsx` consomme `ACCOUNT_NAV` au lieu de ses littéraux :
rendu identique.

**Un premier jet à 9 px, corrigé comme illisible.** La première version avait copié le pied du
rail — mono, `text-[9px]`, majuscules espacées — dans la feuille. À 9 px sur un téléphone, ce
n'est plus une affordance, c'est un filet de poussière : le lien passe donc à **13,5 px** et à
l'encre des entrées de la même feuille (`text-vellum/70`, `text-brass` quand il est la page
courante). Le compromis est assumé : la symétrie avec le rail perd contre la lisibilité dans une
feuille qui s'ouvre au pouce.

`DESIGN_SYSTEM.md` §9.2 gagne **une phrase** sur ce pied, et son pendant à §9.1 : le compte
n'entre pas dans `SECONDARY_NAV`, donc il ne doit pas se lire comme une salle.

**La preuve est un cas E2E, pas une capture.** `packages/e2e/tests/mobile.spec.ts` —
« mobile — “Mon compte” est atteint depuis le pied de la feuille » : il ouvre la feuille par
`openMoreSheet`, asserte le lien visible et sa cible tactile à 44 px au moins, clique, vérifie
l'URL `/compte`, le `h1` « Mon compte », la feuille refermée et le contrôle « Plus » actif. Il
tourne sur les deux projets mobiles du banc, `Pixel 7` et `iPhone 13`.

**Mesuré dans Docker sur `main`**, pas hérité de la mesure faite sur `v2` : la base porte la
régénération à vingt minutes, le compte est donc rejoué sur cet arbre. `ci:check` vert aux cinq
étapes — lint, typecheck, base de test, **604 spécifications** sur 34 fichiers, 0 échec — et p95
du résumé d'Atlas à **20,0 ms** pour un seuil de 200 ms. Banc E2E complet sur base neuve
(`down -v`, `up -d --build`, `run --rm playwright`, `down -v`) : **137 cas**, dont **136 passés
du premier coup** et `seo.spec.ts` (« I-005 », deux salles publiques portent des titres
différents) **instable une fois, repassé au retry** — l'instabilité déjà consignée les 26 et
27 novembre, et non une régression : aucune métadonnée de salle n'a été touchée ici. Le cas neuf
est vert sur les deux projets mobiles, `Pixel 7` et `iPhone 13`, vérifié par un second passage
ciblé (`playwright test mobile.spec.ts --grep "Mon compte"` : 2 passed).

### 2026-12-01 — Une charge toutes les vingt minutes

Branche `chore/regen-20min`, partie de `main` (`fb8636a`). `v2` est en retard sur `main`, donc
`main` est la bonne base pour ce correctif de règle. Rien n'est commité : le porteur se charge du
découpage.

**Décision produit, pas ajustement de test.** Le porteur a ramené le délai de régénération d'une
charge de ticket de trente à vingt minutes. La règle change, donc les fichiers qui la portent
changent — y compris `packages/spec`. C'est un changement de règle assumé : aucune assertion n'a
été neutralisée, aucun cas n'a été passé en `skip`, et pas une ligne n'a été réécrite « pour faire
passer » quoi que ce soit.

**La valeur reste dans `game_config`.** `0009_scratch_charges.ts` sème `1800000` et **reste
intacte** : une migration livrée ne se réécrit jamais. `0023_scratch_regen.ts` ajoute un `UPDATE`
de `SCRATCH_REGEN_MS` à `'1200000'::jsonb` (et `down` remet `'1800000'`), enregistré dans
`packages/db/src/migrator.ts`. Un `UPDATE` sur une clé absente ne fait rien : la migration ne peut
pas réintroduire une config manquante, et `services/config.ts` continue de lever
`503 GAME_CONFIG_MISSING` s'il la lit absente. Aucun code métier ne portait la constante (vérifié :
`services/charges.ts` et `services/config.ts` ne contiennent aucune durée en dur).

**Ce qui a suivi la règle.** `packages/spec/src/charges.spec.ts` (`REGEN` et deux littéraux des
`expect` de `GET /charges`), `packages/spec/src/push.spec.ts` (le `REGEN` des fixtures),
`packages/e2e/tests/charges.spec.ts` (les deux mocks de route **et** l'assertion de compte à
rebours `/29:5\d|30:00/` → `/19:5\d|20:00/`, qui dérivait du délai sans citer la constante),
`apps/web/src/content/home.ts` (« toutes les trente minutes » → « toutes les vingt minutes », deux
textes). Documentation : `.docs/01-architecture.md` §2.6, `.docs/02-database.md` §4.1 et le tableau
de statut §2, `ROADMAP.md`. `.docs/08-journal.md`, `.docs/sessions/**` et
`scripts/agents/prompts/**` restent tels quels : ils décrivent le passé.

**Mesuré, dans Docker.** `db:migrate` applique `0023_scratch_regen`, et la base rend
`SCRATCH_REGEN_MS | 1200000`. Une seconde exécution de `db:migrate` n'applique rien (Kysely la sait
déjà passée) et le rejeu direct de l'`UPDATE` donne `UPDATE 1` pour la même valeur : l'idempotence
est vérifiée, pas supposée. `ci:check` vert aux cinq étapes — lint, typecheck, base de test
(**23 migrations, dans l'ordre**), **604 spécifications** sur 34 fichiers, 0 échec, et mesure de
charge du résumé d'Atlas à **22,3 ms**, **12,5 ms** et **17,4 ms** sur trois passages pour un seuil
de 200 ms.
Banc E2E complet, base remise à zéro (`down -v` puis `up -d --build`) : **135 cas, 0 échec**.

**Un faux positif à consigner.** Un premier passage du banc, joué sur une base E2E **réutilisée**
sans `down -v`, a fait tomber `market-sell.spec.ts` deux fois : le tiroir trouvait **deux**
`E2E-C-RARE-0` au lieu d'une, reste d'un passage précédent. Sur la base neuve, les 135 cas passent.

### 2026-11-27 — Le Cadastre se trie sur mobile

Hotfix web, branche `main`. Le Cadastre masquait son `<thead>` sous `md` et toutes les
cellules au-delà de la première : sur un téléphone, aucun en-tête à cliquer, donc **aucun
tri**, alors que la colonne « Exemplaires » existait au bureau et que la ligne de
métadonnées mobile affichait déjà « N exemplaires ». Le tri manquait, pas la donnée.

**Un contrôle, pas un filtre.** Le correctif ajoute un `<select>` « Trier par » rendu
seulement sous `md` (`md:hidden`), posé **au-dessus** du `<table>` — jamais dedans — et
piloté par le `SortingState` unique de `CollectionTable`, dans les deux sens : `sorting`
nourrit la valeur, la valeur nourrit `setSorting`. Le bureau garde ses en-têtes cliquables
comme seul point d'entrée ; le select y est masqué, donc aucun doublon. Un `<label htmlFor>`
visible accompagne le champ, cible de 44 px (`min-h-11`), jetons de la barre d'instruments
(`bg-cabinet-sunk`, `border-veil`, `text-vellum`) : aucune couleur littérale, aucun effet.

**Le contrat d'URL n'a pas bougé.** `collection-search.ts` et
`packages/spec/src/collection-search.spec.ts` sont intacts : le tri reste un état local,
comme le tri d'en-tête qu'il double. Les deux conversions pures vivent dans
`apps/web/src/lib/collection-sort.ts` (`sortingToValue`, `valueToSorting`) et lisent la
liste du menu dans `apps/web/src/content/collection.ts` (`COLLECTION_SORT`), source unique
des valeurs : une valeur inconnue retombe sur l'ordre d'origine, jamais sur un identifiant
de colonne inventé. Neuf cas neufs dans `packages/spec/src/collection-sort.spec.ts`.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes : lint, typecheck, base de test,
**604 spécifications** (34 fichiers, 0 échec), mesure de charge p95 **14,6 ms** pour un
seuil de 200 ms. Le premier passage, banc E2E encore debout, a mesuré p95 **888,5 ms** et
échoué : c'est la contention déjà consignée (« Ce qui reste » §5), et le passage refait
banc arrêté est vert. Banc E2E : `cadastre.spec.ts` **13 cas verts** sur `chromium` — le banc
n'a pas de projet mobile pour ce fichier (`testMatch: /mobile\.spec\.ts/`), le cas neuf
force donc un viewport de 390 px, comme son voisin ; le nom exact est « cadastre — le tri
par exemplaires est atteignable sur mobile ». Il constate le select visible et le `<thead>`
masqué, choisit « Exemplaires (décroissant) », lit les libellés « N exemplaires » des seules
lignes montées et asserte une suite non croissante contenant au moins un groupe > 1, sans
débordement horizontal, puis que le select est masqué à 1 280 px. Banc complet :
**134 cas verts**, plus `seo.spec.ts` (« deux salles publiques portent des titres
différents ») instable une fois et repassé au retry — instabilité déjà consignée le
26 novembre, aucune métadonnée touchée ici.

`DESIGN_SYSTEM.md` §8.2 gagne **une phrase** sur le mobile. Aucune migration, donc
`.docs/02-database.md` est inchangé. Rien n'est commité, sur demande explicite du titulaire.

### 2026-11-26 — Le Palmarès montre les planches de ses tableaux (hotfix sur `main`)

La salle listait les quatre lieux d'un tableau classé en texte (« Région — Île-de-France »…),
seule information qu'un contrat ne rendant que `{ cardId, category, nom }` permettait d'écrire.
Elle rend désormais les **cartes elles-mêmes**, comme Le Cadastre et La Planche.

`GET /api/v1/palmares` enrichit chaque carte de `refCode`, `rarity`, `score`, `blasonUrl` et
`blasonCredit` : `user_cards` est lu avec `rarity` et `score`, et `resolveCardAssets` complète
les blasons **en un appel pour toute la page**. Noms et blasons restent deux lectures agrégées,
jamais une requête par entrée. Aucune migration, aucune formule : le score d'une carte est
celui de `user_cards`, le score du tableau reste `tableaux.score` figé, et le rang reste
l'unique `ORDER BY` serveur.

À l'écran, `PalmaresPlate` rend **la même planche que Le Cadastre** : `variant="compact"`,
`w-[120px]` sur mobile et `md:w-[140px]`, la largeur exacte de `routes/collection.tsx`. Les planches
ne sont donc pas `decorative` — elles portent leur en-tête, leur nom, leur score et leur sceau,
parce que 120 px passent le seuil de 110 px sous lequel `.plate-optional` masque le texte
(`styles.css`). Quatre planches ne tiennent pas sur une ligne de téléphone : elles s'enroulent
deux par deux (`flex flex-wrap gap-3`), et chaque ligne de classement garde sa hauteur de son
contenu. **La règle de visibilité ne bouge pas** : `/cards/:id` répond `CARD_NOT_VISIBLE` sur la
carte d'un tiers, donc seules nos cartes sont liées (`CardLink`), celles d'un autre joueur sont
rendues nues, sans lien. La liste imbriquée de cartes (`<ul><li>`) disparaît : un rang = un `<li>`
de l'`<ol>`, comme avant.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes (lint, typecheck, base de test,
**595 spécifications**, mesure de charge p95 21 ms) ; banc E2E complet : **133 cas verts**, plus
`seo.spec.ts` — « deux salles publiques portent des titres différents » — **instable une fois**
(repassé au retry, puis vert isolément : aucune métadonnée de salle n'a été touchée par ce
changement). Deux captures (1280 px et 390 px) montrent les planches à 140 px et 120 px, sans
débordement horizontal, sans ligne qui déborde de sa boîte et sans planche qui sort de sa ligne
(`scrollHeight` et `getBoundingClientRect` mesurés). Aucune spec, aucun cas E2E n'a été modifié :
le type local de `palmares.spec.ts` ne décrit que les trois champs d'origine et l'E2E ne lit
jamais le contenu des planches, donc l'enrichissement de `cards[]` ne cassait aucune assertion
gelée.

**Données de démonstration.** `scripts/palmares-demo.ts` (nouveau, dev uniquement, aucune
migration) pose quatre joueurs jetables (`demo-palmares-*@hexamap.local`, tableaux préfixés
`Démo — `) et, sur demande, un tableau composé des cartes d'un compte réel :

```sh
docker compose --profile tools run --rm dev bun run scripts/palmares-demo.ts --attach <courriel-ou-pseudo>
docker compose --profile tools run --rm dev bun run scripts/palmares-demo.ts --clear
```

Le script part des communes réelles les plus peuplées qui portent un blason, **lit** la rareté et
le score de la commune et de la rue dans le référentiel, prend le score du tableau dans
`evaluateTableau`, et ne supprime jamais que les lignes qu'il a signées (`--clear` ramène la base
de dev de 8 à 3 tableaux, vérifié). Deux constats de la base de développement, consignés : les
fixtures E2E y ont fuité (BUG-001) et écrasaient le classement par leurs 900 000 hab. — le script
les exclut ; et `commune_odonymes` n'y contient que leurs 60 liens, donc le lien rue ↔ commune est
lu et vaut `false` pour une ville réelle — multiplicateur honnête (×2,5) plutôt qu'un ×5 de
complaisance. Les blasons ne s'affichent pas en dev : le volume `blasons` n'est pas rempli par un
import `--lite`, et `CardBlason` retombe silencieusement sur la vignette de village.

Hotfix laissé sur `main`, **non commité** sur demande explicite du titulaire.

### 2026-11-26 — Le troc devient proposable depuis les amis

Branche `feat/v2-troc-depuis-amis`. Le diagnostic d'abord : `POST /api/v1/trades`
fonctionnait, mais aucun chemin atteignable ne pouvait le nourrir. Le seul bouton
`ProposeTrade` vivait dans Le Cartel, et `GET /cards/:id` ne révèle une carte d'autrui
que si elle est en vente (`locked`) ou déjà engagée dans une offre `PENDING` — exactement
les deux états que `proposeTrade` refuse en `409 CARD_LOCKED` / `409 CARD_ALREADY_IN_TRADE`.
Rester sur sa propre carte rend `400 TRADE_SELF_OFFER`. Les quatre chemins échouaient donc,
et le banc proposait par l'API.

La surface ajoutée est amicale et fermée : `GET /api/v1/trades/friends/:friendId/cards`
ouvre la collection **troquable** d'un ami `ACCEPTED` — `403 FRIEND_REQUIRED` sinon,
`400 FRIEND_SELF` pour soi-même, `404 USER_NOT_FOUND` pour un joueur disparu. Elle exclut
`locked = true` et toute carte citée par une offre `PENDING`, offerte ou demandée (les deux
index partiels rendent tout autre état impossible), et rend au plus 50 cartes triées par
score. `loadFriendTradeCards` réutilise `pairCondition` de `services/friends.ts`,
`resolveCardNoms`/`resolveCardAssets` et `toCard` — aucune résolution de nom dupliquée.
Aucune migration. `proposeTrade` n'est pas touché : la surface respecte ses règles, elle
ne les relâche pas.

Côté navigateur, `ProposeTradeDialog` est exporté et piloté par `open`/`onOpenChange`
(Le Cartel garde son bouton et son wrapper). `FriendTradePanel` s'ajoute à chaque ami
accepté dans `/friends` : il liste les cartes de l'ami (planche `w-14`, nom, rareté, score),
puis ouvre le dialogue de proposition déjà existant pour la carte choisie. La vitrine
publique ne rend rien de tout cela.

Mesuré dans Docker : `ci:check` vert aux cinq étapes, **594 spécifications** (22 dans
`trade.spec.ts`, dont 5 neuves) ; banc E2E, cas du troc rejoué sur le seul projet
`chromium`, 1 passed — la proposition part cette fois du produit (`/friends`, liste de
l'ami, dialogue, propre carte), et l'acceptation déplace toujours les deux cartes.

### 2026-11-26 — Pages légales sans vente, suppression de compte ouverte

Branche `feat/v2-legal-sans-vente`, partie de `v2` (`59e7dce`). Deux demandes du titulaire, une
dans chaque sens : retirer du droit la boutique qui n'existe plus, et rendre effective la
suppression de compte que le droit décrivait déjà.

**Les pages légales ne vendent plus rien.** La boutique est éteinte (`SHOP_ENABLED = false`), la
CGV retirée, l'éditeur non professionnel ; `apps/web/src/content/legal.ts` décrivait pourtant
encore Stripe, des packs d'écus, des factures, un médiateur de la consommation et un achat réservé
aux majeurs. Disparaissent : la clause Stripe du stockage, le bloc « Le paiement », le bloc
« Médiation de la consommation » et sa constante, la conservation décennale des factures
(`L. 123-22`), l'achat de packs dans « Mineurs », la mention de carte bancaire, la conversion des
écus en euros et les pièces comptables. Restent les seules phrases vraies : hébergement OVHcloud,
jeu de divertissement sans gain en argent réel, grand-livre supprimé avec le compte. `LAST_UPDATED`
passe au 26 novembre 2026.

**La suppression de compte n'attend plus un interrupteur.** Le mécanisme existait de bout en bout
(`DELETE /api/v1/account`, `DangerSection`, `capabilities.deletion`) mais restait invisible :
`ACCOUNT_DELETION_ENABLED` valait `false` par défaut, et `.env` ne le posait pas. La condition
documentée — les pages légales publiées — est remplie (`LEGAL_PAGES_ENABLED = true`) : le défaut
passe à `true`, la variable devenant l'échappatoire (`false` referme, `503
ACCOUNT_DELETION_DISABLED`). `packages/spec/src/account.spec.ts` exerce désormais les deux états
**explicitement** (`'false'` au lieu d'une variable absente) et gagne un cas qui verrouille le
défaut ouvert ; aucun cas gelé n'est supprimé. `.docs/05-deploiement.md` §7 suit.

**Mesuré, dans Docker.** `ci:check` vert : **592 spécifications**, 0 échec, mesure de charge
p95 31,7 ms pour un seuil de 200 ms. Banc E2E complet vert : **134 cas**. La revue a corrigé deux
choses que le premier jet laissait : un commentaire qui annonçait `403` là où la route répond
`503`, et deux formulations encore financières (« coordonnée de carte de crédit », « pièces
comptables ») que le grep de la phase n'attrapait pas.

### 2026-11-25 — Le Cadastre s'épure, L'Atelier repart en v3

Branche `feat/v2-cadastre-epure`, partie de `v2` (`f747d98`). Quatre demandes du titulaire,
trois dans Le Cadastre, une qui en sort.

**Le filtre « Département » disparaît.** Il était le seul filtre du Cadastre qui demandait une
donnée serveur : le `<select>` était alimenté par `atlasSummaryQueryOptions()`, donc une requête
`/atlas/summary` était tirée à l'ouverture du panneau pour lister 101 codes. Le retrait emporte
la clé `departement` du contrat d'URL (`CollectionFilters`, `CollectionSearchWire`,
`parseCollectionSearch`, `serializeCollectionSearch`), `isDepartementCode`, `matchesDepartement`
et les trois libellés. Un `?departement=75` qui traîne devient une **clé inconnue** : la
normalisation existante l'écarte et réécrit l'adresse — c'est verrouillé par un cas de spec
(« un code de département entrant n'est plus un filtre ») et par un cas E2E (l'URL revient à
`/collection`, aucune `combobox` « Département », la liste reste entière). **Écart assumé** : le
lien « Voir les cartes au Cadastre » de L'Atlas posait `search={{ departement }}` ; il pose
désormais `search={{ q: code }}`. La recherche par code retrouve le département *et* ses communes
(les codes INSEE sont préfixés par le code du département), donc le parcours survit — il est
prouvé par `cadastre — le parcours depuis L'Atlas` et `atlas — le département mène au Cadastre`,
tous deux réécrits. La catégorie « Département » reste, elle : c'est un filtre à puces, sans
requête.

**Filtrer ne remonte plus la page.** `CollectionTable` montait un `useWindowVirtualizer` et, dès
que le nombre de lignes changeait, appelait `rowVirtualizer.scrollToOffset(0)` — c'est-à-dire un
défilement de la **fenêtre** vers le haut de page. Le remplacement ne bouge la fenêtre que si
l'en-tête de la liste est **sorti par le haut du viewport** (`getBoundingClientRect().top < 0`),
et il le ramène à 12 px du bord, sans animation. Un clic sur un filtre visible ne déplace donc
rien. **Ce comportement n'a pas de cas E2E** : le panneau de filtres vit en haut de page, si bien
que tout clic y ramène la vue et que l'assertion ne distinguerait plus l'ancien du nouveau. La
vérification est faite dans le navigateur (captures desktop 1280 px et mobile 390 px), et le
journal le dit comme le demande la règle 10.

**Les exemplaires ont une colonne.** La puce `×N`, minuscule, n'apparaissait qu'au-delà d'un
exemplaire et jamais sur mobile. Le tableau gagne une septième colonne **« Exemplaires »**, entre
le score et la date, qui dit toujours ce qu'elle compte — « 1 exemplaire », « 3 exemplaires » —
en laiton mono tabulaire, triable. Sur mobile, où les colonnes au-delà de la première sont
masquées, le même libellé rejoint la ligne de métadonnées sous le nom. `gridTemplate` passe à
sept pistes ; la capture montre `1 exemplaire` sur une ligne et `4 exemplaires` sur l'autre, sans
débordement horizontal (1280 et 390 mesurés à `documentElement.scrollWidth === clientWidth`).
Le tiroir de La Planche et le Cartel gardent la marque compacte `×3`, qui est leur vocabulaire.

**L'Atelier est retiré du produit.** Ce n'était pas une salle : un panneau `<CraftPanel>` monté
dans Le Cadastre et une route `POST /cards/craft` dans `routes/cards.ts`. Disparaissent donc le
panneau, `apps/web/src/lib/atelier.ts`, `apps/api/src/services/atelier.ts`, le bloc `ATELIER` et
ses quatre formateurs, la route et son schéma, plus `packages/spec/src/atelier.spec.ts`,
`packages/e2e/tests/atelier.spec.ts` et `packages/e2e/fixtures/atelier-fixture.ts` (vérifié : seul
consommateur). **Le socle reste** : migration `0018_card_source`, `CRAFT` dans `CardSource`,
`t.CRAFT` dans les schémas de réponse, et `packages/shared/src/atelier.ts` — `craftGroupKey` est
le pivot de la fonctionnalité **exemplaires**, qui reste livrée et verte. Aucune migration n'est
touchée : une migration livrée ne se réécrit pas. `.docs/02-database.md` §4.2 et
`.docs/07-roadmap-v2.md` (phase 41) disent désormais que la valeur existe sans écrivain.

**Mesuré, dans Docker.** `ci:check` vert aux cinq étapes : lint, typecheck, base de test (21
migrations), **544 spécifications** et 0 échec (le compte baisse de 4 : `atelier.spec.ts` disparaît
et trois cas département sont remplacés par un cas de non-filtre), puis mesure de charge (p95 du
résumé d'Atlas à 10,0 ms pour un seuil de 200 ms). Banc E2E complet vert : **118 cas**, 0 échec,
sur `chromium`, `pwa`, `Pixel 7` et `iPhone 13` — dont les huit cas du Cadastre, le parcours
d'Atlas réécrit et `trois identiques font une ligne, deux éditions en font deux` qui lit maintenant
« 3 exemplaires ».

Rien n'est commité : la branche porte le diff, le titulaire décide du découpage.

### 2026-11-25 — Atlas, descente région et possession lisible

Demande du titulaire sur `/atlas` : rendre la possession immédiatement lisible et
ouvrir la région. La descente passe à **trois niveaux** (national → région →
département) par une pile `AtlasLevel` : remonter dépile d'exactement un niveau,
et le libellé du retour nomme le parent (`Revenir à la région …`) ou la France
entière. Le clic sur une région de la carte fait ce que fait sa ligne de table, et
la table équivalente suit la sélection — au national régions et départements, en
région ses seuls départements (nouvelle `RegionTable`), au département ses
communes, inchangé.

Le **conteneur ouvert porte un contour de laiton** (`path[data-map-outline="true"]`,
tracé au-dessus de ses enfants, `pointer-events: none`, sans `data-entity-code`
pour que la parité lignes/tracés tienne). Une entité possédée s'éclaire désormais
d'un **fond doré clair** (`fill-brass-pale`) au lieu du vert sombre : département
et commune possédés se lisent à l'aplat, le vert restant la couverture des
non possédées. La région reste un contour, doré quand elle est possédée. Aucune
couleur littérale : uniquement les jetons de `styles.css`.

Les **contours sont épaissis** pour se voir : région 3,5 px (possédée) et 2 px
(manquante), département 3 / 1,5, commune 2,5 / 1,25, cadre de l'entité ouverte
**5**. Tous restent des pixels écran (`vector-effect: non-scaling-stroke`), donc
lisibles même très zoomés ; aucun remplissage n'a bougé.

Le **recadrage est animé**, et c'est lui qui fait le zoom : un seul `<svg>`
persiste du national au département (aucun remontage), et à chaque descente son
`viewBox` est interpolé **480 ms** par `requestAnimationFrame` (easing cubique
`1 − (1 − t)³`) jusqu'à un cadre **carré et centré** sur la boîte du tracé cliqué
(`getBBox()`, marge de 12 %). Ce carré n'est pas cosmétique : avec
`preserveAspectRatio` `meet` dans un viewport carré, l'échelle perçue vaut
`S / max(width, height)`, et un cadre allongé la ferait reculer au milieu du vol —
le « dézoom avant rezoom ». Pour la même raison, le **centre** est interpolé en
linéaire et la **taille en logarithme** : le plan se resserre à vitesse constante,
et la largeur des frames ne remonte jamais (verrouillé par le banc).
La prop React reste `transition.from` pendant tout le vol, donc un re-rendu (le
détail du département qui arrive) ne réécrit pas l'attribut. La carte du niveau
précédent reste dessinée sous la nouvelle (`data-ghost`, sans `data-entity-*`,
retirée à la fin), ce qui supprime l'impression de rafraîchissement. Hors
métropole (DROM), le cadre reste **exactement** celui du groupe — c'est le repère
où ses tracés sont projetés — et le changement de repère s'applique d'un coup,
sans interpolation. Sous `prefers-reduced-motion: reduce`, aucune animation : le
cadre est posé immédiatement. Limite assumée : sur la carte, une région ne se
clique que sur son **contour** (le tracé ne remplit pas) ; la ligne de table reste
le chemin accessible et fiable, et les cas E2E passent par elle.

Cinq cas E2E ajoutés (région ouverte, fond plus clair, cadre doré + communes,
zoom sans remontage — marqueur DOM et sonde de frames —, cadre immédiat sous
mouvement réduit). La possession n'étant pas devinable depuis le code, les
contre-épreuves sont lues dans le DOM (`data-possession="false"`) — `E2E-C-COMMUNE-0`
peut être tirée par le ticket du compte, et un cas qui la supposerait libre
deviendrait faux une fois sur deux.

### 2026-11-22 — Phase 32, Le Socle (vague 1, 348 specs · 72 E2E)

Le découpage par route demandé par le brief était **déjà fait** (`autoCodeSplitting: true` depuis
`eb18205`) : le gain restant était le vendor absorbé par le chunk d'entrée (478,09 Ko bruts /
145,61 Ko gzip avant la phase), et c'est là que porte le lot. Le 404 a reçu un composant français,
et le navigateur a trouvé un vrai défaut que le typecheck n'aurait jamais vu : le composant de
repli rendu **dans l'`Outlet`** de la route qui gère le défaut produisait deux `<main>`, deux rails
et deux barres d'onglets.
`0014_ref_integrity` protège là où le dégât se produit : gardes `TRUNCATE` sur les trois tables de
référentiel, `--merge` + `pruneUnreferencedReferenceRows` dans l'import, `orphan_user_cards()`, et
`isFrenchRegionCode` avant la première écriture. **Écart mesuré, pas négocié** : la FK
`(category, ref_code)` et le `CHECK` sur `ref_regions.code` du brief sont inatteignables sans
réécrire `packages/spec` — les fixtures fabriquent volontairement de l'hors-référentiel, dont le
référentiel `E2E-*` du banc entier. BUG-001 est écrit comme **procédure d'opérateur**, non exécuté.

### 2026-11-22 — Phase 33, la donnée de l'Atlas (vague 2, 371 specs · 75 E2E)

L'audit demandé a renversé le brief : `geom` valait `NULL` sur **18/18 régions, 99/99 départements
et 34 509/34 509 communes**, et aucun écrivain du dépôt ne la remplissait (`gouv.ts` la posait à
`null` en dur ; `blasons.ts` téléchargeait une vraie géométrie pour la projeter en SVG 100 × 100
sans jamais la persister). La chaîne a donc été rendue vraie de bout en bout : l'import enregistre
la géométrie, `0015_atlas_paths` dérive `path_d`. Couverture métropolitaine obtenue : 13 régions,
96 départements et 34 740 communes tracés ; les 129 communes d'outre-mer sont classées
`out_of_viewbox` et non « manquantes ». Seconde passe : **0 tracé réécrit**, l'étape est idempotente.
Les 6 + 6 + 36 lignes « sans géométrie » sont des fixtures de spec fuitées dans la base de
développement (BUG-001), pas des trous de référentiel.

### 2026-11-22 — Phase 38, La Vitrine, la planche (vague 2, 371 specs · 75 E2E)

`loadBestTableau` **jetait** les quatre cartes après le calcul du score, et un tableau troué était
purement ignoré : la salle rend désormais les quatre positions, `null` compris. Les quatre
emplacements coûtent **une seule instruction** (CTE `showcase_slots`, `blasonOf` côté TS),
invariante au nombre de cartes ; la page entière reste à 12 instructions en régime établi, le total
littéral « une requête » n'est donc pas atteint. Deux défauts trouvés en revue, pas en
implémentation : `t.Array(t.Union([objet, t.Null()]))` répondait `422` sur un tableau troué, et la
fixture E2E désignait le compte principal par trois codes stables seulement, donc cassait après un
réensemencement. **Écart** : population d'une commune et occurrences d'une rue affichent `—`, faute
de champ au contrat ; le SQL brut de la requête dévie d'`apps/api/AGENTS.md`, avec le précédent du
même fichier.

### 2026-11-22 — Phase 34, l'API de l'Atlas (vague 3, 408 specs · 82 E2E)

`GET /api/v1/atlas/summary` et `GET /api/v1/atlas/departements/:code`, **une instruction SQL
chacune** (mesuré par un journal Kysely, `toHaveLength(1)`), schémas `response` fermés.
p95 mesuré à **30,0 ms** sur 2 000 cartes et 20 appels, pour un seuil asserté à 200 ms ; la charge
d'un département de 900 communes pèse 337 527 octets. **Écarts consignés** : le plafond de 60 Ko par
département du brief est hors d'atteinte (166 715 octets de `path_d` pour le département 62, 8,5 Mio
de somme nationale) et le critère n'est pas coché ; le SQL brut compose dans un `selectNoFrom`
Kysely, faute de pouvoir exprimer `json_agg` dans le constructeur typé sans rouvrir le N+1 interdit.

### 2026-11-22 — Phase 37, Les Comptes (vague 3, 408 specs · 82 E2E)

Changement de pseudo, courriel et suppression de compte, avec la réauthentification par mot de passe
puis la saisie du pseudo en confirmation. `packages/spec/src/account.spec.ts` : 23 cas ;
`packages/e2e/tests/account.spec.ts` : 7 cas. La spec est d'abord passée rouge
(`Cannot find module '@hexamap/api/lib/mailer'`), puis le cas d'ordre de la suppression a lui aussi
été vu rouge (`400` reçu, `401` attendu). **La reprise a trouvé un vrai défaut** : `deleteAccount`
vérifiait la confirmation du pseudo **avant** le mot de passe, donc deux champs faux rendaient
`400 CONFIRMATION_MISMATCH` au lieu de `401 INVALID_PASSWORD`, et une session volée apprenait le
pseudo sans connaître le mot de passe — `verifyPassword` remonté avant toute lecture de compte.
Écart noté pour plus tard, non corrigé : une cascade `on delete cascade` ferait échouer le webhook
de remboursement Stripe arrivé après une suppression de compte ; la boutique est éteinte, le cas est
inatteignable, mais il devra tolérer un compte disparu le jour de sa réouverture.

### 2026-11-22 — Phase 35, L'Atlas, la salle (vague 4, 418 specs · 92 E2E)

Trois niveaux en descente guidée : national, département, commune (qui ne s'ouvre pas mais mène au
Cadastre). Le SVG est **purement décoratif** (`aria-hidden`, `role="presentation"`, aucun
gestionnaire de pointeur) : toute l'interaction vit dans la table équivalente, ce qui tient à la fois
« aucun état React par mouvement de pointeur » et « le SVG ne porte aucune information exclusive ».
`/assemblage` ne rend plus de teaser : un `beforeLoad` redirige vers `/atlas` en conservant la
recherche. Huit cas E2E neufs. **Écart assumé** : `nav-items.ts` annonce encore « L'Assemblage » —
le fichier appartient à la phase 39, la dette est basculée là-bas.

### 2026-11-22 — Phase 39, Le Guichet (vague 4, 418 specs · 92 E2E)

Table `notifications` (`0016_notifications`), une seule fonction d'émission `emitNotification`
appelée **dans la transaction existante** de cinq sites (demande d'ami, acceptation, médaille, vente,
achat) ; aucune contrainte `CHECK` sur `kind`, la liste fermée vivant dans `packages/shared`. Deux
lectures distinctes — liste paginée et compteur — pour que la cloche, montée sur toutes les pages, ne
télécharge pas trente charges utiles toutes les 60 s. La purge est un balayage **borné au lecteur**
dans `GET /notifications` ; le compteur ignore l'expiré au lieu de purger, donc pastille et salle ne
peuvent pas diverger. Le curseur porte la microseconde et est validé structurellement : six curseurs
invalides répondent `422` au lieu de `500`. Deux cas E2E ajoutés (84 au total sur la branche, la
vague en portait déjà 82).

### 2026-11-22 — Phase 36, Le Cadastre filtrable (vague 5, 469 specs · 101 E2E)

Phase entièrement web : `collection-search.ts` (module pur, 34 cas de spec) et un format d'URL
normalisé `?categorie=…&rarete=…&departement=…&q=…`, listes triées dans l'ordre du domaine, pour que
deux URL équivalentes soient **identiques à la chaîne**. Trois bugs réels trouvés par le travail : le
sérialiseur par défaut du routeur décode en JSON (`?departement=99` arrivait en `number`), un
`stringifySearch` qui oublie son `?` produit `/collectioncategorie=REGION` et fait disparaître la
salle, et le panneau avait supprimé la puce « Toutes » dont `global-setup.ts` a besoin — rétablie,
parce que c'était l'affordance manquante et non une concession au test. Virtualisation inchangée :
une ligne vaut 213 px sous deux jeux de filtres différents. **Friction consignée** : `departement`
n'accepte pas les codes `E2E-D1` du banc, donc un lien depuis un département de test arrive sur un
Cadastre nu.

### 2026-11-22 — Phase 40, Le Troc (vague 5, 469 specs · 101 E2E)

`0017_trade_offers`, `packages/shared/src/trade.ts` (durée 7 jours), service et routes (proposition,
acceptation atomique, refus, annulation, deux boîtes), garde `CARD_IN_TRADE` sur la mise en vente,
17 cas de spec et un banc E2E. L'expiration est un balayage **paresseux borné à l'utilisateur** : le
runtime n'a aucun ordonnanceur, et un balayage global ferait payer à un lecteur les offres des
autres. `locked` n'est jamais posé par le troc ; deux gardes symétriques suffisent.
**Écarts assumés** : le premier troc ne s'invente pas dans l'interface seule — il n'existe aucun
annuaire de joueurs, donc pas de découverte d'une carte à demander ; l'annulation notifie par
`TRADE_DECLINED` avec `withdrawn: true` faute de `kind` déclaré. **Défaut préexistant trouvé, non
corrigé** : `0014_ref_integrity` crée trois triggers sans `drop trigger if exists`, donc le test de
rejouabilité de `.docs/02-database.md` §8 échoue en `42710` — la rejouabilité de `0017` a été
prouvée séparément.

### 2026-11-22 — Phase 41, L'Atelier (vague 6, 487 specs · 102 E2E)

`0018_card_source` (`source` à quatre valeurs, `CRAFT` inclus), règle pure dans
`packages/shared/src/atelier.ts` (seuil 3, palier suivant, `craftGroupKey`), fusion sous transaction
avec `SELECT … FOR UPDATE` ordonné par `id`. **Aucun aléatoire** : la fusion n'ouvre rien, elle
transforme trois exemplaires identiques en une carte du palier suivant, donc aucun angle « coffre à
butin » et aucun test statistique. Un groupe de six reste **une** fusion ; toute la grappe est
consommée. Les cartes engagées dans un tableau, une annonce ouverte ou une offre `PENDING` sont
refusées (`409 CARD_ENGAGED`), parce que les colonnes de `tableaux` sont en `on delete set null` et
qu'une offre tomberait par cascade. **Écart assumé** : le score produit est l'`EDITION_SCORE` du
palier visé, donc une commune ÉPIQUE très peuplée peut valoir plus que la LÉGENDAIRE produite.

### 2026-11-22 — Phase 42, Le Palmarès (vague 7, 506 specs · 103 E2E)

`0019_tableau_score` fige le score dans une colonne — une colonne, pas une table d'instantanés —
avec rétro-remplissage SQL borné (`score is null`), puis `not null` et défaut `0` ; la formule est
recopiée **une seule fois**, dans la migration, parce que `packages/db` ne dépend pas de
`@hexamap/shared`. Semaine **ISO 8601** en UTC (`2027-W53` répond `400` au lieu de déborder), et
départage total `score desc, created_at asc, id asc` : plus d'ex æquo partagé, classement identique
entre deux lectures. `0014_ref_integrity` reçoit la garde `drop trigger if exists` qui la rend
rejouable. **Écarts** : `GET /tableaux` recalcule encore son total (voir « Ce qui reste » §3) ; la
salle ne montre que la semaine courante et 20 lignes quand `total` en annonce davantage ; la revue
laisse neuf points `suggestion`, aucun `deal-breaker`.

### 2026-11-22 — Phase 43, La Sonnette (vague 8, 548 specs · 105 E2E)

`0020_push` et six modules côté API, la paire VAPID générée par un script qui **n'écrit aucun
fichier** et lue **à l'appel** — c'est ce qui permet à la fonctionnalité de s'éteindre proprement
sans casser le démarrage. `push_preferences` est séparée de `push_subscriptions` parce que le
désabonnement supprime la ligne d'abonnement. Le quota (`last_sent_on`, en `text`) et l'anti-doublon
(`last_notified_charge_at`) sont deux colonnes distinctes ; un envoi **tenté** consomme le jour,
après qu'un abonnement durablement cassé se soit fait réessayer toutes les 60 s indéfiniment. Un
battement émet **deux `SELECT`**, jamais une requête par utilisateur : 0,15 ms et 21 lignes lues
dans le régime réel (20 000 abonnements). Le service worker passe à `injectManifest`, ce qui a obligé
à **réécrire** le cas 4 de `pwa.spec.ts` (aucune assertion relâchée). **Ce que la session ne prouve
pas** : la livraison réelle d'une poussée, faute de service de push dans le banc.

### 2026-11-22 — Session : orchestration, reprises et conflits

Les douze phases sont passées par un lanceur unique, une branche par phase, accumulées en huit
vagues, avec `ci:check` et le banc E2E complet mesurés sur chaque branche d'accumulation avant de
passer à la suivante. Les phases ont été distribuées en respectant deux fichiers partagés — une
seule migration et un seul propriétaire de `components/layout/` par vague.

**Trois phases perdues, trois récupérées.** La 35 a été perdue **deux fois** et la 42 **une fois** :
des sessions se sont arrêtées en attendant un sous-agent, l'une sans committer, l'autre en laissant
un worktree en vrac. Le travail n'était jamais détruit — un worktree modifié survit à la mort de sa
session —, mais **rien n'était prouvé** : une sortie de session morte (« all green ») est une
déclaration, pas une preuve. Chaque reprise a donc commencé par relire le diff puis rejouer les
mesures, jamais par croire le journal. C'est ce qui a produit le huitième correctif du lanceur :
interdiction de finir un tour en attendant un sous-agent.

**Deux conflits.**
1. **La base de test corrompue du 19 novembre.** Une phase a retiré sa ligne de `kysely_migration`
   puis appelé `runMigrations` pour prouver la rejouabilité d'une migration. Dès qu'une migration
   **postérieure** existe, la liste exécutée n'est plus le préfixe de l'ordre du code : Kysely lève
   `corrupted migrations` avant toute réapplication, et la base reste cassée pour les autres
   fichiers de spec. Corrigé en appelant directement `up()` du module de migration, sans perdre une
   assertion — et en sérialisant `runMigrations` par `pg_advisory_lock` (correctif 3 du lanceur).
2. **`DESIGN_SYSTEM.md`.** Deux phases de la même vague y écrivaient leur section en même temps ;
   l'une a dû prendre la sous-section suivante libre (§8.9 plutôt que §8.6) plutôt que renuméroter,
   ce qui a donné un diff plus petit et un conflit sans arbitrage. C'est ce qui a fait ajouter un
   seul propriétaire de `components/layout/` par vague.

**La porte est restée verte sur du vide, et c'est le vrai enseignement.** Un `ci:check` vert sur une
branche ne dit rien de la phase : il prouve la branche. Il est vert sur la base quand la phase n'est
pas encore là, vert quand un correctif n'a pas été appliqué, vert quand un worktree est resté sur le
commit d'intégration précédent. Toutes les preuves consignées plus haut ont donc été **re-mesurées
sur la branche d'accumulation** de chaque vague, et non reprises d'un journal de session — y compris
celles des phases dont la session morte avait déjà annoncé des chiffres. Plusieurs reprises ont
trouvé un défaut réel que la porte verte n'avait pas signalé : l'ordre de la réauthentification de
la phase 37, la garde d'idempotence de `0014` pour la phase 42, le rejeu de la spec du Palmarès pour
la phase 43. C'est la preuve que la porte verte ne suffisait pas.

**Portée de cette consolidation.** Aucun fichier de `apps/`, de `packages/spec` ni de migration n'a
été touché ; aucune branche n'a été fusionnée ni poussée. Cette entrée est écrite sur `v2`, qui ne
contient encore aucun code de la v2 : elle décrit ce que porte `feat/v2-wave-8`.

### 2026-11-22 — Fusion des huit vagues dans `v2`, et trois défauts attrapés au passage

**Ce qui a été fusionné.** Les huit vagues sont arrivées dans `v2` par `feat/v2-wave-8`
(`ca0d0d0`), qui porte les douze phases. Les pull requests de vague #71, #72, #76, #77 et #78 ont
été fusionnées ; #73, #74 et #75, dont le contenu était déjà passé par la vague 8, ont été
**fermées avec explication** plutôt que laissées en conflit — une PR ouverte qui ne peut plus
fusionner laisse croire qu'elle attend encore une action.

**Pourquoi les PR ne suffisaient pas.** Fusionner une PR met à jour sa **base**, jamais sa tête :
après #71–#78, les branches de vague avaient divergé les unes des autres, et `v2` n'aurait
contenu que la vague 1. Les vagues sont cumulatives par construction ; la seule intégration juste
est la dernière branche, fusionnée une fois.

**Décisions du titulaire sur l'identité légale.** Le SIREN est retiré des trois documents — avec
lui la qualité de micro-entrepreneur et la mention « TVA non applicable, article 293 B du CGI »,
qui tombent ensemble : un éditeur non professionnel ne les porte pas. Le domicile, le téléphone et
l'adresse électronique restent `nd` et seront publiés tels quels, par décision explicite. Le
bandeau provisoire est **retiré** : il promettait une complétion qui n'aura pas lieu. La fermeture
de compte est ouverte par `.env.example` (`ACCOUNT_DELETION_ENABLED=true`), le défaut du code
restant `false` parce qu'une spécification exerce les deux états en supprimant la variable.

**Trois défauts attrapés, tous par un contrôle différent de celui qu'on attendait.**
1. `web-push`, dépendance ajoutée par la phase 43, manquait dans `node_modules` : la fusion
   manuelle avait omis l'étape que le lanceur fait désormais tout seul. Typecheck rouge.
2. Une résolution de conflit a **dupliqué** `export const PUBLISHER = {` — la ligne était en
   contexte, hors des marqueurs. Fichier syntaxiquement invalide.
3. Et le plus instructif : **les 106 cas E2E passaient sur ce fichier cassé**, alors que le lint
   a vu l'erreur en 180 ms. Une suite de navigateur teste un produit qui démarre ; elle ne dit
   rien de la validité de tous les fichiers. C'est exactement pourquoi la porte a quatre étapes
   et s'arrête à la première.

**Ce qui n'est pas prouvé.** Aucune poussée de notification réelle (pas de service de push dans
le banc). `GET /tableaux` recalcule encore son total alors que `tableaux.score` existe. Sur une
route appariée qui lève `notFound()`, la page française s'affiche **sans `<main>`**, alors qu'une
URL inconnue en rend un : défaut de structure préexistant, consigné dans le cas E2E et **non
figé** par une assertion. Enfin `market — un double-appui n'achète qu'une fois` a vacillé deux
fois sur les huit passages de la vague 8, sans explication.
