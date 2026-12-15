---
objective: "P0 active et retient les joueurs de Hexamap : score figé verrouillé, quêtes quotidiennes et série encadrées par game_config, carnet de bienvenue avec ticket d'essai, souhaits et alertes marché/troc, récompenses de complétion et parrainage progressif, le tout prouvé par specs et E2E et livré gate verte."
status: pending
---

# Plan: P0 — Activation et rétention immédiate

Source: `.docs/sessions/etude-concurrence/rapport.md` §6 (P0) et arbitrages utilisateur du 14 décembre 2026 : assouplissement encadré de la règle « aucun bonus quotidien », conservation du français uniquement, pas de monétisation/B2B/i18n en P2.

## Phases

| #   | Phase                                                                | File                         | Depends on |
| --- | -------------------------------------------------------------------- | ---------------------------- | ---------- |
| 1   | Filet de sécurité : score figé et acquis vérifiés                    | [`phase-1.md`](./phase-1.md) | none       |
| 2   | Quêtes quotidiennes et série encadrées                               | [`phase-2.md`](./phase-2.md) | 1          |
| 3   | Carnet de bienvenue et ticket d'essai                                | [`phase-3.md`](./phase-3.md) | 1          |
| 4   | Souhaits, alertes marché et matching troc                            | [`phase-4.md`](./phase-4.md) | 1, 2       |
| 5   | Récompenses de complétion département et région                      | [`phase-5.md`](./phase-5.md) | 1          |
| 6   | Parrainage progressif                                                | [`phase-6.md`](./phase-6.md) | 2, 4       |
| 7   | Clôture P0 : banc E2E, documentation, gate et vérification navigateur | [`phase-7.md`](./phase-7.md) | 2, 3, 4, 5, 6 |

## External sources

| URL   | What it settled   |
| ----- | ----------------- |
| none  | Les briques à réutiliser sont dans le dépôt : notifications/Guichet/push (`0016_notifications`, `0020_push`, `apps/web/src/routes/guichet.tsx`, `apps/api/src/routes/notifications.ts`, `push.ts`), parrainage (`0026_referral`, `routes/referral.ts`), marché/troc (`routes/market.ts`, `routes/trades.ts`), charges (`routes/charges.ts`), achèvements (`achievements.ts`), SEO/OG partiel (`lib/seo-html.ts`). Aucune documentation externe n'est nécessaire. |

## Impact

| Category                                           | Verdict and evidence | Handled in         |
| -------------------------------------------------- | -------------------- | ------------------ |
| runtime | Aucun service externe nouveau : notifications, push et Guichet sont déjà livrés et sans VAPID la route `GET /push/config` reste éteinte proprement. Les récompenses passent par PostgreSQL, `currency_ledger`, `user_scratch_charges` et `game_config`. | 2, 3, 4, 5, 6 |
| regression | Moyen. Sont touchés : `GET /api/v1/tableaux` et ses consommateurs `services/profile.ts` et `services/achievements.ts` (`loadTableauScores` recalcule depuis `user_cards.score`, `services/tableaux.ts:315-340`), le marché à prix fixe (`routes/market.ts`), les charges, les notifications, le parrainage et la navigation secondaire. Filet de sécurité : phase 1 fige les specs existantes et ajoute le cas rouge du score figé ; aucune spec existante n'est supprimée ; chaque phase rejoue `packages/spec`. | 1, 2, 3, 4, 5, 6, 7 |
| architecture | Nouvelle règle bornée et révocable : les missions quotidiennes et la série remplacent la règle « aucun bonus quotidien » de `.docs/01-architecture.md` §2.8 ; toutes les récompenses sont lues dans `game_config` et coupables par interrupteur. Cinq migrations (0032 à 0036) ajoutent les tables de quêtes, bienvenue, souhaits, complétion et parrainage progressif ; les endpoints sont des modules Elysia sous `/api/v1`. Aucune dépendance nouvelle. | 2, 3, 4, 5, 6 |
| documentation | `.docs/01-architecture.md` §2.8 (nouvelle règle des bonus quotidiens encadrés), §4.2 (routes), §4.10 (notifications si nouveau type) ; `.docs/02-database.md` §4.1 et nouvelles entrées §4.17+ ; `DESIGN_SYSTEM.md` §8 (écrans Quêtes, Souhaits, récompenses de complétion, bienvenue) ; `.docs/03-active-task.md` et `.docs/08-journal.md` ; `.docs/INDEX.md` régénéré par `bun run docs:index`. | 2, 3, 4, 5, 6, 7 |

