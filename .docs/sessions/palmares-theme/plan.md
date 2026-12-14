# Plan — Thème de la semaine au Palmarès

> Session `palmares-theme`. Brief approuvé le 14/12/2026. Statut : **phases 0-5 livrées, gate
> verte (1 114 specs), vérification navigateur faite**. Branche dédiée : `feat/palmares-theme`.

## 0. Diagnostic mesuré

- Le Palmarès expose deux onglets : « La semaine » (`WEEK`) et « Le jour » (`DAY`)
  (`apps/web/src/routes/palmares.tsx:101-173`, `.docs/01-architecture.md:155`).
- Classement hebdo : `collectWeekEntries` lit les `tableaux` de la semaine (score figé
  `tableaux.score`), dédoublonne par joueur après filtre d'éligibilité (couronne), et expose
  `Palmares` (`apps/api/src/services/palmares.ts:304-364`, `478-546`).
- Règlement : `settleWeek` / `settleDay` (`apps/api/src/services/palmares-settlement.ts:108-236`)
  écrivent `palmares_settlements`, `currency_ledger`, `user_badges` et
  `tableau_compositions.last_crowned_period`, de façon idempotente. Les montants vivent dans
  `game_config` (`readPalmaresConfig`, `apps/api/src/services/config.ts:72-117`).
- Les checks SQL n'acceptent que `'WEEK'` et `'DAY'` pour `palmares_settlements.period_kind` et
  `user_badges.period_kind` (`.docs/02-database.md:776-796`, migration `0025`).
- Référentiels : `ref_regions(code, nom)`, `ref_departements(code, nom, code_region, population)`,
  `ref_communes(code_insee, nom, code_departement, code_region, population, rarete, score_base)`
  (lus en base, importés au runtime ; les tests seedent leurs propres lignes).
- **Dates** : le Palmarès actuel est borné en **UTC** : semaine ISO lundi 00:00 UTC →
  lundi suivant exclu (`packages/shared/src/palmares.ts:25-75`), jour en `utcDay`. En heure de
  Paris la bascule s'affiche à 1 h en hiver (2 h en été) — il n'existe aucune coupure codée à 1 h
  ni de fuseau `Europe/Paris` dans le Palmarès. Le thème réutilisera strictement les mêmes
  fonctions de période.

## 1. Décisions

| # | Décision | Motif |
| - | -------- | ----- |
| D1 | Ajout d'un **troisième onglet** « Le Thème » (`?period=theme`), sans toucher « La semaine » ni « Le jour ». | Brief approuvé. |
| D2 | Thème = **deux types parmi région, département, commune** (rues exclues) + **une lettre initiale par type**. | Brief approuvé. |
| D3 | Un tableau est éligible si, pour chaque type contraint, il contient une carte de ce type dont le nom commence par l'une des lettres de la contrainte. Aucune exigence de contenance géographique. | Brief approuvé. |
| D4 | Comparaison des initiales insensible à la casse, accents repliés (`Île-de-France` → `I`), ligatures courantes repliées. | Brief approuvé. |
| D5 | Seuils de vivier : région **2**, département **3**, commune **30**. Lettre sous le seuil ⇒ **une seule lettre de secours** ajoutée, contrainte « X **ou** Y » ; le binôme atteint le seuil. | Brief approuvé. |
| D6 | Le thème hebdomadaire est **stocké** dans une nouvelle table `palmares_themes` (clé `period_label`), généré de façon **déterministe** à partir du label de semaine et des référentiels ; le tirage est stable pour une semaine donnée. | Archive, règlement et affichage cohérents. |
| D7 | Le thème d'une semaine n'est créé que pour la **semaine courante** (API ou scheduler) ; les semaines antérieures ne sont jamais rattrapées rétroactivement. | Éviter des récompenses rétroactives au déploiement. |
| D8 | Le classement thématique réutilise période, score figé, éligibilité couronne et dédoublonnage par joueur de « La semaine », mais **filtre avant** le choix du meilleur tableau par joueur. | Un joueur dont le meilleur tableau ne respecte pas le thème doit être classé avec son meilleur tableau conforme. |
| D9 | Règlement `THEME` idempotent : mêmes récompenses de base que `WEEK` (podium 60/30/10 écus, 3/1 charges + badge OR/ARGENT/BRONZE) **+ 15 écus et + 1 charge par place du podium** (y compris 3e : base 10 écus + 1 charge). Montants bonus dans `game_config`. | Brief approuvé ; montants réglables sans migration. |
| D10 | Une victoire thématique couronne la composition comme une victoire hebdo (même mise à jour `last_crowned_period`) ; `evaluateEternelSecond` reste réservé au classement hebdomadaire classique. | Cohérence anti-répétition ; ne pas détourner un secret existant. |
| D11 | Les récompenses sont réglées par le sweep planifié pour les semaines closes ; le thème de la semaine courante est assuré par le sweep. | Même mécanique que `WEEK`. |
| D12 | Pas de commit sans demande explicite (règle AGENTS.md) ; la gate Docker reste la condition de sortie. | Règles du dépôt. |

