# 13 — Le Palmarès compétitif (phase 44)

> **Document de conception d'une phase non démarrée.**
> Rien n'est implémenté, rien n'est commité. Les décisions de §2 sont **acquises** (arbitrages des
> 2026-12-01 et 2026-12-03), **montants compris** ; seul l'emplacement du badge hors planche compacte
> reste à confirmer (§12), et il ne bloque ni la spec ni la migration.
> Dernière mise à jour : 2026-12-03.

---

## 1. Objet

Le Palmarès (`/palmares`, `GET /api/v1/palmares`) est aujourd'hui **hebdomadaire et purement
statutaire** : un classement de tableaux, aucun prix. La phase en fait une salle à **deux onglets**
qui ne mesurent pas la même chose :

| Onglet | Ce qui est classé | Ce que ça mesure | Période |
| :--- | :--- | :--- | :--- |
| **La Semaine** | le meilleur tableau **éligible** de chaque joueur | le mérite — composition, collection | semaine ISO 8601, UTC |
| **Le Jour** | la **plus haute carte grattée** de chaque joueur | la chance, à volume borné par les charges | jour UTC |

Le premier paie en **écus et en charges bonus** (3 charges au premier, 1 au deuxième), le second en
**écus seulement**. Toute récompense dépose un **badge** or, argent ou bronze **sur l'objet qui l'a
gagnée** — le tableau pour la semaine, la carte pour le jour — et ce badge suit ensuite le joueur
sur sa vitrine publique.

**Pourquoi deux échelles et non une.** Un classement de tableaux quotidien récompenserait la
création répétée : c'est exactement le défaut mesuré en §3. Un classement de cartes quotidien, lui,
est purement aléatoire — mais « purement » est faux, l'espérance du **maximum** croissant avec le
nombre de tirages. Le mettre seul en compétition ferait du temps de jeu la variable du classement.
Les deux échelles sont donc séparées : le mérite se joue à la semaine, sur une composition, et la
chance se joue au jour, sur un tirage que les charges bornent déjà.

**La semaine ISO reste l'unité,** et c'est un avantage : les bornes, `weekBounds` et le refus de
`2027-W53` existent déjà dans `packages/shared/src/palmares.ts` et sont déjà verrouillés par la
spec. La phase ne change pas la règle du temps, elle change **qui est classé, qui est payé, et ce
qu'on gagne**.

---

## 2. Décisions acquises (2026-12-01 et 2026-12-03)

1. **Un tableau peut être modifié et supprimé.**
2. **L'historique est clé par joueur et par unité de composition** — le quadruplet
   `(catégorie, ref_code, rareté)`, jamais `tableaux.id`.