## Rules

| Rule   | Why it applies |
| ------ | -------------- |
| Tout passe par Docker et par `bun run gate` / `ci:check` | `AGENTS.md` règle 1 et règle 8 ; aucune commande Bun sur l'hôte. |
| Spec-first : les specs de `packages/spec` sont écrites ou étendues avant le code | `AGENTS.md` règle 2 et `.docs/01-architecture.md` §4.8 ; toute évolution de contrat est assumée dans le plan avant modification. |
| Serveur autoritaire pour toutes les récompenses, progressions, réclamations et alertes | `AGENTS.md` règle 5 ; aucun calcul de gain ou de complétude côté client. |
| Français uniquement, libellés dans `apps/web/src/content/` | `AGENTS.md` règle 3 et `.docs/01-architecture.md` §4.5 ; aucun i18n. |
| Toute table ou colonne commence par `.docs/02-database.md` §4, puis migration `NNNN_snake_case.ts`, enregistrement dans `packages/db/src/migrator.ts` et types dans `packages/db/src/schema.ts` | `AGENTS.md` règle 4 et `.docs/02-database.md` §8 ; migrations rejouables. |
| Aucun état React pour le Canvas de grattage ; le ticket d'essai est une grille DOM accessible sans Canvas | `AGENTS.md` règle 6 ; le contrôleur impératif reste le seul propriétaire du grattage réel. |
| Aucun appel externe au runtime | `AGENTS.md` règle 7 ; les nouvelles features n'ajoutent aucun fetch externe. |
| Une phase se livre sur la branche `feat/p0-activation-retention` (ou branches empilées par sous-phase selon le lanceur), créée depuis la branche de base `docs/plans-concurrence`, sans commit ni fusion sans demande | `AGENTS.md` règle 8 et section Git ; les sous-phases sont des étapes séquentielles d'un même agent P0. |
| La branche de base des trois phases est `docs/plans-concurrence`, créée depuis `main` ; elle porte l'étude concurrentielle et les plans P0, P1 et P2 | Demande explicite du 14 décembre 2026 : cette branche sert de point de départ aux trois phases d'implémentation, sans PR ouverte à ce stade. |
| Le budget de contexte reste sous le plafond vérifié par `docs:check` ; `.docs/03-active-task.md` ne contient que le statut, le journal va dans `.docs/08-journal.md` | `AGENTS.md` « Hygiène de contexte » et `scripts/docs-index.ts`. |
| Les migrations P0 sont numérotées 0032 à 0036 ; si une migration est ajoutée entre-temps, l'agent prend le prochain numéro libre et aligne `migrator.ts`, `schema.ts` et les specs | Dernière migration constatée : `0031_palmares_theme.ts` ; la numérotation est un contrat de plan, pas une excuse pour écraser une migration existante. |

## Decisions