## 2. Le contrat — ce que la spec doit verrouiller

### Invariants

1. `normalizeInitial` replie casse, accents et ligatures ; toute lettre produite est `A`–`Z`.
2. Un thème contient exactement **deux** contraintes, sur **deux types distincts** parmi
   `REGION`, `DEPARTEMENT`, `COMMUNE`.
3. Chaque contrainte porte 1 ou 2 lettres distinctes normalisées ; 2 lettres seulement si le
   nombre de lieux du type commençant par la première est strictement inférieur au seuil.
4. Avec une lettre de secours, la somme des lieux des deux lettres atteint le seuil ; jamais plus
   de deux lettres.
5. Un type dont aucune lettre ne peut atteindre le seuil n'est pas retenu ; sans deux types
   faisables, il n'y a pas de thème (`null`).
6. La génération est déterministe : même label de semaine + mêmes référentiels ⇒ même thème.
7. Un tableau qualifie ssi chacune des deux contraintes est satisfaite par une carte du type
   correspondant dans le tableau (OR entre les lettres d'une contrainte, AND entre les contraintes).
8. Le classement thématique ne contient que des tableaux qualifiés, une entrée par joueur (son
   meilleur tableau qualifié), tri score décroissant puis date croissante puis id.
9. Sémantique d'un onglet inchangée pour `week`/`day` ; `period=theme` renvoie en plus `theme`
   (contraintes ou `null`) et les mêmes champs que `week`.
10. Bornes de semaine identiques à « La semaine » (`isoWeekRange` en UTC), rien à 1 h codée en
    dur ni de fuseau local nouveau.
11. Règlement `THEME` : podium 3 premiers si `total >= PALMARES_MIN_ENTRIES` ; écus =
    base hebdo de la place + `PALMARES_THEME_ECUS_BONUS` ; charges = base hebdo de la place +
    `PALMARES_THEME_CHARGES_BONUS` ; ligne `currency_ledger` raison `PALMARES_THEME:<label>` ;
    badge `period_kind='THEME'` clé OR/ARGENT/BRONZE ; idempotence via
    `palmares_settlements('THEME', label)`.
12. Aucun règlement `THEME` pour une semaine sans ligne `palmares_themes` ; le sweep n'alimente le
    thème que pour la semaine courante.

### API `GET /api/v1/palmares`

- Query : `period?: 'week' | 'day' | 'theme'` ; `year`/`week`/`limit` inchangés.
- Réponse 200 : mêmes champs que `week` ; `period` accepte `'theme'` ; nouveau champ
  `theme: { constraints: [{ slot: 'REGION'|'DEPARTEMENT'|'COMMUNE', letters: string[] }] } | null`.
- `401` sans cookie, `400 PALMARES_INVALID_WEEK` inchangés.

### Base de données (migration `0031_palmares_theme`)

- `palmares_themes` : `period_label text primary key` (format `YYYY-Www`), `constraints jsonb not
  null`, `created_at timestamptz not null default now()`.
- Étendre `palmares_settlements.period_kind` et `user_badges.period_kind` à `'THEME'`.
- Ajouter dans `game_config` : `PALMARES_THEME_ECUS_BONUS` (15) et
  `PALMARES_THEME_CHARGES_BONUS` (1).
- Mettre à jour `.docs/02-database.md` §4.1 / §4.13 avant l'implémentation.

## 3. Architecture du code

```
NOUVEAU  packages/shared/src/palmares-theme.ts     logique pure (normalisation, tirage, matching)
MODIFIÉ  packages/shared/src/index.ts              export du module
MODIFIÉ  packages/shared/src/badges.ts             période THEME + libellé
NOUVEAU  packages/db/migrations/0031_palmares_theme.ts
MODIFIÉ  packages/db/src/migrator.ts               enregistre 0031
MODIFIÉ  packages/db/src/schema.ts                 type palmares_themes + THEME
MODIFIÉ  apps/api/src/services/config.ts           bonus thématiques
NOUVEAU  apps/api/src/services/palmares-theme.ts   lecture/génération stockée + initiales cartes
MODIFIÉ  apps/api/src/services/palmares.ts         collecte filtrée thème + loadPalmaresTheme
MODIFIÉ  apps/api/src/routes/palmares.ts           period=theme + schéma thème
MODIFIÉ  apps/api/src/services/palmares-settlement.ts  settleTheme + bonus + badge
MODIFIÉ  apps/api/src/services/palmares-scheduler.ts   sweep thème + thème courant
MODIFIÉ  apps/api/src/routes/cards.ts, players.ts      union TypeBox badges + THEME
MODIFIÉ  apps/web/src/routes/palmares.tsx          troisième onglet + ThemeBoard
MODIFIÉ  apps/web/src/lib/palmares.ts              PalmaresPeriod 'theme' + type thème
MODIFIÉ  apps/web/src/content/palmares.ts          libellés du thème
NOUVEAU  packages/spec/src/palmares-theme.spec.ts  specs pures + intégration API/règlement
MODIFIÉ  .docs/02-database.md, .docs/01-architecture.md, .docs/03-active-task.md, .docs/08-journal.md
```

## 4. Phases

### Phase 0 — Contrat documenté et branche
- [x] Branche `feat/palmares-theme` créée depuis `main`.
- [x] Plan de session posé (ce fichier) + carte dans `.docs/03-active-task.md`.
- [x] Contrat de données `.docs/02-database.md` (§4.1, §4.13) et règle du jeu / route
      `.docs/01-architecture.md` (§2.x, §4.2) mis à jour avant le code.

**Sortie** : branche `feat/palmares-theme` créée ; contrat `.docs/02-database.md` §4.1/§4.13,
règle `.docs/01-architecture.md` §2.5/§2.8/§4.2 et `DESIGN_SYSTEM.md` §8.11 posés avant le code.

### Phase 1 — Socle partagé, migration et specs pures
- [x] `packages/shared/src/palmares-theme.ts` : types, normalisation des initiales, comptage,
      génération déterministe avec seuils et lettre de secours unique, prédicat de qualification.
- [x] `packages/shared/src/badges.ts` : `THEME` dans `PALMARES_PERIOD_KINDS` + libellé ; export
      du module dans `index.ts`.
- [x] Migration `0031_palmares_theme` + `migrator.ts` + types `schema.ts` (table
      `palmares_themes`, CHECK `THEME`, clés `game_config`).
- [x] Specs pures : accents/ligatures, déterminisme, seuils 2/3/30, lettre de secours unique
      (jamais au-delà de 2), type infaisable écarté, `null` si < 2 types faisables, matching
      OR/AND, rues exclues.

**Sortie** : module pur, migration `0031_palmares_theme` (31 migrations migrées dans l'ordre) et
`palmares-theme.spec.ts` (15 cas) verts ; typecheck global vert.

### Phase 2 — Backend : thème stocké, API et classement filtré
- [x] Service `palmares-theme.ts` : lecture/insertion idempotente par `period_label`, comptage
      des référentiels `ref_regions`/`ref_departements`/`ref_communes`, résolution des initiales
      des cartes des tableaux candidats.
- [x] Service `palmares.ts` : filtre de qualification avant dédoublonnage par joueur (meilleur
      tableau conforme), `loadPalmaresTheme` (semaine courante → garantie ; passée → ligne
      existante seulement), réponse `period:'theme'` + `theme`.
- [x] Route `GET /palmares?period=theme` et schéma TypeBox.
- [x] Specs d'intégration : thème stocké, 2 contraintes, qualification/refus (lettre, type,
      accent), classement filtré, 401/400, semaine sans thème, une entrée par joueur.

**Sortie** : `palmares-theme-api.spec.ts` (6 cas) vert ; aucune régression sur `palmares*.spec.ts`.

### Phase 3 — Règlement, récompenses et ordonnanceur
- [x] `readPalmaresConfig` : `themeEcusBonus`, `themeChargesBonus` (clés migrées).
- [x] `settleTheme` : podium, bonus sur les trois places, ledger `PALMARES_THEME:<label>`,
      charges, badges `THEME`, couronne, idempotence ; pas de règlement sans thème stocké.
- [x] Scheduler : assure le thème de la semaine courante ; règle `THEME` des semaines closes
      ayant un thème ; aucun rattrapage rétroactif.
- [x] API badges/archives : accepter `THEME` dans les schémas qui listent les médailles ; les
      archives hebdo continuent de ne lire que `WEEK`.
- [x] Specs : montants (60+15, 30+15, 10+15 / base+1 charge à chaque place), une seule ligne
      ledger, idempotence, seuil `minEntries`, absence de thème ⇒ rien, sweep.

**Sortie** : `palmares-theme-settlement.spec.ts` (9 cas) vert, ordre WEEK puis THEME et
idempotence couverts.

### Phase 4 — Front : onglet « Le Thème »
- [x] `PalmaresPeriod = 'week' | 'theme' | 'day'` ; recherche d'URL normalisée ; clavier
      (flèches, Home, End) sur trois onglets ; ARIA par onglet.
- [x] `ThemeBoard` : bandeau « Thème de la semaine » lisible (ex. « Région en P ou Q ·
      Département en A »), podium et liste réutilisés, état vide et erreur.
- [x] Badge `palmares-badge` / libellés profils pour `THEME`.
- [x] Vérification navigateur si possible (sinon raison notée).

**Sortie** : build web et typecheck verts. Vérification navigateur réelle (Playwright, image
officielle) : thème généré affiché, clavier des trois onglets, état vide.

### Phase 5 — Vérification complète et clôture
- [x] `bun run gate` dans Docker ; `docs:index` si nécessaire.
- [x] `.docs/03-active-task.md` mis à jour (statut réel, vérité), entrée de session dans
      `.docs/08-journal.md`.
- [x] Décisions prises seul en implémentant consignées ici.

**Sortie** : gate Docker verte en 55 s — docs (contexte injecté 19,5 Ko / 19,5 Ko), biome,
typecheck, madge, knip, semgrep, database (31 migrations), tests (1 114 pass, 0 fail, 76 fichiers,
10 930 `expect()`), perf (2 pass, p95 Atlas 24,1 ms) ; `.docs/INDEX.md` régénéré ; aucune
retouche fonctionnelle hors retrait de deux `export` inutilisés (knip). Pas de commit ni de PR.

### Décisions prises seul, en implémentant

- **`theme` toujours présent** dans la réponse, `null` pour `week` et `day` et pour une semaine
  passée sans ligne stockée : la forme unique reste compatible avec les deux onglets existants.
- **Sweep WEEK puis THEME** dans la même passe, et dans `isEligibleForWeek` une couronne posée
  sur la semaine `label` neutralise l'exclusion pour cette semaine (`crown === label` ⇒ éligible) :
  sans cela, le premier règlement de `label` couronnerait les gagnants et le second règlement —
  ou une relecture — les exclurait.
- **Génération du thème courant par l'ordonnanceur puis à la lecture** de `period=theme` : la
  semaine courante est assurée par `ensurePalmaresTheme`, une semaine passée n'est que lue.
- **Schémas `THEME` ajoutés aux schémas de badges** des routes `cards` et `players`
  (`periodKind` accepte `THEME`) ; le profil affiche le libellé « Thème »
  (`badgeKindLabel('THEME')` / `player-profile.ts`).
- **`fetchPalmares` prend `query: { period }`** côté web : recherche d'URL normalisée,
  `?period=week|theme|day`, l'onglet actif dans l'URL.
- **Bornes UTC rappelées** : le thème réutilise `isoWeekRange` en UTC ; à Paris la bascule
  s'affiche à 1 h en hiver et 2 h en été, sans aucune coupure codée à 1 h ni fuseau local.

## 5. Risques et parades

| Risque | Parade |
| ------ | ------- |
| Rattrapage rétroactif de 26 semaines par le sweep | Règle D7/D12 : règlement `THEME` seulement si la ligne de thème existe ; pas de génération pour les semaines passées. |
| Un meilleur tableau non conforme masque un tableau conforme du même joueur | Filtre de qualification appliqué avant le `seen` par joueur (D8), testé. |
| Coût du comptage des 34 869 communes à chaque requête | Le thème est généré une seule fois puis lu depuis `palmares_themes` ; les initiales ne sont chargées que pour les cartes candidates. |
| CHECK SQL `WEEK|DAY` oublié sur `user_badges` | Migration dédiée qui recrée les deux contraintes et test de migration. |
| Badges `THEME` refusés par un schéma TypeBox ou un libellé | Étendre `PALMARES_PERIOD_KINDS`, les unions API et `badgePeriodLabel`, vérifié par typecheck + specs. |
| Écart « reset 1 h » | Réutiliser `isoWeekRange`/`isoWeekOf` existants en UTC, sans nouvelle coupure ; le noter dans le compte-rendu. |

## 6. Critère de réussite

Le Palmarès propose un troisième onglet « Le Thème » affichant un thème hebdomadaire à deux
contraintes de lettres (avec lettre de secours si vivier sous le seuil), classant uniquement les
tableaux qualifiés d'après les mêmes bornes de semaine et règles d'éligibilité que « La semaine »,
et le règlement verse les récompenses hebdomadaires majorées de 15 écus et 1 charge à chacune des
trois places, de façon idempotente — le tout couvert par la spec et une gate verte.
