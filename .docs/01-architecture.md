# 01 — Architecture, stack et règles du jeu

> **Source de vérité produit et technique.**
> À lire avant toute implémentation. En cas de contradiction avec un autre document, ce fichier gagne.
> Dernière mise à jour : 2026-12-15.

---

## 1. Vision

Hexamap est un TCG communautaire jouable au navigateur. Les joueurs obtiennent des tickets à gratter périodiques, découvrent des lieux réels de France issus de l'Open Data, constituent des collections et les échangent sur un marché.

Le produit est **entièrement en français**. Aucune couche i18n n'est prévue : les textes sont écrits directement en français et centralisés quand ils sont réutilisés.

La V1 du marché permet **uniquement la vente à prix fixe et l'achat direct**. Le troc et les enchères sont hors périmètre (V2).

---

## 2. Règles du jeu (GDD condensé et normatif)

### 2.1 Les 4 catégories de cartes

| Catégorie | Volume de base | Rareté déterminée par |
| :--- | :--- | :--- |
| Région | 18 | Édition de rareté (6 paliers) |
| Département | 101 | Édition de rareté (6 paliers) + léger bonus de population |
| Commune | ~34 900 | Population municipale INSEE |
| Rue (odonyme) | ~450 000 | Nombre `N` de communes possédant ce nom de voie |

Une région ou un département peut tomber dans n'importe quelle édition de rareté. Une commune ou une rue a une rareté intrinsèque.

### 2.2 Paliers de rareté

Ordre : `COMMUNE < INHABITUELLE < RARE < EPIQUE < LEGENDAIRE < MYTHIQUE`.

| Palier | Édition | Poids de tirage | Commune (population `P`) | Rue (nombre de communes `N`) | Score édition (Région / Dép.) |
| :--- | :--- | ---: | :--- | :--- | ---: |
| Commune | Gris / Standard | 55,0 % | `P < 1 000` | `N > 500` | 200 |
| Inhabituelle | Vert / Bronze | 25,0 % | `1 000 ≤ P < 5 000` | `100 ≤ N ≤ 500` | 400 |
| Rare | Bleu / Argent | 13,0 % | `5 000 ≤ P < 20 000` | `20 ≤ N < 100` | 750 |
| Épique | Violet / Or | 5,0 % | `20 000 ≤ P < 100 000` | `5 ≤ N < 20` | 1 250 |
| Légendaire | Jaune / Platine | 1,8 % | `100 000 ≤ P < 250 000` | `2 ≤ N < 5` | 2 000 |
| Mythique | Rouge / Holo | 0,2 % | `P ≥ 250 000` | `N = 1` | 3 500 |

### 2.3 Poids des catégories au tirage

| Catégorie | Probabilité |
| :--- | ---: |
| Rue | 40 % |
| Commune | 35 % |
| Département | 17 % |
| Région | 8 % |

**Ordre obligatoire du tirage serveur :** tirer d'abord la catégorie, puis le palier de rareté, puis une carte uniforme dans ce palier. Ne jamais tirer uniformément sur l'ensemble des communes ou des rues.

### 2.4 Formules de score

Commune, avec `P` plancher à 10 :

```text
ScoreCommune = round(100 × log10(max(P, 10))²)
```

Rue, avec `N` plancher à 1 :

```text
ScoreRue = round(3000 / (1 + log10(max(N, 1))))
```

Région / Département : score de l'édition (200 à 3 500). Bonus départemental léger, calibré via `game_config` (proposition : `round(20 × log10(max(population, 10)))`).

**Rénovation — le panneau élève la rareté et le score.** Une carte COMMUNE ou RUE découverte alors qu'un panneau Rénovation est armé monte d'un palier de rareté et gagne le **différentiel du barème d'édition**, sans plafond :

```text
ScoreCarte(COMMUNE/RUE) = score_base + (EDITION_SCORE[nouveauPalier] − EDITION_SCORE[palierIntrinsèque])
```

| Palier intrinsèque → palier rénové | Gain |
| :--- | ---: |
| Commune → Inhabituelle | +200 |
| Inhabituelle → Rare | +350 |
| Rare → Épique | +500 |
| Épique → Légendaire | +750 |
| Légendaire → Mythique | +1 500 |

Exemples normatifs : une commune de 999 hab. (900 pts) rénovée en Peu commune vaut **1 100** ; une commune de 100 000 hab. (2 500 pts) rénovée en Mythique vaut **4 000** ; une rue présente dans 10 communes (1 500 pts) rénovée en Légendaire vaut **2 250**. La formule vit dans `renovationBonus` de `packages/shared/src/scoring.ts`, et le bonus est appliqué une seule fois, à l'octroi, par `resolveCardMeta` (`apps/api/src/services/draw.ts`) : le score est figé dans `user_cards.score` à l'insertion.

Région et Département **ne changent pas** : leur score est déjà `EDITION_SCORE[palier]`, donc elles gagnent déjà le différentiel en changeant d'édition.

**Décision : aucun plafond.** Un palier élevé ajoute son gain complet, il ne rogne rien sur le score du lieu. Les nouveaux maxima du jeu sont donc une commune à **≈ 4 414** (légendaire de 249 999 hab. + 1 500), une rue à **≈ 3 806** (présente dans 2 communes + 1 500), et un tableau parfait à **≈ 76 740** (contre ≈ 70 630 avant cette règle, la commune la plus peuplée — Paris — valant déjà ≈ 3 998). Le 3 600 d'une commune d'un million d'habitants et le 3 000 d'une rue unique sont des **exemples du barème intrinsèque**, jamais un plafond.

Exemples normatifs :

- Commune 100 hab. → 400 pts ; 1 000 → 900 ; 10 000 → 1 600 ; 100 000 → 2 500 ; 1 000 000 → 3 600.
- Rue présente dans 10 000 communes → 600 pts ; 1 000 → 750 ; 100 → 1 000 ; 10 → 1 500 ; 1 → 3 000.

**Correction rétroactive des scores de rénovation.** Les cartes COMMUNE ou RUE révélées **avant**
le correctif du 2026-12-07 portent encore `score_base` alors que leur rareté a déjà été élevée d'un
palier : le score n'a pas été recalculé. Le rattrapage (`apps/api/src/services/renovation-backfill.ts`,
domaine pur dans `packages/shared/src/renovation-backfill.ts`) décide par **deux voies**, jamais par
une heuristique :

1. **Voie référentielle, exacte et prioritaire.** La base du référentiel n'a pas bougé : une carte
   locale (`COMMUNE`/`RUE`), `source ≠ 'CRAFT'`, dont le `score` vaut exactement `score_base` et dont
   la rareté vaut **le palier immédiatement supérieur** à la rareté intrinsèque du lieu gagne
   `renovationBonus(rarete, card.rarity)`, jamais de baisse (`origin: 'REFERENCE'`).
2. **Voie du barème, pour une base qui a bougé.** Quand `score_base` a été recalculé depuis l'octroi,
   le score de la carte ne coïncide plus avec la base du référentiel, mais il dit encore de quel
   palier il est la base : `scoreBaseMatch` (`packages/shared/src/renovation-bases.ts`) inverse le
   barème et, si `palier(score) = rareté − 1`, la carte est corrigée du même différentiel
   (`origin: 'INVERSION'`). Un score qui tombe **sur une borne de deux paliers** est **signalé et
   laissé intact** (`BOUNDARY`), jamais deviné ; il en va de même d'un score qui n'est la base
   d'aucun palier (`NOT_A_BASE`).

Une carte de L'Atelier, une région ou un département ne sont jamais corrigés. Un écart différent
d'un palier (`TIER_GAP`) reste signalé, jamais deviné. La voie du barème se coupe à l'exécution par
`--no-infer` (`bun run --cwd apps/api backfill:renovation --no-infer`) : seules les corrections
référentielles sont alors décidées puis écrites. Le rapport sépare toujours « corrigeables
(référentiel) » et « corrigeables (barème) », et « corrigées » par origine.