3. **Le classement de tableaux est hebdomadaire** (il l'est déjà), et il est le seul à distribuer
   des charges.
4. **Le premier gagne 3 charges bonus + des écus, le deuxième 1 charge + moins d'écus, le troisième
   des écus seuls** — barème arrêté à **60 / 30 / 10** écus par semaine, et **10** écus par gagnant
   du jour.
5. **Une composition couronnée ne concourt pas la semaine suivante** : couronnée en semaine `S`,
   elle est inéligible en `S` et `S+1`, donc de retour en `S+2` — on attend la troisième semaine.
6. **Le classement quotidien récompense la plus haute carte grattée**, en écus seulement, **sans
   charges**.
7. **Les ex æquo du quotidien sont tous premiers.** Trois cartes à 1 500 points font trois gagnants,
   chacun recevant le montant plein. Aucun rang 2 ni 3 au quotidien.
8. **Un badge par récompense**, or / argent / bronze selon le rang, portant **le numéro de semaine et
   l'année** (semaine) ou **la date du jour** (quotidien), posé sur le tableau gagnant ou la carte
   gagnante.
9. **Les badges sont visibles sur la vitrine publique**, sous la même règle que le reste de la
   salle : vitrine privée → `404`.
10. **Le verrou d'éligibilité est choisi (A)** : une composition couronnée reste **soumettable**,
    elle n'est simplement plus classée ni payée pendant la fenêtre.
11. **L'horloge est un ordonnanceur**, sur le modèle de la Sonnette.

**Conséquence déjà tirée, à ne pas redécouvrir.** C'est **la couronne portée par la composition** qui
rend la suppression inoffensive : supprimer un tableau ne libère pas son combo. `DELETE` et `PATCH`
peuvent donc exister sans rouvrir la faille — le rangement n'est plus un moyen de rejouer.

**Et ce n'est pas un robinet à taux fixe.** `01-architecture.md` §2.8 refuse le bonus quotidien
parce qu'« un robinet à taux fixe se règle mal et ne se révoque pas ». Ici le débit est borné par la
**collection** du joueur (une composition couronnée est morte deux semaines) et le barème vit dans
`game_config` derrière `PALMARES_PAYOUTS_ENABLED`. Les deux objections tombent ; c'est ce qui rend
§2.8 réécrivable.

---

## 3. Ce que le code dit, mesuré

| Fait | Source |
| :--- | :--- |
| Aucune route DELETE/PATCH/PUT sur un tableau | `apps/api/src/routes/tableaux.ts` (4 routes : `GET /preview`, `GET /candidates`, `GET /`, `POST /`) |
| `POST /tableaux` n'a aucune garde de doublon | `tableaux.ts:693-705` — `insert` sans `on conflict` |
| Le classement liste des **tableaux bruts**, pas des joueurs | `apps/api/src/services/palmares.ts:104-128` — une entrée = un `tableauId` |
| Le total est un `COUNT` séparé | `palmares.ts:130-136` |
| Le classement lit la colonne figée `tableaux.score` | `01-architecture.md` §2.5 |
| La semaine ISO est calculée par `packages/shared/src/palmares.ts` | `01-architecture.md` §2.5 |
| Aucune fonction ne crédite une charge hors régénération | `apps/api/src/services/charges.ts` — seule `consumeCharge` existe |
| Aucun ordonnanceur hors la Sonnette | `apps/api/src/services/push-scheduler.ts` — battement 60 s, `pg_try_advisory_lock` |
| Aucun index sur `ticket_reveals.revealed_at` | `02-database.md` §4.3 — la table n'a que sa clé primaire `(ticket_id, cell_index)` |
| Aucun index sur `user_cards.acquired_at` | `02-database.md` §4.2 — `(user_id, category)` et `(category, ref_code)` seulement |
| Le balayage de La Sonnette est partiel sur `charges = 0` seul | `02-database.md` §4.7 — `user_scratch_charges_empty_idx` |
| L'achat au marché transfère `user_cards.user_id` | `02-database.md` §7.1 — `acquired_at` et `source` ne sont pas réécrits |

L'abus n'était donc pas l'aller-retour (rien à supprimer) mais la **création répétée**.

---

## 4. Règles

### 4.1 La composition et sa couronne — **par joueur**

- Une **composition** est le quadruplet des identités de cartes d'un tableau :
  `(catégorie, ref_code, rareté)` × 4 emplacements. Sa forme canonique est produite par une fonction
  pure `tableauSignature(cards)` de `packages/shared`, seule autorité — aucun site n'assemble la
  chaîne à la main.
- **La signature ignore `user_cards.id`.** Deux copies de la même carte (doublons) portent la même
  signature : posséder un second exemplaire ne permet pas de rejouer un combo.
- **La couronne est strictement personnelle.** La clé du registre est `(user_id, signature)` et
  **toute** lecture est filtrée par `user_id`. Deux joueurs qui soumettent la même composition sont
  donc **deux lignes indépendantes**, tous deux éligibles, et l'un ne prive jamais l'autre. Un
  registre clé par la seule signature serait un défaut de conception silencieux : il bloquerait
  des innocents sans qu'aucune règle ne le demande. La spec le verrouille par un cas explicite.
- **Toute soumission enregistre sa composition** (`insert … on conflict (user_id, signature) do
  update`), et c'est l'upsert qui déduplique : le registre grandit en compositions distinctes **par
  joueur**, jamais en soumissions.
- **Une composition couronnée en semaine `S` est inéligible en `S` et `S+1`**, donc de retour en
  `S+2`. Le prédicat est `last_crowned_period <= libelléDe(S − 2 semaines)`, calculé en TypeScript
  par `packages/shared/src/palmares.ts` — **pas** en SQL : l'arithmétique de semaine ISO n'est pas
  une opération de base de données, et `2027-W53` n'existe pas. Les libellés `YYYY-Www` ont une
  largeur fixe, donc la comparaison de chaînes y est chronologique.
- **La soumission d'une composition verrouillée n'est pas refusée** (décision A) : elle répond `201`
  avec `eligibility: { eligible: false, retryFromPeriod }`, et le tableau reste dans la collection du
  joueur. Aucun `409 COMPOSITION_LOCKED` n'existe. « On ne peut pas soumettre » se lit donc « ça ne
  concourt pas », et l'interface l'écrit : *éligible à partir de la semaine 3*.
- **La couronne survit à la suppression du tableau** : `tableau_compositions` référence `user`,
  jamais `tableaux`. Supprimer puis recréer le même combo ne rend rien.
- Le règlement pose `last_crowned_period` sur les compositions gagnantes ; c'est le **seul** écrivain
  de cette colonne.

### 4.2 L'onglet « La Semaine »

- **Période** : la **semaine ISO 8601**, lundi 00:00:00.000 UTC → lundi suivant exclu, lue sur
  `tableaux.created_at` — jamais `updated_at`, un `PATCH` ne déplace pas un tableau d'hier vers
  cette semaine. Une semaine inexistante (`2027-W53`) reste refusée, jamais repliée.
- **Une entrée par joueur** : son meilleur tableau **éligible** de la semaine, départagé par
  `score desc, created_at asc, id asc`, en un seul `ORDER BY` serveur. Le rang est la position 1..N,
  le navigateur ne trie pas.
- Le total de la salle devient un `count(distinct user_id)`.
- **Podium de trois rangs** : 1er = 3 charges bonus + `PALMARES_WEEKLY_ECUS_1` écus, 2e = 1 charge
  bonus + `PALMARES_WEEKLY_ECUS_2`, 3e = `PALMARES_WEEKLY_ECUS_3` écus seuls.
- **Seuil d'entrants** : sous `PALMARES_MIN_ENTRIES` **joueurs** distincts (3), la semaine est close
  sans paiement ni badge. Trois tableaux d'un même joueur ne font pas un podium : c'est pourquoi le
  seuil compte des joueurs, pas des lignes. Les rangs non attribués ne sont pas redistribués.
- Une composition inéligible est **écartée de l'entrée**, pas du classement des autres : un joueur
  dont tous les tableaux de la semaine sont verrouillés n'a simplement pas d'entrée cette semaine-là.

### 4.3 L'onglet « Le Jour »

- **Définition exacte de « a gratté »** : une carte est grattée par `X` le jour `J` si
  `ticket_reveals.revealed_at ∈ [J, J+1)` et si le ticket porteur appartient à `X`
  (`ticket_reveals → tickets.user_id`). Le score est `user_cards.score`, figé à l'insertion.
- **La jointure par `ticket_reveals` n'est pas un détail.** L'achat au marché transfère
  `user_cards.user_id` sans réécrire `acquired_at` ni `ticket_reveals` : un classement lu sur
  `user_cards` ferait compter pour l'acheteur une carte tirée le matin par le vendeur. Lire la
  révélation rend l'auteur vrai dans tous les cas.
- **Une entrée par joueur** : son meilleur score du jour.
- **Tous les ex æquo du sommet sont premiers.** La récompense va à **toutes** les entrées dont le
  score égale le maximum du jour, chacune touchant `PALMARES_DAILY_ECUS` en entier. Aucun rang 2 ni
  3, aucune charge, aucun seuil d'entrants : un joueur seul gagne.
- **Exposition assumée.** Le nombre de gagnants du jour n'est pas borné par un rang : il l'est par la
  probabilité qu'un score entier soit le maximum du jour. C'est la raison pour laquelle le montant
  quotidien est volontairement bas (§5) et qu'il ne porte **aucune** charge : une journée à vingt
  ex æquo coûte vingt fois le montant, jamais vingt tickets.

### 4.4 Les badges

- **Métal = rang** : or (1er), argent (2e), bronze (3e) à la semaine ; **or seulement** au jour,
  puisque tous les gagnants sont premiers.
- **Le badge porte sa période**, rendue par `badgePeriodLabel` de `packages/shared` : `S12 2027` pour
  la semaine, `04/12/2026` pour le jour. Aucune dépendance i18n, aucun calcul de date dans un
  composant.
- **Le badge est posé sur l'objet** : `source_tableau_id` pour la semaine, `source_card_id` pour le
  jour, les deux en `on delete set null`. Il **survit** donc à la suppression du tableau ou de la
  carte, et la vitrine continue d'afficher « Or — S12 2027 » sans lien mort.
- **Une seule ligne par `(user_id, period_kind, period_label)`.** C'est ce qui rend le badge à la
  fois juste (un joueur n'a qu'une entrée par période) et **idempotent** (un règlement rejoué ne
  frappe pas deux fois).
- **Surfaces** : la ligne du Palmarès, le **Cartel** de la carte gagnante, la ligne du tableau dans
  La Planche, la vitrine publique, et **la planche compacte elle-même**. C'est un revirement assumé
  de la phase : le badge vivait à côté des planches, jamais dessus, parce que le budget de 18 nœuds
  était plein (la planche Rue l'atteint depuis le sceau de fonte de la phase 41). Une carte
  distinguée doit pourtant se repérer **d'un coup d'œil** dans Le Cadastre et Le Comptoir — c'est un
  argument de revente —, donc le budget s'élargit d'exactement **un nœud** pour une planche badgée
  (`≤ 19`, §4.9 de `.docs/01-architecture.md`). Le sceau reste **unique** : `PalmaresBadge` est un
  seul `span`, dans le pied, avant le sceau de rareté, et une carte ne porte qu'un badge. Il reste
  **visible sous 110 px** (marque graphique, pas du texte, donc hors du régime `.plate-optional`),
  n'introduit **aucun texte sous 10 px** (sa période vit dans `aria-label`), et **la variante
  `decorative` ne le rend pas** (miniature `aria-hidden`, sans pied).
- **Un nœud, un seul** : `PalmaresBadge` est modelé sur `CraftSeal` — pastille colorée,
  `role="img"`, `aria-label`, hexagone en `::before`.
- **Trois jetons neufs** `--color-medal-or`, `--color-medal-argent`, `--color-medal-bronze` dans
  `apps/web/src/styles.css`, seul propriétaire. Aucune couleur littérale, et surtout **pas** les
  métaux de rareté : un sceau de rareté et un badge de concours ne doivent pas se confondre.
- **Le Cartel liste tout le palmarès, la planche n'en montre qu'un.** `GET /cards/:id` rend
  `badges: CardBadge[]` (trié prestance puis récence) en plus de `badge` (= `badges[0]`). Le
  Cartel en fait une section « Distinctions » qui nomme **chaque** badge de la carte (« Or ·
  S46 2026 », « Argent · 12/11/2026 »), parce qu'une carte peut en cumuler plusieurs au fil des
  semaines. La planche — détaillée comme compacte — n'en porte qu'**un**, le premier, le plus
  prestigieux : le budget se compte en nœuds, et un second badge ne s'ajoute pas.

### 4.5 Le score est figé à chaque écriture

- `02-database.md` §4.4 dit aujourd'hui : « `score` n'est jamais recalculé — ni par le classement,
  **ni par une route de modification** ». Cette dernière proposition tombe : **chaque écriture**
  (soumission **et** modification) fige `tableaux.score` par `evaluateTableau`, appelé une seule
  fois, dans la transaction de la route. La lecture ne dérive jamais rien.
- **La période reste portée par `created_at`** : un `PATCH` ne déplace pas un tableau d'hier vers
  aujourd'hui. Corollaire assumé : pour concourir une autre semaine, il faut une **autre
  composition** — ce qui est déjà la règle de §4.1.
- Le classement ne lit **que** la colonne figée, et l'unification de `GET /tableaux` (§10) supprime
  la dernière surface qui recalcule.

### 4.6 Les deux seaux de charges

Un compte porte **deux** soldes, et ils ne se mélangent jamais :

| Seau | Plafond | Régénération | Consommé |
| :--- | :--- | :--- | :--- |
| `user_scratch_charges.charges` | `SCRATCH_CHARGE_CAP` (6) | une par `SCRATCH_REGEN_MS` (20 min) | **après** le bonus |
| `user_scratch_charges.bonus_charges` | **aucun** | aucune | **en premier** |

- **Un gagnant déjà plein reçoit tout de même ses charges.** Six charges normales et un gain de trois
  bonus font **neuf** grattages disponibles : le plafond de `charges` ne concerne que le seau normal,
  jamais la somme.
- **Le seau bonus n'est pas plafonné, et c'est délibéré.** Un plafond tronquerait une récompense en
  silence — six bonus en réserve et un gain de trois n'en créditerait qu'un — et il ne protégerait
  rien : la régénération naturelle autorise déjà environ **78 grattages par jour** (6 en réserve plus
  72 régénérées), donc un seau bonus de six comme de soixante n'élève pas un plafond d'activité qu'un
  joueur seul atteint déjà. L'accumulation n'existe que par l'inactivité, et elle se borne d'elle-même :
  quatre charges par semaine au maximum.
- **Aucun compte à rebours sur le bonus.** `nextChargeAt` ne décrit que le seau normal ; le carnet
  affiche le seau bonus à part, sans horloge.
- **`charges = 0` et `bonus_charges > 0` veut dire « il peut encore gratter »**, donc La Sonnette ne
  sonne pas : c'est la raison du prédicat de l'index partiel (§6).

---

## 5. Économie — le barème, chiffré

Référence : le catalogue complet des 37 médailles vaut **6 000 écus = 44,99 € TTC**, soit
**≈ 0,75 centime l'écu**.

| Barème **arrêté** | Semaine (3 joueurs) | Année (×52) | Jour | Année | **Total annuel** |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **60 / 30 / 10 + 10** | 100 | 5 200 | 10 | ≤ 3 650 | **≤ 8 850** (≈ 66 €) |

Le barème est calibré sur une phrase : **le concours hebdomadaire distribue par an un peu moins que
le catalogue complet des médailles** — un robinet du même ordre que celui déjà accepté. Le total,
lui, vaut environ **66 € de packs** par an au prix public : un chiffre assumé explicitement, pas
découvert. Un barème prudent (40 / 20 / 5 et 5) a été examiné et **écarté** : à 5 écus, le quotidien
ne se voit pas, et c'est justement la pièce qui distingue un gagnant d'un simple curieux.

Les charges bonus ajoutent **4 tickets par semaine** au premier et au deuxième, soit environ 208 par
an, **sans plafond de seau** (§4.6) : c'est un cadeau visible, pas une monnaie. Le quotidien, lui, ne
paie que des écus — le badge est sa vraie récompense.

Les plafonds « Année » du quotidien supposent un gagnant par jour ; ils montent avec les ex æquo,
sans jamais dépasser 10 écus par joueur et par jour.

Les montants vivent dans `game_config` (réglables sans migration), jamais dans `packages/shared` :
le catalogue des médailles est fermé et versionné, un barème de concours ne l'est pas.

---

## 6. Le règlement (ordonnanceur)

- `apps/api/src/services/palmares-scheduler.ts`, démarré par `index.ts` **seul** (jamais `app.ts`,
  sinon chaque fichier de spec ferait tourner une horloge), arrêté sur `SIGTERM`/`SIGINT`.
- Battement de 60 s sous `pg_try_advisory_lock(2147483044)` — **nouvelle clé**, `2147483043`
  appartenant déjà à la Sonnette.
- **La correction ne dépend pas de la ponctualité.** Le règlement est une fonction pure de
  `(période, lignes)`. Un battement en retard de 60 s, ou rejoué dix fois, rend les mêmes gagnants :
  `insert into palmares_settlements … on conflict do nothing`, et **si aucune ligne n'a été insérée,
  la période est déjà réglée, on passe**. Le paiement, les charges et les badges s'écrivent dans la
  même transaction que cette insertion ; l'index unique `currency_ledger_palmares_uniq` est la
  seconde garde, au cas où une ligne de grand-livre manquerait.
- **Il boucle sur les périodes non réglées** — borné à 26 semaines et à 7 jours — pour rattraper un
  redémarrage, et il ignore la période **en cours**. Les libellés sont produits par
  `packages/shared/src/palmares.ts` (`weekLabelAt`, `addWeeks`, `currentWeekLabel`) : une semaine
  inexistante n'est jamais fabriquée, elle est sautée.
- **Il élague aussi les compositions froides** : `delete … where last_submitted_at < now() - 12
  months`, idempotent. Supprimer une couronne vieille de douze mois ne change aucune éligibilité,
  le verrou ne portant que sur deux semaines.
- **`PALMARES_PAYOUTS_ENABLED = false`** ferme la période, **enregistre les gagnants** et **attribue
  les badges** — le trophée reste visible —, mais n'écrit **ni écu, ni charge**. C'est ce qui rend le
  robinet révocable sans retirer un titre déjà gagné.
- **Un seul écrivain de la charge bonus** : `creditBonusCharges(userId, n)` dans
  `services/charges.ts`, **sans plafond de seau** (§4.6) — une charge bonus se consomme **avant** la
  normale, **hors plafond** et **hors régénération**, et `nextChargeAt` ne concerne que le seau
  normal.
- **La Sonnette ne doit pas sonner sur un carnet qui a une charge bonus.**
  `user_scratch_charges_empty_idx` est aujourd'hui partiel sur `charges = 0` seul ; la migration le
  recrée avec `and bonus_charges = 0`, sinon un joueur qui peut encore gratter recevrait une
  notification de retour de charge.

---

## 7. Contrat de données proposé

> À recopier dans `.docs/02-database.md` **avant** d'écrire la migration (règle 4 d'`AGENTS.md`).
> Migration `0025_palmares_competitif`, la prochaine libre après `0024_orphan_scan`.

```sql
-- Registre des compositions, PAR JOUEUR. Référence "user", JAMAIS tableaux :
-- c'est ce qui rend la suppression d'un tableau inoffensive. La clé inclut
-- user_id : deux joueurs sur la même composition sont deux lignes indépendantes.
create table if not exists tableau_compositions (
  user_id text not null references "user" ("id") on delete cascade,
  signature text not null,
  composition jsonb not null,
  first_submitted_at timestamptz not null default now(),
  last_submitted_at timestamptz not null default now(),
  last_crowned_period text,
  primary key (user_id, signature),
  check (last_crowned_period is null or last_crowned_period ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
);

create index if not exists tableau_compositions_prune_idx
  on tableau_compositions (last_submitted_at);

-- Idempotence du règlement, palmarès des périodes closes, source des badges.
create table if not exists palmares_settlements (
  period_kind text not null check (period_kind in ('WEEK', 'DAY')),
  period_label text not null,
  settled_at timestamptz not null default now(),
  winners jsonb not null,
  primary key (period_kind, period_label),
  check (
    (period_kind = 'WEEK' and period_label ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
    or (period_kind = 'DAY' and period_label ~ '^[0-9]{4}-(0[1-9]|1[0-2])-([0-2][0-9]|3[01])$')
  )
);

-- Un badge par joueur et par période : la clé EST l'idempotence du trophée.
create table if not exists user_badges (
  user_id text not null references "user" ("id") on delete cascade,
  period_kind text not null check (period_kind in ('WEEK', 'DAY')),
  period_label text not null,
  badge_key text not null check (badge_key in ('OR', 'ARGENT', 'BRONZE')),
  source_tableau_id uuid references tableaux (id) on delete set null,
  source_card_id uuid references user_cards (id) on delete set null,
  earned_at timestamptz not null default now(),
  primary key (user_id, period_kind, period_label)
);

create index if not exists user_badges_user_idx
  on user_badges (user_id, earned_at desc);

-- Le classement quotidien lit les révélations, pas les acquisitions.
create index if not exists ticket_reveals_revealed_at_idx
  on ticket_reveals (revealed_at) include (card_user_id, ticket_id);

-- Charge bonus : hors plafond, hors régénération, consommée en premier.
alter table user_scratch_charges
  add column if not exists bonus_charges smallint not null default 0
  check (bonus_charges >= 0);

-- La Sonnette ne sonne plus sur un carnet qui a une charge bonus.
drop index if exists user_scratch_charges_empty_idx;
create index if not exists user_scratch_charges_empty_idx
  on user_scratch_charges (last_regen_at) where charges = 0 and bonus_charges = 0;

-- Idempotence du paiement, sur le modèle de currency_ledger_purchase_uniq.
create unique index if not exists currency_ledger_palmares_uniq
  on currency_ledger (user_id, reason)
  where reason like 'PALMARES:%';
```

`currency_ledger.reason` gagne **deux** motifs, à ajouter à la liste fermée du §4.6 :
`PALMARES_WEEK:<YYYY-Www>` et `PALMARES_DAY:<YYYY-MM-DD>`. Un joueur ne touche qu'une prime par
période et par type, donc l'unicité `(user_id, reason)` suffit.

`badge_key` porte un `CHECK` — contrairement à `notifications.kind`, dont la liste fermée vit dans
`packages/shared` parce qu'une phase ultérieure devait l'élargir : les trois métaux d'un podium ne
s'élargissent pas, et la contrainte vaut mieux qu'une convention.

Clés `game_config` nouvelles, toutes lues au démarrage (donc **exigées**, comme les sept existantes) :

| Clé | Type | Valeur proposée | Rôle |
| :--- | :--- | ---: | :--- |
| `PALMARES_PAYOUTS_ENABLED` | boolean | `true` | Interrupteur, sans migration |
| `PALMARES_WEEKLY_ECUS_1` | number | `60` | Prime du premier |
| `PALMARES_WEEKLY_ECUS_2` | number | `30` | Prime du deuxième |
| `PALMARES_WEEKLY_ECUS_3` | number | `10` | Prime du troisième |
| `PALMARES_WEEKLY_CHARGES_1` | number | `3` | Charges bonus du premier |
| `PALMARES_WEEKLY_CHARGES_2` | number | `1` | Charges bonus du deuxième |
| `PALMARES_DAILY_ECUS` | number | `10` | Montant versé à **chaque** premier du jour |
| `PALMARES_MIN_ENTRIES` | number | `3` | Joueurs distincts exigés pour payer la semaine |
| `PALMARES_COMPOSITION_LOCK_WEEKS` | number | `2` | Semaines bloquées, semaine couronnée incluse (⇒ 1 semaine d'écart) |

`PALMARES_COMPOSITION_LOCK_WEEKS` est **vérifié par la spec** : il vaut au moins `2`, sans quoi la
règle « une semaine d'écart » disparaîtrait par simple réglage.

---

## 8. Surfaces

**API**

- `POST /api/v1/tableaux` — enregistre la composition du **joueur courant**, écrit l'historique,
  rend `eligibility: { eligible, retryFromPeriod }`.
- `PATCH /api/v1/tableaux/:id` — remplace des cartes, **refige** le score, applique la même règle
  d'éligibilité (`403 CARD_NOT_OWNED` si une carte n'est pas au joueur).
- `DELETE /api/v1/tableaux/:id` — `204`, n'efface **ni** la ligne d'historique **ni** le badge.
- `GET /api/v1/palmares?period=week|day` — `week` rend **une ligne par joueur** et son podium ;
  `day` rend **tous les premiers**, avec de quoi dessiner la planche gagnante (`refCode`, `rarity`,
  `score`, `blasonUrl`, `blasonCredit`), exactement comme le fait déjà le classement de tableaux
  depuis la phase 43. `PALMARES_LIMIT_DEFAULT/MAX` inchangés ; `week` reste le défaut.
- `GET /api/v1/charges` — rend `bonusCharges` en plus ; `nextChargeAt` ne concerne que le seau normal.
- `GET /api/v1/cards/:id` — rend `badge` (métal + libellé de période), pour le Cartel.
- `GET /api/v1/players/:id` — rend les badges, sous la même règle de vitrine privée (`404`).
- Aucune de ces réponses ne porte `grid`, `treasure_index`, ni une donnée d'un tiers hors de la
  liste déjà exposée par la vitrine.

**Web**

- Le Palmarès : deux onglets « La Semaine » / « Le Jour », bloc podium à la semaine, liste des
  premiers au jour, badge sur chaque ligne. La nomenclature définitive des onglets appartient à
  `DESIGN_SYSTEM.md`, au moment de la phase.
- La Planche : actions Modifier / Supprimer, avec confirmation ; le tiroir de remplacement réutilise
  `GET /tableaux/candidates` tel quel ; une composition verrouillée s'affiche « éligible en semaine N ».
- Le carnet de charges : seau bonus visible, distinct du seau normal, sans compte à rebours.
- Le compte et La Vitrine : badges groupés par métal, avec leur période.

---

## 9. Impact sur `packages/spec` (à ne pas relâcher)

La règle change, donc les cas changent — avec le précédent du passage de 30 à 20 minutes : aucune
assertion neutralisée, aucun `skip`.

| Cas existant | Traitement |
| :--- | :--- |
| « la soumission fige le score » | devient « **chaque écriture** fige le score » ; un `PATCH` est ajouté |
| « le classement ne recalcule jamais » | **inchangé** |
| cinq cas de bornes **semaine ISO** | **inchangés** — la période ne change pas, c'est l'entrée qui change |
| « `2027-W53` est refusée » | **inchangé** |
| « ex æquo : le plus tôt passe devant » | **inchangé**, mais s'applique après la déduplication par joueur |
| « une entrée = un tableau » | devient « une entrée = **un joueur** », et le total est un `count(distinct user_id)` |

Cas neufs à écrire : une entrée par joueur, composition couronnée inéligible en `S` et `S+1` puis
éligible en `S+2`, **deux joueurs sur la même composition tous deux éligibles** (la couronne est
personnelle), resoumission d'une composition verrouillée acceptée avec `eligible: false`, `PATCH`
vers une composition verrouillée acceptée mais non classée, idempotence du règlement (deux exécutions
⇒ un paiement, un badge, une charge), seuil d'entrants sous trois joueurs distincts, élagage à douze
mois, journée UTC et révélation de 23:59:59.999, achat au marché le jour même qui ne crée pas de
candidat, deux cartes du même joueur qui ne font qu'une entrée, ex æquo du jour payés chacun en
entier, badge survivant à la suppression du tableau, ordre de consommation des charges bonus,
`nextChargeAt` insensible au seau bonus, un gagnant déjà au plafond normal qui reçoit ses trois
charges bonus **sans troncature** (6 + 3 = 9 grattages), Sonnette muette quand `charges = 0` et
`bonus_charges > 0`, interrupteur `PALMARES_PAYOUTS_ENABLED` qui garde les badges et coupe les écus.

Banc E2E : les deux onglets, un podium après un règlement semé, un badge sur La Vitrine, la
modification et la suppression depuis La Planche, la charge bonus dans le carnet, les ex æquo du
jour affichés ensemble, et le budget de 18 nœuds par planche inchangé.

---

## 10. Dette à clore dans la même phase

1. **`GET /tableaux` recalcule encore son score** alors que `tableaux.score` existe depuis `0019`
   (`.docs/03-active-task.md`, « Ce qui reste à faire » §3). Avec l'édition, ce n'est plus une
   divergence théorique : le joueur verrait son total changer dans sa liste pendant que son rang ne
   bouge pas. Le Palmarès ne lit que la colonne figée ; unifier demande de toucher une attente gelée
   de `packages/spec/src/tableaux.spec.ts` — c'est le moment.
2. **`GET /tableaux` et `POST /tableaux` doivent filtrer l'éligibilité** : ils rendent aujourd'hui
   tous les tableaux sans distinguer une composition morte. La liste du joueur porte donc
   `eligibility`, sinon « pourquoi je ne suis pas classé » n'a pas de réponse dans l'interface.
3. **§2.8 d'`01-architecture.md` est déjà faux** : il annonce « La Boutique, **ouverte au
   lancement** » quand le journal du 2026-11-26 dit `SHOP_ENABLED = false` et CGV retirée. La
   réécriture de la section répare les deux mensonges d'un coup, et c'est là qu'entre le nouveau
   robinet du Palmarès.
4. **§2.5 et §7.1 décrivent un classement sans entrée par joueur ni couronne** : ils gagnent la
   règle de composition, la déduplication par joueur et le score figé à chaque écriture.

---

## 11. Séquencement de la phase

1. Confirmer l'emplacement du badge (§12) — tout le reste est arrêté.
2. `.docs/02-database.md` : nouveau §4.13 + statut des tables (contrat **avant** migration).
3. `.docs/01-architecture.md` : réécriture de §2.8, amendement de §2.5 (entrée par joueur,
   composition, score figé à l'écriture), invariants de §7.1.
4. `.docs/07-roadmap-v2.md` : phase 44.
5. `packages/spec` : les cas neufs, **avant** l'implémentation.
6. Migration `0025_palmares_competitif` + `packages/db/src/schema.ts` + `migrator.ts`.
7. API : `tableauSignature`, routes, service de règlement, ordonnanceur, charge bonus.
8. Web : Le Palmarès, La Planche, le carnet, le compte, La Vitrine, le badge et ses jetons.
9. E2E.
10. Branche `feat/v2-44-palmares-competitif` partie de `v2` — **vérifier que `v2` n'est pas en
    retard sur `main` avant de partir** (le journal du 2026-12-01 note un écart de 21 commits ; le
    choix de base n'est pas théorique).

---

## 12. Ce qui reste à arbitrer

**Un seul point, et il ne bloque rien** : l'emplacement du badge. Je propose Cartel + Palmarès +
Vitrine, et **rien** sur la planche de liste, pour ne pas casser l'invariant de 18 nœuds (la planche
Rue est à 18). Les montants, eux, sont **arrêtés** — `60 / 30 / 10` à la semaine, `10` au jour,
portés par les six clés de `game_config` : aucun changement de code ne les concerne.