| Decision   | Why   |
| ---------- | ----- |
| Les missions quotidiennes et la série sont autorisées, mais uniquement par des robinets bornés et révocables dans `game_config` : `DAILY_QUESTS_ENABLED`, `DAILY_QUEST_REWARD_ECUS = 5`, `DAILY_QUEST_ALL_BONUS_ECUS = 10`, `DAILY_STREAK_ENABLED`, `DAILY_STREAK_BONUS_CHARGES = 1` | Arbitrage utilisateur du 14/12/2026 : assouplir la règle « aucun bonus quotidien » sans créer de robinet fixe incontrôlable. Trois missions par jour (2 cases grattées, 3 cartes obtenues, 1 tableau enregistré) donnent 15 écus + 10 écus de bonus complet, soit 25 écus/jour maximum, et une charge bonus tous les 7 jours de série. Tout est lisible et coupable par config. |
| La journée d'une quête est la date civile à `Europe/Paris` | Les concurrents et le Palmarès raisonnent en heure de Paris ; les specs fixent l'horloge. |
| Le carnet de bienvenue est une réclamation explicite et idempotente (`POST /api/v1/welcome/claim`) : 100 écus et 2 charges bonus, une seule fois par compte, derrière `WELCOME_GIFT_ENABLED` | Évite un crédit silencieux impossible à auditer ; la trace est `user_welcome_grants` + `currency_ledger` ; le ticket d'essai public reste sans persistance serveur. |
| Le ticket d'essai public est une démonstration DOM locale sur la page d'accueil, sans compte, sans appel API et sans écriture | Permet de vivre le grattage en moins de 60 secondes sans ouvrir de session anonyme ni de surface anti-triche ; le contrôleur Canvas réel n'est pas dupliqué. |
| Une liste de souhaits contient au maximum 20 références `(category, ref_code)` ; un intitulé de marché correspondant crée une notification `WISHLIST_MATCH` (famille MARKET) pour chaque joueur qui l'attend, hors vendeur et hors blocage ; le matching troc liste les amis acceptés qui possèdent au moins deux exemplaires libres de la référence | Reprend le besoin « wishlist + alertes + Trouver » sans toucher aux contrats marché/troc existants ; les notifications réutilisent le service et le Guichet déjà livrés. |
| Les récompenses de complétion sont hors catalogue des médailles (41 médailles et 6 000 écus restent intacts) : 50 écus par département complété, 250 écus par région complétée, réclamables via `POST /api/v1/completion/rewards/claim`, derrière `COMPLETION_REWARDS_ENABLED` | La complétude est déjà calculée par l'Atlas ; on l'expose comme robinet séparé sans casser l'invariant `ACHIEVEMENT_PAYOUT_TOTAL`. |
| Le parrainage existant (50 écus parrain / 1 charge filleul, plafond 10/mois) reste intact ; deux paliers progressifs s'y ajoutent après qualification : `FIRST_TABLEAU` (100 écus au parrain) et `STREAK_7` (1 charge bonus au parrain), tracés dans `referral_milestones` et réclamables automatiquement côté serveur | Respecte les specs de parrainage gelées tout en ajoutant la progressivité demandée ; le palier `STREAK_7` s'appuie sur la série de la phase 2. |
| Le score affiché par `GET /api/v1/tableaux`, le meilleur tableau de `services/profile.ts` et les lectures de `services/achievements.ts` viennent de `tableaux.score` ; seul `GET /api/v1/tableaux/preview` évalue une composition non persistée | Applique la décision Archi §2.5 (« `tableaux.score` fait foi ») et supprime la divergence signalée dans `.docs/03-active-task.md` point 3. |
| La suppression de compte et le Guichet/push ne sont pas reconstruits : la phase 1 vérifie qu'ils sont livrés et corrige la note périmée de `.docs/03-active-task.md` | Le code et les specs existent déjà (`ACCOUNT_DELETION_ENABLED`, `DELETE /api/v1/account`, `/guichet`, `/notifications`, `/push`) ; le plan ne paie pas deux fois le même travail. |
| La règle de `.docs/01-architecture.md` §2.8 est réécrite ainsi : « Les bonus quotidiens sont interdits hors missions et série encadrées par `game_config` ; chaque robinet est plafonné et révocable sans redéploiement » | Rend la décision explicite pour les sessions suivantes et évite la contradiction entre le GDD et le code. |
| Écarts assumés avec les lots P0.A, P0.B, P0.E et P0.F du rapport : le carnet de bienvenue donne 100 écus + 2 charges au lieu de 3 tickets + 150 écus + 1 rénovation + 1 place au Tableau (les tickets sont le robinet le plus sensible et aucun grant de rénovation/place n'existe) ; la série donne 1 charge au 7e jour sans panneau ni cadre cosmétique (le catalogue cosmétique arrive en P2) ; la complétion donne 50/250 écus sans badge, cadre ni charge (pour ne pas toucher au catalogue des 41 médailles ni aux cosmétiques) ; le parrainage ajoute `FIRST_TABLEAU` (100 écus) et `STREAK_7` (1 charge) au lieu des paliers à 3 tickets/tableau du rapport (la qualification existante et le ledger unique restent intacts) ; aucun ticket bonus quotidien n'est ajouté au bonus complet des quêtes pour éviter un second robinet de charges | Chaque écart est un arbitrage d'économie bornée et de conservation des contrats existants ; les montants et paliers restent réglables dans `game_config`, et les besoins d'origine (accueil, série, complétion, parrainage progressif) restent couverts. |
| La phase 7 inclut la vérification navigateur du vivier déjà marqué « gate verte, navigateur en attente » dans `.docs/03-active-task.md` en plus des parcours P0 | Le rapport P0.G le demande et ces features livrées n'ont pas encore de preuve navigateur consignée ; la phase 7 est le filet de clôture. |