**Aucun paiement rétroactif.** Les tableaux d'une semaine **close** ne sont jamais réécrits (le
classement hebdomadaire lit `tableaux.score`), et avant d'écrire le nouveau `user_cards.score` — que
lit le classement **quotidien** — chaque jour passé encore réglable (dans la fenêtre de
l'ordonnanceur) qui contient une révélation d'une carte corrigée est **réglé** aux valeurs d'avant,
donc figé. La semaine courante et le jour courant sont réécrits : c'est permis. Toute la phase
d'écriture tient dans une seule transaction sous `pg_advisory_xact_lock` sur la clé de
l'ordonnanceur du Palmarès, pour ne jamais courir contre un règlement. La CLI
(`bun run --cwd apps/api backfill:renovation`) est en **dry-run par défaut** ; `--apply` écrit.

### 2.5 Tableau et synergie territoriale

Un tableau expose 4 cartes : Région + Département + Commune + Rue. On additionne les 4 scores, puis on applique le multiplicateur d'alignement `M` :

| Liens géographiques valides | Multiplicateur |
| :--- | ---: |
| 0 | ×1,0 |
| 1 | ×1,5 |
| 2 | ×2,5 |
| 3 (combo complet) | ×5,0 |

```text
ScoreTotal = round((ScoreRégion + ScoreDép + ScoreCommune + ScoreRue) × M)
```

Liens vérifiés par le serveur :

1. `région.code === département.code_region`
2. `département.code === commune.code_departement`
3. la rue existe réellement dans la commune (`commune_odonymes`)

Règles d'implémentation (Phase 8) :

- Toutes les règles ci-dessus vivent dans `packages/shared/src/tableau.ts` (`evaluateTableauAlignment`, `evaluateTableau`, `rueExistsInCommune`) et `scoring.ts` (`tableauScore`, `alignmentMultiplier`). Le serveur et le client importent les mêmes fonctions ; aucune formule n'est dupliquée.
- **Le score d'un tableau est figé à chaque écriture** dans `tableaux.score` : `evaluateTableau` de `packages/shared` est appelé une seule fois, côté serveur, dans la transaction de `POST /api/v1/tableaux` comme de `PATCH /api/v1/tableaux/:id`. La période reste portée par `created_at` : une modification ne déplace pas un tableau d'une semaine à l'autre. Aucune formule n'est recopiée dans `apps/`. En revanche, le score et l'alignement restent recalculés à la lecture depuis `user_cards.score` en **quatre** endroits : l'aperçu de composition (`GET /api/v1/tableaux/preview`), la liste du joueur (`GET /api/v1/tableaux`), le « meilleur tableau » de La Vitrine (`services/profile.ts`) et le fil des médailles, qui lit un multiplicateur et un total par tableau (`services/achievements.ts`). Ces quatre lectures ne font pas foi. Le classement hebdomadaire, lui, ne lit **que** la colonne figée `tableaux.score` — jamais un recalcul — et c'est cette colonne seule qui fait foi. La semaine est la **semaine ISO 8601**, lundi 00:00:00.000 UTC → lundi suivant exclu, calculée depuis `tableaux.created_at` par `packages/shared/src/palmares.ts` ; une semaine inexistante (`2027-W53`) est refusée plutôt que repliée sur la semaine 1 de l'année suivante.
- **Le jour classe tous les joueurs, le règlement ne paie que les premiers.** L'onglet « Le Jour » rend **tous** les joueurs ayant gratté le jour UTC, chacun avec sa **meilleure** carte du jour (`count(distinct ticket_reveals.ticket_id)` n'entre pas : c'est la meilleure révélation qui compte), triés `score desc, revealed_at asc, card_id asc` et **sans plafond** — la route ignore `limit` pour `period=day`. Le rang est un rang de compétition (les ex æquo partagent le rang du premier : 1, 1, 3…), écrit `#N` à côté du nom ; seul le rang 1 porte le badge OR. Le règlement (`settleDay`) ne paie en revanche que les **ex æquo du sommet** : la collection expose une liste `winners` distincte de la liste affichée, et c'est elle seule que le règlement consomme. Il n'existe donc ni rang 2 ni rang 3 quotidiens, et un joueur moins bien classé est visible sans jamais être récompensé.
- **Le thème de la semaine ouvre un troisième onglet, « Le Thème ».** Le Palmarès expose « La Semaine » (`period=week`), « Le Thème » (`period=theme`) et « Le Jour » (`period=day`) ; `GET /api/v1/palmares?period=theme` rend les mêmes champs que `week`, plus `theme: { constraints: [{ slot, letters }] } | null`, avec les mêmes `401` sans cookie et `400 PALMARES_INVALID_WEEK`. Le thème contraint **deux types distincts** parmi `REGION`, `DEPARTEMENT` et `COMMUNE` — les rues sont exclues —, chacun par **une lettre initiale** ; un tableau qualifie si, pour chaque type contraint, il contient une carte de ce type dont le nom commence par l'une des lettres de la contrainte (OR entre les lettres, AND entre les contraintes), casse, accents et ligatures ignorés, sans aucune exigence de contenance géographique. Les seuils de vivier sont **2** pour une région, **3** pour un département et **30** pour une commune : une lettre sous le seuil reçoit **une seule** lettre de secours (contrainte « X ou Y »), le binôme devant atteindre le seuil ; un type infaisable est écarté, et sans deux types faisables il n'y a pas de thème (`theme: null`).
- **Le thème est stocké par semaine ISO, jamais rattrapé, et récompensé comme la semaine majorée.** Le thème d'une semaine est généré de façon déterministe et rangé dans `palmares_themes` (clé `period_label`, `YYYY-Www`) ; seule la **semaine courante** est créée, aucune semaine antérieure n'est rattrapée rétroactivement, et une semaine sans ligne n'a pas de thème. Le classement réutilise strictement les bornes UTC de « La semaine » (`isoWeekRange`), le score figé, l'éligibilité couronne et une entrée par joueur, mais **filtre la qualification avant** le choix du meilleur tableau par joueur. Le règlement `THEME` est idempotent via `palmares_settlements ('THEME', label)` : le podium de trois places reçoit la base hebdomadaire du podium **+ 15 écus et + 1 charge par place** (`PALMARES_THEME_ECUS_BONUS`, `PALMARES_THEME_CHARGES_BONUS`), une ligne `PALMARES_THEME:<YYYY-Www>` et un badge de période `THEME` (`OR` / `ARGENT` / `BRONZE`). Aucun règlement `THEME` sans thème stocké.
- **Le classement retient une entrée par joueur, et la couronne est personnelle.** Chaque joueur n'apparaît qu'une fois par semaine, avec son meilleur tableau **éligible**, départagé par `score desc, created_at asc, id asc` en un seul `ORDER BY` serveur ; le total de la salle compte des **joueurs** (`count(distinct user_id)`), jamais des lignes. Une **composition** est le quadruplet `(catégorie, ref_code, rareté)` des quatre emplacements, dont la forme canonique est produite par `tableauSignature` de `packages/shared` ; elle ignore `user_cards.id`, donc un doublon ne permet pas de rejouer un combo. Le registre `tableau_compositions` est clé par `(user_id, signature)` : deux joueurs sur la même composition sont deux lignes indépendantes, tous deux éligibles, et l'un ne prive jamais l'autre. Une composition couronnée en semaine `S` est inéligible en `S` et `S+1`, donc de retour en `S+2` ; elle reste **soumettable** (`201` avec `eligibility.eligible = false`), elle n'est simplement ni classée ni payée. La couronne survit à la suppression du tableau : le registre référence `"user"`, jamais `tableaux`.
- **Une semaine close est publiée, et la publication lit le règlement.** `GET /api/v1/archives/palmares/:label` est **publique** et lit `palmares_settlements.winners` — jamais `loadPalmares`. Une page publiée ne peut donc pas contredire le versement, même si une fonte tardive réécrit un tableau. Le règlement ne conserve que `{ rank, userId, tableauId | cardId, score }` : pseudo, cartes et badge se joignent **à la lecture**, en lectures groupées ; un tableau supprimé depuis laisse le rang, le joueur et le score, avec `cards: []`, et la page n'écrit jamais « supprimé ». Une période **non réglée n'a pas d'URL** (`404`) : c'est la ligne de règlement qui ouvre l'archive, jamais la clôture de la semaine. Les archives vivent sous `/archives/palmares`, indexables, et ne lient la vitrine que si `profile_public` — la règle du §2.9. Le sitemap porte une URL par semaine réglée (`lastmod = settled_at`, 104 au plus).
- Les cartes d'un tableau ne passent **pas** à `locked = true` : `locked` reste réservé à la vente. La soumission exige en revanche `locked = false` et refuse (`403 CARD_NOT_OWNED`) une carte verrouillée. **Une carte peut en revanche appartenir à autant de tableaux que le joueur le souhaite, sans aucune limite** : aucune exclusivité n'est vérifiée, et rejouer la même soumission crée un tableau de plus. Une carte est un **objet de collection**, pas un pion : l'exclusivité aurait obligé le joueur à détruire un tableau pour en composer un autre, alors que le score est recalculé à la lecture et qu'aucune règle ne dépend de l'unicité d'appartenance. Seul le marché conserve son exclusivité — une carte ne peut être dans qu'une seule annonce ouverte.
- **La fonte élève l'emplacement, elle ne le vide pas.** L'Atelier peut consommer une carte posée dans un `tableaux` : la carte produite a la **même catégorie et le même `ref_code`**, donc elle reprend l'emplacement de chaque copie consommée dans tous les tableaux **du joueur** qui la citaient. Le `tableaux.score` est recalculé et réécrit dans la transaction de la fonte, et la composition élevée est réenregistrée ; une composition couronnée transmet sa couronne (`last_crowned_period`) à la composition élevée. Un tableau d'une **semaine close** est réglé (`settleWeek`, idempotent) avant d'être réécrit, donc une fonte tardive ne change jamais un versement — seule la liste historique, qui se recalcule depuis `tableaux.score`, peut refléter la carte élevée. Aucune colonne n'est vidée, aucun `CHECK` n'est ajouté : `on delete set null` reste le filet pour une carte d'un tiers, hors périmètre.
- Une carte ne peut occuper que l'emplacement de sa catégorie (`slotMatchesCategory`).
- **Le tiroir de sélection trie par compatibilité, sans jamais cacher.** `GET /api/v1/tableaux/candidates` reçoit l'emplacement visé et les cartes déjà choisies, et rend `{ slot, considered, cardIds }`. L'identifiant fourni pour l'emplacement visé est **ignoré** : le tiroir sert aussi à *remplacer* une carte, et cette carte ne doit pas se contraindre elle-même. `TABLEAU_CANDIDATE_LINKS` est la seule table qui dise quels liens une carte candidate peut valider — un lien n'existe qu'entre voisins —, et `hasConstrainingSelection` décide s'il y a matière à comparer : sans extrémité choisie, `considered = false`, aucune pastille, et la liste est simplement triée par rareté décroissante. Les cartes non compatibles restent **toutes** listées, après les compatibles : le tri est d'abord la compatibilité, puis la **rareté décroissante** (Mythique en tête) à l'intérieur de chaque camp, et à rareté et compatibilité égales l'ordre reçu est conservé (`rankCardsByCompatibility` porte la compatibilité, tri stable, entrée jamais mutée). Le joueur garde le droit de poser une carte hors-zone. L'endpoint décrit la **compatibilité**, pas l'éligibilité : le tiroir ne filtre que `locked` et la catégorie de l'emplacement (`slotMatchesCategory`). Aucune exclusivité n'y est vérifiée — une carte peut appartenir à plusieurs tableaux —, donc une carte déjà posée reste listée, sans badge « déjà placée ailleurs ».
- **La rue est le seul cas que le navigateur ne peut pas trancher.** `user_cards.ref_code` d'une rue porte l'identifiant d'odonyme, et « la rue existe dans la commune » est une jointure `commune_odonymes` que le client ne possède pas : la réponse vient du serveur, jamais d'une heuristique de nom. Quand la commune choisie ne contient aucun des odonymes possédés, le tiroir l'écrit (« Aucune carte compatible — triées par rareté ») au lieu de laisser croire que le tri n'a pas eu lieu — c'est le seul emplacement où une carte du joueur peut n'avoir aucun équivalent pour une sélection donnée.

### 2.6 Ticket à gratter « Le Relevé Topographique »

- Grille de **16 cases** (4 × 4).
- **4 coups de grattoir** au départ.
- Aucune case vide.
- Composition secrète :
  - **1 Pépite** : carte garantie Rare → Mythique.
  - **2 Lieux jumelés** : cartes Inhabituelle/Rare liées géographiquement à la Pépite.
  - **3 Panneaux** : Station-Service (+2 coups), Belvédère (**aucune carte** : révèle gratuitement une case adjacente), Rénovation (**aucune carte** : arme +1 palier de rareté **et le gain de score du palier (§2.4)** pour la prochaine carte découverte).
  - **10 Routes communales** : cartes Commune ou Inhabituelle.
- **1 case standard est pré-grattée gratuitement** à l'ouverture, avec son panneau kilométrique.
- Chaque case révélée affiche la distance de pas jusqu'à la Pépite : `|L1-L2| + |C1-C2|`.
- **Anti-triche** : le serveur ne transmet jamais la position de la Pépite ni le contenu des cases non révélées.
- **Tolérance aux référentiels incomplets** : un palier de rareté vide ne bloque jamais la génération. Une commune ou une rue est alors tirée dans le palier voisin le plus proche (palier plus bas prioritaire) et porte la rareté réelle de la ligne référentielle, donc un score cohérent. Les jumelés sont cherchés de la commune jusqu'au national, puis complétés par un vivier national. `REFERENCE_DATA_MISSING` reste réservé au cas où le référentiel ne contient aucun candidat pour la catégorie demandée.
- **Rythme de grattage — le carnet de charges.** Un compte ne génère pas un ticket à la demande : il dépense une **charge**. `SCRATCH_CHARGE_CAP = 6`, `SCRATCH_REGEN_MS = 1 200 000` (20 min) et `SCRATCH_START_CHARGES = 6` vivent dans `game_config` (§4.1 de `.docs/02-database.md`) : aucune constante en dur, aucun `CHECK` sur le plafond. Une charge se régénère tant que le solde est sous le plafond ; **au plafond la régénération est suspendue** — rien ne s'accumule, rien n'est perdu. Un compte neuf démarre **au plafond**, jamais à 1 : la première session doit produire un vrai ticket, et la médaille « premier ticket gratté » doit frapper sur un objet réel.
- **La limite porte sur la génération, pas sur la case.** « 1 carte toutes les 20 minutes » se lit « 1 ticket toutes les 20 minutes ». Compter les cases rendrait un ticket de 16 cases long de huit heures et contredirait le geste. « Stocker 6 cartes » se lit donc « 6 tickets en réserve ». Le ticket reste unique et actif : `tickets_one_active_per_user` n'est pas touché, la charge est bankée séparément.
- **Le solde est dérivé, jamais incrémenté par une requête.** Il se calcule depuis `last_regen_at` :

  ```text
  solde = min(plafond, charges + ⌊max(0, now − last_regen_at) / regen⌋)
  charges créditées g = solde − charges
  si g > 0 et solde < plafond : last_regen_at += g × regen   # conserve le reste fractionnaire
  si solde = plafond          : last_regen_at = now           # fige le compte
  dépense depuis le plafond    : last_regen_at = now           # arme le compte à rebours
  ```

  Avancer `last_regen_at` de `g × regen` et non jusqu'à `now` est ce qui empêche de perdre les minutes déjà écoulées vers la charge suivante : c'est le seul détail qui distingue un carnet juste d'un carnet qui « avale » une minute à chaque lecture.
- **Une seule transaction, un seul verrou.** La dépense d'une charge, la génération du ticket et le tirage se font sous `SELECT … FOR UPDATE` sur la ligne de charges : deux requêtes parallèles ne peuvent pas dépenser la même dernière charge.
- **Pas de sondage.** L'API rend `charges` et `nextChargeAt` (`null` au plafond) ; le client fait défiler le compte à rebours localement à partir de ces deux valeurs et se resynchronise à chaque mutation. `/charges` n'est pas appelé chaque minute, et le service worker ne met jamais un solde en cache.
- **Un second seau, hors plafond et hors régénération.** `user_scratch_charges.bonus_charges` (contrat `0025`, §4.7 et §4.13 de `.docs/02-database.md`) porte les charges gagnées au Palmarès. Il n'est **jamais plafonné**, ne se régénère **jamais**, et une charge bonus se consomme **avant** une charge normale : six charges normales plus un gain de trois bonus font neuf grattages. `nextChargeAt` ne décrit que le seau normal ; le bonus n'a aucun compte à rebours. Un carnet `charges = 0` avec `bonus_charges > 0` peut encore gratter, donc La Sonnette ne sonne pas : `user_scratch_charges_empty_idx` n'indexe que `charges = 0 and bonus_charges = 0`.
- **Découverte sans compte (P0.5).** Un visiteur peut ouvrir une session Better Auth anonyme et gratter au plus `GUEST_DISCOVERY_TICKETS = 2` tickets d'essai, sans consommer de charge, avec une expiration `GUEST_DISCOVERY_TICKET_TTL_HOURS = 24` et sans recevoir aucune quête, récompense, notification, secret ni Cadastre. Les cartes obtenues sont transférées au compte créé ou joint par `POST /api/v1/guest/claim`, puis le compte invité est supprimé (`.docs/02-database.md` §4.22).

### 2.7 Rareté inversée des rues

Les petits villages ont souvent des noms de rues uniques (`N = 1`, 3 000 pts), tandis que les grandes villes ont des rues génériques. Une petite commune bien associée à sa rue unique peut rivaliser avec une métropole. C'est une mécanique centrale, pas un détail.

### 2.8 Économie — les écus

La monnaie du jeu s'appelle l'**écu** (pluriel : écus). C'est un **nom d'affichage** : la colonne reste `currency`, le grand-livre reste `currency_ledger`, et le renommer n'exige aucune migration.

- **Un compte neuf démarre à 0 écu.** Le solde ne monte que par une ligne de `currency_ledger`, jamais par une écriture directe sur `user.currency`.
- **Les robinets sont bornés.** Les médailles (V1) et le Palmarès compétitif (phase 44) sont ouverts ; l'achat contre de l'argent réel (La Boutique) est **fermé** — `SHOP_ENABLED = false` et la CGV a été retirée (journal du 2026-11-26). **Les bonus quotidiens sont interdits hors missions et série encadrées par `game_config` ; chaque robinet est plafonné et révocable sans redéploiement.** Cinq missions quotidiennes (`SCRATCH_TICKETS` 3 à 10 tickets grattés, `FIND_LEGENDAIRE` 1 légendaire, `FIND_EPIQUES` 1 à 3 épiques, `SAVE_ONE_TABLEAU` 1 tableau, `CRAFT_CARDS` 1 à 3 fontes ; 5 écus chacune, +10 écus quand toutes sont réclamées) et une série de jours (`DAILY_STREAK_ENABLED`, 1 charge bonus au 7e jour consécutif) sont réglées par `DAILY_*` et coupables par interrupteur ; la journée est la date civile d'`Europe/Paris`, et les cibles variables sont tirées de façon déterministe par jour dans leurs bornes (`dailyQuestTarget`). Le carnet de bienvenue (`WELCOME_GIFT_*`, 100 écus + 2 charges une seule fois), les souhaits (`WISHLIST_*`), les récompenses de complétion (`COMPLETION_*`, 50/250 écus hors catalogue des médailles) et les paliers de parrainage (`REFERRAL_MILESTONE_*`) suivent la même règle : serveur autoritaire, montants en `game_config`, idempotence portée par une clé primaire ou un grand-livre unique.
- **Le robinet des médailles est fini.** Chaque prime est unique et versée une seule fois, ce qui borne l'inflation. C'est la différence structurelle avec une prime récurrente.
- **Idempotence.** Une prime s'écrit `currency_ledger.reason = 'ACHIEVEMENT:<key>'` dans la transaction qui insère `user_achievements (user_id, achievement_key)` ; la clé primaire composite fait qu'un rejeu ne paie pas. `MARKET_BUY` et `MARKET_SELL` restent les deux autres motifs existants.
- **Le catalogue vit dans `packages/shared`**, pas en base : clé, famille, seuil, montant. Il est verrouillé par `packages/spec`, aucune prime ne se modifie depuis un écran d'administration. Budget d'ouverture : **6 480 écus** au total, dont **2 920** pour la seule famille « collection ».
- **Le catalogue dépasse le plus gros pack, il ne le vaut plus.** La somme des **41** primes est de
  **6 480 écus**, soit **8 % de plus** que le `PACK_6000` (6 000 écus) : la progression gratuite
  reste une récompense de long terme, et la boutique un raccourci, jamais le chemin. L'écart est
  volontaire — quatre médailles de territoire (25 et 150 communes, 25 et 150 rues, 480 écus) se
  collectionnent, elles ne s'achètent pas : un pack qui donnerait le catalogue complet rendrait la
  chasse au territoire achetable.
- **Quatre packs, un ratio croissant.** Le catalogue fermé des packs vit dans `packages/shared/src/packs.ts` : module pur, sans dépendance, sans `process.env` lu, sans accès réseau, verrouillé par `packages/spec/src/packs.spec.ts` (ratio écus/€ strictement croissant d'un pack au suivant). Il ne contient que le **nom** de la variable Stripe, jamais un identifiant `price_…` réel.

| Clé | Écus | Prix TTC | Bonus | Variable d'environnement |
| :--- | ---: | ---: | ---: | :--- |
| `PACK_500` | 500 | 4,99 € | 0 % | `STRIPE_PRICE_PACK_500` |
| `PACK_1200` | 1 200 | 9,99 € | 20 % | `STRIPE_PRICE_PACK_1200` |
| `PACK_2500` | 2 500 | 19,99 € | 25 % | `STRIPE_PRICE_PACK_2500` |
| `PACK_6000` | 6 000 | 44,99 € | 33 % | `STRIPE_PRICE_PACK_6000` |
- **La boutique est fermée.** `SHOP_ENABLED = false` et la CGV a été retirée (journal du 2026-11-26) : aucun pack n'est achetable aujourd'hui. Le catalogue des quatre packs et ses contrats restent dans le code, verrouillés pour le jour où la boutique rouvrira sous réserve des préalables juridiques de `.docs/05-deploiement.md` §7. Trois comportements restent verrouillés par `packages/spec/src/shop.spec.ts` :
  - **Seul un paiement encaissé crédite.** `creditPurchase` ignore tout `checkout.session.completed` dont `payment_status` ne vaut pas `paid` : une session terminée mais impayée (moyen de paiement différé) n'écrit aucune ligne de `currency_ledger`. La garde vit dans la route et non dans l'adaptateur Stripe, donc elle vaut pour tout prestataire.
  - **Une panne du prestataire n'est pas un 500.** Une erreur Stripe (prix inconnu, clé révoquée, devise refusée) est traduite en `ShopProviderError` et répond `502 SHOP_PROVIDER_ERROR` avec un message français ; seuls le `type` et le `code` rendus par Stripe sont journalisés, jamais la clé. `SHOP_DISABLED` reste un `503`.
  - **Facture et consentement.** `invoice_creation` est activée à chaque session, et `consent_collection.terms_of_service` est piloté par `SHOP_REQUIRE_TOS_CONSENT`. L'interrupteur est **éteint par défaut** : Stripe refuse `terms_of_service: 'required'` tant qu'aucune URL de CGV n'est enregistrée dans le Dashboard (Settings → Business → Public details), et un checkout cassé serait pire qu'une case absente.
- **Aucune médaille ne récompense une dépense d'argent réel**, jamais : cela mêlerait le pay-to-win à la progression, et la boutique doit rester un raccourci, pas le chemin.
- **Interrupteur.** `ACHIEVEMENT_PAYOUTS_ENABLED` coupe les primes sans migration, sans retirer les médailles déjà obtenues.
- **Le robinet du Palmarès est borné par la collection.** La phase 44 paie le classement hebdomadaire (60 / 30 / 10 écus, plus 3 et 1 charges bonus) et le quotidien (10 écus à chaque premier du jour) ; le thème de la semaine (« Le Thème », `THEME`) verse la base hebdomadaire du podium majorée de 15 écus et 1 charge par place (`PALMARES_THEME_ECUS_BONUS`, `PALMARES_THEME_CHARGES_BONUS`), avec un badge de période `THEME`. Le débit est borné par la collection elle-même : une composition couronnée est inéligible en `S` et `S+1`, donc morte deux semaines, et le quotidien ne paie que le maximum du jour. Les montants vivent dans `game_config` (`PALMARES_*`, §4.1 de `.docs/02-database.md`), jamais dans `packages/shared` : un barème de concours se règle. `PALMARES_PAYOUTS_ENABLED` coupe les écus **et** les charges sans retirer les badges déjà gagnés ; le règlement est idempotent (`palmares_settlements` et `currency_ledger_palmares_uniq`), et un badge survit à la suppression de son tableau ou de sa carte.
- **Le robinet du parrainage est borné par le plafond mensuel.** Chaque filleul qualifié vaut `REFERRAL_REWARD_ECUS` (50) au parrain et `REFERRAL_BONUS_CHARGES` (1) au filleul, mais au plus `REFERRAL_MONTHLY_CAP` (10) filleuls rémunérés par parrain et par mois UTC — soit 500 écus par mois au maximum. Aucun achat n'est requis, la boutique est fermée, et `REFERRAL_PAYOUTS_ENABLED` coupe écus et charges sans retirer un acquis. Détail au §2.11.
- **Le ticket ne se vend jamais.** Vendre de la monnaie à valeur fixe est une microtransaction ; vendre des tickets aléatoires est un coffre à butin, et la réglementation française des jeux d'argent (ANJ) s'appliquerait. Le ticket gratuit reste la seule source de cartes — c'est aussi ce qui empêche la limite de charges de devenir un péage.
- **Plafond quotidien.** `SHOP_DAILY_PURCHASE_CAP` (12 000 écus) est lu dans `game_config` **avant** l'appel à Stripe et hors transaction : un aller-retour réseau ne tient aucune transaction ouverte. Un achat qui ferait dépasser le cumul crédité depuis minuit UTC répond `429 SHOP_DAILY_CAP_REACHED` sans créer de session ; un paiement déjà effectué reste crédité par le webhook.
- **Remboursement.** Un remboursement Stripe écrit une contrepartie négative `PURCHASE_REFUND:<session.id>` **proportionnelle** au montant rendu et plafonnée au crédit initial. Le solde n'est jamais négatif : la ligne est écrite, le solde ramené à 0, et `SHOP_REFUND_NEGATIVE` journalisé. Aucune table nouvelle — le grand-livre suffit.

### 2.9 Relations — amis et vitrine publique

- **L'amitié est symétrique et consentie.** Une demande, une acceptation. Le statut `DECLINED` est conservé pour que la demande ne resurgisse pas, et seul le demandeur d'origine peut la rouvrir, après un délai de `game_config`.
- **Une seule relation par paire**, quel que soit le sens de la demande : index unique sur `(least(a, b), greatest(a, b))`. Sans lui, deux demandes croisées créent deux amitiés.
- **Seules les amitiés `ACCEPTED` comptent** pour les médailles sociales. Un élevage de comptes factices coûte donc une acceptation par compte et par jour, plafonnée par `FRIEND_REQUEST_DAILY_CAP`.
- **Le blocage est unilatéral et silencieux** : il supprime toute relation pendante ou acceptée dans les deux sens et masque la vitrine aux deux comptes. Il ne notifie jamais la personne bloquée.
- **La vitrine est publique par défaut, révocable.** `/players/:id` montre le pseudo, l'ancienneté, le nombre de cartes, la complétude par catégorie, le meilleur tableau, les badges de concours, les annonces ouvertes et le nombre d'amis. Elle ne montre **jamais** l'adresse électronique, le solde, la session, l'état `locked`, `grid` ni `treasure_index` — même liste que l'invariant de non-exposition du §2.6.
- **Une vitrine privée répond `404`, pas `403`** : un 403 confirmerait l'existence du compte, exactement ce que la vitrine privée cherche à éviter. Même raisonnement que `CARD_NOT_VISIBLE`.
- **Le `sitemap.xml` ne promeut que les vitrines qui ont à montrer.** Une vitrine n'est annoncée que si elle possède au moins une carte ou une bio écrite (après `btrim`) ; une vitrine vide reste **atteignable et indexable**, elle n'est simplement pas annoncée — des milliers de pages creuses au même titre dilueraient le budget de crawl.
- **Le troc se propose depuis les amis, jamais depuis la vitrine.** Une amitié `ACCEPTED` ouvre la collection **troquable** de l'autre (`GET /api/v1/trades/friends/:id/cards`) : la liste exclut les cartes `locked` et celles engagées dans une offre `PENDING`, dans les deux sens, et `/players/:id` ne la rend jamais. Un non-ami reçoit `403 FRIEND_REQUIRED`, sa propre collection `400 FRIEND_SELF`. **La collection n'est plus tronquée à cinquante cartes** : la route rend toute la collection libre, dans l'ordre `score desc, acquired_at desc, id asc`, et le seul plafond restant est un garde-fou de **5 000** cartes (le même que `GET /cards`). La réponse porte `total`, le vrai compte de cartes libres d'avant ce plafond, pour que le dialogue puisse dire honnêtement qu'il n'affiche que les 5 000 premières. L'exclusion `PENDING` est un anti-join SQL appliqué **avant** toute troncature : une carte engagée au score bas est cachée même si elle sort du premier page, ce que l'ancien `LIMIT` placé avant le filtre laissait fuir. **Le sélecteur est calculé dans le navigateur**, sur les deux listes du dialogue (les cartes de l'ami comme les siennes) : recherche par nom ou code public, filtres par catégorie et par rareté, cinq tris (score croissant/décroissant, rareté croissante/décroissante, nom A→Z), réutilisant la normalisation et les règles de code du Cadastre (`collection-search.ts`). Aucun de ces paramètres ne part vers l'API : les noms sont déjà résolus dans la charge utile, et un `q` serveur joindrait les quatre tables de référentiel pour rien.
- **Le Palmarès nomme ses auteurs par `pseudo`**, l'identité publique déjà employée par le marché, et n'offre un lien vers la vitrine que lorsque `profile_public` est vrai : une vitrine privée répond `404` par dessein, et la salle ne doit pas proposer un lien mort.
- **`pseudo` devient une identité publique.** Il est aujourd'hui `required` côté Better Auth, `nullable` en base, sans contrôle de longueur ni d'unicité. La vitrine exige donc un index unique sur `lower(pseudo)` et une validation de forme (3 à 24 caractères) **avant** d'être rendue linkable.
- **Les salles** (amis, vitrine) sont nommées dans `DESIGN_SYSTEM.md` au moment de leur phase, pas ici : la coquille et le rail restent les propriétaires de la nomenclature.

### 2.10 L'Atelier — la fonte des doublons

- Un **groupe** est l'ensemble des cartes d'un joueur de **même catégorie, même `ref_code` et même rareté**. Trois copies **libres** donnent une carte du palier suivant, et une action consomme **exactement trois** copies — jamais tout le groupe.
- Une copie est **libre** si elle n'est ni `locked`, ni dans une annonce ouverte, ni dans une offre de troc `PENDING`. Une copie posée dans un `tableaux` **est consommable** : la fonte ne laisse pas un trou, elle **élève l'emplacement** — la carte produite, de même catégorie et de même `ref_code`, remplace chaque copie consommée dans les tableaux du joueur qui la citaient, le `tableaux.score` est recalculé dans la même transaction, et la composition élevée est réenregistrée. Une composition couronnée transmet sa couronne (`last_crowned_period`) à la composition élevée, sans quoi une fonte permettrait de rejouer le même combo sans attendre `S+2`. Un tableau d'une **semaine close** est réglé (`settleWeek`, idempotent) **avant** d'être réécrit : une fonte tardive ne peut pas changer un podium payé. Seules les copies en vente ou en troc sont écartées, jamais détruites : `409 CARD_ENGAGED` ne tombe que si trois copies libres manquent.
- Le palier produit suit `CRAFT_TRANSITIONS` de `packages/shared/src/atelier.ts`. `LÉGENDAIRE` est le plafond et **`MYTHIQUE` n'est jamais produit** (`409 CRAFT_CEILING`).
- **Score produit** : `EDITION_SCORE[palier cible] + round(0,6 × moyenne des scores consommés)`. Le ratio est borné par les données du jeu — la fenêtre utile est `(0,556 ; 0,600]` — et il garantit deux propriétés verrouillées par spec : la carte produite vaut **strictement plus** que chacune des copies détruites, et **jamais plus de 3 500**, le barème Mythique.
- **La rénovation change l'édition d'une carte ; l'Atelier crée une carte.** Une carte fondue vaut donc le barème de son palier, là où une carte rénovée garde le score de son lieu **plus le différentiel de palier du §2.4** (`score_base + renovationBonus`). Deux cartes `(COMMUNE, X, ÉPIQUE)` peuvent avoir des scores différents selon leur origine : `user_cards.score` est une valeur **par carte**, figée à l'insertion.
- La fonte est **déterministe et gratuite** : aucun RNG, aucun écu, aucun ordonnanceur. `source = 'CRAFT'` porte la provenance, et la marque de fonte la rend visible sur la planche.
- Détail complet : `.docs/11-atelier.md`.

### 2.11 Le Parrainage — le lien unique

- **Un lien par joueur, jamais un lien partagé.** `GET /api/v1/referral` rend le code du joueur et
  son état ; le code est créé **paresseusement** à la première demande, jamais à l'inscription, et
  vit dans `user_referral_codes` (clé `user_id`, `code` unique, dix caractères d'un alphabet de 32
  sans `l`, `o`, `0` ni `1`). Le lien est `…/register?ref=<code>` : c'est la page d'inscription qui
  reçoit le code, pas une route d'API publique.
- **La réclamation est explicite, pas un crochet d'authentification.** Better Auth n'offre qu'un
  `user.create.before` ; l'inscription dépose le `?ref=` dans `sessionStorage`, et le client appelle
  `POST /api/v1/referral/claim` **après** le `signUp` réussi, avec la session ouverte. Le service
  refuse un code inconnu, l'auto-parrainage, et un compte plus vieux que
  `REFERRAL_CLAIM_WINDOW_MS` (7 jours). `referrals` est clé par `referred_id` : un second code ne
  réécrit jamais la première attribution.
- **La qualification se constate au grattage.** Un filleul est qualifié quand il a gratté
  **6 tickets distincts** (`REFERRAL_MIN_TICKETS`), c'est-à-dire six `ticket_reveals` sur six
  `ticket_id` différents : une carte achetée ou transférée ne compte pas. Le constat est fait dans
  la transaction de `POST /tickets/:id/scratch`, après la révélation, sous la ligne `referrals` ;
  aucun ordonnanceur n'existe, et un filleul qui n'a jamais été réclamé ne coûte qu'un index.
- **La prime est bornée, idempotente et interruptible.** Le parrain reçoit
  `REFERRAL_REWARD_ECUS` (50 écus) par filleul qualifié, le filleul `REFERRAL_BONUS_CHARGES`
  (1 charge bonus). `rewarded_at` et `currency_ledger_referral_uniq` portent l'idempotence ;
  `REFERRAL_MONTHLY_CAP` (10) borne les filleuls rémunérés par parrain et par mois UTC, sans report
  au mois suivant ; `REFERRAL_PAYOUTS_ENABLED` coupe écus et charges sans rien retirer. Les six
  montants vivent dans `game_config`, jamais dans `packages/shared`.
- **Aucun achat n'est requis.** La boutique est fermée, le filleul ne paie rien, et le parrainage
  ne crédite que des écus gagnés : la récompense ne peut pas glisser vers la vente à prime
  (`.docs/06-cadre-juridique.md`). L'écart avec la recommandation « cartes ou charges » y est
  consigné et borné par le plafond.
- **Le lien là où le joueur partage.** La section « Parrainage » de `/compte` montre le lien, le
  nombre de filleuls, le solde de primes du mois et les règles ; le partage de `/atlas` et le
  partage d'une carte depuis Le Cartel remplacent l'URL nue par ce lien. Leurs textes d'invitation
  ne portent que le pseudo ou la carte, les compteurs et le lien — jamais le courriel, le solde ou
  un identifiant de carte.

### 2.12 Les Défis du Cadastre — défi du jour et duels asynchrones

- **Trois questions déterministes par tirage.** `createQuestionSet(seed, pool)` tire une
  question `DEPARTEMENT` (4 départements), une `POPULATION` (4 valeurs) et une `COMPARE`
  (2 communes, 2 options) depuis le pool `ref_communes` trié par code INSEE. Le seed du défi
  du jour est la date civile `YYYY-MM-DD` à Europe/Paris ; celui d'un duel est un UUID tiré par
  le serveur. La forme publique `GeoQuestionPublic` ne contient jamais `correctOptionId` ; le
  serveur seul vérifie les réponses (`validateAnswers`).
- **Une tentative par joueur et par jour.** `POST /challenges/daily` verrouille la ligne
  `"user"` (`FOR UPDATE`) et insère dans `geo_challenge_attempts` (clé primaire
  `(user_id, challenge_date)`). Le barème `game_config` paie 0 écu (0–1 bonne réponse), 5 écus
  (2) et 10 écus (3), crédités une seule fois via `currency_ledger` raison
  `GEO_CHALLENGE:<jour>`. Un second essai répond `409 CHALLENGE_ALREADY_PLAYED` ; une réponse
  inconnue ou incomplète `422 CHALLENGE_INVALID_ANSWER`.
- **Un duel n'oppose que deux amis acceptés et non bloqués.** `POST /challenges/duels` exige
  une ligne `friendships` `ACCEPTED` (patron symétrique de `pairCondition`/`blockCondition`),
  refuse soi-même (`409 DUEL_SELF`), un non-ami (`403 FRIEND_REQUIRED`) et un quatrième défi
  ouvert le même jour (`409 DUEL_DAILY_LIMIT`, `GEO_DUEL_DAILY_LIMIT`). Le duel expire après
  `GEO_DUEL_TTL_HOURS` (72 h) ; les échéances sont balayées en tête de chaque lecture et
  écriture (`expireDueDuels`). Seul l'adversaire lit les questions d'un duel `PENDING`
  (`GET /duels/:id` rend `questions: []` au créateur et hors `PENDING`), le joue
  (`POST /duels/:id/play`) ou le refuse (`POST /duels/:id/decline`). Le gagnant réel (adversaire
  si `outcome = 'WIN'`, créateur si `outcome = 'LOSS'`) reçoit `GEO_DUEL_WIN_ECUS` (10 écus) via
  `currency_ledger` raison `GEO_DUEL_WIN:<duelId>`, une seule fois par duel ; une égalité termine
  `COMPLETED` sans crédit. `rewardEcus` dans la réponse est le gain propre de l'adversaire
  appelant : `0` s'il perd ou fait égalité, `GEO_DUEL_WIN_ECUS` s'il gagne.
- **Le créateur répond à ses trois questions avant de créer le duel.** `GET
  /api/v1/challenges/duel-preview?opponentId=…` rend les trois questions publiques et un jeton
  signé HMAC-SHA256 (`BETTER_AUTH_SECRET`, 15 min) qui porte le `seed` tiré par le serveur,
  le couple créateur/adversaire et l'échéance. `POST /duels` accepte ce jeton optionnel
  (`previewToken`) et recalcule le score du créateur sur ce jeu exact ; sans jeton, un seed
  neuf est tiré (compatibilité des appels directs). Le client ne choisit donc jamais le seed
  et ne peut pas altérer le jeu. Un jeton altéré, expiré ou destiné à un autre couple répond
  `422 CHALLENGE_INVALID_PREVIEW`.
- **Désactivation propre.** `GEO_CHALLENGES_ENABLED = false` fait répondre `enabled: false`
  aux lectures (`questions: []`, `result: null`, `duels: []`) et `503
  GEO_CHALLENGES_DISABLED` à toutes les écritures, sans rien modifier en base. Les comptes
  invités reçoivent `403 GUEST_REGISTRATION_REQUIRED` par le middleware `authPlugin`.

### 2.13 Les Cercles de cartographes — progression collective et récompense hebdomadaire

- **Un seul cercle par joueur, dix membres au plus.** Un cercle porte un nom (3 à 30 caractères,
  espaces normalisés) et un emblème (1 à 8 graphèmes). Son code d'invitation fait 6 caractères sur
  l'alphabet non ambigu `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. La création et l'adhésion verrouillent
  `"user"` puis le cercle (`FOR UPDATE`) ; un joueur déjà membre reçoit `409 CIRCLE_ALREADY_MEMBER`,
  un onzième membre `409 CIRCLE_FULL`, un code inconnu `404 CIRCLE_CODE_NOT_FOUND`. Le départ du
  propriétaire transmet la propriété au membre restant le plus ancien `(joined_at, user_id)`, ou
  supprime le cercle vide.
- **Progression hebdomadaire collective et paliers.** La semaine commence le lundi 00:00
  Europe/Paris (`weekStartParis`). La progression compte les cartes **différentes**
  `(category, ref_code)` des `user_cards` de tous les membres acquises depuis cette borne, hors
  `MONUMENT`, et le nombre d'exemplaires acquis dans la semaine par rareté exacte (`EPIQUE`,
  `LEGENDAIRE`, `MYTHIQUE`, doublons inclus, hors `MONUMENT`). Trois paliers
  (`CIRCLE_WEEKLY_TIERS`) : `ECLAIREUR` (Éclaireurs) 150 cartes différentes + 3 Épiques → 10
  écus ; `EXPLORATEUR` (Explorateurs) 300 cartes différentes + 8 Épiques + 1 Légendaire → 20
  écus ; `MAITRE` (Maîtres cartographes) 500 cartes différentes + 15 Épiques + 3 Légendaires + 1
  Mythique → 30 écus par membre. Chaque membre peut réclamer chaque palier atteint une seule fois
  par semaine ; le crédit passe par `currency_ledger` raison
  `CIRCLE_WEEKLY:<circle_id>:<week_start>:<tierId>` et une ligne unique par palier dans
  `circle_weekly_claims`. Sans `tierId`, la réclamation vise le premier palier atteint non
  réclamé. Palier inconnu : `422 CIRCLE_TIER_UNKNOWN` ; palier non atteint : `409
  CIRCLE_GOAL_NOT_REACHED` ; palier déjà réclamé : `409 CIRCLE_REWARD_ALREADY_CLAIMED` ; autre
  semaine : `409 CIRCLE_WEEK_NOT_ACTIVE`.
- **Classement hebdomadaire.** Les cercles sont ordonnés par cartes différentes décroissantes,
  puis nombre de membres décroissant, puis identifiant croissant ; le rang est global et la page
  borne `limit` à 50 et `offset` à 0. La réponse porte aussi le résumé classé du cercle du lecteur,
  avec `rarityCounts` et `tiersReached` par entrée.
- **Désactivation propre.** `CIRCLES_ENABLED = false` fait répondre `enabled: false` aux lectures
  et `503 CIRCLES_DISABLED` à toutes les écritures, sans rien modifier en base. Les invités sont
  refusés par la garde `403 GUEST_REGISTRATION_REQUIRED`.

### 2.14 Enchères encadrées — séquestre, anti-snipe et protection du dernier exemplaire

- **Création encadrée.** Un vendeur met une carte aux enchères avec `startPrice ≥ 1`,
  `minIncrement ≥ 1` et une durée entière bornée par `AUCTION_MIN_DURATION_HOURS` /
  `AUCTION_MAX_DURATION_HOURS` (1 à 48 h par défaut, sinon `422 AUCTION_INVALID_DURATION`). La
  carte doit être non verrouillée et ne participer à aucune autre opération (`409 CARD_LOCKED` ou
  `409 CARD_ALREADY_ENGAGED`). Le vendeur doit posséder au moins deux `user_cards` de la même
  référence `(category, ref_code)` : sinon `409 AUCTION_LAST_COPY_PROTECTED`. Au plus
  `AUCTION_MAX_ACTIVE_PER_SELLER` enchères `OPEN` par vendeur (`409 AUCTION_LIMIT_REACHED`). La
  création pose `user_cards.locked = true`, ce qui suffit à refuser la carte au marché à prix fixe,
  au troc et à L'Atelier. La carte reste verrouillée jusqu'au règlement ou à l'annulation.
- **Séquestre des mises.** La première mise vaut `startPrice`, les suivantes `currentPrice +
  minIncrement` (`409 AUCTION_BID_TOO_LOW` en dessous). Chaque mise est débitée immédiatement
  (`currency_ledger` `AUCTION_BID:<auction_id>:<bid_id>`) et la mise précédente remboursée dans la
  même transaction (`AUCTION_REFUND:<auction_id>:<prev_bid_id>`). Un solde insuffisant répond
  `409 INSUFFICIENT_FUNDS` sans écriture ; le vendeur ne peut pas miser sur sa propre enchère
  (`409 AUCTION_SELF_BID`). Enchère fermée ou échue : `409 AUCTION_NOT_OPEN`. Les portefeuilles
  sont verrouillés (`FOR UPDATE`, utilisateurs par `ORDER BY id`) pour interdire tout solde négatif
  ou double traitement.
- **Anti-snipe.** Une mise reçue alors qu'il reste au plus `AUCTION_ANTISNIPE_SECONDS` (120 s par
  défaut) avant `ends_at` repousse `ends_at` de exactement cette durée ; plus tôt, l'échéance ne
  bouge pas.
- **Annulation.** Le vendeur seul peut annuler (`403 NOT_AUCTION_OWNER`), uniquement avant toute
  mise (`409 AUCTION_HAS_BIDS`) : statut `CANCELLED` et carte déverrouillée.
- **Règlement paresseux et planificateur.** `settleDueAuctions` traite les enchères `OPEN` dont
  `ends_at <= now` sous `FOR UPDATE SKIP LOCKED`, une transaction par enchère, et il est appelé en
  tête de chaque lecture/écriture ainsi que périodiquement par `auction-scheduler.ts` (clé
  consultative `2_147_483_045`). Avec gagnant : statut `SOLD`, `winner_id`, `final_price`,
  `settled_at`, carte transférée à l'acheteur (`locked = false`, `source = 'MARKET'`), vendeur
  crédité (`AUCTION_SALE:<auction_id>`), notifications `AUCTION_SOLD`/`AUCTION_WON`, puis
  `evaluateCadastre`/`evaluateMecene`. Sans mise : statut `EXPIRED` et carte déverrouillée. Un
  second passage est idempotent.
- **Désactivation.** `AUCTIONS_ENABLED = false` fait répondre `{ enabled: false, auctions: [] }` à
  `GET /` et `{ enabled: false, selling: [], bidding: [], balance: 0 }` à `GET /mine` ;
  `GET /:id` et toutes les écritures répondent `503 AUCTIONS_DISABLED`.

### 2.15 Monuments du Patrimoine — fragments, éditions limitées et exclusions

- **Catalogue.** `ref_monuments` porte 24 monuments sourceés et crédités (`.docs/02-database.md`
  §4.27), couvrant les 18 régions (métropole et cinq DROM). Chaque entrée expose `code`, `nom`,
  `codeDepartement`, `codeRegion`, `departementNom`, `regionNom`, `description`, `rarete`,
  `scoreBase` (barème des éditions), `edition`, `imageUrl`, `imageCredit`, `availableFrom`,
  `availableTo` et `owned`. La catégorie `MONUMENT` est une catégorie d'affichage et de collection
  (`DisplayCategory`), jamais une catégorie de jeu : `CATEGORY` reste `REGION`, `DEPARTEMENT`,
  `COMMUNE`, `RUE`.
- **Fragments de patrimoine.** Deux sources, uniques par joueur, par journée civile
  `Europe/Paris` et par source (`user_patrimoine_grants`) : `QUESTS` quand toutes les quêtes
  quotidiennes du jour sont réclamées (bonus `ALL_QUESTS`), `CHALLENGE` quand le défi du jour du
  Cadastre est réussi 3/3. La contrainte primaire `(user_id, day, source)` porte l'idempotence :
  rejouer un déclencheur ne crédite aucun second fragment. Un fragment crédité incrémente
  `user_patrimoine.fragments` ; `MONUMENTS_ENABLED = false` rend le crédit sans effet.
- **Ouverture de carnet.** `POST /monuments/draw` coûte `MONUMENTS_DRAW_FRAGMENTS` fragments (5 par
  défaut), sous transaction et verrou `user_patrimoine FOR UPDATE`. Le tirage est uniforme (RNG
  injecté côté service) parmi les monuments de la fenêtre active non déjà possédés ; les bornes
  `available_from` / `available_to` sont incluses, `null` signifie toujours actif. La carte est
  insérée directement dans `user_cards` avec `category = 'MONUMENT'`, `ref_code = code`,
  `rarity = rarete`, `score = score_base`, `kind = 'BASE'`, `source = 'BASE'` : aucun blason,
  aucun tirage standard, aucun événement de quête ni de rareté. Les fragments sont décrémentés de
  exactement le coût.
- **Refus propres.** Fragments insuffisants : `409 MONUMENTS_NOT_ENOUGH_FRAGMENTS` ; aucun
  monument actif non possédé : `409 MONUMENTS_COMPLETE` ; Patrimoine désactivé :
  `503 MONUMENTS_DISABLED`. Dans les deux refus de tirage, aucun fragment n'est perdu.
  `GET /monuments` désactivé renvoie quand même la projection du catalogue avec `enabled: false`,
  les fragments et le coût, sans autoriser de tirage.
- **Éditions limitées.** Quatre monuments portent `edition = 'Édition 2026'` sur la fenêtre
  `2026-01-01` → `2027-01-01`. Un monument hors fenêtre reste visible dans le catalogue et dans la
  collection s'il est possédé, mais n'est jamais proposé au tirage. La donnée `edition` reste
  portée par l'API et la base ; l'interface joueur n'affiche ni badge ni mention « Édition 2026 ».
- **Exclusions.** `MONUMENT` n'est jamais produit par `weightedCategory` ni par un ticket
  (`drawCard` répond `422 MONUMENT_NOT_DRAWABLE`). Le marché à prix fixe, les enchères et le troc
  répondent `409 MONUMENT_NOT_TRADEABLE`, L'Atelier `409 MONUMENT_NOT_CRAFTABLE`, la fonte des
  doublons exclut les monuments par requête (aucun exemplaire consommé) et le Tableau répond
  `400 INVALID_CARD_SET` ; Palmarès et thèmes ignorent la catégorie. Aucune de ces tentatives ne
  débite ni ne mute la carte.

---

### 2.16 Passeport du cartographe et commune de cœur

- **Passeport privé.** Chaque joueur enregistré tient une liste d'étapes « commune visitée »
  (`travel_entries`, une par commune, clé `(user_id, code_insee)`), avec une date de visite
  `AAAA-MM-JJ` réelle et non future comparée au jour civil `Europe/Paris`, et une note facultative
  de 280 caractères au plus. Le Passeport est plafonné à 200 communes ; une mise à jour d'une
  commune déjà présente reste permise au plafond. Les compteurs comptent les communes, départements
  et régions distincts.
- **Commune de cœur.** Chaque joueur peut choisir une commune de cœur dans `ref_communes`
  (`user_profiles.commune_coeur_code`, `null` pour la retirer). Elle apparaît sur sa vitrine
  publique `/players/:id` uniquement si `profile_public` est vrai, après la garde existante qui
  répond le même 404 pour un compte inconnu, une vitrine privée ou un blocage. Aucune étape de
  voyage n'est jamais exposée par une route publique.
- **Autorité serveur.** La commune et la date sont validées côté serveur contre le référentiel et
  l'horloge de Paris ; les erreurs stables sont `PASSPORT_COMMUNE_NOT_FOUND` 404,
  `PASSPORT_LIMIT_REACHED` 409, `PASSPORT_INVALID_DATE` 422 et `PASSPORT_INVALID_NOTE` 422.

## 3. Stack technique

| Couche | Technologie |
| :--- | :--- |
| Monorepo | Bun workspaces |
| API | Bun + Elysia + TypeBox |
| Base de données | PostgreSQL 16 |
| Accès DB | Kysely + migrations versionnées |
| Authentification | Better Auth (adaptateur Kysely/Postgres) |
| Client API typé | Eden Treaty (`@elysia/eden`) |
| Frontend | React 19 + TypeScript + Vite |
| Routing | TanStack Router (file-based) |
| Données serveur | TanStack Query |
| Tableaux | TanStack Table |
| Formulaires | TanStack Form |
| Style | TailwindCSS + SVG/CSS procédural |
| Conteneurs | Docker + Docker Compose |

---

## 4. Règles d'architecture

### 4.1 Règles générales

- **Tout s'exécute dans un conteneur.** Ne jamais lancer `bun`, `npm`, `tsc`, `vite` ou un script de build sur la machine hôte.
- **Spec-first** : `packages/spec` est la source de vérité exécutable. Le code s'adapte aux tests de spécification, jamais l'inverse.
- **Français uniquement** : aucun framework i18n, aucun texte anglais visible par le joueur.
- **Serveur autoritaire** : le tirage, la position de la Pépite, les récompenses, la validation des combos, le carnet de charges, les médailles et la monnaie sont décidés côté serveur.
- **Pas d'appel externe au runtime** : les API gouvernementales sont utilisées uniquement par le pipeline d'import.
- **Les routes métier sont fermées par défaut.** Seules la santé, les webhooks de paiement et les profils publics se montent hors du groupe `authPlugin`. `/api/v1/import-status` exige une session : sa charge utile porte des erreurs brutes et un journal qui peuvent contenir chemins, DSN et URL amont.

### 4.2 API — Elysia

- Découper l'API en modules/plugins Elysia (`auth`, `tickets`, `cards`, `tableaux`, `market`, `reference`).
- Déclarer les schémas `body`, `params`, `query` et `response` avec TypeBox (`t`).
- Les schémas `response` sont obligatoires : ils alimentent le typage Eden Treaty.
- Les routes protégées sont montées sur un groupe Elysia dédié (préfixe `/api/v1`) qui utilise le plugin `middleware/auth.ts`. Ses hooks `derive` et `onBeforeHandle` portent `{ as: 'scoped' }` : un hook déclaré dans un plugin est local par défaut et ne protégerait pas les routes du groupe parent.
- Les erreurs ont un code stable (anglais) et un message français.
- Les appels directs à `auth.api.*` ne doivent pas être utilisés pour des mutations sans vérification d'origine/CSRF.
- Les transactions critiques (grattage, achat) utilisent une transaction Kysely et un verrou `FOR UPDATE`.
- **Les routes P0 d'activation et de rétention** vivent sous le groupe protégé `/api/v1`, avec session obligatoire, schémas TypeBox fermés et messages français : `GET /quests/daily`, `POST /quests/daily/:key/claim` (codes `QUEST_UNKNOWN` 405, `QUEST_NOT_COMPLETE`/`QUEST_ALREADY_CLAIMED` 409, `DAILY_QUESTS_DISABLED` 503) ; `GET /welcome`, `POST /welcome/claim` (`WELCOME_GIFT_DISABLED` 503) ; `GET /wishlist`, `POST /wishlist`, `DELETE /wishlist/:category/:refCode`, `GET /wishlist/matches` (`WISHLIST_INVALID_CATEGORY` 422, `WISHLIST_REFERENCE_NOT_FOUND` 404, `WISHLIST_LIMIT_REACHED` 409) ; `GET /completion/rewards`, `POST /completion/rewards/claim` (`COMPLETION_REWARDS_DISABLED` 503) ; `GET /referral/milestones` (sans modifier `GET /referral`). Toutes les progressions, réclamations, soldes et notifications sont décidés côté serveur ; le client ne fait qu'afficher l'état reçu et invalider ses requêtes après une mutation.
- **Découverte sans compte (P0.5).** `GET /api/v1/guest/state` rend l'état invité et pose le cookie HttpOnly signé `hexamap_guest_claim` (72 h) ; `GET /api/v1/guest/ticket` rend `{ ticket: MaskedTicket | null }` en 200 pour l'invité (évite le 404 de `/tickets/current` sur l'écran de découverte) ; `POST /api/v1/guest/claim` réclame les cartes d'un invité pour le compte enregistré connecté (codes `GUEST_SESSION_NOT_FOUND` 404, `GUEST_ALREADY_CLAIMED` 409, `GUEST_NOT_REGISTERED` 403). `POST /api/v1/tickets` route un invité vers le quota `GUEST_TICKET_LIMIT_REACHED` 409 et le TTL, sans charge. Le middleware `middleware/auth.ts` refuse toute autre route protégée à un invité avec `403 GUEST_REGISTRATION_REQUIRED` (« Créez un compte pour accéder à cette salle. »), sauf `/api/v1/tickets/*`, `/api/v1/guest/*`, `GET /api/v1/cards` et les routes Better Auth.
- **Défis du Cadastre (`/api/v1/challenges`).** Routes montées dans `buildProtectedRoutes` avec
  schémas TypeBox fermés : `GET /daily` (`{ enabled, day, questions, played, result }`),
  `POST /daily` (`{ answers: [{ questionId, optionId }] }` → `{ score, correctCount, rewardEcus,
  correctAnswers }`), `GET /duels`, `GET /duel-preview?opponentId=…` (`{ questions, token }`),
  `GET /duels/:id` (`{ duel, questions }`), `POST /duels` (`{ opponentId, answers,
  previewToken? }` → 201 `{ duel }`), `POST /duels/:id/play` (`{ answers }` → `{ duel, outcome,
  rewardEcus }`), `POST /duels/:id/decline` (`{ duel }`). Codes : `CHALLENGE_ALREADY_PLAYED` 409,
  `CHALLENGE_INVALID_ANSWER`/`CHALLENGE_INVALID_PREVIEW` 422, `DUEL_SELF`/`DUEL_DAILY_LIMIT`/
  `DUEL_ALREADY_PLAYED`/`DUEL_EXPIRED` 409, `FRIEND_REQUIRED`/`DUEL_NOT_PARTICIPANT`/
  `DUEL_NOT_OPPONENT` 403, `DUEL_NOT_FOUND`/`USER_NOT_FOUND` 404, `GEO_CHALLENGES_DISABLED`
  503. Aucune bonne réponse ni aucun seed choisi par le client ne traverse le contrat ; la
  réponse du défi du jour ne transmet que les choix du joueur.
- **Cercles de cartographes (`/api/v1/circles`).** Routes montées dans `buildProtectedRoutes`
  avec schémas TypeBox fermés : `GET /me` (`{ enabled, circle: { id, name, emblem, inviteCode,
  ownerId, members, weekly }, leaderboardRank, maxMembers }` où `weekly` porte `weekStart,
  distinctCards, rarityCounts: { epiques, legendaires, mythiques }, target, claimable, claimed,
  rewardEcus, tiers: [{ id, label, distinctCards, epiques, legendaires, mythiques, rewardEcus,
  reached, claimed, claimable }]`), `POST /` (`{ name, emblem }` → 201 `{ circle }`), `POST /join`
  (`{ inviteCode }` → `{ circle }`), `POST /leave` (`{ left: true }`), `GET
  /leaderboard?limit=1..50&offset=0..` (`{ enabled, circle, leaderboard }`, entrées avec
  `distinctCards`, `rarityCounts`, `tiersReached`, `target`), `POST /weekly/claim` (corps
  optionnel `{ tierId?, weekStart? }` → `{ claimed, tierId, rewardEcus, balance }`). Codes :
  `CIRCLES_DISABLED` 503, `CIRCLE_ALREADY_MEMBER`/`CIRCLE_FULL`/`CIRCLE_GOAL_NOT_REACHED`/
  `CIRCLE_REWARD_ALREADY_CLAIMED`/`CIRCLE_WEEK_NOT_ACTIVE` 409,
  `CIRCLE_INVALID_NAME`/`CIRCLE_INVALID_EMBLEM`/`CIRCLE_TIER_UNKNOWN` 422,
  `CIRCLE_NOT_FOUND`/`CIRCLE_CODE_NOT_FOUND` 404. Les membres, la progression, le rang, la
  réclamation et les récompenses sont décidés côté serveur.
- **Enchères encadrées (`/api/v1/market/auctions`).** Routes montées dans `buildProtectedRoutes`
  avec schémas TypeBox fermés : `GET /?category&rarity&limit&offset` (`{ enabled, auctions:
  [{ id, card: { category, refCode, rarity, score, nom }, seller: { id, pseudo }, startPrice,
  minIncrement, currentPrice, currentBidderPseudo, bidCount, status, endsAt, myBid, isSeller,
  isWinning }] }`), `GET /mine` (`{ enabled, selling, bidding, balance }`), `POST /` (`{ userCardId,
  startPrice, minIncrement, durationHours }` → 201 `{ auction }`), `GET /:id` (`{ auction, bids }`,
  20 dernières mises), `POST /:id/bids` (`{ amount }` → `{ auction, balance }`), `DELETE /:id`
  (`{ cancelled: true }`). Codes : `AUCTION_NOT_FOUND` 404, `AUCTION_NOT_OPEN`/`AUCTION_SELF_BID`/
  `AUCTION_BID_TOO_LOW`/`INSUFFICIENT_FUNDS`/`AUCTION_LAST_COPY_PROTECTED`/`AUCTION_LIMIT_REACHED`/
  `AUCTION_HAS_BIDS` 409, `NOT_AUCTION_OWNER` 403, `AUCTION_INVALID_DURATION` 422,
  `AUCTIONS_DISABLED` 503. Le règlement paresseux est déclenché en tête de chaque handler en plus du
  planificateur ; les soldes, prix, prolongations et transferts restent décidés côté serveur.
- **Monuments du Patrimoine (`/api/v1/monuments`).** Routes montées dans `buildProtectedRoutes`
  (groupe collection) avec schémas TypeBox fermés : `GET /` rend `{ enabled, fragments, drawCost,
  monuments: [{ code, nom, codeDepartement, codeRegion, departementNom, regionNom, description,
  rarete, scoreBase, edition, imageUrl, imageCredit, availableFrom, availableTo, owned }] }`, le
  catalogue restant projeté même quand `MONUMENTS_ENABLED = false` ; `POST /draw` rend `{ monument,
  cardId, fragments }`. Codes : `MONUMENTS_DISABLED` 503, `MONUMENTS_NOT_ENOUGH_FRAGMENTS` 409,
  `MONUMENTS_COMPLETE` 409, `GAME_CONFIG_MISSING` 503 si une clé `MONUMENTS_*` manque. Les invités
  sont refusés par le middleware avec `403 GUEST_REGISTRATION_REQUIRED`. Fragments, tirages et
  cartes sont décidés côté serveur.
- **Fonte des doublons (`/api/v1/atelier/melt`).** Routes montées dans `buildProtectedRoutes`
  avec schémas TypeBox fermés : `GET /` rend `{ enabled, dailyCap, usedToday, remainingToday,
  rarities }` (une entrée `{ rarity, eligible, required, canMelt }` par palier dans l'ordre de
  `RARITY`) ; `POST /` reçoit `{ rarity }` et rend `{ melted, rarity, chargesGranted,
  remainingEligible, remainingToday }`. Codes : `MELT_INVALID_RARITY` 422,
  `MELT_DAILY_CAP`/`MELT_NOT_ENOUGH` 409, `DUPLICATE_MELT_DISABLED` 503, `GAME_CONFIG_MISSING`
  503 si une clé `DUPLICATE_MELT_*` manque. Les invités sont refusés par la garde
  `403 GUEST_REGISTRATION_REQUIRED` existante ; compteurs, plafond et charge bonus sont
  décidés côté serveur.
- **Passeport du cartographe (`/api/v1/passport`) et commune de cœur.** Routes montées dans
  `buildProtectedRoutes` avec schémas TypeBox fermés : `GET /passport` rend `{ entries: [{ codeInsee,
  nom, codeDepartement, departementNom, codeRegion, regionNom, visitedOn, note }], stats: {
  communes, departements, regions }, maxEntries: 200 }` ; `POST /passport/entries` reçoit `{
  codeInsee, visitedOn, note? }` et rend `{ entry, stats }` ; `DELETE /passport/entries/:codeInsee`
  rend `{ deleted, stats }` (`deleted: false` sans erreur si absente). `PUT /profile/commune-coeur`
  reçoit `{ codeInsee: string | null }` et rend `{ communeCoeur: { codeInsee, nom } | null }`.
  Codes : `PASSPORT_COMMUNE_NOT_FOUND` 404, `PASSPORT_LIMIT_REACHED` 409,
  `PASSPORT_INVALID_DATE`/`PASSPORT_INVALID_NOTE` 422. Les invités sont refusés par le middleware
  avec `403 GUEST_REGISTRATION_REQUIRED`. `GET /profile` et `PATCH /profile` incluent
  `profile.communeCoeur` ; `GET /players/:id` ajoute `player.communeCoeur` après la garde de vitrine
  publique/privée/bloquée, sans jamais exposer `travel_entries`. `GET /ref/communes?q=…` reste
  inchangée.
- **Albums personnalisés, épingles et cadres (`/api/v1/albums`, `PUT /profile/pins`, `PUT
  /profile/frame`).** Routes montées dans `buildProtectedRoutes` avec schémas TypeBox fermés :
  `GET /albums` rend `{ albums: [{ id, name, entryCount, updatedAt }], maxAlbums: 5 }` ;
  `POST /albums` (`{ name }`, 1–60 caractères après `trim`) rend 201 `{ album }` ; `GET
  /albums/:id` rend `{ album: { id, name, entries: [{ category, refCode, nom, owned }] },
  maxEntries: 50 }` (`owned` reflète la possession réelle) ; `PATCH /albums/:id` (`{ name }`) et
  `DELETE /albums/:id` (`{ deleted: true }`) ; `POST /albums/:id/entries` (`{ category, refCode }`)
  et `DELETE /albums/:id/entries/:category/:refCode` rendent `{ album }`. Catégories
  `REGION`, `DEPARTEMENT`, `COMMUNE`, `RUE`, `MONUMENT`. Codes : `ALBUM_NOT_FOUND` 404,
  `ALBUM_LIMIT_REACHED`/`ALBUM_ENTRY_LIMIT_REACHED`/`ALBUM_NAME_TAKEN` 409,
  `ALBUM_INVALID_NAME` 422, `ALBUM_REFERENCE_NOT_FOUND` 404. `PUT /profile/pins` (`{ userCardIds }`,
  5 max, possession requise, ordre conservé) rend `{ pins: [{ position, userCardId, category,
  refCode, rarity, nom, score, blasonUrl, blasonCredit }] }` : `PinnedCard` est enrichi du score
  et du blason résolu (`resolveCardAssets`/`blasonOf`, sans requête externe) et exposé par le
  schéma fermé `pinnedCardSchema` ; `PUT /profile/frame` (`{ frame: string | null }`) rend
  `{ frame }` et débloque `CUIVRE` (100 cartes distinctes), `ARGENT` (1 000) ou `OR` (5 000),
  sans achat. Codes : `PIN_NOT_OWNED`/`PIN_LIMIT_REACHED`/`PIN_DUPLICATE` 409, `FRAME_INVALID` 422,
  `FRAME_NOT_UNLOCKED` 403. `GET`/`PATCH /profile` et `GET /players/:id` exposent `pins` (même
  `PinnedCard` enrichi) et `frame` (ce dernier après la garde de vitrine publique/privée/bloquée),
  sans fuite sur une vitrine privée. Migration `0045_albums_vitrine`.
- **Rejet localisé des clés inconnues (P2).** Aucun `normalize: false` global n'est posé sur
  Elysia : chaque route P2 `/passport`, `/profile` (`commune-coeur`, `pins`, `frame`) et
  `/albums` refuse dans un `transform` local tout corps portant une clé hors schéma
  (`422 VALIDATION`, « Corps invalide. »). Le schéma de réponse de `GET /account/export`
  inclut `kind` (colonne `user_cards.kind`) pour rester aligné sur le service d'export.
- **Le dictionnaire du référentiel n'est qu'un outil de développement.** `routes/dictionary.ts` expose trois lectures paginées sous le groupe protégé : `GET /api/v1/dictionary/search`, `GET /api/v1/dictionary/:category/:refCode` et `GET /api/v1/dictionary/:category/:refCode/links`. Elles ne servent que la page `/dictionnaire`, dont le `beforeLoad` jette `notFound()` hors de Vite : aucune surface publique. Une entité absente répond `404 { code: 'ENTITY_NOT_FOUND' }` ; les listes restent bornées (25 par défaut, 50 au plus) et le total est compté côté serveur. Les liens acceptent un filtre `q` (nom, code INSEE ou code postal selon la catégorie), appliqué au total comme à la page.

### 4.3 Base de données — Kysely

- **Aucune table ni colonne ne peut être inventée.** Le contrat est `.docs/02-database.md`.
- Toute évolution du schéma commence par une mise à jour de `.docs/02-database.md`, puis une migration.
- Les migrations appliquées sont immuables. On ajoute une nouvelle migration.
- Les requêtes métier passent par Kysely. Le SQL brut est réservé aux migrations, aux health checks et aux opérations d'import massif (`COPY`).
- Les tables de jeu utilisent `snake_case`. Les tables Better Auth conservent les noms/colonnes générés par Better Auth (`camelCase` pour les colonnes).
- Les clés étrangères vers l'utilisateur référencent `"user"("id")` de type `text`.

### 4.4 Authentification — Better Auth

- Better Auth est la seule source d'identité. Ne pas réimplémenter l'inscription, la connexion, les sessions ou le hachage de mot de passe.
- Le schéma Better Auth est généré par le CLI (`bun x auth generate --adapter kysely`). Ne pas l'écrire à la main.
- Montage : `app.mount(auth.handler)`, basePath `/api/auth`.
- Utiliser les cookies `HttpOnly`, `Secure` en production, `SameSite=Lax`, et une liste `trustedOrigins` explicite.
- Les champs personnalisés `pseudo` et `currency` sont déclarés dans la configuration Better Auth.
- **Découverte sans compte (P0.5).** Le plugin `anonymous` de Better Auth crée un utilisateur `isAnonymous = true` (colonne `"user".isAnonymous`, migration `0037`). Le hook `databaseHooks.user.create.before` attribue à un invité un pseudo valide et unique préfixé `Invite-` ; ce préfixe est refusé aux inscriptions normales. `disableDeleteAnonymousUser: true` empêche Better Auth de supprimer l'invité au lien de compte avant que `claimGuest` n'ait transféré ses cartes. La création de session anonyme est plafonnée par IP (`/sign-in/anonymous`, 30 par minute) ; les invités sans activité depuis 72 h sont purgés par un planificateur horaire (jamais monté par `app.ts`). Le cookie de réclamation est signé HMAC-SHA256 avec `BETTER_AUTH_SECRET` et une séparation de domaine dédiée.

### 4.5 Frontend — React / TanStack

- Utiliser TanStack Router en mode file-based. Ne jamais éditer `routeTree.gen.ts` à la main.
- Utiliser TanStack Query pour tout état serveur. Pas de `useEffect` pour fetcher.
- Le client API est Eden Treaty, importé avec `import type { App }` uniquement.
- **Le navigateur ne parle qu'à l'origine du web.** Le client Eden est initialisé sur `window.location.origin` (`treaty(window.location.origin)`) : les requêtes partent vers `<origine>/api/...`, donc sur le même host et le même port que le front, quelle que soit l'adresse d'accès (localhost ou IP LAN). **Ne jamais passer une chaîne vide** : Eden la préfixe par `https://` et produit `https://api/v1/health`, où `api` devient le nom de domaine. En dev, **Vite relaye `/api` vers l'API Docker** (`server.proxy` → `API_INTERNAL_URL`, par défaut `http://api:3000`). Aucune URL absolue `localhost:3000` ne doit fuiter côté navigateur. En production, il n'y a plus de proxy : **l'API sert elle-même le SPA** sur la même origine, donc `/api/...` reste un chemin relatif au même host et au même port (voir §6.1).
- Les composants sont en français, accessibles (rôles, labels, `aria-live`), et stylés avec Tailwind.
- Les libellés réutilisables sont centralisés dans `apps/web/src/content/`. Pas de dépendance i18n.
- **La découverte sans compte (P0.5) a sa propre surface.** `/decouverte` est publique et
  rendue hors du rail et de la barre d'onglets du cabinet ; la page d'accueil `/` ne porte plus
  l'ancienne démonstration locale mais une entrée vers `/decouverte`, et son bouton « Ouvrir le
  cabinet » mène à `/decouverte` pour un visiteur non connecté (ou `/releve` pour un compte
  enregistré). `useSessionState()` expose aussi `isGuest` ; la coquille redirige un invité qui
  tente une salle classique vers `/decouverte`, mais la vitrine `/` lui reste accessible (son
  bouton « Continuer la découverte » ramène vers `/decouverte`), et `/register` et `/login` ne
  redirigent plus un invité avant qu'il ait choisi de créer un compte ou de se connecter.
  Arriver sur `/decouverte` sans session ouvre automatiquement la session Better Auth anonyme,
  puis crée le premier ticket d'essai sans second clic ; les tickets suivants restent explicites.
  La page réutilise `ScratchCell`, `RevealedCell` et le contrôleur impératif existants (aucun
  état React pour le Canvas) et lit l'état invité, le ticket actif via
  `GET /api/v1/guest/ticket` et les cartes via TanStack Query. Après inscription ou connexion,
  `register.tsx`/`login.tsx` appellent `claimPendingGuestDiscovery` (après la réclamation de
  parrainage éventuelle, avec erreur isolée et bouton « Réessayer la récupération »), affichent
  « X cartes récupérées » puis naviguent vers `/releve` où le carnet de bienvenue normal reste
  disponible. Un échec de récupération ne bloque jamais la session et conserve le cookie de
  claim.
- **Une requête de session en échec n'est pas une déconnexion.** `useSessionState()` distingue
  `loading` / `anonymous` / `authenticated` / `unavailable` ; seule une réponse **aboutie** sans
  utilisateur redirige vers Le Seuil. Dès la première tentative échouée, TanStack expose
  `status: 'error'` avec `data` vide pendant que les retries tournent : un garde qui teste
  `!data?.user` éjecte un joueur authentifié. Le panneau `SessionUnavailable` propose de
  réessayer, et la coquille (`sidebar.tsx`, `bottom-tab-bar.tsx`) applique la même règle pour
  ses salles secondaires. Le corollaire est côté serveur : une lecture de session refusée en
  `429` produit exactement la même panne, donc `auth.ts` relève le plafond de `/get-session`
  (défaut de Better Auth : 100 par fenêtre et par IP, atteint par un NAT partagé) au lieu de
  laisser un joueur authentifié être éjecté par le limiteur.
- **La mesure est agrégée, nommée, et ne porte aucune donnée personnelle.** Umami est
  auto-hébergé (`stats.hexamap.fr`) et installé par `apps/web/src/lib/analytics.ts`, sans
  cookie, et seulement sur le domaine public (`hexamap.fr`, `www.hexamap.fr`) : une build
  locale, une prévisualisation et le banc e2e (`hexamap.test`) n'émettent rien. Le **rejeu
  de session n'est jamais chargé** : l'exemption de consentement qui couvre une statistique
  anonyme ne couvre pas l'enregistrement d'un parcours individuel. Trois
  événements seulement, dont le vocabulaire est fermé par `packages/shared/src/analytics.ts` :
  `signup` (`ref: boolean`, lu avant la réclamation d'invitation), `atlas_share`
  (`kind`, `native`) et `card_share` (`native: boolean`, émis par le partage d'une carte
  depuis Le Cartel, jamais sur une annulation). La charge utile est une **liste blanche** : un
  champ non déclaré est
  écarté, donc une adresse électronique passée par mégarde ne peut pas atteindre le
  collecteur. `track()` est un no-op si le collecteur est absent, bloqué ou en erreur — une
  mesure ne casse jamais le parcours qu'elle mesure. Une annulation de partage (`AbortError`)
  n'émet rien. L'attribution passe par une convention d'URL
  (`?utm_source=tiktok&utm_medium=bio&utm_campaign=<id-de-vidéo>`, une campagne par vidéo) ;
  `?ref=` reste réservé au parrainage, les deux ne se mélangent pas.
- **Le Patrimoine (P1.5) a sa salle `/patrimoine`.** Route `apps/web/src/routes/patrimoine.tsx`
  (garde de session inline, libellés `content/patrimoine.ts`, Eden + TanStack Query dans
  `lib/patrimoine.ts` sur `GET /api/v1/monuments` et `POST /api/v1/monuments/draw`) montrant le
  compteur de fragments, l'ouverture de carnet conditionnée, la grille des 24 monuments en
  planche Monument (possédés en couleur, non possédés en silhouette, sans badge ni mention
  d'édition) et une fiche modale accessible. La salle est déclarée dans `nav-items.ts` (`SalonPath`,
  `SECONDARY_NAV`, `SALON_TITLES`) et `isClassicCabinetPath` d'`app-shell.tsx`. Le Cadastre
  filtre aussi `MONUMENT` (`COLLECTION_CATEGORIES` dans `lib/collection-search.ts`) alors que
  `CATEGORY` partagé reste les quatre catégories de jeu, donc Tableau, Atelier, thème, marché et
  enchères n'offrent jamais de monument.
- **Le Passeport du cartographe (P2) a sa salle `/passeport`.** Route
  `apps/web/src/routes/passeport.tsx` (garde de session inline, redirection des invités vers
  `/decouverte`, libellés `content/passport.ts`, Eden + TanStack Query dans `lib/passport.ts` sur
  `GET /api/v1/passport`, `POST /api/v1/passport/entries`, `DELETE
  /api/v1/passport/entries/:codeInsee` et recherche `GET /api/v1/ref/communes?q=…&limit=20`) :
  compteurs communes/départements/régions, formulaire de recherche de commune + date + note,
  liste des étapes avec modification et suppression, états chargement/erreur avec « Réessayer » et
  état vide. La salle est déclarée dans `nav-items.ts` (`SalonPath`, `SECONDARY_NAV_BASE`
  « Mon Passeport », `SALON_TITLES`) et dans `isClassicCabinetPath` d'`app-shell.tsx`. `/compte`
  porte le sélecteur de commune de cœur (recherche référentielle, choix, retrait) et
  `/players/$playerId` affiche `communeCoeur` s'il existe sans changer la vitrine existante.
- **Les Albums, les épingles et les cadres de profil (P2 phase 3) vivent sur `/albums`,
  `/compte` et la vitrine.** Route `apps/web/src/routes/albums.tsx` (garde de session inline,
  libellés `content/albums.ts`, Eden + TanStack Query dans `lib/albums.ts` sur `/api/v1/albums`
  et la recherche `/ref/regions`, `/ref/departements`, `/ref/communes`, `/ref/odonymes`,
  `/monuments`) : compteur d'albums, création, liste privée, détail avec entrées et badge
  possédé/non possédé, renommage, suppression confirmée, ajout par catégorie et retrait. La salle
  est déclarée dans `nav-items.ts` (`SalonPath`, `SECONDARY_NAV_BASE` « Mes Albums »,
  `SALON_TITLES`) et `isClassicCabinetPath` d'`app-shell.tsx`. `/compte` porte les sections
  « Cadre de profil » (radios `profile-frame`, seuils visibles, `profile-frame-swatch`, retrait
  « Aucun cadre ») et « Cartes épinglées » : épingles et candidates rendues en `Card` compactes
  (`article.exhibit`) en grille responsive, ordre de 1 à 5, Monter/Descendre, retrait et
  « Épingler » à 44 px, plafond explicite (candidates désactivées à cinq). La section « Bio et
  visibilité » suit immédiatement « Identité » (avant « Courriel » et « Mot de passe »). La section
  « Identité » porte un lien `Link` « Voir mon profil public » (`outlineButtonClass`, 44 px) vers
  `/players/<user.id>` de l'utilisateur connecté, sa propre vitrine restant lisible même vitrine
  privée (`isSelf`). Les filtres de
  collection sont un composant partagé
  (`apps/web/src/components/collection/collection-filters.tsx`) utilisé par `/collection` et
  `/compte` : recherche débouncée, catégories `aria-pressed`, raretés `role="checkbox"` et
  réinitialisation ; `PinsEditor` réutilise `filterCollectionCards`/`normalizeSearchText` de
  `lib/collection-search.ts` et affiche un compteur de résultats explicite. `/players/$playerId`
  rend les épingles juste sous l'en-tête, avant les compteurs et le meilleur tableau,
  dans une section « Cartes épinglées » distincte : `Card` compactes (`article.exhibit`) en
  grille responsive (2 colonnes mobile, 5 en `md`), `ul` nommé dans l'ordre des positions,
  section absente sans épingle. La liste `ol > li` du meilleur tableau garde exactement quatre
  emplacements. L'en-tête est une carte d'identité (`fieldset[data-profile-card]`, classe
  `.profile-card`, libellé accessible « Carte d'identité ») qui porte `.profile-frame[data-frame]`,
  un monogramme décoratif `aria-hidden`, le `<h1>` unique et un `<dl>` de statistiques (Cartes
  possédées, Badges d'or, et Commune de cœur en pleine largeur si choisie) ; la biographie
  éventuelle vit dans cette carte (`p.profile-card-bio`), à droite du monogramme sous `sm` et
  sous l'identité à partir de `sm`, sans section vélin séparée ; le nom du cadre
  n'est plus écrit dans la carte, le cadre restant visuel via `.profile-frame[data-frame]`,
  hors `article.exhibit` et hors `ol > li`. La section Médailles
  n'est plus rendue sur la vitrine : les champs API `achievements`/`badges`, l'export de compte
  et l'endpoint `/api/v1/achievements` restent inchangés, mais seuls les « Badges de concours »
  (métal + période en français) s'affichent ; la description SEO de la vitrine ne cite plus les
  médailles.
- **Les autres salles P1 suivent la même structure.** `/defis` (`content/defis.ts`,
  `lib/defis.ts`) porte les onglets accessibles « Défi du jour » et « Mes défis » (duels reçus,
  envoyés, défi en deux temps avec aperçu signé), garde de session et redirection des invités ;
  `/cercles` (`content/cercles.ts`, `lib/cercles.ts`) porte « Mon cercle » et « Classement »
  (création, adhésion par code, progression, réclamation, départ, classement paginé). Les deux
  salles sont déclarées dans `nav-items.ts` et `isClassicCabinetPath`. Le Comptoir
  (`routes/market.index.tsx`, `content/market.ts`, `lib/auctions.ts`,
  `components/market/auction-card.tsx`) gagne l'onglet « Enchères » à côté des annonces et
  `/market/mine` les sections « Mes enchères » et « Mettre une carte aux enchères ».
  `/atelier` (`content/atelier.ts`, `lib/atelier.ts`) ajoute la section « Fondre les doublons »
  sous la fusion 3 → 1. Chaque écran montre ses états chargement, erreur avec « Réessayer »,
  vide ou désactivé, et n'affiche aucun libellé en dur hors de `content/`.
- **Les règles des salles vivent dans `content/rules.ts` et se lisent à deux niveaux.** Les
  textes sont simples et destinés à un joueur débutant, sans jargon technique ni mention
  « Édition 2026 ». La vitrine `/` porte une section
  `<section id="regles" aria-labelledby="regles-title">` (titre `h2` « Les règles des salles »,
  cartes `h3` pour Défis, Cercles, Enchères, fonte des doublons, Patrimoine, Quêtes, Souhaits et
  révélation/son) rendue par `ReglesDesSalles` dans `routes/index.tsx`, après `Cabinet` et avant
  `Metals`. Chaque carte relie sa salle et résume ses règles exécutables (seuils importés de
  `@hexamap/shared`, dont les trois paliers hebdomadaires `CIRCLE_WEEKLY_TIERS` des Cercles).
  Le repère « Les règles du jeu » de `nav-items.ts` porte `RULES_NAV.hash = 'regles'` ; le rail
  (`sidebar.tsx`), la feuille « Plus » (`more-sheet.tsx`) et l'en-tête mobile (`app-shell.tsx`)
  passent ce `hash` à leur `<Link>` et visent donc `/#regles`, tandis que `isRulesPath(pathname)`
  reste l'égalité sur `/`. Dans les salles (`/defis`, `/cercles`, `/patrimoine`, `/quetes`,
  `/souhaits`, `/atelier`, `/market`), `components/ui/room-rules.tsx` exporte `RoomHeader` : le
  `<h1>` de la salle et un bouton « ? » (cible 44 × 44 px, `aria-label="Règles : <titre>"`,
  `aria-expanded`, `aria-controls`) partagent une rangée, et le bouton ouvre dans le flux un
  panneau `<section>` alimenté par `ROOM_RULES` (fermeture au clic et à Échap, focus rendu au
  bouton, lien vers `/#regles`). Le panneau ne contient que des `<p>`, sans `h1`/`h2` ni `<li>`,
  pour ne pas perturber les comptages E2E (5 `h3` des quêtes, 24 entrées de la grille du
  Patrimoine, filtres de `listitem`). `/patrimoine` n'affiche plus de section de légendes sous
  la grille ; ses explications simples vivent dans le panneau « ? », et le badge « Édition 2026 »
  est retiré de l'interface joueur (la donnée `edition` reste côté API/DB).

### 4.6 Règle stricte du Canvas

**Interdiction d'utiliser l'état React pour piloter le Canvas de grattage.**

- Le Canvas (ou la surface de grattage) est piloté par un contrôleur impératif : `ref`, `requestAnimationFrame`, événements natifs.
- L'état React ne sert qu'aux transitions grossières : ticket chargé, case révélée, ticket épuisé, erreur.
- Ne pas déclencher de re-render React à chaque mouvement de souris/doigt.
- La révélation d'une case est une mutation serveur ; le Canvas ne fait qu'afficher le résultat.
- **Un seul dessin par image (Phase 16).** `components/scratch-cell.tsx` accumule le point courant dans une `ref` et planifie un unique `requestAnimationFrame` qui trace le segment `dernier point → point courant`, puis incrémente le compteur de coups. Un trait encore en attente est **vidé synchroniquement** sur `pointerup`/`pointercancel`/`pointerleave` avant le test de couverture : aucune frame manquante ne peut laisser une case bloquée juste sous le seuil. La frame est annulée au démontage.
- **Le rayon du pinceau dérive de la case.** `SCRATCH_REVEAL_THRESHOLD` et `scratchBrushRadius(w, h)` vivent dans `packages/shared/src/ui.ts`, verrouillés par `packages/spec/src/ui.spec.ts`. Rayon = `clamp(18, 40, round(min(w, h) × 0,18))` : 18 px sur une case mobile de ~78 px, 25 px sur une case de 140 px. Le composant ne déclare plus aucune constante de pinceau ni de seuil.
- **Un redimensionnement conserve le grattage.** Si des coups ont déjà été portés, le `ResizeObserver` copie le tampon dans un canvas détaché, repeint la couverture à la nouvelle taille, puis réapplique la copie sous transformation identité : la zone déjà grattée survit à une rotation, mise à l'échelle comprise.
- Le seuil reste **65 %** de pixels effacés (`alpha < 128`). Il n'est jamais abaissé côté client, et le serveur reste seul juge de la révélation. Il est passé de 40 % à 65 % : à 40 %, une case se révélait avant que le joueur ait eu le temps de prendre plaisir au geste — le grattage n'avait plus de durée.
- Le geste reste **exclusivement Pointer Events** : aucun handler `onMouse*`/`onTouch*`, `setPointerCapture` conservé, `useState` interdit dans le composant.

**Le grattage — précisions normatives.**

- **Le tampon remplace le trait.** La gomme n'est plus un `lineTo` : c'est un tampon de pinceau hors écran, construit une fois par passe, puis estampillé le long de l'arc tous les `scratchStampSpacing(radius)`. Sa densité est un **plateau** : le cœur de la surface de contact, `t = d/R ≤ 0,68`, enlève la matière à pleine opacité, et seule la **bordure** retombe, `((1 − t) / 0,32)^1,1`, jusqu'à zéro au rayon. Le gradient qui le porte est tracé en vingt arrêts — à huit, le genou du plateau se lirait comme un anneau —, et le grain du tampon, d'alpha 0,5 à 1,0, avec les douze encoches de bord, casse ce qui reste de régulier. C'est ce qui fait lire le geste comme un grattage plutôt qu'un effacement. **Le voile d'un geste rapide ne vient plus du profil radial mais de `scratchStampAlpha`**, qui vaut 1 au repos et 0,78 dès 4 px/ms : une passe lente efface, une brusque voile.
- **La vitesse creuse, l'immobilité n'efface jamais mal.** `scratchStampAlpha(speed, pressure)` vaut 1 au repos et 0,78 à partir de 4 px/ms (`SCRATCH_MIN_ALPHA`) ; `SCRATCH_SLOW_SPEED` et `SCRATCH_FAST_SPEED` bornent la rampe. Un appui immobile a une longueur nulle, donc une profondeur pleine : un tap tactile doit continuer à révéler, le banc E2E en dépend. `PointerEvent.pressure` ne fait qu'affiner le contact léger d'un vrai stylet ; une souris rend 0,5 et le tactile 1, tous deux neutres.
- **Le support est du métal, pas un aplat.** `paint()` construit la couverture à partir des trois jetons `--color-foil*` lus par `getComputedStyle` — un contexte canvas ne résout pas une propriété personnalisée —, avec un dégradé vertical, une bande spéculaire diagonale, un grain 96 × 96 déterministe (`mulberry32` semé par l'index de case : un redimensionnement repeint un motif identique, donc rien ne clignote), une trame de sérigraphie à 2 %, un biseau intérieur et une vignette usée. Une passe par peinture, jamais par image.
- **La couverture se mesure un pixel sur deux** (`SCRATCH_COVERAGE_STRIDE = 2`) : la décision est inchangée (`alpha < 128`, seuil de 0,65), mais le balayage coûte quatre fois moins cher.
- **Les gravats et le son sont des ornements révocables.** Les éclats vivent sur un second canvas `pointer-events-none`, entièrement ignoré sous `prefers-reduced-motion`. Le son est synthétisé depuis une boucle de bruit blanc passée dans un filtre passe-bande dont la fréquence centrale suit `scratchAudioTone(speed)` : aucun fichier audio, aucun réseau, et chaque point d'entrée de `lib/scratch-audio.ts` est gardé — un contexte refusé reste muet au lieu de faire échouer le geste. Le son est **éteint par défaut** ; la bascule vit dans l'en-tête du ticket, l'état React ne servant qu'à cette commande grossière. Le choix est **mémorisé localement** (`localStorage`, clé `hexamap.scratch.sound`, via `apps/web/src/lib/preferences.ts`) : il n'est jamais envoyé au serveur et ne fait partie d'aucune réponse mise en cache — le service worker ne voit que des requêtes HTTP, et une préférence n'en est pas une.
- **La révélation se dissout.** La feuille s'efface en 220 ms avant que la case soit remplacée, sans transition sous mouvement réduit ; le serveur reste le seul juge de ce qui a été trouvé.
- **La révélation est mise en scène, sans autoplay.** `packages/shared/src/reveal.ts` porte les
  durées et classes `.reveal-plate-*` par rareté (`revealAnimationClass`), la clé locale
  `hexamap.reveal-sound` et `shouldPlayRevealSound(preference, reducedMotion)`. Les cellules
  révélées et la modale portent la classe ; `prefers-reduced-motion` neutralise l'animation et le
  son. Le ton synthétisé par rareté est joué sur l'unique `AudioContext` de
  `lib/scratch-audio.ts` et le retour `lib/reveal-feedback.ts` n'est déclenché qu'après le geste
  de révélation ; la préférence est désactivée par défaut, locale, et réglable par la case
  « Jouer un son lors des révélations » de `/compte`. En découverte sans compte, aucun son n'est joué.
  Détail : `DESIGN_SYSTEM.md` §10.2.
- **Le contrat est verrouillé par `packages/spec/src/ui.spec.ts`** : `scratchStampSpacing`, `scratchStampAlpha`, `scratchDebrisCount`, `scratchAudioTone`, `SCRATCH_MIN_ALPHA`, `SCRATCH_SLOW_SPEED`, `SCRATCH_FAST_SPEED` et `SCRATCH_COVERAGE_STRIDE` y sont assertés ; `SCRATCH_REVEAL_THRESHOLD` (0,65) y est asserté, et `scratchBrushRadius` reste inchangé.
- **Les invariants précédents tiennent** : une seule `requestAnimationFrame` en vol, aucun état React dans le composant, ni `filter`, ni `backdrop-filter`, ni `mix-blend-mode` autour du canvas, le chemin de redimensionnement non destructif, et la mutation serveur comme seule révélation.

### 4.7 Données Open Data

- Sources : `geo.api.gouv.fr`, Base Adresse Nationale / FANTOIR, IGN / Etalab, Wikidata.
- Import unique et rejouable, en streaming, avec reprise et mode `--lite` pour le développement.
- Normalisation des odonymes : majuscules, suppression des accents, tirets/apostrophes remplacés par des espaces, espaces compactés.
- Conserver le nom d'affichage original pour la carte.
- **Paris, Lyon et Marseille sont une commune, pas des arrondissements.** La BAN publie leurs adresses par arrondissement (`75101-75120`, `69381-69389`, `13201-13216`) : `resolveCommuneCode` (`packages/shared/src/commune-code.ts`) les replie sur `75056`, `69123` et `13055` **avant** le filtre de `collectOdonymes`. Sans ce repli, aucune ligne PLM n'entre dans `commune_odonymes` — donc aucune rue n'est liée à Paris, Lyon ou Marseille — et `ref_odonymes.nb_communes` compte des arrondissements au lieu de communes, ce qui fausse la rareté et le score.
- Documenter l'attribution des sources.
- Les blasons (SVG) sont des assets statiques générés hors ligne par `scripts/import` et stockés dans le volume Docker `blasons` (monté sur `/data/blasons`). L'API les sert sur `GET /blasons/*` avec `Cache-Control: public, max-age=3600, must-revalidate` ; aucun appel réseau n'est fait au rendu, et `/blasons` reste hors du repli SPA. Chaque réponse est revalidée par un ETag faible `W/"<taille>-<mtime>"`, et les charges `image/svg+xml` de plus de 1 Kio sont compressées en gzip ou brotli comme les autres assets texte (§6.1). Les licences et attributions sont stockées en base (`blason_credit`), pas dans les fichiers. L'API expose ces assets sur les cartes (`blasonUrl`, `blasonCredit` sur `/cards` et `/market/listings` ; le `contour_url` sert de repli visuel pour les communes sans armoiries).

### 4.8 Tests

- `packages/spec` contient les tests issus du GDD. Une PR d'implémentation ne modifie pas les specs.
- Tests unitaires : formules, paliers, normalisation, distance, multiplicateurs.
- Tests statistiques : RNG injecté et seedé pour être déterministes.
- Tests d'intégration : vrai PostgreSQL, schéma isolé par worker.
- E2E : Playwright, sélecteurs par rôle et libellés français.
- **Garde-fou unique : `bun run ci:check`** (`scripts/ci-check.ts`). Six étapes séquentielles, arrêt à la première en échec : `1/6 Documentation` (`bun run docs:check` : index `.docs/INDEX.md` à jour et budget du contexte injecté respecté), `2/6 Lint` (`biome check .`), `3/6 Typecheck`, `4/6 Base de données` (`bun run --cwd packages/db db:prepare`, dossier `packages/db/src/prepare.ts`), `5/6 Spécifications` (`bun test packages/spec/src`), `6/6 Mesure de charge` (`bun test packages/spec/perf`, seule, hors contention). C'est la commande de la CI et la seule case de la pull request : aucune vérification ne se fait « à la main ». Le script s'appelle `db:prepare` et non `prepare` : `prepare` est un crochet de cycle de vie npm/bun, exécuté à chaque `bun install`, et l'étape `deps` du `Dockerfile` ne copie que les `package.json` — un `prepare` déclaré dans un workspace y échoue faute de sources. Aucun `package.json` du monorepo ne déclare de crochet `prepare`, `preprepare`, `preinstall`, `install`, `postinstall` ni `prepublish`.
- **La base de test est préparée avant les workers, et les migrations sont sérialisées.** `bun test` exécute les fichiers en parallèle et douze d'entre eux appellent `runMigrations` sur la même base : `runMigrations` prend donc un verrou consultatif PostgreSQL (`pg_advisory_lock`, tenu sur une seule connexion par `db.connection()`) autour de `migrateToLatest`, sans quoi deux migrateurs liraient le même état « rien n'est appliqué » et écriraient une liste entrelacée. L'étape `3/4` applique en plus les migrations **une seule fois, sérialement**, avant les spécifications (`packages/db/src/prepare.ts`) : elle reconstruit le schéma public d'une base dont `kysely_migration` n'est pas le préfixe de l'ordre du code, état hérité d'un ancien worktree qui rendait toutes les spécifications rouges en `corrupted migrations`. Une base de test est jetable par contrat, et `ci:check` refuse déjà `NODE_ENV=production` et `TEST_DATABASE_URL === DATABASE_URL`.
- **Base de test dédiée, imposée par le garde-fou.** `ci:check` exige `TEST_DATABASE_URL` et refuse de démarrer si elle est absente, si elle égale `DATABASE_URL`, ou si `NODE_ENV=production`. La suite de spécifications ne touche donc jamais les référentiels importés en développement. `packages/db` réexporte `sql` de Kysely pour que les specs puissent lancer du SQL brut sans dépendance propre.
- **Banc E2E — HTTPS.** `docker-compose.e2e.yml` termine TLS sur une bordure Caddy et une AC
  interne, parce qu'un service worker ne s'enregistre que dans un contexte sécurisé : en HTTP,
  `navigator.serviceWorker` n'existe même pas. `ignoreHTTPSErrors` est posé sur l'ensemble des
  projets, l'AC n'étant dans aucun trust store ; `global-setup.ts`, qui construit son contexte à
  la main, doit le répéter. Le seul projet `pwa` ajoute `launchOptions.args:
  ['--ignore-certificate-errors']`, parce que le téléchargement du **script** du worker passe par
  la pile réseau de Chrome et non par le routage CDP : sans ce commutateur, l'enregistrement
  échoue en `SecurityError`. L'alias `hexamap.test` appartient au `proxy`, jamais à `api` — deux
  adresses DNS pour la même origine enverraient des requêtes HTTP nues sur une origine `https`.
  `encode` reste désactivé dans le `Caddyfile` : la compression mesurée doit rester celle de
  l'API.
- **Fixtures du banc.** Le référentiel E2E porte désormais des blasons — `scripts/import` remplit
  `blason_url` sur les régions, départements et communes `E2E`, et les fichiers SVG vivent dans
  `packages/e2e/fixtures/blasons`, monté en lecture seule sur `/data/blasons` du service `api`.
  Une annonce de marché appartenant à un second compte est créée par
  `packages/e2e/fixtures/market-fixture.ts`, exécutée par le service `seed` après le référentiel :
  `global-setup.ts` n'inscrit qu'un joueur, et sans vendeur étranger le double-appui du Comptoir
  n'avait rien à acquérir. Les deux fixtures sont idempotentes — suppression ciblée puis
  insertion —, comme le seed, et aucune donnée de jeu n'est écrite depuis `scripts/import`.

### 4.9 Design system : jetons, métaux, planches, coquille

La référence visuelle complète est `DESIGN_SYSTEM.md` (révision 4, « Le Cabinet de
cartographie »). Cette section fixe les règles qui engagent le code, pas seulement l'apparence.

- **Un seul propriétaire des jetons : `apps/web/src/styles.css`.** Tailwind v4 est CSS-first :
  un unique bloc `@theme` déclare la pièce (`cabinet`, `cabinet-raised`, `cabinet-sunk`), le
  vélin (`vellum`, `vellum-2`, `vellum-edge`), les encres (`ink`, `ink-soft`, `ink-faint`), le
  laiton et la cire (`brass`, `brass-deep`, `oxide`, `verdigris`, `indigo`), les six métaux de
  rareté, les rayons, les ombres et les durées. Six `@font-face` y sont déclarées — Fraunces,
  Instrument Sans et JetBrains Mono, chacune en `latin` + `latin-ext` avec `unicode-range` —
  et les fichiers sont auto-hébergés dans `apps/web/public/fonts/`. Il n'y a **pas** de
  `tailwind.config.ts` et il ne doit jamais y en avoir : il ne serait pas chargé. Aucun
  composant n'écrit une couleur littérale. `biome.json` doit garder
  `css.parser.tailwindDirectives: true` (Biome 2.6), sans quoi `ci:check` échoue à l'étape 1.
- **La rareté est un domaine partagé, pas une décision d'UI.** `packages/shared/src/rarity.ts`
  possède les six paliers (`COMMUNE`, `INHABITUELLE`, `RARE`, `EPIQUE`, `LEGENDAIRE`,
  `MYTHIQUE`), leurs libellés français via `RARITY_LABELS` (`INHABITUELLE` = « Peu commune »)
  et leurs six métaux via `RARITY_ACCENT_HEX` (étain, cuivre, argent, émail, or, électrum).
  `apps/web/src/lib/rarity-theme.ts` n'ajoute que l'initiale du sceau, l'épaisseur du filet et
  l'encre lisible : il ne redéfinit ni la liste, ni le texte, ni une couleur.
  `packages/spec/src/rarity.spec.ts` verrouille la parité six paliers, les libellés exacts, le
  format hexadécimal et la somme de `RARITY_WEIGHTS` à 100.
- **Le carton est frappé, la gravure est partagée.** `data-treatment` (posé par
  `cardShellProps`) choisit l'anneau de métal teinté et la silhouette `cqi` du vélin ;
  `.plate-field` porte le papier gaufré, la guilloche et les équerres. Les quatre gravures
  vivent dans `components/ui/cards/engravings.tsx` et servent la planche compacte comme le
  Cartel : internes SVG hors budget, aucun `filter` ni `mix-blend-mode` ajouté.
- **Deux marques, deux rôles.** `apps/web/src/components/ui/rarity-seal.tsx` est l'unique sceau
  de rareté ; `apps/web/src/components/ui/rarity-badge.tsx` reste le libellé inline. Aucun
  composant ne redessine un sceau ni n'écrit un libellé de rareté à la main.
- **Cinq planches, un seul point d'entrée.** `apps/web/src/components/ui/Card.tsx` délègue
  par `type` aux planches de `apps/web/src/components/ui/cards/` — `region-card.tsx`,
  `departement-card.tsx`, `commune-card.tsx`, `rue-card.tsx` et `monument-card.tsx` pour
  `MONUMENT` — sur le châssis commun `cards/card-shell.ts`. `apps/web/src/lib/commune-vignette.ts`
  génère la silhouette de village de façon **déterministe depuis le code INSEE** : aucun
  aléatoire au rendu, aucun état React. Deux communes différentes ne produisent jamais la même
  vue. La planche Monument garde le budget ≤ 18 nœuds non-SVG, un plancher typographique de
  10 px, et `lib/category-theme.ts` porte son entrée `CATEGORY_META.MONUMENT`.
- **Deux compositions, un seul vocabulaire.** Les listes rendent la planche fluide de
  `Card.tsx` — quatre gabarits, budget de ≤ 18 nœuds non-SVG (≤ 19 pour une planche qui
  porte un badge de concours), `variant="compact"` par défaut.
  Le Cartel (`routes/card.$cardId.tsx`, unique site d'appel de `variant="detailed"`) rend
  `components/ui/cards/detailed-plate.tsx`, une composition en quatre zones : en-tête
  (catégorie + référence), bande de gravure **réservée**, cartouche (sceau + lecture), pied.
  La gravure et le blason ne partagent **jamais** une surface, et **aucun `mix-blend-mode`
  n'est employé** : le serveur replie `contour_url` dans `blasonUrl` (`blasonOf`), donc un
  blason est souvent un contour transparent, qui posé sur la gravure se confondrait avec elle.
  Budget propre ≤ 26 nœuds non-SVG ; mêmes jetons, même rareté, même domaine.
- **Budget DOM : ≤ 18 nœuds non-SVG pour une planche ordinaire, ≤ 19 pour une planche qui
  porte un badge de concours, ≤ 20 pour une planche qui porte un badge et la marque de fonte**,
  racine incluse, les enfants internes d'un `<svg>` exclus. Une distinction vaut **un** nœud, et
  jamais davantage : le badge coûte un nœud (son hexagone est un `::before`), et la planche
  compacte ne rend qu'**un** badge — le plus prestigieux, puis le plus récent, ce que l'API
  garantit. Les gravures ajoutent de la richesse sans coûter de
  nœuds ; les ornements passent par `::before`/`::after`.
  `packages/e2e/tests/design-system.spec.ts` applique ce budget, vérifie les quatre gravures
  distinctes, le déterminisme de la vignette et le multiplicateur piloté par le serveur.
- **La coquille est unique.** `apps/web/src/components/layout/app-shell.tsx` monte
  `sidebar.tsx` (rail desktop, à partir de `md:`), `bottom-tab-bar.tsx` (onglets mobiles)
  et `more-sheet.tsx` (feuille des salles secondaires, ouverte par le cinquième contrôle),
  avec `env(safe-area-inset-top|bottom)` et `viewport-fit=cover`. En **paysage**, l'encoche
  passe sur les côtés : `env(safe-area-inset-left|right)` est posé sur le rail
  (`sidebar.tsx`), la barre basse, la feuille, l'invitation de mise à jour, l'en-tête mobile
  et le décalage du contenu `md:pl-[calc(232px+env(safe-area-inset-left))]`. La gouttière du
  contenu est l'utilitaire `.gutter-safe` de `styles.css` — un `max()` entre la gouttière du
  cabinet (20 px, 40 px à partir de `md`) et l'encoche — appliqué à `main` et au `footer`.
  Hors encoche, `env()` vaut `0` : le portrait et le bureau sont inchangés au pixel près.
  La feuille passe par
  `OverlayPortal` comme les deux overlays de route, et le cinquième onglet est un `button`,
  pas un `Link`, parce qu'il ouvre au lieu de naviguer. Chaque route rend **un seul**
  `main` ; les salles sont nommées dans l'interface (Le Relevé, Le Cadastre, La Planche, Le
  Comptoir, Le Seuil).
- **Les surfaces superposées partagent une primitive.** `apps/web/src/components/ui/sheet.tsx`
  porte le châssis des huit overlays — feuille des salles secondaires, tiroir d'emplacement,
  proposition de troc, confirmation d'achat, suppression d'un tableau, partage de L'Atlas, modale
  de révélation, célébration : voile, entrée, sortie, `Échap`, appui sur le fond et glissement de
  fermeture. Trois entrées — `overlay-enter` (collé en bas, monte), `overlay-enter-mobile` (bas sur
  mobile, fondu au-delà de `48rem`), `overlay-enter-fade` (centré) — et une sortie **en
  transition** écrite par la primitive : descente si le panneau est collé au bord bas, fondu s'il
  est centré, jamais un `transform` sur un panneau centré (il écraserait son centrage). Le
  glissement n'existe que pour un panneau collé en bas — seuil 28 % de sa hauteur ou 0,55 px/ms —
  et il écoute `window` en phase de capture, filtré par `pointerId` : posé sur l'élément, il se
  perdait au premier mouvement ample (zone de 64 px, et WebKit n'accorde pas la capture de
  pointeur). Le voile est `fixed inset-0 -z-10` : au-dessus de la page, sous un panneau statique.
  Chaque appelant garde son ancrage, ses classes et son contenu ; la primitive ne possède que la
  mécanique.
- **Politique d'effets.** Dégradés et ombres douces sont autorisés sur les surfaces (cônes de
  lumière, vignettage, fibre du vélin) et **interdits dans une liste virtualisée** comme
  autour du canvas de grattage : ni `filter`, ni `backdrop-filter`, ni `mix-blend-mode` par
  ligne. Le grain est **un seul** `body::after` fixe, jamais un filtre par composant.
- **Le tableau de combo ne calcule rien.** `alignment.breakdown[].valid` et
  `alignment.multiplier` viennent du serveur ; `alignment.links` est un **nombre**. Aucun
  recalcul d'alignement ni de multiplicateur dans le navigateur.
- **Une ligne de liste reçoit sa hauteur de son contenu.** Les lignes virtualisées de
  `routes/tableau.tsx` ne déclarent ni `h-*` ni `min-h-*` : la planche `w-14` (`decorative`,
  `aspect-[4/5]`, 70 px) et le `py-2` de la ligne fixent la hauteur, et `estimateSize` ne sert
  qu'à l'estimation d'avant-mesure du virtualiseur. Déclarer une hauteur en plus de celle du
  contenu a produit BUG-008 — une planche de 70 px dans une ligne de 64 px, mesurée à 64, donc
  deux planches voisines recouvertes de 6 px.
- **Aucune animation ne remplit vers l'avant sur un ancêtre de mise en page.** `<main>` porte
  `.enter-salon` avec `animation-fill-mode: backwards` : son `transform` disparaît à la fin des
  180 ms. Un `transform` — même `translateY(0)` — ferait de `<main>` le bloc conteneur de tout
  descendant `position: fixed` (BUG-007). Les overlays appartenant à une route — le tiroir de
  La Planche (`routes/tableau.tsx`) et la modale de Pépite (`routes/tickets.$ticketId.tsx`) —
  sont rendus dans `document.body` par `components/ui/overlay-portal.tsx`, donc insensibles à
  tout futur ancêtre transformé ; la même règle vaut pour `#root` et pour la racine
  d'`app-shell.tsx`. Le rail, la barre d'onglets et l'invitation de mise à jour sont frères de
  `<main>` et ne sont pas concernés. `packages/e2e` verrouille l'invariant :
  `getComputedStyle(main).transform === 'none'` après l'entrée en salle, et tiroir rendu hors
  de `<main>`.
- **Une planche ne rend du texte qu'à partir de 120 px.** Les quatre gabarits partagent cette
  limite : au-dessous, ils sont utilisés par la variante `decorative`
  (`apps/web/src/components/ui/cards/card-shell.ts:44`), une miniature `aria-hidden` en
  `aspect-[4/5]`. La case grattée, elle, ne bascule plus en miniature : elle rend la planche
  **entière**, qui porte sa propre lecture — en-tête, nom, pied, sceau de rareté et score —, posée
  en `h-auto w-full` : c'est la largeur de la case qui la dimensionne. Un **bandeau de 16 px**,
  à l'intérieur de la case et au-dessus de la planche, garde la marque `Jumelé` et la distance de
  pas hors de la gravure. Le tableau du ticket se montre **`grid-cols-4` à toute largeur**,
  avec des cases en **`aspect-[3/5]`** : le nombre de colonnes est la géométrie du domaine
  (`index = ligne * 4 + colonne`) dont dépend la pastille de distance de pas, donc jamais
  une décision responsive ; `packages/e2e` assert quatre colonnes distinctes et quatre lignes
  distinctes. Aucun texte visible ne descend sous **10 px**. Sous
  `@container (max-width: 110px)`, la classe `.plate-optional` efface tout ce qui n'est pas la
  lecture d'identité : le libellé de catégorie, le repli d'en-tête d'une région ou d'un
  département (son code de référence), la ligne de population d'une Commune et la
  densité seconde (unités `pts`, occurrences d'une rue, code de pied). Restent le nom, le score,
  le sceau de rareté, et le blason quand il existe. `.plate-band` porte la hauteur du bandeau de
  vue d'une Commune — 38 % au repos, **30 %** sous 110 px, les deux valeurs dans `styles.css` et
  non en utilitaire, parce qu'un `h-[38%]` d'`@layer utilities` l'emporterait sur toute déclaration
  de `@layer components`. L'écu du Département, lui, **s'efface sous 80 px de conteneur**, un seuil
  propre : à 62 px de large, sa boîte de 34 px, un nom de deux lignes et un pied lisible demandent
  97 px dans une planche qui n'en offre que 77 — il débordait de 20 px sous la case (mesuré dans le
  banc). Le seuil n'est donc **pas** celui des 110 px : une planche de 120 px (La Planche, Le
  Cadastre) n'offre que 110 px de conteneur, à cause de son cadre de 3 px et de son filet de rareté,
  et elle garde son écu. `.plate-ecu` porte sa géométrie dans `styles.css` (un `flex`
  d'`@layer utilities` écraserait le `display: none` du conteneur), et son enveloppe garde son
  `my-auto` pour coller le pied au bas de la planche.
  `components/ui/cards/card-blason.tsx`
  est le propriétaire unique du blason d'en-tête : une géométrie `clamp(18px,18cqi,44px)`, un
  `<img>` qui ne se mêle jamais à la gravure, et un repli **silencieux** — image absente du
  volume, ou `url` nulle, rend le `fallback` de l'appelant à la place de l'image, jamais l'icône
  d'image cassée. Le pied d'une rue porte désormais son score, et son nom a un plancher de 10 px.
  Le budget de ≤ 18 nœuds non-SVG
  s'applique à une planche qui rend sa structure complète : aucune légende n'a été ajoutée, donc
  le budget est inchangé. La charge utile de révélation porte `blasonUrl` et
  `blasonCredit`, remplis par les deux constructeurs — `routes/tickets.ts` pour la réponse de
  grattage, `loadMaskedTicket` de `services/ticket.ts` pour la lecture persistée — et le repli
  `blason_url ?? contour_url` n'a qu'un propriétaire, l'aide `blasonOf`, partagée par
  `resolveCardAssets` et `resolveCardMeta`.

- **Les ornements du « Cabinet vivant » ne changent ni les jetons ni le DOM.** La lumière de
  pièce (`body::before`), le biseau de planche (`.plate-edge`), le liseré de cire du sceau et le
  halo de révélation (`.reveal-halo`) vivent dans `apps/web/src/styles.css`, en
  `::before`/`::after` ; le budget de ≤ 18 nœuds par planche est donc intact. L'échelle des filets
  (1 / 2 / 2 / 3 / 3 / 4), la lueur de métal par traitement et la bande d'édition `.plate-field`
  (métal passé par la variable `--plate-metal`) s'y ajoutent, toujours en classes et
  pseudo-éléments, et le halo de révélation devient un anneau qui passe au-dessus du vélin
  (`z-index: 1`, sous le bouton `z-10`) sans voiler le texte. Aucune animation
  dans une liste virtualisée, et chaque mouvement est coupé sous `prefers-reduced-motion`.
  `apps/web/src/main.tsx` ne pose **pas** de `defaultViewTransition` global : la traversée
  est un **opt-in** porté par les seuls `<Link>` de salle du rail, de la barre basse et de la
  feuille (`viewTransition`, accepté par TanStack Router 1.171). Aucune navigation d'état —
  écriture de recherche du Cadastre, niveau de L'Atlas — ne la déclenche, sans quoi un clic
  figerait la carte dans un snapshot. La classe `.vt-enabled` n'est posée sur `<html>` que si
  `'startViewTransition' in document`, et c'est elle, non plus une règle `@supports`, qui
  éteint `.enter-salon` : `main` ne conserve donc aucun `transform` après l'entrée en salle,
  et le repli sans support rejoue l'entrée ordinaire.
- **La mise en scène de la révélation est un contrat partagé, pas une règle d'écran.** Les
  classes `.reveal-plate-*`, leurs durées et la préférence sonore `hexamap.reveal-sound` vivent
  dans `packages/shared/src/reveal.ts` et sont appliquées par `revealed-cell.tsx`,
  `revealed-cell-modal.tsx` et `scratch-cell.tsx` ; `styles.css` ne contient que les keyframes
  `reveal-plate` en `transform`/`opacity` et leur neutralisation sous mouvement réduit. Le son
  reste optionnel et éteint par défaut (`DESIGN_SYSTEM.md` §10.2).
- **La section des règles et les blocs d'aide réutilisent les jetons sans en inventer.** La
  section `#regles` de `/` suit le vocabulaire des sections éditoriales de la vitrine
  (`salon-eyebrow`, `font-display`, `rounded-sheet border border-veil bg-cabinet-raised`, grille
  `md:grid-cols-2`, cibles de lien `min-h-11`). Le composant `components/ui/room-rules.tsx`
  porte un `<details>` avec `summary` `min-h-11` (44 px), marqueur natif masqué et chevron
  tournant par `group-open:rotate-45`, texte en `text-vellum/70` et lien `min-h-11`. Aucune
  couleur littérale, aucun `filter` ; à 390 px et 320 px le contenu long se replie par
  `min-w-0` et `break-words`, sans débordement horizontal. La section et les blocs sont
  verrouillés par `packages/e2e/tests/regles.spec.ts`.

### 4.10 Installation — manifeste, icônes, service worker

- **Le manifeste est un fichier statique** : `apps/web/public/manifest.webmanifest`, lié depuis
  `index.html`. `vite-plugin-pwa` est configuré avec `manifest: false` et ne le génère pas.
  `background_color` et `theme_color` valent `#0c1210` (la pièce du cabinet) ; `display` est
  `standalone`, l'orientation `portrait`.
- **Les icônes sont générées, jamais dessinées.** `apps/web/pwa-assets.config.ts` dérive
  `minimal2023Preset` du favicon hexagonal vers `public/icons/` (64, 192, 512, maskable 512,
  apple-touch 180). Le générateur écrit à côté de l'image source et n'offre pas de dossier de
  sortie : `assetName` préfixe `icons/`. Les PNG sont **versionnés** ; `bunx pwa-assets-generator`
  depuis `apps/web` est l'unique commande de régénération, et le build Docker n'a besoin
  d'aucun réseau.
- **Le service worker est écrit à la main : `injectManifest`, pas `generateSW`.** Depuis la
  phase 43, `vite-plugin-pwa` est configuré avec `strategies: 'injectManifest'`, `srcDir: 'src'`,
  `filename: 'sw.ts'` et `injectManifest.globPatterns` contenant `html`. Le fichier
  `apps/web/src/sw.ts` porte les gestionnaires `push` et `notificationclick` que `generateSW`
  ne savait pas produire. **Les règles de cache sont inchangées** : cinq routes `NetworkOnly`
  couvrent `/api/`, une par méthode HTTP — une entrée Workbox ne s'applique qu'à une seule
  méthode, et `POST` porte toutes les mutations Eden —, `/blasons/` reste en
  `StaleWhileRevalidate` (200 entrées, 30 jours), le reste de `dist/` reste en précache.
  Le worker s'aligne sur `PUSH_HTTP_METHODS` de `packages/shared/src/push.ts`, et
  `packages/spec/src/push.spec.ts` verrouille cette liste de cinq méthodes.
- **`navigateFallback: '/index.html'` exige `index.html` dans le précache** — `globPatterns`
  contient donc `html`. Sans cette entrée, `createHandlerBoundToURL('/index.html')` lève
  `non-precached-url` à l'installation : le worker ne s'active pas et le navigateur refuse
  l'installation. En `injectManifest`, le repli est une `NavigationRoute` dont la `denylist`
  vaut `/^\/api\//` et `/^\/blasons\//` : un chemin d'API mal orthographié rend un `404` JSON,
  jamais `index.html`.
- **La navigation lit le réseau d'abord ; le précache ne sert qu'en repli hors ligne.** Le
  handler de la `NavigationRoute` fait un `fetch(request, { cache: 'no-store' })` — `no-store`
  évite qu'une revalidation conditionnelle rende `304`, qu'on ne peut pas servir comme
  document — et ne retombe sur `matchPrecache('/index.html')` que si le réseau échoue ou rend
  une réponse non-2xx. Servir la coquille précachée en premier figeait les routes au build
  précédent (TanStack Router rendait sa 404, un `F5` ne suffisait plus) : l'API sert un HTML par
  URL, en `no-cache`, qui doit être lu.
- **Le Guichet reçoit aussi les avis P0.** Les kinds `DAILY_REWARD` (bonus complet des quêtes et palier `STREAK_7`, famille `REWARD`), `WISHLIST_MATCH` (annonce correspondant à un souhait, famille `MARKET`), `COMPLETION_REWARD` (récompense département/région, famille `REWARD`) et `REFERRAL_MILESTONE` (palier progressif de parrainage, famille `REWARD`) sont émis dans la transaction métier via `emitNotification`, avec clé d'idempotence `<kind>:<référence>`. La Sonnette ne pousse toujours que le retour d'une charge : ces avis restent dans Le Guichet.
- **La Sonnette ne pousse qu'un événement : le retour d'une charge.** `push` affiche le corps
  français reçu et `notificationclick` focalise l'onglet existant de la même origine ou en ouvre
  un. Aucun autre événement — vente, médaille, offre de troc — n'est poussé : ceux-là restent
  dans Le Guichet. Le worker n'appelle `skipWaiting` que sur le message `SKIP_WAITING` posté par
  le client quand le joueur clique « Recharger », et `clients.claim` seulement sur cette même voie
  d'activation : au premier chargement rien n'est réclamé, et l'invitation de mise à jour reste le
  seul chemin.
- **Les clés VAPID appartiennent à l'exploitant, jamais au dépôt.** `bun run --cwd apps/api
  vapid:generate` (`apps/api/src/scripts/vapid.ts`) imprime une paire sur la sortie standard et
  **n'écrit aucun fichier** ; l'exploitant la dépose dans `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`
  et, s'il le souhaite, `VAPID_SUBJECT` du magasin de secrets du déploiement. Rien en base, rien
  dans un fichier commité, `.env.example` ne portant que des commentaires. La lecture est faite
  **à l'appel** (`apps/api/src/lib/vapid.ts`) : paire absente, `GET /api/v1/push/config` rend
  `{ enabled: false }`, l'abonnement répond `503 PUSH_DISABLED`, l'ordonnanceur n'est pas
  démarré — et **le processus démarre quand même**.
- **Un battement de 60 s, un seul détenteur.** `apps/api/src/services/push-scheduler.ts` est
  démarré par `index.ts` seul (jamais par `app.ts`, sinon chaque spécification ferait tourner une
  horloge) et arrêté sur `SIGTERM`/`SIGINT`. Chaque battement prend
  `pg_try_advisory_lock(2147483043)` sur sa propre connexion ; verrou non pris, il rend la main
  sans attendre. Il lit **deux fois** : une ligne de `game_config`, puis les candidats en une
  jointure bornée à 200 lignes (`user_scratch_charges_empty_idx`, partiel sur `charges = 0`).
  Au repos, la seconde lecture rend zéro ligne. Le travail par candidat n'existe que pour un
  envoi réel : une mise à jour d'une ligne, ou une suppression sur `404`/`410`.
- **Le service worker a son propre programme TypeScript.** `src/sw.ts` vit dans `self`, pas dans
  `window` : `apps/web/tsconfig.sw.json` le compile avec `lib: ["ES2023", "WebWorker"]`, et le
  `tsconfig.json` principal l'exclut — sinon les globales de `lib.dom` et de `lib.webworker`
  entreraient en collision. `typecheck` et `build` enchaînent les deux programmes.
- **La mise à jour est proposée, pas imposée.** `registerType: 'prompt'`, `skipWaiting: false`,
  `clientsClaim: false`. `apps/web/src/lib/pwa.ts` porte l'enregistrement et
  `components/layout/pwa-update-prompt.tsx` l'invitation française (« Recharger » / « Plus
  tard »), montée par `app-shell.tsx`. Ce composant peut utiliser `useState` : il ne pilote pas
  le canvas de grattage (§4.6).
- **Le prompt d'installation est régi par des règles pures.** `packages/shared/src/install.ts`
  porte `INSTALL_DISMISS_KEY = 'hexamap.install-dismissed-until'`,
  `INSTALL_DISMISS_MS = 14 * 24 * 60 * 60 * 1000`, `isIosDevice`,
  `shouldShowInstallPrompt({ supported, standalone, ios, dismissedUntil, now })` et
  `installDismissedUntil(now)`. `apps/web/src/lib/install.ts` s'enregistre dès son import :
  il retient `beforeinstallprompt` en mémoire (jamais sérialisé), écoute `appinstalled` et
  `matchMedia('(display-mode: standalone)')`, et expose `isInstallAvailable()`,
  `promptInstall(): Promise<'accepted'|'dismissed'|'unavailable'>`, `dismissInstall(now)` et
  `shouldShowInstall()`. `install-prompt.tsx` monte la bannière `role="region"` (« Installer
  Hexamap ») et la feuille iOS (`OverlayPortal`, patron `more-sheet.tsx`) aux deux emplacements
  de `PwaUpdatePrompt` dans `app-shell.tsx` ; elle est masquée sur `/tickets/:id` pour ne
  jamais recouvrir le Canvas. Le manifeste, le worker et `index.html` restent inchangés.
  Preuves : `packages/spec/src/install.spec.ts` et `packages/e2e/tests/install.spec.ts`.
- `biome.json` exclut `apps/web/dev-dist`, `**/sw.js` et `**/workbox-*.js` : le code Workbox
  généré n'est pas du code source. `.gitignore` exclut `apps/web/dev-dist`.
- **La preuve est `packages/e2e/tests/pwa.spec.ts`, toujours 7 cas**, joués par le seul projet
  `pwa` (`serviceWorkers: 'allow'`, commutateur Chrome `--ignore-certificate-errors`). Le cas
  « le worker s'installe et contrôle » constate d'abord `controller === null` sur le premier
  chargement : `clientsClaim: false` impose un rechargement avant que `controller` soit non nul.
  Le cas 4 a été **réécrit** par la phase 43 sans être relâché : il asserte désormais une lecture
  **et** une écriture d'API en ligne, l'absence de toute URL `/api/` dans les caches, l'échec
  réseau hors ligne, puis la **forme** du worker écrit à la main — une boucle qui parcourt
  exactement les cinq méthodes et enregistre, pour chacune, une route `NetworkOnly` sur `/api/`.
  Le cas 7 est une assertion **structurelle** — `env(safe-area-inset-*)` vaut toujours `0` sous
  Playwright, une mesure ne prouverait rien ; il vérifie que les déclarations survivent à la
  compilation et que `viewport-fit=cover` est présent.

### 4.11 Partage — l'image composée dans le navigateur

- **Le partage est côté navigateur, et c'est ce qui lève l'exclusion historique.** La feuille de
  route écartait « le partage d'image et Open Graph » parce qu'un rendu côté serveur demande une
  chaîne de rendu absente de la pile (§7 de `.docs/07-roadmap-v2.md`). La phase 46 retient le
  **partage d'image côté navigateur** : c'est le canvas qui compose, et **aucune chaîne de rendu
  serveur n'est ajoutée** — le serveur ne rend jamais un pixel.
- **Deux images, un seul module de contrat.** `MAP` (« Ma carte de France ») et `STATS` (« Mes
  statistiques ») sont des PNG de **1080 × 1350** (`SHARE_IMAGE_WIDTH`, `SHARE_IMAGE_HEIGHT`,
  `SHARE_IMAGE_MIME` et `SHARE_KIND_LABELS` de `packages/shared/src/atlas-share.ts`), composés au
  canvas depuis la salle `/atlas`.
- **La donnée vient de `GET /api/v1/atlas/share`, en une seule instruction.** La réponse porte
  `pseudo`, quatre `{ owned, total }` et les régions (`AtlasShare`) : `owned =
  count(distinct user_cards.ref_code)` par catégorie — un lieu possédé une fois, doublons exclus —,
  et `total` est le nombre de lignes du référentiel. Aucune géométrie n'y figure, aucune carte
  n'est identifiable.
- **Le tracé vient exclusivement de `pathD` et `viewBox` déjà servis** par `/atlas/summary` et par
  les cartes : l'image les assemble, ne reprojette rien, ne simplifie rien et n'appelle aucune API
  Open Data au runtime.
- **Le SVG de l'image est construit en attributs de présentation explicites.** Aucune classe
  Tailwind dans une chaîne SVG — la feuille de la page ne s'y applique pas. Les couleurs sont lues
  par `getComputedStyle` sur les jetons `--color-*` (un contexte canvas ne résout pas une propriété
  personnalisée) ; les polices sont attendues par `document.fonts.load` avant la composition, sinon
  l'image se compose avec la police de repli.
- **Le chemin de partage est progressif.** `navigator.canShare({ files })` puis `navigator.share` ;
  à défaut, téléchargement du fichier et copie du texte (`shareInvitation`). Un `AbortError` est une
  annulation du joueur, jamais une erreur affichée.
- **Confidentialité.** L'image ne porte que le `pseudo`, les compteurs et la carte : jamais le
  courriel, le solde, un identifiant de carte, `grid` ni `treasure_index` — même liste que
  l'invariant du §2.6. Un pseudo qui contient `@` n'est pas rendu (`shareInvitation`).
- **Aucune table, aucune migration.** Le partage n'écrit rien et ne modifie aucune règle de jeu.
- **L'Open Graph côté serveur reste hors périmètre** : servir un `og:image` à un robot qui
  n'exécute pas le JavaScript demande la chaîne de rendu absente, et fera l'objet d'une phase
  séparée.
- **Le partage d'une carte vit dans Le Cartel, et compose dans le navigateur.**
  `lib/share-canvas.ts` porte la plomberie commune aux deux partages (jetons, polices, découpe et
  ajustement du texte, chargement d'image, encodage) ; `lib/card-share.ts` compose une image
  **1080 × 1350** depuis les jetons de `styles.css`, `RARITY_ACCENT_HEX` et les libellés du
  domaine (`CATEGORY_META`, `RARITY_THEME`). Aucune chaîne de rendu serveur n'est ajoutée.
  **Le texte partagé ne lie jamais `/card/:id`** : cette route répond `403 CARD_NOT_VISIBLE` à un
  tiers. `cardShareInvitation` se termine donc par le lien de parrainage du joueur
  (`…/register?ref=<code>`), résolu **au clic** par `referralShareUrl` (`queryClient.fetchQuery`
  des options de `lib/referral.ts`) et non au montage — ouvrir une carte ne crée pas de code pour
  chaque visite. Une route en échec ou un code absent rend l'origine publique, silencieusement.
  L'image ne porte que le nom du lieu, la catégorie, la référence publique, la rareté, le score,
  le blason et le pseudo affichable du propriétaire — même liste de non-exposition que L'Atlas,
  jamais de courriel, de solde ni d'identifiant de possession. Le repli est le même que L'Atlas
  (téléchargement + copie), une annulation n'émet **aucun** événement, et `card_share` ne porte
  que `native`.
- **Preuves.** `packages/spec/src/share-atlas.spec.ts` (dimensions, libellés, noms de fichier,
  ratio borné, invitation, accords français, absence de `@`), cas neufs d'`atlas-api.spec.ts` pour
  l'endpoint et son unique instruction, et `packages/e2e/tests/atlas-share.spec.ts`, qui lit
  l'en-tête PNG pour vérifier 1080 × 1350.

### 4.12 Pages géographiques — le contenu de longue traîne

- **619 pages, pas 34 900.** `/regions` (index), `/regions/:code` (18),
  `/departements/:code` (101) et les **500 communes les plus peuplées** (`/communes/:code`,
  borne `SEO_COMMUNE_LIMIT`). Une page par commune resterait le *thin content* que le sitemap
  des vitrines a été corrigé pour éviter ; les 500 plus peuplées sont la seule longue traîne
  admise, classées par population décroissante puis code INSEE. Le code est validé par la
  forme (`\d{5}` ou `2[AB]\d{3}`, Corse comprise) ; une commune inconnue ou hors échantillon
  suit le repli 404 des pages géographiques existantes, jamais un `500`.
- **Le serveur seul compose la page.** `GET /api/v1/geo/regions`, `/geo/regions/:code`,
  `/geo/departements/:code` et `/geo/communes/:code` sont **publics**, montés dans
  `buildPublicRoutes`, et ne lisent que `ref_regions`, `ref_departements`, `ref_communes` et
  `ref_chroniques` : aucune table de joueur, donc aucune question de confidentialité et une
  réponse cachable une heure. La commune inconnue répond `404 COMMUNE_NOT_FOUND`. Les totaux
  viennent d'un `group by`, jamais d'un `count` par ligne. L'ordre des paliers est celui du
  domaine (`COMMUNE` → `MYTHIQUE`), jamais celui que la base rend.
- **Le titre servi vient de la base, une fois.** `buildSeoHead` est synchrone : `static.ts`
  résout d'abord `geoSeoPage(pathname)` (`services/geo-seo.ts`), qui garde en mémoire un
  index des régions, départements et communes éligibles avec leurs compteurs pendant **dix
  minutes**, puis le passe par `options.page`. Une commune reçoit
  `${nom} — ${département} — Hexamap` et une description population/département/région ;
  `buildSeoHead` en dérive OG (`og:title`, `og:description`, `og:url` propres, `og:image`
  statique `DEFAULT_OG_IMAGE_PATH`) et une canonique absolue. Le repli reste la table
  partagée ; une base indisponible donne un titre générique, jamais un `500`.
- **Côté navigateur, `seoForPath` rend `null`** pour `/regions/*`, `/departements/*` et
  `/communes/*` : la page écrit son titre et sa description une fois la donnée chargée, avec
  exactement le format du serveur (`content/seo.ts`), comme la vitrine. Le `<head>` servi
  porte déjà le même titre, donc un robot qui n'exécute pas le JavaScript le lit quand même.
- **`robots.txt` laisse `/api/` explorable.** Googlebot doit pouvoir lire les réponses JSON
  (pages géographiques, session) pour rendre le SPA ; ces réponses portent `X-Robots-Tag:
  noindex` et ne sont donc jamais indexées comme pages. Seul `/blasons/` reste en `Disallow`.
- **Le sitemap porte les 619 URLs sans `lastmod`.** `ref_*` n'a aucune colonne
  d'horodatage : on n'invente pas une fraîcheur. La borne de 50 000 URL et la dégradation
  gracieuse (avertissement `console.warn`, sitemap réduit) restent en place ; aucune salle
  privée n'y entre. Le code de région est validé par la forme (`^[0-9]{2}$`), celui du
  département accepte `2A` et `2B`, celui de la commune `5` chiffres ou `2A/2B` + `3`.
- **Le corps est composé par le serveur, jamais rendu par React.** Il n'y a pas de SSR React
  ni de prérendu à la compilation, et il n'y en aura pas : une seconde chaîne de rendu
  (bundle web sous Node, hydratation, service worker à réconcilier) est écartée. Composer
  des chaînes HTML dans l'API n'en est pas une — c'est le même geste que `buildSeoHead`,
  appliqué au `<body>`. `packages/shared/src/seo-body.ts` tient le modèle et le rendu (pur,
  sans entrée-sortie ni base), `apps/api/src/lib/seo-body.ts` le résout et l'injecte dans `#root`
  au moment où `static.ts` sert `index.html`. React monte par `createRoot`, pas
  `hydrateRoot`, et efface ce contenu : c'est un prérendu, jamais une hydratation. Les
  invariants sont tenus par la spec : mêmes octets pour tous les agents (aucune branche sur
  `User-Agent`), un seul `<h1>`, les pages `noindex` gardent `<div id="root"></div>`, et un
  échec de base rend le corps absent avec un statut 200 — jamais un `500`.

---

## 5. Arborescence

```text
apps/
  api/                Elysia, Kysely, Better Auth, Eden (type export)
  web/                React, TanStack, Tailwind, Eden client
packages/
  shared/             formules pures, rareté, constantes
  db/                 schéma Kysely, migrations, codegen
  spec/               tests de spécification (source de vérité)
scripts/
  import/             pipeline Open Data
Dockerfile            image unique : cibles deps, dev, build, prod
.docs/
  01-architecture.md  ce fichier
  02-database.md      schéma SQL + types Kysely
  03-active-task.md   tâche en cours (ordres du jour)
```

---

## 6. Commandes (toujours via Docker)

```sh
./scripts/bootstrap.sh

docker compose --profile tools run --rm dev bun install
docker compose --profile tools run --rm dev bun run lint
docker compose --profile tools run --rm dev bun run typecheck
docker compose --profile tools run --rm dev bun run test
docker compose --profile tools run --rm dev bun run db:migrate
docker compose --profile tools run --rm dev bun run build
docker compose --profile tools run --rm dev bun run ci:check
```

Services : web `http://localhost:5174` (ou `http://<IP-LAN>:5174`, l'API étant alors relayée par Vite), API `http://localhost:3000`, OpenAPI `http://localhost:3000/api/docs`. En production, une seule origine : `http://localhost:${WEB_HOST_PORT:-8080}`.

`ci:check` enchaîne lint, typecheck, préparation de la base PostgreSQL (migrations sérialisées) et spécifications ; il exige
`TEST_DATABASE_URL` et refuse `NODE_ENV=production` (voir §4.8).

### 6.1 Topologie réseau Docker (durcissement)

Deux topologies, volontairement différentes : **deux conteneurs applicatifs en
développement** (API + Vite pour le HMR), **un seul en production** (l'API sert le
SPA).

#### Développement — `compose.yml`

Trois réseaux :

| Réseau | Type | Rôle | Services rattachés |
| :--- | :--- | :--- | :--- |
| `frontend` | bord (`internal` absent) | accessible depuis le LAN via les ports publiés ; donne accès à Internet | `web`, `api`, `dev` |
| `backend` | interne (`internal: true`) | aucune route vers l'extérieur, aucun port publié ; isole PostgreSQL | `db`, `api`, `dev`, `pgadmin` |
| `admin` | pont, réservé aux outils | permet à Docker de publier des ports (impossible depuis un réseau `internal`), toujours liés à `127.0.0.1` | `db`, `pgadmin` |

Règles :

- **`/dev/shm` du service `db` vaut 1 Go.** PostgreSQL alloue la mémoire de ses
  plans parallèles dans `/dev/shm` (`dynamic_shared_memory_type = posix`), et
  Docker n'en donne que **64 Mo** par défaut. L'élagage `--merge` de l'import
  (`pruneUnreferencedReferenceRows`, anti-join sur ~1 M d'odonymes avec le
  `keep` complet envoyé en `text[]`) demande **~104 Mo** de segment partagé et
  échoue en `53100` (`could not resize shared memory segment … No space left on
  device`, routine `dsm_impl_posix`). `shm_size: 1gb` est posé sur le service
  `db` des trois fichiers compose (`compose.yml`, `docker-compose.prod.yml`,
  `docker-compose.e2e.yml`). Les données déjà écrites ne sont pas perdues par
  la recréation : le volume nommé `pgdata` persiste.
- **Seuls `web` (5174), `api` (3000) et, en développement, `db` (5432) / `pgadmin` (5050) sont publiés.** Les deux derniers sont liés à `127.0.0.1` **et** `::1` (boucle locale IPv4 + IPv6, car `localhost` résout souvent uniquement en `::1`) : joignables depuis la machine hôte, jamais depuis le LAN. `POSTGRES_BIND=0.0.0.0` permet de les ouvrir au réseau, ce qui est déconseillé.
- `api` est sur les deux réseaux : il joint `db` (backend) et est joint par `web` (frontend).
- `dev` (profil `tools`) est sur les deux réseaux : il a besoin de `db` pour `db:migrate` **et** d'Internet pour `bun install`.
- `web` est sur `frontend` uniquement : il n'a aucune raison d'atteindre directement PostgreSQL.
- `pgadmin` (profil `admin`) est sur `backend` pour joindre `db` et sur `admin` pour être publié.

Cette séparation est un choix de développement, pas un reste de l'ancienne pile :
le serveur Vite n'existe qu'en dev, et les deux services (`api`, `web`) sont bâtis
depuis le `Dockerfile` racine, `target: dev`.

#### Production — un seul conteneur de bord

`docker-compose.prod.yml` n'a que deux services : `db` sur le réseau `backend`
(`internal: true`) et `api`, unique service publié. Le conteneur `web` et son
`apps/web/nginx.conf` ont disparu.

| Service | Image | Réseaux | Port |
| :--- | :--- | :--- | :--- |
| `api` | `Dockerfile`, `target: prod` | `backend` + `public` | `${WEB_HOST_PORT:-8080}` → `3000` |
| `db` | `postgres:16-alpine` | `backend` | aucun |

`api` porte les deux réseaux pour une raison mécanique : un service rattaché au
seul réseau `internal` ne peut pas publier de port. Le port publié est celui du
SPA et de l'API, servis par la même origine ; `db` reste invisible de l'extérieur.

Le `Dockerfile` racine décrit quatre étapes :

| Étape | Rôle |
| :--- | :--- |
| `deps` | manifestes des workspaces + `bun install --frozen-lockfile` |
| `dev` | image partagée des deux services de développement |
| `build` | build API, build web, `packages/db/src/migrate.ts` groupé en `dist-db/migrate.js` |
| `prod` | `oven/bun:alpine`, `dist/index.js` + `db-migrate.js` + `apps/web/dist` dans `/app/public` |

L'étape `prod` tourne en `USER bun`, déclare
`ENV WEB_DIST_DIR=/app/public SERVE_WEB=true` et un `HEALTHCHECK` avec
`--start-period=30s` (le temps des migrations). Aucun `node_modules` n'est copié :
le bundle API est autonome.

#### Servir le SPA depuis l'API — `apps/api/src/static.ts`

Le plugin `webRoutes(root)` enregistre une route attrape-tout qui sert les
fichiers de `WEB_DIST_DIR` et retombe sur `index.html` **uniquement** pour une
navigation. Il reprend ce que faisait Nginx, sans Nginx.

- `/api`, `/api/*` et `/blasons/*` **ne retombent jamais sur du HTML** : ces
  chemins répondent `404` avec le corps JSON `ROUTE_NOT_FOUND`.
- **Exception obligatoire — `/api/auth/*` est délégué à Better Auth.** Better Auth
  est monté par `app.mount(auth.handler)`, ce qu'Elysia enregistre comme une route
  `ALL /*`. Une route `GET /*` étant plus spécifique par la méthode, elle capterait
  les lectures de session (`GET /api/auth/get-session`) : l'inscription réussirait
  mais l'application resterait bloquée sur l'écran de connexion. `webRoutes` reçoit
  donc le handler d'authentification et lui rend explicitement les chemins
  `/api/auth/*`. Ne jamais retirer cette délégation sans rejouer le parcours E2E.
- Cette exclusion est **vérifiée dans le handler, pas par l'ordre des routes**.
  Le repli SPA est une décision prise requête par requête, pas une position dans
  la pile : un `GET /api/v1/healths` mal orthographié doit rendre un 404 JSON, et
  non `index.html` (le client Eden parserait du HTML comme du JSON et l'erreur
  deviendrait incompréhensible). La garde reste donc vraie quel que soit l'ordre
  d'enregistrement des plugins, y compris si le montage du SPA passe avant les
  modules métier.
- Le chemin est filtré comme dans `routes/blasons.ts` : refus des `..`, des
  antislashes, des chemins absolus, des segments `.` ou vides, puis revérification
  du préfixe avec `resolve()`. Seules les extensions d'une liste blanche sont
  servies.
- `apps/api/src/env.ts` ajoute `WEB_DIST_DIR` (défaut `./public`) et `SERVE_WEB`
  (`'true' | 'false'`, optionnel). Le SPA est servi si `SERVE_WEB=true` **ou** si
  `NODE_ENV=production` : l'image de production n'a donc rien à recevoir en plus,
  et un conteneur de dev reste sur l'API seule.
- `apps/api/src/app.ts` expose `createApp(options?: { webDistDir?, serveWeb? })`
  en plus de `app` et du type `App` inchangés. Un gestionnaire global de
  « not found » rend un 404 JSON (`ROUTE_NOT_FOUND`) **en développement aussi** :
  un chemin inconnu ne renvoie plus jamais du HTML.
- **Le HTML servi porte ses métadonnées, pas seulement le DOM hydraté.** Le repli
  SPA n'envoie plus `index.html` verbatim : `apps/api/src/lib/seo-html.ts` retire
  le `<title>`, la `<meta name="description">` et la `<link rel="canonical">`
  statiques du fichier, puis injecte avant `</head>` le titre, la description, la
  canonique absolue, la balise `robots`, Open Graph (`website`, `Hexamap`,
  `fr_FR`, image absolue 1200 × 630) et Twitter (`summary_large_image`), bâtis
  par `seoPageForPath` de `@hexamap/shared`. Un second bloc JSON-LD ajoute
  `WebSite` sur toutes les pages, `VideoGame` sur `/`, et un `BreadcrumbList` sur
  `/rarete` ; le bloc statique d'`index.html` reste en place. Une route inconnue
  ou une salle derrière session reçoit `noindex, nofollow` — on n'indexe jamais
  une salle privée. L'origine vient de `PUBLIC_ORIGIN`, jamais de l'en-tête
  `Host`. `GOOGLE_SITE_VERIFICATION` et `BING_SITE_VERIFICATION`, facultatives,
  ajoutent leur `<meta>` de vérification quand elles sont définies.

Politique de cache, portée par le plugin :

| Chemin | `Cache-Control` | Justification |
| :--- | :--- | :--- |
| `/assets/*` | `public, max-age=31536000, immutable` | noms hachés par Vite, contenu immuable |
| `index.html` | `no-cache` | doit pointer vers les nouveaux hashs à chaque déploiement |
| le reste | `public, max-age=0, must-revalidate` | revalidation systématique |

Chaque réponse porte un ETag faible `W/"<taille>-<mtime>"` et honore `If-None-Match`
par un `304 Not Modified`, **sauf le repli SPA dont le corps dépend du chemin** : son
validateur vaut `W/"<taille>-<mtime>-<hash du chemin>"`, car un ETag partagé entre deux
pages ferait servir A pour B sur un `If-None-Match`. Le cache de compression
(`compression-cache.ts`, déjà clé par chemin absolu) indexe lui aussi le chemin du repli
pour la même raison. Le plugin ajoute enfin
`X-Content-Type-Options: nosniff` et `Referrer-Policy:
strict-origin-when-cross-origin`, deux en-têtes auparavant fournis par Nginx.

Comportement couvert par `packages/spec/src/static.spec.ts` (25 cas, libellés
`Archi §6.1 — `) avec des fixtures versionnées dans
`packages/spec/fixtures/web-dist/`.

#### Compression — `apps/api/src/lib/compression*.ts`

La suppression de Nginx a retiré la seule couche gzip/brotli de la pile : l'API compresse
désormais elle-même, dans le processus, sur deux chemins distincts — le JSON par un hook
global, les fichiers texte par `static.ts` et `routes/blasons.ts`. Trois modules portent la
politique : `apps/api/src/lib/compression.ts` (fonctions pures, sans état ni entrée-sortie),
`compression-cache.ts` (cache borné) et `compression-plugin.ts` (hook JSON). `apps/api` ne
déclare **aucune** dépendance de compression : `node:zlib` et `Bun.gzipSync` sont des builtins.

- **Négociation.** `Accept-Encoding` est analysé avec ses q-values ; `br` l'emporte à qualité
  égale, `gzip` sert de repli, `q=0` exclut le codec, le jeton `identity` ne produit aucune
  compression. Les q-values sont bornées à `[0, 1]` : `q=7` ne doit pas battre `q=1` et faire
  choisir un autre codec. Brotli vient de `node:zlib.brotliCompressSync` en qualité 5 (Bun
  n'expose pas de brotli natif), gzip de `Bun.gzipSync`.
- **Seuil.** `COMPRESSION_MIN_BYTES = 1024`. En dessous, l'en-tête et le dictionnaire coûtent
  plus que le gain : le `null` de 4 octets rendu par `/api/auth/get-session` part verbatim,
  et `index.html` (1 527 octets) franchit le seuil pour descendre à 652. Le seuil, pas une
  liste d'exceptions, décide.
- **Types compressibles.** `text/*`, `application/javascript`, `application/json`,
  `application/manifest+json`, `application/xml`, `image/svg+xml`. Jamais `png`, `webp`,
  `woff2`, `woff` ni `ico`, déjà compressés par leurs formats.
- **`Vary`.** `Vary: Accept-Encoding` est posé sur **les deux** variantes, compressée et
  identité, et jamais écrasé : `appendVary` fusionne avec ce que le CORS a déjà inscrit. Sur
  une réponse statique compressée, la dimension `Origin` est réajoutée explicitement, parce
  que `cors` écrit `Vary: Origin` dans son propre `onAfterHandle`, qui n'atteint jamais un
  `Response` construit à l'intérieur du handler de route ; sans elle, un cache partagé
  pourrait servir l'`Access-Control-Allow-Origin` d'une origine à une autre.
- **ETag.** `W/"<taille>-<mtime>"`, **faible à dessein** : un validateur faible désigne des
  représentations sémantiquement équivalentes, ce qui est exactement le rapport gzip /
  identité ; un validateur fort partagé entre codages violerait la RFC 9110. Un `304` ne porte
  aucun corps et **jamais** de `Content-Encoding`.
- **`HEAD`.** Court-circuité avant la négociation : pas de corps, donc pas d'encodage.
- **JSON.** Un unique hook `onAfterHandle` global, monté dans `createApp` avant les modules de
  routes ; `as: 'global'` porte jusque dans les plugins (`/api/v1/import-status` le prouve, y
  compris sur son `401`, puisque la route exige désormais une session).
  Le hook tamponne un corps JSON de forme `Response`, et doit donc rendre les octets tamponnés
  dans une `Response` neuve **même lorsqu'il renonce à compresser** : retourner `undefined`
  après avoir lu le corps fait réémettre à Elysia un flux déjà consommé
  (`TypeError: Body object should not be disturbed or locked`). Les en-têtes sont reconstruits
  par `append`, jamais par `set`, pour qu'un `Set-Cookie` répété survive.
- **Handlers Better Auth montés.** Le hook tourne aussi sur `app.mount(auth.handler)`, qui
  n'est donc pas un contournement : mesuré, `/api/auth/get-session` répond `200` avec
  `Vary: Origin`. Sa charge pesant 4 octets, c'est le seuil qui l'exclut, pas une exception.
- **Cache.** 64 entrées, clé `${chemin absolu}\0${taille}\0${mtime}\0${encodage}`, éviction
  FIFO. La lecture du fichier se fait **dans** la fermeture de calcul : un succès de cache ne
  coûte aucune entrée-sortie disque. Le `mtime` dans la clé invalide à chaque déploiement.
- **Mesures sur l'image de production.** Bundle principal ≈ `461` Ko bruts → ≈ `139` Ko en
  gzip ; `index.html` `1 527` → `652`.
- Vérifié par `packages/spec/src/compression.spec.ts` (14 cas).

#### Accès psql (développement)

```sh
# Depuis l'intérieur du réseau Docker (aucun port publié nécessaire)
docker compose exec db psql -U hexamap -d hexamap

# Depuis l'hôte, avec le client de son choix (DBeaver, psql, pgAdmin)
psql postgres://hexamap:hexamap@127.0.0.1:5432/hexamap
```

Interface web d'administration :

```sh
docker compose --profile admin up -d pgadmin   # http://localhost:5050
```

---

## 7. Où écrire quoi

| Information | Fichier |
| :--- | :--- |
| Règles du jeu, stack, décisions durables | `.docs/01-architecture.md` |
| Tables, colonnes, index, types Kysely | `.docs/02-database.md` |
| Tâche du jour et statut (le journal va dans `08`) | `.docs/03-active-task.md` |
| Historique des sessions, entrées archivées | `.docs/08-journal.md` |
| Comportement attendu et exemples chiffrés | `packages/spec` |
| Règles locales d'un dossier | `AGENTS.md` du dossier |
