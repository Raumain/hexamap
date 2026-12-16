# 02 — Base de données : schéma SQL et types Kysely

> **Contrat de données.**
> Aucune table ni colonne ne doit être utilisée si elle n'est pas définie ici.
> Si un besoin nécessite une nouvelle table/colonne : mettre à jour ce document **avant** d'écrire la migration.
> Dernière mise à jour : 2026-12-15 (migration P1.5a `0042_monuments` : `ref_monuments`,
> `user_patrimoine`, `user_patrimoine_grants`, clés `MONUMENTS_*` ; migrations P1 `0038` à `0041` ;
> types Kysely dans `schema.ts`).

---

## 1. Règles

1. **PostgreSQL 16** est la seule base supportée.
2. Toute évolution du schéma = mise à jour de ce fichier + nouvelle migration. Une migration **livrée** ne change plus de nom : Kysely les rejoue dans l'ordre alphabétique du nom, et un nom qui s'intercale avant une migration déjà exécutée corrompt la séquence. Son contenu peut en revanche gagner des **gardes d'idempotence**, jamais changer l'effet du schéma.
3. Les tables de jeu et de référence sont en `snake_case`.
4. Les tables Better Auth (`user`, `session`, `account`, `verification`) sont **générées par Better Auth**. Ne pas les écrire à la main ; leurs colonnes sont en `camelCase`.
5. Les clés étrangères vers un utilisateur sont de type `text` et référencent `"user"("id")`.
6. Les identifiants applicatifs sont des `uuid` générés par `gen_random_uuid()`.
7. Les requêtes métier passent par Kysely. Le SQL brut est réservé aux migrations, health checks et imports massifs (`COPY`).
8. **Toute migration est rejouable.** La table `kysely_migration` peut être supprimée et l'ensemble rejoué sans erreur ni perte de données : chaque `up` emploie `create table if not exists`, `create index if not exists`, `add column if not exists`, `drop … if exists` et `insert … on conflict (key) do nothing`. `alterTable().addColumn()` n'exposant pas `ifNotExists()` (Kysely 0.29), ces colonnes s'ajoutent en SQL brut.

---

## 2. Statut des tables

| Table | Statut | Origine |
| :--- | :--- | :--- |
| `game_config` | **Migrée** | `packages/db/migrations/0001_init.ts` |
| `user`, `session`, `account`, `verification` | **Migrée** | `packages/db/migrations/0002_auth.ts` |
| `user_cards`, `tickets`, `ticket_reveals`, `tableaux`, `market_listings`, `currency_ledger` | **Migrée** | `packages/db/migrations/0003_game.ts` |
| `ref_regions`, `ref_departements`, `ref_communes`, `ref_odonymes`, `commune_odonymes` | **Migrée** | `packages/db/migrations/0004_reference.ts` |
| `rateLimit` | **Migrée** | `packages/db/migrations/0005_rate_limit.ts` |
| Colonnes blasons : `ref_communes.blason_url`, `ref_communes.contour_url`, `ref_communes.blason_credit`, `ref_departements.blason_credit`, `ref_regions.blason_credit` | **Migrée** | `packages/db/migrations/0007_blasons.ts` |
| `user_scratch_charges` | **Migrée** | `packages/db/migrations/0009_scratch_charges.ts` |
| `friendships`, `blocks` | **Migrée** | `packages/db/migrations/0010_friendships.ts` |
| `user_achievements` | **Migrée** | `packages/db/migrations/0011_achievements.ts` |
| `user_profiles`, index `user_pseudo_lower_idx` | **Migrée** | `packages/db/migrations/0012_profiles.ts` |
| Index `currency_ledger_purchase_uniq` | **Migrée** | `packages/db/migrations/0013_shop.ts` |
| Gardes d'intégrité du référentiel : `ref_truncate_guard()` (3 triggers `BEFORE TRUNCATE`), `orphan_user_cards()` | **Migrée** | `packages/db/migrations/0014_ref_integrity.ts` |
| `path_d text` sur `ref_regions`, `ref_departements` et `ref_communes` | **Migrée** (2026-11-22) | `packages/db/migrations/0015_atlas_paths.ts` |
| `notifications` | **Migrée** | `packages/db/migrations/0016_notifications.ts` |
| `trade_offers` | **Migrée** (2026-11-22) | `packages/db/migrations/0017_trade_offers.ts` |
| `user_cards.source` élargi à `CRAFT` | **Migrée** (2026-11-22) | `packages/db/migrations/0018_card_source.ts` |
| Colonne `tableaux.score` | **Migrée** (2026-11-22) | `packages/db/migrations/0019_tableau_score.ts` |
| `push_subscriptions`, `push_preferences` | **Migrée** (2026-11-22) | `packages/db/migrations/0020_push.ts` |
| Index `user_scratch_charges_empty_idx` | **Migrée** (2026-11-22) | `packages/db/migrations/0020_push.ts` |
| Colonne `view_box` sur `ref_regions`, `ref_departements`, `ref_communes` | **Migrée** (2026-11-23) | `packages/db/migrations/0021_view_box.ts` |
| Colonne `code_postal` et index `ref_communes_code_postal_idx` sur `ref_communes` | **Migrée** (2026-11-25) | `packages/db/migrations/0022_postal_code.ts` |
| `SCRATCH_REGEN_MS` porté à 20 minutes dans `game_config` | **Migrée** (2026-12-01) | `packages/db/migrations/0023_scratch_regen.ts` |
| Réécriture de `orphan_user_cards()` (comparateur numérique) | **Migrée** (2026-12-01) | `packages/db/migrations/0024_orphan_scan.ts` |
| `tableau_compositions`, `palmares_settlements`, `user_badges` | **Migrée** (2026-12-03) | `packages/db/migrations/0025_palmares_competitif.ts` |
| Colonne `bonus_charges` sur `user_scratch_charges` | **Migrée** (2026-12-03) | `packages/db/migrations/0025_palmares_competitif.ts` |
| Index `ticket_reveals_revealed_at_idx`, `currency_ledger_palmares_uniq`, recréation de `user_scratch_charges_empty_idx` | **Migrée** (2026-12-03) | `packages/db/migrations/0025_palmares_competitif.ts` |
| `user_referral_codes`, `referrals` | **Migrée** (2026-12-04) | `packages/db/migrations/0026_referral.ts` |
| `user_secrets`, colonnes `user_profiles.title` et `"user".last_seen_at` | **Migrée** (2026-12-09) | `packages/db/migrations/0027_secrets.ts` |
| Index `currency_ledger_referral_uniq`, clés `REFERRAL_*` dans `game_config` | **Migrée** (2026-12-04) | `packages/db/migrations/0026_referral.ts` |
| `ref_chroniques` | **Migrée** (2026-12-10) | `packages/db/migrations/0028_chroniques.ts` |
| `user_daily_quests`, `user_daily_bonuses`, `user_daily_streaks` | **Migrée** (2026-12-14) | `packages/db/migrations/0032_daily_quests.ts` |
| `user_welcome_grants` | **Migrée** (2026-12-14) | `packages/db/migrations/0033_welcome_gift.ts` |
| `wanted_cards` | **Migrée** (2026-12-14) | `packages/db/migrations/0034_wishlist.ts` |
| `completion_rewards` | **Migrée** (2026-12-14) | `packages/db/migrations/0035_completion_rewards.ts` |
| `referral_milestones` | **Migrée** (2026-12-14) | `packages/db/migrations/0036_referral_milestones.ts` |
| Colonne `"user".isAnonymous`, `guest_discovery_state`, `guest_discovery_claims`, clés `GUEST_DISCOVERY_*` | **Migrée** (2026-12-15) | `packages/db/migrations/0037_guest_discovery.ts` |
| `geo_challenge_attempts`, `geo_duels`, clés `GEO_*` | **Migrée** (2026-12-15) | `packages/db/migrations/0038_geo_challenges.ts` |
| `circles`, `circle_members`, `circle_weekly_claims`, clés `CIRCLES_*` | **Migrée** (2026-12-15) | `packages/db/migrations/0039_circles.ts` |
| `market_auctions`, `market_bids`, clés `AUCTION_*` | **Migrée** (2026-12-15) | `packages/db/migrations/0040_market_auctions.ts` |
| `duplicate_melt_events`, clés `DUPLICATE_MELT_*` | **Migrée** (2026-12-15) | `packages/db/migrations/0041_duplicate_melt.ts` |
| `ref_monuments`, `user_patrimoine`, `user_patrimoine_grants`, clés `MONUMENTS_*`, CHECK `user_cards.category` élargi à `MONUMENT`, trigger `ref_monuments_truncate_guard`, `orphan_user_cards()` étendu | **Migrée** (2026-12-15) | `packages/db/migrations/0042_monuments.ts` |
| `travel_entries`, index `travel_entries_user_visited_idx`, colonne `user_profiles.commune_coeur_code` | **Migrée** (2026-12-16) | `packages/db/migrations/0044_passport.ts` |
| `user_albums`, index `user_albums_user_idx`, `user_album_entries`, `user_pinned_cards`, colonne `user_profiles.frame` | **Migrée** (2026-12-16) | `packages/db/migrations/0045_albums_vitrine.ts` |

**Contrat** : le DDL de ce document est figé et fait foi, mais aucune migration ne l'a encore
appliqué. Une table au statut **Contrat** ne doit pas être interrogée en runtime, même si son
DDL est déjà écrit dans ce fichier.

> Tant qu'une table n'est pas au statut **Migrée**, elle ne doit pas être interrogée en runtime.

---

## 3. Schéma Better Auth (généré)

Commande de génération :

```sh
docker compose --profile tools run --rm dev bash -lc \
  'cd apps/api && bun x auth generate --adapter kysely --output /app/auth-schema.sql'
```

SQL exact produit par Better Auth 1.7 avec les champs personnalisés `pseudo` et `currency` :

```sql
create table "user" (
  "id" text not null primary key,
  "name" text not null,
  "email" text not null unique,
  "emailVerified" boolean not null,
  "image" text,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz default CURRENT_TIMESTAMP not null,
  "pseudo" text,
  "currency" integer,
  "isAnonymous" boolean not null default false
);

create table "session" (
  "id" text not null primary key,
  "expiresAt" timestamptz not null,
  "token" text not null unique,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references "user" ("id") on delete cascade
);

create table "account" (
  "id" text not null primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references "user" ("id") on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz not null
);

create table "verification" (
  "id" text not null primary key,
  "identifier" text not null,
  "value" text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz default CURRENT_TIMESTAMP not null,
  "updatedAt" timestamptz default CURRENT_TIMESTAMP not null
);

create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");
```

La colonne `"isAnonymous"` est ajoutée par la migration `0037_guest_discovery` pour le plugin
`anonymous` de Better Auth (`false` par défaut ; `true` pour un compte invité de la découverte,
§4.22).

La table `rateLimit` est créée par Better Auth uniquement quand
`rateLimit: { storage: "database" }` est actif (sinon le rate limiting est en
mémoire). Elle est migrée explicitement par `0005_rate_limit.ts` :

```sql
create table "rateLimit" (
  "id" text not null primary key,
  "key" text not null unique,
  "count" integer not null,
  "lastRequest" bigint not null
);
```

---

## 4. Schéma applicatif

### 4.1 Configuration

```sql
create table game_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
```

Clés désormais **exigées** au démarrage (toute valeur absente est une erreur explicite, jamais
un défaut silencieux dans le code) :

| Clé | Type | Valeur V1 | Rôle |
| :--- | :--- | ---: | :--- |
| `SCRATCH_CHARGE_CAP` | number | `6` | Plafond du carnet de charges |
| `SCRATCH_REGEN_MS` | number | `1200000` | Délai de régénération d'une charge (20 min) |
| `SCRATCH_START_CHARGES` | number | `6` | Charges d'un compte neuf (démarre au plafond) |
| `FRIEND_REQUEST_DAILY_CAP` | number | `20` | Demandes d'ami envoyées par jour et par compte |
| `FRIEND_REQUEST_REOPEN_MS` | number | `604800000` | Délai avant de rouvrir une demande déclinée (7 j) |
| `ACHIEVEMENT_PAYOUTS_ENABLED` | boolean | `true` | Interrupteur du robinet d'écus, sans migration |
| `SHOP_DAILY_PURCHASE_CAP` | number | `12000` | Plafond d'écus achetés par jour et par compte |
| `PALMARES_PAYOUTS_ENABLED` | boolean | `true` | Interrupteur des primes du Palmarès (écus **et** charges), sans migration |
| `PALMARES_WEEKLY_ECUS_1` | number | `60` | Prime en écus du premier de la semaine |
| `PALMARES_WEEKLY_ECUS_2` | number | `30` | Prime en écus du deuxième de la semaine |
| `PALMARES_WEEKLY_ECUS_3` | number | `10` | Prime en écus du troisième de la semaine |
| `PALMARES_WEEKLY_CHARGES_1` | number | `3` | Charges bonus du premier de la semaine |
| `PALMARES_WEEKLY_CHARGES_2` | number | `1` | Charges bonus du deuxième de la semaine |
| `PALMARES_DAILY_ECUS` | number | `10` | Montant versé à **chaque** premier du jour |
| `PALMARES_MIN_ENTRIES` | number | `3` | Joueurs distincts exigés pour payer la semaine |
| `PALMARES_COMPOSITION_LOCK_WEEKS` | number | `2` | Semaines d'inéligibilité, semaine couronnée incluse (⇒ une semaine d'écart) |
| `PALMARES_THEME_ECUS_BONUS` | number | `15` | Écus ajoutés à la prime hebdomadaire de chaque place du podium thématique |
| `PALMARES_THEME_CHARGES_BONUS` | number | `1` | Charge bonus ajoutée à chaque place du podium thématique |
| `REFERRAL_PAYOUTS_ENABLED` | boolean | `true` | Interrupteur du robinet de parrainage (écus **et** charges), sans migration |
| `REFERRAL_REWARD_ECUS` | number | `50` | Écus versés au parrain par filleul qualifié |
| `REFERRAL_BONUS_CHARGES` | number | `1` | Charges bonus offertes au filleul qualifié |
| `REFERRAL_MIN_TICKETS` | number | `6` | Tickets distincts grattés exigés pour qualifier un filleul |
| `REFERRAL_MONTHLY_CAP` | number | `10` | Filleuls rémunérés au plus par parrain et par mois UTC |
| `REFERRAL_CLAIM_WINDOW_MS` | number | `604800000` | Délai après l'inscription pour réclamer une invitation (7 j) |
| `DAILY_QUESTS_ENABLED` | boolean | `true` | Interrupteur des quêtes quotidiennes et de leurs réclamations |
| `DAILY_QUEST_REWARD_ECUS` | number | `5` | Écus par quête quotidienne réclamée |
| `DAILY_QUEST_ALL_BONUS_ECUS` | number | `10` | Écus du bonus quand toutes les quêtes sont réclamées |
| `DAILY_STREAK_ENABLED` | boolean | `true` | Interrupteur de la série quotidienne |
| `DAILY_STREAK_BONUS_CHARGES` | number | `1` | Charges bonus du palier de 7 jours de série |
| `WELCOME_GIFT_ENABLED` | boolean | `true` | Interrupteur du carnet de bienvenue |
| `WELCOME_GIFT_ECUS` | number | `100` | Écus du carnet de bienvenue |
| `WELCOME_GIFT_BONUS_CHARGES` | number | `2` | Charges bonus du carnet de bienvenue |
| `WISHLIST_MAX` | number | `20` | Plafond de références souhaitées par compte |
| `WISHLIST_ALERTS_ENABLED` | boolean | `true` | Interrupteur des alertes marché des souhaits |
| `COMPLETION_REWARDS_ENABLED` | boolean | `true` | Interrupteur des récompenses de complétion |
| `COMPLETION_DEPARTMENT_ECUS` | number | `50` | Écus par département complété |
| `COMPLETION_REGION_ECUS` | number | `250` | Écus par région complétée |
| `REFERRAL_MILESTONES_ENABLED` | boolean | `true` | Interrupteur des paliers progressifs de parrainage |
| `REFERRAL_MILESTONE_TABLEAU_ECUS` | number | `100` | Écus du palier `FIRST_TABLEAU` au parrain |
| `REFERRAL_MILESTONE_STREAK_CHARGES` | number | `1` | Charge bonus du palier `STREAK_7` au parrain |
| `GUEST_DISCOVERY_ENABLED` | boolean | `true` | Interrupteur de la découverte sans compte |
| `GUEST_DISCOVERY_TICKETS` | number | `2` | Quota de tickets d'essai par compte invité |
| `GUEST_DISCOVERY_TICKET_TTL_HOURS` | number | `24` | Durée de vie d'un ticket invité (heures) |
| `GEO_CHALLENGES_ENABLED` | boolean | `true` | Interrupteur des défis du Cadastre et des duels |
| `GEO_CHALLENGE_REWARD_PARTIAL_ECUS` | number | `5` | Écus du défi quotidien pour 2 bonnes réponses sur 3 |
| `GEO_CHALLENGE_REWARD_FULL_ECUS` | number | `10` | Écus du défi quotidien pour 3 bonnes réponses sur 3 |
| `GEO_DUEL_WIN_ECUS` | number | `10` | Écus versés au gagnant d'un duel (créateur ou adversaire) |
| `GEO_DUEL_DAILY_LIMIT` | number | `3` | Défis ouverts créés au plus par joueur et par jour (Europe/Paris) |
| `GEO_DUEL_TTL_HOURS` | number | `72` | Durée de vie d'un duel avant expiration (heures) |
| `CIRCLES_ENABLED` | boolean | `true` | Interrupteur des cercles de cartographes |
| `CIRCLE_WEEKLY_TARGET` | number | `50` | Références distinctes hebdomadaires visées par un cercle |
| `CIRCLE_WEEKLY_REWARD_ECUS` | number | `10` | Écus réclamables par membre et par semaine à la cible |
| `AUCTIONS_ENABLED` | boolean | `true` | Interrupteur des enchères encadrées |
| `AUCTION_MAX_ACTIVE_PER_SELLER` | number | `3` | Enchères actives simultanées au plus par vendeur |
| `AUCTION_MIN_DURATION_HOURS` | number | `1` | Durée minimale d'une enchère (heures) |
| `AUCTION_MAX_DURATION_HOURS` | number | `48` | Durée maximale d'une enchère (heures) |
| `AUCTION_ANTISNIPE_SECONDS` | number | `120` | Fenêtre de prolongation anti-snipe (secondes) |
| `DUPLICATE_MELT_ENABLED` | boolean | `true` | Interrupteur de la fonte des doublons |
| `DUPLICATE_MELT_DAILY_CAP` | number | `2` | Fontes autorisées au plus par joueur et par jour (Europe/Paris) |
| `DUPLICATE_MELT_SIZE` | number | `10` | Exemplaires éligibles consommés par fonte |
| `MONUMENTS_ENABLED` | boolean | `true` | Interrupteur du Patrimoine et des ouvertures de carnet |
| `MONUMENTS_DRAW_FRAGMENTS` | number | `5` | Fragments de patrimoine consommés par ouverture de carnet |

Les onze clés `PALMARES_*` sont **exigées au démarrage**, comme les sept précédentes : aucune n'a
de défaut silencieux dans le code. Leurs montants vivent ici et non dans `packages/shared` — le
catalogue des médailles est fermé et versionné, un barème de concours se règle sans migration.
`PALMARES_COMPOSITION_LOCK_WEEKS` vaut **au moins `2`**, vérifié par la spec : en dessous, la règle
« une semaine d'écart » disparaîtrait par simple réglage. Les deux clés `PALMARES_THEME_ECUS_BONUS`
et `PALMARES_THEME_CHARGES_BONUS` majorent le podium du thème hebdomadaire (§4.13).

Les six clés `REFERRAL_*` suivent la même règle : `readReferralConfig` lève
`503 GAME_CONFIG_MISSING` si l'une manque. Leurs montants vivent ici et non dans
`packages/shared`, et le plafond mensuel est un réglage de jeu, pas une constante : il se baisse
sans migration si l'élevage de comptes devient un problème.

Les seize clés P0 suivantes (`DAILY_*`, `WELCOME_GIFT_*`, `WISHLIST_*`, `COMPLETION_*`,
`REFERRAL_MILESTONE_*`) sont semées par les migrations `0032` à `0036` et lues de la même façon
stricte, sans défaut silencieux dans le code ; leur détail figure aux §4.17 à §4.21. Les trois
clés `GUEST_DISCOVERY_*` sont semées par `0037` et lues par `readGuestDiscoveryConfig` (§4.22).
Les six clés `GEO_*` sont semées par `0038` et lues par `readGeoChallengesConfig` (§4.23).
Les trois clés `CIRCLES_*` sont semées par `0039` et lues par `readCirclesConfig` (§4.24).
Les cinq clés `AUCTION*` sont semées par `0040` et lues par `readAuctionsConfig` (§4.25).
Les trois clés `DUPLICATE_MELT_*` sont semées par `0041` et lues par `readDuplicateMeltConfig` (§4.26).
Les deux clés `MONUMENTS_*` sont semées par `0042` et lues par `readMonumentsConfig` (§4.27).

`ACHIEVEMENT_PAYOUTS_ENABLED` existe pour un seul scénario : une faille de farming découverte
en production. Le passer à `false` doit arrêter les primes **sans** retirer les médailles déjà
obtenues ni toucher au grand-livre.

### 4.2 Cartes possédées

```sql
create table user_cards (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user" ("id") on delete cascade,
  category text not null check (
    category in ('REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE', 'MONUMENT')
  ),
  ref_code text not null,
  rarity text not null check (
    rarity in ('COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE')
  ),
  score integer not null check (score >= 0),
  acquired_at timestamptz not null default now(),
  source text not null default 'TICKET'
    check (source in ('TICKET', 'MARKET', 'REWARD', 'CRAFT')),
  locked boolean not null default false,
  kind text not null default 'BASE'
    check (kind in ('BASE', 'RENOVATED', 'CRAFT', 'UNKNOWN'))
);

create index user_cards_owner_idx on user_cards (user_id, category);
create index user_cards_ref_idx on user_cards (category, ref_code);
```

`ref_code` contient : le code région, le code département, le code INSEE de la commune, l'identifiant `ref_odonymes.id` sérialisé en texte, ou le `code` de `ref_monuments` pour une carte `MONUMENT` (§4.27). La contrainte `CHECK user_cards_category_check` est élargie à `MONUMENT` par `0042_monuments` (remplacement idempotent : `drop constraint if exists` puis `add constraint`). `CATEGORY` partagé reste les quatre catégories de jeu : `MONUMENT` n'est ni tiré par un ticket, ni admis au Tableau, au Palmarès, à l'Atelier, au marché, au troc ou aux enchères (`packages/shared/src/display-category.ts`).

`score` est figé à l'insertion. Pour une COMMUNE ou une RUE **rénovée** (panneau RENOVATION, rareté élevée d'un palier), il vaut `score_base + différentiel du barème d'édition` — `renovationBonus` de `packages/shared/src/scoring.ts`, sans plafond (`.docs/01-architecture.md` §2.4). Pour une REGION ou un DEPARTEMENT, il vaut `EDITION_SCORE[palier]` (plus le bonus de population d'un département) : leur édition porte déjà le score, la rénovation n'ajoute donc aucun différentiel.

`kind` est l'**origine du score** ; `source` est le canal d'acquisition. Les deux sont
orthogonaux et aucun ne se déduit de l'autre. `kind` vaut `BASE` (score de base), `RENOVATED`
(bonus de rénovation appliqué), `CRAFT` (produit par L'Atelier) ou `UNKNOWN` (origine
indémontrable, lignes historiques seules). Il est **posé à l'insertion et jamais réécrit** : la
vente change `source`, pas `kind`, et une carte rénovée vendue au marché reste `RENOVATED`. Le
rattrapage de `0029` ne prouve `RENOVATED` que pour une commune ou une rue dont la rareté dépasse
celle de la référence et dont `source` vaut `TICKET` ou `REWARD` ; une carte de même profil venue
du marché, ou sans ligne référentielle, reste `UNKNOWN` — aucun mensonge. Une région ou un
département, que la rénovation ne touche jamais, vaut toujours `BASE`.

`source = 'CRAFT'` appartient à L'Atelier. **La surface a été retirée du produit le 2026-11-25** :
L'Atelier est reporté à la v3 (voir `.docs/03-active-task.md`), donc **aucune route livrée n'écrit
cette valeur** aujourd'hui. Le `CHECK` la conserve néanmoins : une migration livrée ne se réécrit
pas, et le socle de la v3 est déjà là. Quand la fusion reviendra, la route ne recevra ni `source`,
ni `score`, ni `id`, et le service insérera la carte produite sous transaction — aucun client ne
pourra donc fabriquer une carte `CRAFT`. La fusion est déterministe (palier `+1`), ne produit
jamais `MYTHIQUE` et consomme tout le groupe `(catégorie, ref_code, rareté)` ; la règle vit dans
`packages/shared/src/atelier.ts`, conservée.

### 4.3 Tickets

```sql
create table tickets (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user" ("id") on delete cascade,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'EXHAUSTED', 'EXPIRED')),
  grid jsonb not null,
  treasure_index smallint not null check (treasure_index between 0 and 15),
  scrapes_remaining smallint not null default 4 check (scrapes_remaining >= 0),
  renovation_pending boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create unique index tickets_one_active_per_user on tickets (user_id) where status = 'ACTIVE';
create index tickets_user_idx on tickets (user_id, created_at desc);

create table ticket_reveals (
  ticket_id uuid not null references tickets (id) on delete cascade,
  cell_index smallint not null check (cell_index between 0 and 15),
  card_user_id uuid references user_cards (id) on delete set null,
  distance smallint not null check (distance between 0 and 6),
  revealed_at timestamptz not null default now(),
  primary key (ticket_id, cell_index)
);
```

`grid` est un tableau JSON de 16 cases, indexé `0..15` (`index = ligne * 4 + colonne`). Il est **strictement serveur** et n'est jamais envoyé au client.

Forme d'une case :

```ts
type TicketCell =
  | { kind: 'CARD'; card: TicketCard }
  | { kind: 'TREASURE'; card: TicketCard }
  | { kind: 'TWIN'; card: TicketCard }
  | { kind: 'STATION' }
  | { kind: 'BELVEDERE'; card: TicketCard }
  | { kind: 'RENOVATION'; card: TicketCard };

interface TicketCard {
  category: 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE';
  ref_code: string;
  rarity: Rarity;
}
```

- **L'index des révélations sert le classement quotidien.** `ticket_reveals` n'a que sa clé
  primaire `(ticket_id, cell_index)` : lire « les meilleures cartes grattées entre `J` et `J+1` »
  balaierait la table entière. Le contrat `0025` ajoute donc
  `ticket_reveals_revealed_at_idx on ticket_reveals (revealed_at) include (card_user_id, ticket_id)`
  (DDL au §4.13). Le classement quotidien lit les **révélations**, jamais `user_cards.acquired_at` :
  un achat au marché transfère `user_cards.user_id` sans réécrire `acquired_at` ni la révélation,
  si bien que la seule révélation nomme l'auteur vrai du grattage.

### 4.4 Tableaux

```sql
create table tableaux (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user" ("id") on delete cascade,
  name text not null default 'Mon tableau',
  region_card_id uuid references user_cards (id) on delete set null,
  departement_card_id uuid references user_cards (id) on delete set null,
  commune_card_id uuid references user_cards (id) on delete set null,
  rue_card_id uuid references user_cards (id) on delete set null,
  score integer not null default 0,
  created_at timestamptz not null default now()
);

create index tableaux_user_idx on tableaux (user_id);
```

- **`score` est écrit à chaque écriture de la composition** : `POST /api/v1/tableaux`,
  `PATCH /api/v1/tableaux/:id` et la fonte de L'Atelier. Les trois appellent `evaluateTableau` de
  `packages/shared` côté serveur dans leur transaction. Aucune formule n'est recopiée dans
  `apps/` : la colonne reçoit le `total` rendu par la fonction partagée.
- **La fonte réécrit `score`, aucune lecture ne le recalcule.** Quand L'Atelier consomme une carte
  citée par un tableau du joueur, la carte produite — même catégorie, même `ref_code`, rareté
  supérieure — reprend l'emplacement, et le score est recalculé dans la même transaction. Un
  tableau d'une **semaine close** est réglé (`settleWeek`) **avant** d'être réécrit : le versement
  est figé, la liste historique, elle, se relit depuis `tableaux.score`. Ni le classement
  hebdomadaire, ni `GET /tableaux`, ni la vitrine ne recalculent la colonne : c'est toujours la
  valeur écrite qui fait foi.
- **`0` est réservé aux insertions directes de test.** Six sites hors phase insèrent un tableau
  sans fournir de score (les specs `tableaux`, `profile`, `atelier`, `account` ×2 et la fixture
  `vitrine`) : le défaut les laisse fonctionner, et aucun chemin de production n'écrit `0`. La
  brèche est **bornée et écrite** : `packages/spec/src/palmares.spec.ts` asserte que la route de
  soumission écrit toujours le score, et une migration ultérieure pourra retirer le défaut une
  fois ces six sites mis à jour — d'ici là, il est documenté, pas silencieux.

### 4.5 Marché V1 (vente et achat direct uniquement)

```sql
create table market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id text not null references "user" ("id") on delete cascade,
  user_card_id uuid not null references user_cards (id) on delete cascade,
  price integer not null check (price > 0),
  status text not null default 'OPEN' check (status in ('OPEN', 'SOLD', 'CANCELLED')),
  created_at timestamptz not null default now(),
  sold_at timestamptz,
  buyer_id text references "user" ("id") on delete set null
);

create index market_listings_status_idx on market_listings (status, created_at desc);
create unique index market_listings_open_card_idx on market_listings (user_card_id) where status = 'OPEN';
```

### 4.6 Portefeuille

```sql
create table currency_ledger (
  id bigserial primary key,
  user_id text not null references "user" ("id") on delete cascade,
  delta integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index currency_ledger_user_idx on currency_ledger (user_id, created_at desc);
```

`reason` est une liste **fermée**, documentée ici et nulle part ailleurs :

| `reason` | Sens | Signe |
| :--- | :--- | :--- |
| `MARKET_BUY` | acheteur débité contre une carte | négatif |
| `MARKET_SELL` | vendeur crédité par une vente | positif |
| `ACHIEVEMENT:<key>` | prime d'une médaille, une seule fois par clé | positif |
| `PURCHASE:<provider_ref>` | achat d'écus par un moyen de paiement (phase 30) | positif |
| `PURCHASE_REFUND:<provider_ref>` | remboursement d'un achat, contrepartie négative (phase 30) | négatif |
| `PALMARES_WEEK:<YYYY-Www>` | prime hebdomadaire du Palmarès (phase 44), une par joueur et par semaine | positif |
| `PALMARES_DAY:<YYYY-MM-DD>` | prime quotidienne du Palmarès (phase 44), une par joueur et par jour | positif |
| `PALMARES_THEME:<YYYY-Www>` | prime hebdomadaire du thème du Palmarès, une par joueur et par semaine | positif |
| `REFERRAL:<referred_user_id>` | prime de parrainage (phase 47), une seule fois par filleul qualifié | positif |
| `SECRET` | prime d'un succès secret (tâche Easter eggs), valeur neutre qui ne nomme jamais la clé | positif |
| `AUCTION_BID:<auction_id>:<bid_id>` | mise débitée à l'enchérisseur, retenue jusqu'à la relance ou le règlement | négatif |
| `AUCTION_REFUND:<auction_id>:<bid_id>` | remboursement de la mise précédente à son auteur | positif |
| `AUCTION_SALE:<auction_id>` | prix final versé au vendeur d'une enchère réglée | positif |

`provider_ref` est, **pour les deux motifs**, l'identifiant de session Checkout Stripe
(`session.id`) : le remboursement porte donc la même référence que le crédit, ce qui rend la
contrepartie retrouvable depuis la ligne d'achat. Un remboursement partiel est **proportionnel**
au montant remboursé — `floor(ecus × remboursé / montant initial)` —, calculé sur le cumul
`amount_refunded` rendu par Stripe, et jamais au-delà du crédit initial.

`PURCHASE:<provider_ref>` porte la référence du prestataire pour qu'un webhook rejoué ne
crédite pas deux fois. **L'unicité ne peut pas être une vérification avant insertion** : deux
livraisons simultanées du même événement lisent toutes deux « absent » puis insèrent toutes deux.
Elle doit être portée par la base. L'index partiel est **migré** par `0013_shop` :

```sql
create unique index if not exists currency_ledger_purchase_uniq
  on currency_ledger (user_id, reason)
  where reason like 'PURCHASE:%';
```

L'écriture est un `insert … on conflict do nothing` : un rejeu ne paie pas. L'index ne couvre pas
`PURCHASE_REFUND:%`, qu'un remboursement doit pouvoir écrire sans être bloqué.

**Les trois motifs du Palmarès (phase 44 et thème).** `PALMARES_WEEK:<YYYY-Www>` paie le podium
hebdomadaire, `PALMARES_DAY:<YYYY-MM-DD>` chaque premier du jour et `PALMARES_THEME:<YYYY-Www>` le
podium thématique ; les trois sont **positifs** et écrits par le règlement du Palmarès. Un joueur
ne touche qu'une prime par période et par type, donc l'unicité `(user_id, reason)` suffit, portée
par l'index partiel `currency_ledger_palmares_uniq` (`where reason like 'PALMARES\_%'`, DDL au
§4.13). Les préfixes ne se confondent jamais : le libellé de semaine (`YYYY-Www`) et la date
(`YYYY-MM-DD`) sont de formes distinctes, et un règlement rejoué n'écrit qu'une ligne.

### 4.7 Carnet de charges

```sql
create table user_scratch_charges (
  user_id text primary key references "user" ("id") on delete cascade,
  charges smallint not null check (charges >= 0),
  last_regen_at timestamptz not null default now()
);
```

- **Aucune borne haute dans le `CHECK`.** Le plafond vit dans `game_config`
  (`SCRATCH_CHARGE_CAP`) : l'écrire dans une contrainte transformerait un réglage de jeu en
  migration.
- **La ligne est créée paresseusement.** L'inscription ne passe par aucun `databaseHooks`
  Better Auth aujourd'hui, donc la première lecture fait un `INSERT … ON CONFLICT DO NOTHING`
  avec `charges = SCRATCH_START_CHARGES` et `last_regen_at = now()`, puis relit la ligne sous
  `FOR UPDATE`. Une ligne absente vaut « carnet plein ».
- `last_regen_at` est l'instant de la dernière charge **créditée**, jamais un `now()` de
  confort : la formule de `.docs/01-architecture.md` §2.6 s'appuie dessus pour conserver le
  reste fractionnaire du compte à rebours.
- Un ticket n'existe pas sans charge dépensée ; l'index unique partiel
  `tickets_one_active_per_user` est conservé tel quel.
- **Index de balayage de La Sonnette (migration `0020_push`).** L'ordonnanceur de la
  poussée (`.docs/01-architecture.md` §4.10) cherche les seuls carnets **vides** dont
  la prochaine charge est atteinte. Il lit donc :

  ```sql
  create index if not exists user_scratch_charges_empty_idx
    on user_scratch_charges (last_regen_at) where charges = 0;
  ```

  L'index est **partiel sur `charges = 0`** : au repos, la quasi-totalité des lignes
  en sont exclues, et un battement à vide ne lit aucune ligne de cette table. Le
  balayage conduit ensuite la jointure vers `push_subscriptions` par `user_id`, servie
  par `push_subscriptions_user_idx`. Aucune colonne nouvelle : l'index seul est ajouté.
- **Le second seau `bonus_charges` (contrat `0025`, §4.13).** Le Palmarès crédite des charges
  **hors plafond et hors régénération** dans `user_scratch_charges.bonus_charges` (`smallint`,
  `default 0`, `check (bonus_charges >= 0)`) : un gagnant déjà plein reçoit tout de même ses
  charges, et six charges normales plus trois bonus font neuf grattages. Le seau bonus se consomme
  **avant** le seau normal, n'a **aucun** compte à rebours (`nextChargeAt` ne décrit que le seau
  normal), et n'est jamais plafonné — un plafond tronquerait une récompense en silence. La
  migration recrée `user_scratch_charges_empty_idx` avec le prédicat **`charges = 0 and
  bonus_charges = 0`** : La Sonnette ne doit pas sonner sur un carnet qui peut encore gratter.
  Le DDL complet est au §4.13 ; la colonne reste **Contrat** jusqu'à `0025`.

### 4.8 Médailles

```sql
create table user_achievements (
  user_id text not null references "user" ("id") on delete cascade,
  achievement_key text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_key)
);

create index user_achievements_key_idx on user_achievements (achievement_key);
```

- **Aucune colonne de progression.** La progression se recalcule depuis les tables source
  (`tickets` ayant au moins une révélation, `user_cards`, `tableaux`, `market_listings` au
  statut `SOLD`, `friendships` au statut `ACCEPTED`). Une colonne de compteur serait une
  seconde vérité à réconcilier et un vecteur de rejeu.
- La clé primaire **est** la clé d'idempotence du robinet : l'insertion de la ligne et celle du
  `currency_ledger` se font dans la même transaction, et une insertion en conflit ne paie pas.
- Le catalogue (clé, famille, seuil, montant) vit dans `packages/shared`, pas en base : aucune
  modification de prime ne passe par un écran d'administration.

### 4.9 Relations sociales et vitrine publique

```sql
create table friendships (
  requester_id text not null references "user" ("id") on delete cascade,
  addressee_id text not null references "user" ("id") on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'DECLINED')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id),
  primary key (requester_id, addressee_id)
);

-- Une seule ligne par paire, quel que soit le sens de la demande.
create unique index friendships_pair_idx
  on friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index friendships_addressee_idx on friendships (addressee_id, status);

create table blocks (
  blocker_id text not null references "user" ("id") on delete cascade,
  blocked_id text not null references "user" ("id") on delete cascade,
  created_at timestamptz not null default now(),
  check (blocker_id <> blocked_id),
  primary key (blocker_id, blocked_id)
);

create index blocks_blocked_idx on blocks (blocked_id);

create table user_profiles (
  user_id text primary key references "user" ("id") on delete cascade,
  bio text,
  profile_public boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Identité publique : un pseudo qui sert d'URL doit être unique, sans tenir compte de la casse.
create unique index user_pseudo_lower_idx on "user" (lower(pseudo)) where pseudo is not null;
```

- **Index ajouté par migration, pas par Better Auth.** `"user"` reste générée par le CLI ; un
  index supplémentaire ne contredit pas cette génération, une colonne ajoutée à la main si.
  C'est la raison d'être de `user_profiles` : la confidentialité et la biographie ne touchent
  jamais la table d'authentification.
- `pseudo` est aujourd'hui `required` côté Better Auth mais **nullable** en base, sans
  contrainte de longueur ni d'unicité : l'index partiel est la première brique de la route
  `/players/:id`, pas un confort.
- Une ligne `DECLINED` est conservée pour que la demande ne resurgisse pas dans l'interface ;
  seul le demandeur d'origine peut la rouvrir, et seulement après
  `FRIEND_REQUEST_REOPEN_MS`.
- Un blocage supprime toute relation `PENDING` ou `ACCEPTED` entre les deux comptes, dans les
  deux sens — c'est une règle du service, pas une cascade SQL.
- La vitrine ne lit **ni** `session`, **ni** `account`, **ni** `user.currency`.

### 4.10 Notifications

```sql
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user" ("id") on delete cascade,
  kind text not null,
  dedupe_key text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create unique index if not exists notifications_user_dedupe_idx
  on notifications (user_id, dedupe_key);
create index if not exists notifications_user_idx
  on notifications (user_id, created_at desc) where read_at is null;
```

`kind` n'a **aucune contrainte `CHECK`** : la liste fermée est **validée dans le code**, pas en
base, pour que la phase 40 émette `TRADE_*` sans migration. Dix-sept valeurs existent, déclarées
par `NOTIFICATION_KINDS` de `packages/shared/src/notifications.ts` :

| `kind` | Émis par | Référence de `dedupe_key` |
| :--- | :--- | :--- |
| `FRIEND_REQUEST` | phase 39 (`services/friends.ts`, `sendRequest`) | `requester_id` |
| `FRIEND_ACCEPTED` | phase 39 (`services/friends.ts`, acceptation) | `accepter_id` |
| `ACHIEVEMENT` | phase 39 (`services/achievements.ts`) | `achievement.key` |
| `MARKET_SOLD` | phase 39 (`routes/market.ts`, achat) | `listing_id` |
| `MARKET_BOUGHT` | phase 39 (`routes/market.ts`, achat) | `listing_id` |
| `TRADE_OFFER` | phase 40 | à définir par le troc |
| `TRADE_ACCEPTED` | phase 40 | à définir par le troc |
| `TRADE_DECLINED` | phase 40 | à définir par le troc |
| `TRADE_EXPIRED` | phase 40 | à définir par le troc |
| `REFERRAL_REWARDED` | phase 47 (`services/referral.ts`, qualification du filleul) | `referred_id` |
| `AUCTION_WON` | phase 3 P1 (`services/auctions.ts`, règlement) | `auction:<id>:<user_id>` |
| `AUCTION_SOLD` | phase 3 P1 (`services/auctions.ts`, règlement) | `auction:<id>:<user_id>` |
| `DUEL_RECEIVED` | phase 1 P1 (`services/geo-challenges.ts`, `createDuel`) | `duel_id` |

Les quatre `TRADE_*` sont **déclarés et rendus** par la phase 39, mais **émis** par la phase 40 :
la salle les reconnaît dès aujourd'hui sans qu'une émission puisse exister avant que le troc ne
soit livré.

**Familles.** Chaque `kind` est rangé dans une des quatre familles de la salle — `SOCIAL`,
`MARKET`, `TRADE`, `REWARD` — par `NOTIFICATION_FAMILY` (`packages/shared/src/notifications.ts`).
La salle filtre par famille, jamais par `kind` : `NOTIFICATION_FAMILIES` ferme la liste et
`isNotificationFamily` garde le paramètre `family` de `GET /notifications` — une valeur inconnue y
répond 422 avant d'atteindre la base, et le service y dérive les `kind` de la famille.

**Lecture filtrée.** `GET /api/v1/notifications` accepte deux paramètres de requête facultatifs,
appliqués **avant** la pagination keyset pour que le curseur reste cohérent dans la liste filtrée :
`family` (`SOCIAL` | `MARKET` | `TRADE` | `REWARD`, union littérale — toute autre valeur répond
422) restreint aux `kind` de la famille ; `unread=true` ne rend que les lignes `read_at is null`.
Le compteur `unread` de la réponse reste le total global du compte, jamais celui du filtre.

**Idempotence.** `dedupe_key` vaut `<kind>:<référence>` et se construit par la fonction pure
`notificationDedupeKey` : `ACHIEVEMENT:<key>`, `MARKET_SOLD:<listing_id>`,
`FRIEND_REQUEST:<requester_id>`. L'écriture est un
`insert … on conflict (user_id, dedupe_key) do nothing`, et **c'est l'index unique qui porte
l'idempotence** : deux émissions simultanées du même événement lisent toutes deux « absent », la
base n'en garde qu'une.

**Charge utile.** `payload` est un JSON borné qui décide de l'affichage de la salle : identifiant
public, pseudo public, prix, libellé de médaille. Il ne porte **jamais** `grid`,
`treasure_index`, ni le solde ou les cartes d'un tiers — même liste de non-exposition que le §2.9.
Il identifie de quoi rebondir (lien vers `/players/:id` quand il porte un `playerId`). Un achat
enrichit `MARKET_SOLD` et `MARKET_BOUGHT` de `cardName` (nom d'affichage résolu — absent plutôt que
`null` quand le référentiel ne le résout pas) et de `rarity` ; `MARKET_SOLD` porte `buyerPseudo`,
`MARKET_BOUGHT` porte `sellerPseudo`. `DUEL_RECEIVED` (famille `SOCIAL`) porte
`{ duelId, pseudo, playerId }` : le défi reçu se rattache ainsi à son duel et au joueur qui l'a
lancé, sans révéler ses réponses.

**Rétention.** 90 jours (`NOTIFICATION_RETENTION_MS` dans `packages/shared`). Le balayage se fait
**à la lecture de la salle** (`GET /api/v1/notifications`), borné à l'utilisateur qui lit :
`delete … where user_id = ? and created_at < now() - interval '90 days'`. Aucun ordonnanceur,
aucune dépendance, et un compte ne purge jamais les lignes d'un autre.

### 4.11 Troc — offres d'échange

```sql
create table if not exists trade_offers (
  id uuid primary key default gen_random_uuid(),
  proposer_id text not null references "user" ("id") on delete cascade,
  receiver_id text not null references "user" ("id") on delete cascade,
  offered_card_id uuid not null references user_cards (id) on delete cascade,
  requested_card_id uuid not null references user_cards (id) on delete cascade,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  expires_at timestamptz not null,
  check (proposer_id <> receiver_id),
  check (offered_card_id <> requested_card_id)
);

create index if not exists trade_offers_receiver_idx
  on trade_offers (receiver_id, status, created_at desc);
create index if not exists trade_offers_proposer_idx
  on trade_offers (proposer_id, status, created_at desc);

-- Une carte engagée ne se repropose pas, et ne se revend pas.
create unique index if not exists trade_offers_offered_pending_idx
  on trade_offers (offered_card_id) where status = 'PENDING';
-- Une carte demandée n'est l'objet que d'une seule offre ouverte : c'est cette
-- unicité qui rend l'acceptation décidable, et elle interdit aussi qu'une même
-- carte soit demandée par deux propositions simultanées.
create unique index if not exists trade_offers_requested_pending_idx
  on trade_offers (requested_card_id) where status = 'PENDING';
```

- **Le troc est 1 ↔ 1 et rien d'autre.** `offered_card_id` et `requested_card_id` suffisent :
  aucune table de jonction, aucun lot, aucun prix, aucun écu. Le N ↔ N est hors périmètre.
- **Cinq statuts seulement** : `PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `EXPIRED`.
  `PENDING` est le seul état ouvert ; les quatre autres sont terminaux et ne se rouvrent pas.
  La liste fermée vit dans `packages/shared/src/trade.ts` (`TRADE_STATUSES`,
  `canTransitionTrade`), et le `CHECK` de la table n'en accepte aucune autre valeur.
- **`responded_at` est l'instant où l'offre a quitté `PENDING`**, quelle qu'en soit la cause :
  acceptation, refus, annulation, ou constat d'expiration par le balayage paresseux. Il reste
  `NULL` tant que l'offre est ouverte.
- **`expires_at` est écrit à la proposition** (`TRADE_OFFER_TTL_MS`, 7 jours) : la durée vit dans
  `packages/shared`, jamais dans une valeur par défaut de colonne, pour qu'un réglage de jeu ne
  demande pas une migration.
- **`locked` reste réservé à la vente.** Le troc ne pose jamais `locked = true` ; il vérifie
  `locked = false` à la proposition. Une carte ne peut donc être à la fois en vente et en troc :
  proposer une carte verrouillée répond `409 CARD_LOCKED`, et mettre en vente une carte engagée
  répond `409 CARD_IN_TRADE`. Aucune colonne partagée ne porte cette exclusivité, deux gardes
  symétriques suffisent.
- **Les deux index partiels portent l'exclusivité**, pas une vérification applicative seule : deux
  propositions simultanées sur la même carte voient l'une et l'autre « libre », la base n'en
  garde qu'une, et le conflit est traduit en `409 CARD_ALREADY_IN_TRADE`.
- **L'acceptation est atomique** : `SELECT … FOR UPDATE` sur la ligne d'offre puis sur les deux
  `user_cards` (dans l'ordre de leur identifiant), vérification que chaque carte appartient
  toujours au camp qui l'a engagée, transfert des deux `user_cards.user_id`, statut `ACCEPTED`,
  `responded_at`, notifications — une seule transaction. Une carte vendue entre-temps répond
  `409 TRADE_CARD_MOVED` et rien ne bouge.
- **Aucune table de journalisation anti-collusion.** `trade_offers` est elle-même le registre :
  la paire de comptes, les deux cartes et les deux horodatages. C'est une limite assumée, écrite
  au journal de la phase : on relit *qui* a échangé *quoi* avec *qui* et *quand*, on ne détecte
  pas un schéma de comptes secondaires. Le troc n'écrit **jamais** dans `currency_ledger`.
- **L'expiration est paresseuse et bornée à l'utilisateur.** Aucun ordonnanceur n'existe dans le
  runtime : `expireOffersForUser` s'exécute à la lecture des offres, à la proposition, à
  l'acceptation et à la mise en vente d'une carte. Le coût est O(offres de cet utilisateur) ; une
  offre morte ne bloque donc jamais un tiers, seulement une partie, et la mise en vente d'une
  carte balaie d'abord les offres du vendeur.

### 4.12 La Sonnette — abonnements et préférences

```sql
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user" ("id") on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  last_sent_on text check (last_sent_on is null or last_sent_on ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  last_notified_charge_at timestamptz,
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- Un point de terminaison désigne un navigateur, pas un compte : il est unique,
-- et se réabonner depuis le même navigateur avec un autre compte le transfère.
create unique index if not exists push_subscriptions_endpoint_idx
  on push_subscriptions (endpoint);
create index if not exists push_subscriptions_user_idx
  on push_subscriptions (user_id);

create table if not exists push_preferences (
  user_id text primary key references "user" ("id") on delete cascade,
  quiet_start smallint not null default 22 check (quiet_start between 0 and 23),
  quiet_end smallint not null default 8 check (quiet_end between 0 and 23),
  updated_at timestamptz not null default now()
);
```

- **Deux tables, et la séparation est le contrat.** Le désabonnement **supprime** la
  ligne de `push_subscriptions` — c'est ce que demande le service de push quand il
  répond `404` ou `410`, et c'est la seule façon d'arrêter réellement l'envoi. Une
  préférence posée sur cette ligne disparaîtrait donc avec elle, et le joueur qui
  réactive retrouverait les heures calmes par défaut **sans l'avoir demandé**.
  `push_preferences` est donc une table distincte, clé `user_id`, qui **survit** au
  désabonnement.
- **`endpoint` est unique globalement**, pas par couple `(user_id, endpoint)`. Un
  abonnement est un navigateur ; deux comptes sur le même navigateur ne doivent pas
  produire deux lignes, sinon une seule charge enverrait deux notifications au même
  appareil. L'abonnement est un `on conflict (endpoint) do update set user_id = …` :
  se connecter avec un autre compte sur le même navigateur réassigne l'abonnement,
  il ne le duplique pas.
- **`p256dh` et `auth`** sont les deux secrets du chiffrement `aes128gcm` fournis par
  le navigateur (`PushSubscription.getKey`). Ils sont stockés tels quels, en `text`
  base64url ; ils ne sont **jamais** rendus par une route.
- **`last_sent_on` porte le quota quotidien**, et c'est un `text` `YYYY-MM-DD` **à dessein**.
  `date` serait relu par le driver `pg` en `Date` à minuit **local** du serveur : la
  comparaison avec le jour UTC dériverait d'un jour aux bords, exactement là où le quota
  compte. La colonne porte donc le jour UTC tel que `utcDay()` de `packages/shared` le
  produit, et le `CHECK` fige le format. Au plus une notification par jour et par
  abonnement. La colonne vit en base, jamais dans un cache mémoire : un redémarrage de
  l'API ne peut pas doubler l'envoi.
- **`last_notified_charge_at timestamptz` porte l'anti-doublon par charge.** Il vaut
  l'instant de régénération annoncé (`last_regen_at + SCRATCH_REGEN_MS`). Un battement
  qui revoit le même instant ne réannonce rien, même le lendemain : le quota
  quotidien et cette colonne sont deux gardes distinctes, la première contre le
  harcèlement, la seconde contre le doublon.
- **L'heure est UTC.** Les heures calmes sont des heures UTC, pas locales : aucun
  fuseau n'est stocké, aucune dépendance de fuseau horaire n'entre dans le domaine.
  `quiet_start > quiet_end` décrit une plage qui passe minuit (22 → 8), et
  `quiet_start === quiet_end` désactive les heures calmes.
- **Aucune clé `game_config` nouvelle.** Les heures calmes par défaut (`22` → `8`)
  vivent dans `packages/shared/src/push.ts` et dans les défauts SQL de la table ;
  aucune n'est un réglage de jeu qu'un écran d'administration modifierait.
- **Rien n'est jamais poussé hors du retour de charge.** Une vente, une médaille ou une
  offre de troc restent dans Le Guichet : la poussée ne double pas la salle.

### 4.13 Palmarès compétitif (migration `0025`)

> **Statut : Migrée (2026-12-03).** `0025_palmares_competitif` applique ce DDL : les trois tables,
> la colonne `bonus_charges`, les index et les neuf clés `PALMARES_*` existent en base, et le `up`
> est rejouable (il est appelé deux fois par `packages/spec/src/palmares-migration.spec.ts`).
> **Corrigendum de prédicat.** L'index `currency_ledger_palmares_uniq` est **créé** avec
> `where reason like 'PALMARES\_%'`, et non `'PALMARES:%'` : le §4.6 fixe les raisons à
> `PALMARES_WEEK:<YYYY-Www>` et `PALMARES_DAY:<YYYY-MM-DD>`, que `'PALMARES:%'` ne peut jamais
> correspondre (le neuvième caractère est `_`, pas `:`). L'index contractuel n'aurait rien contraint,
> et l'idempotence du règlement qu'il porte serait restée décorative. L'écart est consigné dans
> `.docs/sessions/palmares-competitif/review.md`. Le bloc SQL ci-dessous reste la recopie gelée du
> contrat du lot 1 ; c'est la phrase ci-dessus qui fait foi pour le prédicat.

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

- **La couronne est strictement personnelle.** `tableau_compositions` a pour clé
  `(user_id, signature)` : deux joueurs qui soumettent la même composition sont deux lignes
  indépendantes, tous deux éligibles, et l'un ne prive jamais l'autre. Toute lecture est filtrée
  par `user_id`. La `signature` est le quadruplet `(catégorie, ref_code, rareté)` des quatre
  emplacements, produit par la fonction pure `tableauSignature` de `packages/shared` ; elle
  **ignore** `user_cards.id`, si bien qu'un doublon ne permet pas de rejouer un combo.
- **Toute soumission enregistre sa composition** (`insert … on conflict (user_id, signature) do
  update`). L'upsert déduplique : le registre grandit en compositions distinctes **par joueur**,
  jamais en soumissions. La couronne survit à la suppression du tableau parce que la table
  référence `"user"`, jamais `tableaux`.
- **L'inéligibilité est calculée hors SQL.** Une composition couronnée en semaine `S` est
  inéligible en `S` et `S+1`, donc de retour en `S+2`. Le prédicat
  `last_crowned_period <= libelléDe(S − 2 semaines)` est porté par
  `packages/shared/src/palmares.ts` : l'arithmétique de semaine ISO n'est pas une opération de
  base de données, et `2027-W53` n'existe pas. Les libellés `YYYY-Www` ont une largeur fixe, donc
  la comparaison de chaînes y est chronologique. Le règlement est le **seul** écrivain de
  `last_crowned_period`.
- **Le règlement est idempotent.** `palmares_settlements (period_kind, period_label)` est la clé
  qui ferme une période : l'insertion se fait `on conflict do nothing`, et si aucune ligne n'a été
  insérée, la période est déjà réglée. Le paiement, les charges et les badges s'écrivent dans la
  même transaction que cette insertion, et `currency_ledger_palmares_uniq` est la seconde garde
  sur le grand-livre.
- **Le badge survit à son objet.** `source_tableau_id` et `source_card_id` sont en
  `on delete set null` : supprimer le tableau ou la carte ne retire ni le métal ni le libellé de
  période. `badge_key` porte un `CHECK` — les trois métaux d'un podium ne s'élargissent pas,
  contrairement à `notifications.kind`.
- **Les motifs de grand-livre sont au §4.6** (`PALMARES_WEEK:<YYYY-Www>`,
  `PALMARES_DAY:<YYYY-MM-DD>`, `PALMARES_THEME:<YYYY-Www>`, tous positifs) et les clés du barème
  au §4.1. Les montants ne vivent jamais dans `packages/shared`.

#### L'instantané de la révélation (migration `0030`)

`ticket_reveals.card_user_id` est `on delete set null` : une fonte à L'Atelier effaçait le lien
vers la carte, et le Palmarès du jour perdait **rétroactivement** l'entrée du joueur. La migration
`0030_ticket_reveals_card_snapshot` fige donc, dans la révélation elle-même, ce que le classement
lit — exactement comme `palmares_settlements.winners` fige l'archive d'une période close.

```sql
alter table ticket_reveals
  add column if not exists card_score integer,
  add column if not exists card_ref_code text,
  add column if not exists card_rarity text,
  add column if not exists card_category text;

-- Rattrapage exact : une carte encore vivante fournit ses valeurs.
update ticket_reveals as r
set card_score = uc.score,
    card_ref_code = uc.ref_code,
    card_rarity = uc.rarity,
    card_category = uc.category
from user_cards as uc
where uc.id = r.card_user_id;
```

- **Le Palmarès du jour lit l'instantané figé de `ticket_reveals`, jamais `user_cards`.** Une carte
  supprimée ne retire pas l'entrée : `card_score is not null` remplace `card_user_id is not null`,
  et l'ordre reste `card_score desc, revealed_at asc, card_user_id asc` — la dernière clé valait
  `user_cards.id` avant la migration, et `card_user_id` lui est identique tant que la carte vit.
- **Une ligne orpheline d'avant `0030` reste `null`** (`card_user_id is null`) : elle était déjà
  invisible sous l'ancienne jointure interne, on ne l'invente pas.
- **`cardId` reste lu dans `card_user_id`, et devient nullable.** Quand la carte est fondue, la
  colonne vaut `null` et l'API expose `cardId: null` (`t.Union([t.String(), t.Null()])`) : la forme
  publique s'élargit d'un cran, et le front n'ouvre le lien vers la fiche que si l'identifiant
  existe. Le badge et le blason, eux, se résolvent par catégorie et `ref_code` figés, donc restent
  rendus.
- **Le score classé est celui du grattage.** Une rénovation ultérieure
  (`renovation-backfill`) met à jour `user_cards.score` sans réécrire la révélation : le classement
  du jour garde le score obtenu au grattage, comme l'archive garde les valeurs de
  `palmares_settlements.winners`. `packages/spec/src/renovation-backfill-api.spec.ts` fixe ce
  comportement.

#### Le thème de la semaine (migration `0031_palmares_theme`)

> **Statut : Migrée (2026-12-14).** La migration `0031_palmares_theme` applique ce DDL et crée
> la table `palmares_themes`. Son `up` est rejouable (`create table if not exists`, contraintes
> recréées par `drop … if exists` puis `add`, clés semées en `on conflict (key) do nothing`).

```sql
-- Thème hebdomadaire du Palmarès, stocké par semaine ISO, jamais rattrapé.
create table if not exists palmares_themes (
  period_label text primary key,
  constraints jsonb not null,
  created_at timestamptz not null default now(),
  check (period_label ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
);

-- Le thème rejoint le règlement et les badges ; son libellé reste une semaine ISO.
alter table palmares_settlements
  drop constraint if exists palmares_settlements_period_kind_check,
  add constraint palmares_settlements_period_kind_check
    check (period_kind in ('WEEK', 'DAY', 'THEME'));
alter table palmares_settlements
  drop constraint if exists palmares_settlements_check,
  add constraint palmares_settlements_check
    check (
      (period_kind in ('WEEK', 'THEME')
        and period_label ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
      or (period_kind = 'DAY'
        and period_label ~ '^[0-9]{4}-(0[1-9]|1[0-2])-([0-2][0-9]|3[01])$')
    );

alter table user_badges
  drop constraint if exists user_badges_period_kind_check,
  add constraint user_badges_period_kind_check
    check (period_kind in ('WEEK', 'DAY', 'THEME'));

insert into game_config (key, value) values
  ('PALMARES_THEME_ECUS_BONUS', '15'::jsonb),
  ('PALMARES_THEME_CHARGES_BONUS', '1'::jsonb)
on conflict (key) do nothing;
```

- **`constraints` est un tableau de deux contraintes** sur **deux types distincts** choisis parmi
  `REGION`, `DEPARTEMENT`, `COMMUNE` (les rues sont exclues). Chaque contrainte a la forme
  `{ "slot": "REGION" | "DEPARTEMENT" | "COMMUNE", "letters": ["A"] }` ; `letters` porte une ou
  deux initiales distinctes normalisées `A`–`Z` (casse, accents et ligatures repliés). Deux lettres
  seulement quand le vivier de la première est sous le seuil (région **2**, département **3**,
  commune **30**) et que le binôme l'atteint ; jamais plus de deux.
- **Un thème appartient à une semaine ISO (`YYYY-Www`).** Il est généré de façon déterministe à
  partir du libellé de semaine et des référentiels, stocké une seule fois (insertion idempotente
  par `period_label`), et n'est créé que pour la **semaine courante** : aucune semaine antérieure
  n'est rattrapée rétroactivement. Une semaine sans ligne n'a pas de thème (`null` côté API).
- **Le règlement `THEME` est idempotent.** `palmares_settlements ('THEME', label)` ferme la
  semaine thématique exactement comme `WEEK` ; le podium de trois places (si
  `total >= PALMARES_MIN_ENTRIES`) reçoit la base hebdomadaire **majorée** de
  `PALMARES_THEME_ECUS_BONUS` (15) écus et `PALMARES_THEME_CHARGES_BONUS` (1) charge par place,
  une ligne `PALMARES_THEME:<YYYY-Www>` par joueur et un badge `period_kind = 'THEME'`
  (`OR` / `ARGENT` / `BRONZE`). Aucun règlement `THEME` n'a lieu sans ligne `palmares_themes`.
- **Rappel `game_config` :** `PALMARES_THEME_ECUS_BONUS` (15) et `PALMARES_THEME_CHARGES_BONUS`
  (1) sont les deux clés ajoutées au §4.1, exigées au démarrage comme les onze clés `PALMARES_*`.
- **Les bornes de période sont inchangées** : le thème réutilise strictement `isoWeekRange` en
  UTC de « La semaine », sans coupure ni fuseau nouveau.

---

### 4.14 Parrainage (migration `0026`)

> **Statut : Migrée (2026-12-04).** `0026_referral` applique ce DDL, sème les six clés
> `REFERRAL_*` de `game_config` et crée l'index d'idempotence du grand-livre. Son `up` est
> rejouable, comme celui de `0025`.

```sql
create table if not exists user_referral_codes (
  user_id text primary key references "user" ("id") on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now(),
  check (code ~ '^[a-km-np-z2-9]{10}$')
);

create table if not exists referrals (
  referred_id text primary key references "user" ("id") on delete cascade,
  referrer_id text not null references "user" ("id") on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  rewarded_at timestamptz,
  check (referred_id <> referrer_id)
);

create index if not exists referrals_referrer_idx
  on referrals (referrer_id, created_at desc);
create index if not exists referrals_referrer_rewarded_idx
  on referrals (referrer_id, rewarded_at)
  where rewarded_at is not null;

create unique index if not exists currency_ledger_referral_uniq
  on currency_ledger (user_id, reason)
  where reason like 'REFERRAL:%';
```

- **Un code par joueur, jamais deux.** `user_referral_codes` est clé par `user_id`, et `code` est
  `unique` : un code désigne exactement un parrain. Le code fait **dix caractères** pris dans un
  alphabet de **32** (`abcdefghijkmnpqrstuvwxyz23456789`, sans `l`, `o`, `0` ni `1`), donc
  `32^10 ≈ 1,1·10^15` valeurs et un tirage sans biais (un octet masqué à `31`). Il est créé
  **paresseusement** au premier `GET /api/v1/referral`, jamais à l'inscription : un joueur qui ne
  partage pas ne consomme pas de ligne. Un conflit d'unicité est rejoué, jamais exposé.
- **Un filleul n'a qu'un parrain, le premier réclamé gagne.** `referrals` est clé par
  `referred_id` : la réclamation est un `insert … on conflict (referred_id) do nothing`, donc un
  second code saisi plus tard ne réécrit pas l'attribution. `check (referred_id <> referrer_id)`
  interdit l'auto-parrainage, et le service refuse un compte plus vieux que
  `REFERRAL_CLAIM_WINDOW_MS` : l'invitation se réclame à l'inscription, pas des mois après.
- **La qualification est un fait, pas un compteur.** `qualified_at` est écrit une seule fois,
  dans la transaction de grattage, quand `count(distinct ticket_reveals.ticket_id)` joint sur
  `tickets.user_id` atteint `REFERRAL_MIN_TICKETS` (6). Le comptage lit les **révélations**, comme
  le classement quotidien : un ticket acheté ou transféré ne compte pas, seule une case grattée
  compte. Aucun ordonnanceur : la qualification est constatée au moment où elle a lieu.
- **La prime est idempotente par deux gardes.** `rewarded_at` n'est écrit qu'en même temps que
  `qualified_at` (un `update … where qualified_at is null`), et la ligne de grand-livre porte
  `REFERRAL:<referred_id>` derrière `currency_ledger_referral_uniq` avec
  `insert … on conflict do nothing`. Un rejeu, une requête parallèle ou un redémarrage ne
  paient pas deux fois.
- **Le plafond est mensuel, en UTC, et ne se reporte jamais.** `REFERRAL_MONTHLY_CAP` compte les
  lignes `rewarded_at >= début du mois UTC` du parrain. Au-delà, le filleul est **qualifié**
  (`qualified_at` écrit) mais **non rémunéré** (`rewarded_at` reste nul) : la récompense n'est ni
  différée au mois suivant, ni réclamable plus tard. Le solde restant est rendu par l'API pour que
  l'écran le dise avant qu'un joueur ne partage.
- **Le filleul reçoit `REFERRAL_BONUS_CHARGES` charges bonus**, dans la même transaction et sous la
  même garde. `creditBonusCharges` est le seul écrivain du second seau : hors plafond, hors
  régénération, consommé en premier. Un filleul déjà à six charges normales reçoit donc bien sa
  charge, ce qui porte son carnet à sept grattages.
- **`REFERRAL_PAYOUTS_ENABLED = false` coupe les écus et les charges, sans rien retirer.**
  L'interrupteur est lu **au moment de la qualification** : une période passée sous interrupteur
  n'est pas rattrapée quand il se rallume. C'est le prix d'un runtime sans ordonnanceur, et c'est
  écrit plutôt que découvert.
- **La prime ne dépend d'aucun achat.** La boutique est fermée (`SHOP_ENABLED = false`), aucun
  pack n'est achetable, et le parrainage ne crédite que des écus **gagnés**, comme les médailles et
  le Palmarès. `.docs/06-cadre-juridique.md` §852 recommande des cartes ou des charges plutôt que
  des écus ; l'écart est assumé et borné par le plafond mensuel.
- **Le parrain est prévenu dans Le Guichet.** La qualification émet `REFERRAL_REWARDED` vers le
  parrain, de clé `REFERRAL_REWARDED:<referred_id>`, dans la même transaction. Le filleul n'est pas
  notifié : sa charge bonus se voit dans son carnet.

---

### 4.15 Succès secrets (migration `0027`)

> **Statut : Contrat (2026-12-09).** `0027_secrets` applique ce DDL. Son `up` est rejouable,
> comme celui de `0026`. Le catalogue des dix secrets et leurs conditions vivent dans
> `apps/api`, jamais dans `packages/shared` ni dans le bundle web.

```sql
create table if not exists user_secrets (
  user_id text not null references "user" ("id") on delete cascade,
  secret_key text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, secret_key)
);

create index if not exists user_secrets_user_idx
  on user_secrets (user_id);

alter table user_profiles add column if not exists title text;
alter table "user" add column if not exists last_seen_at timestamptz;
```

- **L'idempotence vient de la clé, pas du grand-livre.** La révélation d'un secret est un
  `insert … on conflict (user_id, secret_key) do nothing returning` : seule la ligne réellement
  insérée autorise le crédit. Un rejeu, ou deux appels simultanés sur la même transaction,
  n'écrivent ni ne paient deux fois. `currency_ledger` ne gagne donc aucun index partiel pour ce
  motif.
- **`currency_ledger.reason` reste neutre : `SECRET`.** La clé du secret n'est **jamais** écrite
  dans le grand-livre : un historique visible ne doit pas vendre la mèche. La valeur est ajoutée
  à la liste fermée du §4.6 et ne prend aucun préfixe.
- **`user_profiles.title` stocke une clé, jamais du texte libre.** La colonne porte une clé de
  `user_secrets` débloqué ; le serveur la valide contre les lignes réelles du joueur, jamais
  contre une liste envoyée par le client. Un titre public n'apparaît que si le joueur l'a choisi.
- **`"user".last_seen_at` mesure le retour.** Écrit à la création de session, il sert au seul
  secret `REVENANT`, qui compare trente jours d'absence au retour du joueur.
- **`user_secrets` ne sort jamais.** La table n'est jointe ni au profil public, ni aux amis, ni au
  Palmarès, ni à un export. Aucun endpoint ne renvoie un secret verrouillé — ni clé, ni libellé,
  ni total. La section privée du profil ne liste que les secrets déjà débloqués.

### 4.16 Chroniques de lieu (migration `0028`)

> **Statut : Migrée (2026-12-10).** `0028_chroniques` applique ce DDL. Son `up` est rejouable.
> Le texte est un résumé d'article Wikipédia FR (CC BY-SA 4.0, crédit et lien obligatoires),
> les repères chiffrés viennent de Wikidata (CC0). L'import est la seule source ; aucune route
> ne déclenche d'appel externe.

```sql
create table if not exists ref_chroniques (
  ref_type text not null check (ref_type in ('REGION', 'DEPARTEMENT', 'COMMUNE')),
  ref_code text not null,
  resume text not null,
  faits jsonb not null default '{}'::jsonb,
  source_titre text,
  source_url text not null,
  licence text not null default 'CC BY-SA 4.0',
  wikidata_id text,
  fetched_at timestamptz not null default now(),
  primary key (ref_type, ref_code)
);
```

- **Clé polymorphe, sans clé étrangère.** Une chronique vise une région, un département ou une
  commune ; `ref_type` dit lequel. Aucun `references` ne peut exprimer trois tables cibles : c'est
  le même précédent que `user_cards(category, ref_code)`. L'import ne sème que des codes déjà
  présents au référentiel, et une ligne orpheline se supprime par `(ref_type, ref_code)`.
- **Le résumé est publié tel quel, non vide et borné à 600 caractères.** L'import coupe à la
  dernière phrase complète sous la borne et ignore un extrait de moins de 80 caractères : une
  entité sans article utile ne reçoit aucune chronique, jamais un texte tronqué au milieu d'un mot.
  Les odonymes (`RUE`) sont hors périmètre.
- **La licence est fixée à `CC BY-SA 4.0`.** `source_url` est obligatoire et `source_titre`
  facultatif ; un résumé sans lien ne satisfait pas la licence. `wikidata_id` et `fetched_at`
  restent internes au pipeline et ne sortent par aucune route.
- **`faits` porte au plus trois entrées `{ label, valeur }`**, dans l'ordre fixe superficie →
  altitude → gentilé. Une propriété Wikidata absente ou nulle ne laisse aucune entrée : jamais de
  valeur « — ». Les unités sont formatées en français (`km²`, `m`, séparateurs `fr-FR`).

### 4.17 Quêtes quotidiennes et série (migration `0032`)

> **Statut : Migrée (2026-12-14).** `0032_daily_quests` applique ce DDL et sème les cinq clés
> `DAILY_*` de `game_config`. Son `up` est rejouable (`if not exists`,
> `on conflict (key) do nothing`).

```sql
create table if not exists user_daily_quests (
  user_id text not null references "user" ("id") on delete cascade,
  day date not null,
  quest_key text not null,
  progress integer not null default 0 check (progress >= 0),
  claimed_at timestamptz null,
  primary key (user_id, day, quest_key)
);

create table if not exists user_daily_bonuses (
  user_id text not null references "user" ("id") on delete cascade,
  day date not null,
  bonus_kind text not null check (bonus_kind in ('ALL_QUESTS', 'STREAK_7')),
  claimed_at timestamptz not null default now(),
  primary key (user_id, day, bonus_kind)
);

create table if not exists user_daily_streaks (
  user_id text primary key references "user" ("id") on delete cascade,
  current_streak integer not null default 0 check (current_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  last_active_day date null,
  updated_at timestamptz not null default now()
);
```

Clés `game_config` (lues par `readDailyQuestsConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `DAILY_QUESTS_ENABLED` | boolean | `true` | Interrupteur des quêtes et réclamations |
| `DAILY_QUEST_REWARD_ECUS` | number | `5` | Écus versés par quête réclamée |
| `DAILY_QUEST_ALL_BONUS_ECUS` | number | `10` | Écus du bonus quand toutes les quêtes sont réclamées |
| `DAILY_STREAK_ENABLED` | boolean | `true` | Interrupteur de la série et du palier |
| `DAILY_STREAK_BONUS_CHARGES` | number | `1` | Charges bonus du palier de 7 jours |

- **La journée est la date civile de `Europe/Paris`.** Cinq quêtes fermées : `SCRATCH_TICKETS`
  (3 à 10 tickets distincts grattés — un ticket ne compte qu'une fois), `FIND_LEGENDAIRE`
  (1 carte légendaire obtenue), `FIND_EPIQUES` (1 à 3 cartes épiques obtenues),
  `SAVE_ONE_TABLEAU` (1 tableau enregistré) et `CRAFT_CARDS` (1 à 3 fontes à L'Atelier, soit
  3 à 9 cartes consommées). Les cibles variables sont tirées de façon déterministe par jour
  (`dailyQuestTarget(clé, jour)`), dans les bornes du catalogue partagé : mêmes cibles pour tous
  les joueurs le même jour, jamais de cible impossible, stables au rechargement. La progression
  est plafonnée à la cible et portée par la clé `(user_id, day, quest_key)`.
- **La réclamation est explicite, atomique et idempotente.** La ligne `"user"` est verrouillée,
  `claimed_at` n'est posé qu'une fois, `currency_ledger.reason` vaut
  `DAILY_QUEST:<jour>:<clé>` et le solde `"user".currency` est mis à jour dans la même
  transaction. Une quête incomplète répond `409 QUEST_NOT_COMPLETE`, une seconde réclamation
  `409 QUEST_ALREADY_CLAIMED`, une clé inconnue `405 QUEST_UNKNOWN`, et l'interrupteur éteint
  `503 DAILY_QUESTS_DISABLED` sans écriture.
- **Le bonus complet est unique.** À la dernière des cinq réclamations du jour, l'insertion
  `(user_id, day, 'ALL_QUESTS')` dans `user_daily_bonuses` accorde `DAILY_QUEST_ALL_BONUS_ECUS`
  (raison `DAILY_BONUS:<jour>:ALL_QUESTS`) une seule fois, même sous rejeu.
- **La série n'avance qu'une fois par jour.** `user_daily_streaks` porte la série courante, le
  record et `last_active_day` ; le septième jour consécutif insère `(user_id, day, 'STREAK_7')`
  dans `user_daily_bonuses`, crédite `DAILY_STREAK_BONUS_CHARGES` via
  `creditBonusCharges` et émet une notification `DAILY_REWARD` (famille `REWARD`). La série se
  remet à 1 après un jour manquant. Le couple unique `(user_id, day, bonus_kind)` interdit un
  second crédit.
- **Aucune écriture quand les quêtes sont éteintes.** `GET /api/v1/quests/daily` rend alors
  `{ enabled: false, quests: [], streak: null }` ; les événements métier sont des no-ops et la
  réclamation échoue en `503`.

---

### 4.18 Carnet de bienvenue (migration `0033`)

> **Statut : Migrée (2026-12-14).** `0033_welcome_gift` applique ce DDL et sème les trois clés
> `WELCOME_GIFT_*`. Son `up` est rejouable.

```sql
create table if not exists user_welcome_grants (
  user_id text primary key references "user" ("id") on delete cascade,
  granted_at timestamptz not null default now()
);
```

Clés `game_config` (lues par `readWelcomeConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `WELCOME_GIFT_ENABLED` | boolean | `true` | Interrupteur du carnet |
| `WELCOME_GIFT_ECUS` | number | `100` | Écus offerts au nouveau compte |
| `WELCOME_GIFT_BONUS_CHARGES` | number | `2` | Charges bonus offertes |

- **Réclamation explicite, jamais un crédit silencieux.** `GET /api/v1/welcome` rend
  `{ enabled, eligible, ecus, bonusCharges }` ; `POST /api/v1/welcome/claim` insère la ligne
  `user_welcome_grants` avec `on conflict (user_id) do nothing returning`, crédite le grand-livre
  `WELCOME_GIFT:<userId>` et les charges bonus (`creditBonusCharges`) dans la même transaction
  que le verrou utilisateur. Un second appel ou deux appels concurrents n'accordent qu'un seul
  crédit et rendent `granted: false` avec les mêmes montants.
- **Interrupteur éteint.** `GET` rend exactement
  `{ enabled: false, eligible: false, ecus: 0, bonusCharges: 0 }` ; `POST /claim` répond
  `503 WELCOME_GIFT_DISABLED` sans écriture.
- **La page d'accueil renvoie vers la Découverte.** La démonstration DOM locale de `/` a été
  retirée : la vitrine anonyme porte une entrée vers `/decouverte`, et un invité connecté présent
  sur `/` y est redirigé. L'essai réel avec tickets serveur et cartes récupérables est décrit au
  §4.22 (`0037`).

---

### 4.19 Souhaits et alertes marché (migration `0034`)

> **Statut : Migrée (2026-12-14).** `0034_wishlist` applique ce DDL et sème les deux clés
> `WISHLIST_*`. Son `up` est rejouable.

```sql
create table if not exists wanted_cards (
  user_id text not null references "user" ("id") on delete cascade,
  category text not null,
  ref_code text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, category, ref_code)
);

create index if not exists wanted_cards_ref_idx on wanted_cards (category, ref_code);
```

Clés `game_config` (lues par `readWishlistConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `WISHLIST_MAX` | number | `20` | Plafond de références souhaitées par compte |
| `WISHLIST_ALERTS_ENABLED` | boolean | `true` | Interrupteur des notifications d'annonce |

- **La liste est bornée et idempotente.** Ajouter un doublon réussit sans créer de ligne ; la
  21e référence distincte répond `409 WISHLIST_LIMIT_REACHED`. Une catégorie hors
  `REGION | DEPARTEMENT | COMMUNE | RUE` répond `422 WISHLIST_INVALID_CATEGORY`, une référence
  absente du référentiel `404 WISHLIST_REFERENCE_NOT_FOUND`, sans écriture.
- **Une annonce `OPEN` correspondante notifie chaque joueur qui l'attend.** À la création de
  l'annonce, `notifyWishlistMatchesForListing` joint `wanted_cards` sur `(category, ref_code)`,
  exclut le vendeur et les blocages dans les deux sens, et émet `WISHLIST_MATCH` (famille
  `MARKET`, clé `WISHLIST_MATCH:<listingId>`) si `WISHLIST_ALERTS_ENABLED` est vrai. Les
  souhaits restent gérables quand les alertes sont éteintes ; une annonce annulée ne notifie pas.
- **Le matching troc ne montre que les amis acceptés.** `GET /api/v1/wishlist/matches` liste,
  pour chaque souhait, les amitiés `ACCEPTED` qui possèdent au moins **deux exemplaires libres**
  (hors verrouillé, hors annonce ouverte, hors troc `PENDING` dans les deux sens). Pagination
  bornée (20 par défaut, 50 au plus) avec curseur numérique ; un non-ami ou un joueur bloqué
  n'apparaît jamais.

---

### 4.20 Récompenses de complétion (migration `0035`)

> **Statut : Migrée (2026-12-14).** `0035_completion_rewards` applique ce DDL et sème les trois
> clés `COMPLETION_*`. Son `up` est rejouable.

```sql
create table if not exists completion_rewards (
  user_id text not null references "user" ("id") on delete cascade,
  kind text not null check (kind in ('DEPARTEMENT', 'REGION')),
  code text not null,
  reward_ecus integer not null check (reward_ecus >= 0),
  claimed_at timestamptz not null default now(),
  primary key (user_id, kind, code)
);
```

Clés `game_config` (lues par `readCompletionRewardsConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `COMPLETION_REWARDS_ENABLED` | boolean | `true` | Interrupteur des récompenses de complétion |
| `COMPLETION_DEPARTMENT_ECUS` | number | `50` | Écus par département complété |
| `COMPLETION_REGION_ECUS` | number | `250` | Écus par région complétée |

- **La possession distincte est la seule mesure.** Un département est complet quand toutes ses
  communes du référentiel (`ref_communes.code_departement`) sont possédées au moins une fois en
  `user_cards (category = 'COMMUNE')` ; une région suit la règle de `services/atlas.ts` :
  toutes ses communes possédées. Les doublons de cartes ne comptent pas deux fois, une carte
  verrouillée ou posée dans un tableau reste possédée ; une commune perdue retire l'éligibilité.
  Un département ou une région sans commune dans le référentiel n'est jamais récompensé.
- **Hors catalogue des médailles.** L'invariant `ACHIEVEMENT_PAYOUT_TOTAL` (6 480 écus) reste
  intact. Les récompenses se réclament via `POST /api/v1/completion/rewards/claim`, qui réclame
  toutes les éligibles en une transaction sous verrou utilisateur. Chaque ligne insérée
  `(user_id, kind, code)` dans `completion_rewards` porte l'idempotence ; le crédit écrit
  `currency_ledger.reason = 'COMPLETION_REWARD:<KIND>:<code>'`, met à jour `"user".currency` et
  émet une notification `COMPLETION_REWARD` (famille `REWARD`).
- **Interrupteur éteint.** `GET /api/v1/completion/rewards` rend exactement
  `{ enabled: false, eligible: [], claimed: [] }` ; `POST /claim` répond
  `503 COMPLETION_REWARDS_DISABLED` sans écriture.

---

### 4.21 Parrainage progressif (migration `0036`)

> **Statut : Migrée (2026-12-14).** `0036_referral_milestones` applique ce DDL et sème les trois
> clés `REFERRAL_MILESTONE_*`. Son `up` est rejouable.

```sql
create table if not exists referral_milestones (
  referred_id text not null references referrals (referred_id) on delete cascade,
  milestone text not null check (milestone in ('FIRST_TABLEAU', 'STREAK_7')),
  awarded_at timestamptz not null default now(),
  primary key (referred_id, milestone)
);
```

Clés `game_config` (lues par `readReferralMilestonesConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `REFERRAL_MILESTONES_ENABLED` | boolean | `true` | Interrupteur des paliers progressifs |
| `REFERRAL_MILESTONE_TABLEAU_ECUS` | number | `100` | Écus versés au parrain au premier tableau du filleul |
| `REFERRAL_MILESTONE_STREAK_CHARGES` | number | `1` | Charge bonus versée au parrain au palier `STREAK_7` |

- **Le parrainage existant reste intact** : 50 écus au parrain, 1 charge au filleul, plafond de
  10 par mois UTC, `REFERRAL_PAYOUTS_ENABLED`, `currency_ledger_referral_uniq`. `GET /referral`
  garde sa forme.
- **Deux paliers uniques par filleul qualifié et retenu.** `awardReferralMilestone` vérifie que
  la ligne `referrals` est `qualified_at` **et** `rewarded_at` non nuls (un filleul au-delà du
  plafond mensuel ne contourne donc pas le plafond), que l'interrupteur est allumé, puis insère
  `(referred_id, milestone)` avec `on conflict do nothing returning`. Seule l'insertion réelle
  crédite : `FIRST_TABLEAU` verse `REFERRAL_MILESTONE_TABLEAU_ECUS` au parrain
  (`currency_ledger.reason = 'REFERRAL_MILESTONE:<referred_id>:FIRST_TABLEAU'`), `STREAK_7`
  crédite `REFERRAL_MILESTONE_STREAK_CHARGES` via `creditBonusCharges`. Une notification
  `REFERRAL_MILESTONE` (famille `REWARD`, clé `<referred_id>:<milestone>`) prévient le parrain.
- **Déclencheurs sans bloquer l'action du filleul.** `POST /api/v1/tableaux` appelle
  `FIRST_TABLEAU` après l'enregistrement du tableau, hors de sa transaction métier ; le service
  de quêtes appelle `STREAK_7` quand la série atteint 7 jours consécutifs. Un non-filleul ou un
  parrainage échoué rend `false` sans erreur remontée.
- **`GET /api/v1/referral/milestones`** (session obligatoire) rend `{ enabled, milestones,
  followers }` : la définition des deux paliers avec leur montant et, pour chaque filleul
  qualifié du parrain, l'état `{ key, reached, awardedAt }` de chacun. Aucun filleul d'un autre
  parrain n'est exposé. Interrupteur éteint : aucun nouveau crédit, mais les paliers déjà
  atteints restent lisibles et le `GET` reste disponible.

---

### 4.22 Découverte sans compte avec récupération des cartes (migration `0037`)

> **Statut : Migrée (2026-12-15).** `0037_guest_discovery` ajoute la colonne Better Auth
> `"isAnonymous"`, applique ce DDL et sème les trois clés `GUEST_DISCOVERY_*`. Son `up` est
> rejouable (`add column if not exists`, `create table if not exists`, `on conflict do nothing`).

```sql
alter table "user"
  add column if not exists "isAnonymous" boolean not null default false;

create table if not exists guest_discovery_state (
  user_id text primary key references "user" ("id") on delete cascade,
  tickets_created integer not null default 0 check (tickets_created >= 0),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists guest_discovery_claims (
  guest_user_id text primary key,
  target_user_id text not null unique references "user" ("id") on delete cascade,
  cards_transferred integer not null check (cards_transferred >= 0),
  created_at timestamptz not null default now()
);
```

Clés `game_config` (lues par `readGuestDiscoveryConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `GUEST_DISCOVERY_ENABLED` | boolean | `true` | Interrupteur de la découverte sans compte |
| `GUEST_DISCOVERY_TICKETS` | number | `2` | Quota total de tickets d'essai par invité |
| `GUEST_DISCOVERY_TICKET_TTL_HOURS` | number | `24` | Durée de vie d'un ticket invité |

- **Session anonyme Better Auth.** Le plugin `anonymous` crée un utilisateur
  `isAnonymous = true` ; le hook `databaseHooks.user.create.before` lui attribue un pseudo
  valide et unique préfixé `Invite-`. Le préfixe est refusé aux inscriptions normales. La
  suppression automatique du plugin au lien de compte est désactivée : la carte est d'abord
  transférée par `claimGuest`, puis l'invité est supprimé.
- **Tickets invités.** `POST /api/v1/tickets` route un invité vers `createGuestTicket` : aucun
  appel à `consumeCharge` ni ligne `user_scratch_charges`, quota `GUEST_DISCOVERY_TICKETS`
  compté dans `guest_discovery_state.tickets_created` sous verrou `FOR UPDATE`, un seul ticket
  actif (`tickets_one_active_per_user`), expiration `now + GUEST_DISCOVERY_TICKET_TTL_HOURS`.
  Au-delà du quota : `409 GUEST_TICKET_LIMIT_REACHED` ; ticket dépassé :
  `409 TICKET_EXPIRED` puis statut `EXPIRED`. Aucune quête, série, notification, récompense,
  secret ni Cadastre n'est crédité à un invité.
- **Garde des routes.** Le middleware `authPlugin` refuse toute route protégée à un invité
  avec `403 { code: 'GUEST_REGISTRATION_REQUIRED', message: 'Créez un compte pour accéder à
  cette salle.' }`, sauf `/api/v1/tickets/*`, `/api/v1/guest/*`, `GET /api/v1/cards` et les
  routes Better Auth.
- **État et cookie de réclamation.** `GET /api/v1/guest/state` rend
  `{ enabled, isGuest, ticketsCreated, ticketsRemaining, cardsCount, claimable }` et pose ou
  rafraîchit le cookie HttpOnly `hexamap_guest_claim` (HMAC-SHA256 dérivé de
  `BETTER_AUTH_SECRET` avec séparation de domaine, jeton `v1.<userId>.<exp>.<sig>`, 72 h).
  `GET /api/v1/guest/ticket` rend `{ ticket: MaskedTicket | null }` en 200 pour un invité, sans
  exposer le 404 `NO_ACTIVE_TICKET` de `/tickets/current` sur l'écran de découverte.
- **Réclamation.** `POST /api/v1/guest/claim` (compte enregistré obligatoire) lit le cookie et
  appelle `claimGuest` dans une transaction : verrou des deux utilisateurs par id croissant,
  cible non invitée (`403 GUEST_NOT_REGISTERED`), refus si la cible ou l'invité a déjà une
  ligne `guest_discovery_claims` (`409 GUEST_ALREADY_CLAIMED`), idempotence si le même couple
  invité→cible existe déjà (`200 { claimed: false, alreadyClaimed: true, cardsTransferred }`),
  transfert des `user_cards`, insertion du claim, suppression de l'invité (cascade tickets,
  sessions, état). Les tickets invités ne sont pas transférés ; aucun `user_welcome_grants`
  n'est créé pour l'invité. Le cookie est effacé après succès. Sans cookie, cookie invalide ou
  expiré : `404 GUEST_SESSION_NOT_FOUND`. La réponse est
  `{ claimed, alreadyClaimed, cardsTransferred }`.
- **Nettoyage.** `cleanupInactiveGuests` supprime les comptes `isAnonymous = true` dont
  `guest_discovery_state.last_seen_at` (ou `user.createdAt` à défaut) est antérieur à 72 h ;
  un planificateur horaire l'appelle dans `index.ts`, jamais dans `app.ts`. La session
  anonyme Better Auth est plafonnée par IP (`/sign-in/anonymous`, 30 par minute).

---

### 4.23 Défis du Cadastre et duels asynchrones (migration `0038`)

> **Statut : Migrée (2026-12-15).** `0038_geo_challenges` applique ce DDL et sème les six clés
> `GEO_*`. Son `up` est rejouable (`create table if not exists`, `create index if not exists`,
> `on conflict (key) do nothing`). `0043_p1_schema_catchup` (`up` idempotent, `down` sans effet)
> répare les bases où `0038` avait été enregistrée avant l'ajout de `challenger_answers` et
> `opponent_answers` : elle rejoue le même `alter table … add column if not exists`.

```sql
create table if not exists geo_challenge_attempts (
  user_id text not null references "user" ("id") on delete cascade,
  challenge_date date not null,
  score smallint not null check (score between 0 and 3),
  reward_ecus integer not null default 0,
  completed_at timestamptz not null default now(),
  primary key (user_id, challenge_date)
);

create table if not exists geo_duels (
  id bigserial primary key,
  challenger_id text not null references "user" ("id") on delete cascade,
  opponent_id text not null references "user" ("id") on delete cascade,
  seed text not null,
  status text not null check (status in ('PENDING', 'COMPLETED', 'DECLINED', 'EXPIRED')),
  challenger_score smallint not null check (challenger_score between 0 and 3),
  opponent_score smallint null check (opponent_score between 0 and 3),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz null,
  completed_at timestamptz null,
  challenger_answers jsonb not null default '[]'::jsonb,
  opponent_answers jsonb null,
  constraint geo_duels_distinct_users check (challenger_id <> opponent_id)
);

alter table if exists geo_duels
  add column if not exists challenger_answers jsonb not null default '[]'::jsonb,
  add column if not exists opponent_answers jsonb null;

create index if not exists geo_duels_opponent_idx
  on geo_duels (opponent_id, status);

create index if not exists geo_duels_challenger_idx
  on geo_duels (challenger_id, created_at);
```

Clés `game_config` (lues par `readGeoChallengesConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `GEO_CHALLENGES_ENABLED` | boolean | `true` | Interrupteur des défis et des duels |
| `GEO_CHALLENGE_REWARD_PARTIAL_ECUS` | number | `5` | Écus du défi quotidien pour 2/3 |
| `GEO_CHALLENGE_REWARD_FULL_ECUS` | number | `10` | Écus du défi quotidien pour 3/3 |
| `GEO_DUEL_WIN_ECUS` | number | `10` | Écus du vainqueur d'un duel |
| `GEO_DUEL_DAILY_LIMIT` | number | `3` | Défis ouverts créés au plus par jour (Europe/Paris) |
| `GEO_DUEL_TTL_HOURS` | number | `72` | Durée de vie d'un duel (heures) |

- **Défi du jour.** Les trois questions (`DEPARTEMENT`, `POPULATION`, `COMPARE`) sont tirées
  de façon déterministe par `createQuestionSet(seed, pool)` depuis `ref_communes` (communes de
  population positive) ; le seed du jour est la date civile `AAAA-MM-JJ` à Europe/Paris. La
  réponse publique ne porte jamais la bonne option. Un seul essai par joueur et par jour grâce à
  la clé primaire `(user_id, challenge_date)` et au verrou `"user" FOR UPDATE`. Barème : 0 écu
  pour 0 ou 1 bonne réponse, `GEO_CHALLENGE_REWARD_PARTIAL_ECUS` pour 2/3,
  `GEO_CHALLENGE_REWARD_FULL_ECUS` pour 3/3. Crédit `currency_ledger.reason =
  'GEO_CHALLENGE:<AAAA-MM-JJ>'`, idempotent. Rejeu : `409 CHALLENGE_ALREADY_PLAYED` ; réponses
  invalides : `422 CHALLENGE_INVALID_ANSWER`.
- **Duels asynchrones.** `createDuel` exige une amitié `ACCEPTED` non bloquée
  (`403 FRIEND_REQUIRED`), refuse soi-même (`409 DUEL_SELF`) et plafonne à
  `GEO_DUEL_DAILY_LIMIT` défis `PENDING` créés le même jour à Europe/Paris
  (`409 DUEL_DAILY_LIMIT`). Le seed est un UUID stocké ; les deux joueurs reçoivent les mêmes
  questions. `POST /duels/:id/play` est réservé à l'adversaire (`403 DUEL_NOT_OPPONENT`) d'un
  duel `PENDING` ; le duel passe `COMPLETED` une seule fois (`409 DUEL_ALREADY_PLAYED`). Le
  vainqueur réel — l'adversaire si `outcome = 'WIN'`, le créateur si `outcome = 'LOSS'` — reçoit
  `GEO_DUEL_WIN_ECUS` avec `currency_ledger.reason = 'GEO_DUEL_WIN:<id>'`, crédit idempotent
  (une seule ligne par duel) ; l'égalité ne verse rien. La réponse de l'adversaire appelant
  garde `rewardEcus` = son gain propre : `0` s'il perd ou fait égalité, `GEO_DUEL_WIN_ECUS` s'il
  gagne. `POST /duels/:id/decline` passe `DECLINED` (adversaire seulement).
  `expireDueDuels` bascule les duels `PENDING` échus en `EXPIRED` en tête des opérations ;
  toute tentative sur un duel expiré ou refusé répond `409 DUEL_EXPIRED`. Un tiers qui lit un
  duel reçoit `403 DUEL_NOT_PARTICIPANT` ; `GET /duels/:id` n'expose les questions qu'à
  l'adversaire d'un duel encore `PENDING`. Duel inconnu : `404 DUEL_NOT_FOUND`.
- **Réponses et correction.** `challenger_answers` et `opponent_answers` stockent les réponses
  validées, normalisées en `[{ questionId, optionId }, …]` dans l'ordre des questions ;
  `opponent_answers` reste `NULL` tant que l'adversaire n'a pas joué. La lecture relit ces
  colonnes jsonb avec validation tolérante (`[]`/`null` si format inattendu). Le détail
  `review = { questions, correctAnswers, challengerAnswers, opponentAnswers }` accompagne
  `POST /duels` (201 `{ duel, review }`), `POST /duels/:id/play` et `GET /duels/:id`. Le créateur
  voit toujours sa correction (il a déjà répondu) ; l'adversaire ne reçoit `review: null` que tant
  que le duel est `PENDING` et obtient la correction complète une fois `COMPLETED`, `DECLINED` ou
  `EXPIRED`. `questions` de la réponse reste réservé à l'adversaire d'un duel `PENDING` ;
  `correctAnswers` n'est jamais exposé avant que le lecteur ait répondu. La création émet pour
  l'adversaire une notification `DUEL_RECEIVED` (`dedupe_key = 'DUEL_RECEIVED:<duel_id>'`,
  `payload = { duelId, pseudo, playerId }`), idempotente par l'index unique de `notifications` et
  jamais émise pour un invité.
- **Désactivation.** `GET /daily` rend `{ enabled: false, day, questions: [], played: false,
  result: null }`, `GET /duels` rend `{ enabled: false, duels: [] }`, et tous les `POST`
  répondent `503 GEO_CHALLENGES_DISABLED` sans aucune écriture.

---

### 4.24 Cercles de cartographes (migration `0039`)

> **Statut : Migrée (2026-12-15).** `0039_circles` applique ce DDL et sème les trois clés
> `CIRCLES_*`. Son `up` est rejouable (`create table if not exists`, ajout conditionnel de
> `tier`, remplacement conditionnel de la clé primaire, `on conflict (key) do nothing`) et son
> `down` symétrique ; les bases où l'ancienne version de `0039` était déjà appliquée reçoivent
> la colonne `tier`, la contrainte `circle_weekly_claims_tier_check` et la clé primaire composite
> par `0043_p1_schema_catchup` (`up` idempotent, `down` sans effet), qui rejoue les mêmes blocs.

```sql
create table if not exists circles (
  id bigserial primary key,
  name text not null check (char_length(name) between 3 and 30),
  emblem text not null check (char_length(emblem) between 1 and 8),
  invite_code text not null unique,
  owner_id text not null references "user" ("id") on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists circle_members (
  circle_id bigint not null references circles (id) on delete cascade,
  user_id text not null unique references "user" ("id") on delete cascade,
  role text not null check (role in ('OWNER', 'MEMBER')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create table if not exists circle_weekly_claims (
  circle_id bigint not null references circles (id) on delete cascade,
  week_start date not null,
  user_id text not null references "user" ("id") on delete cascade,
  tier text not null default 'ECLAIREUR' check (tier in ('ECLAIREUR', 'EXPLORATEUR', 'MAITRE')),
  claimed_at timestamptz not null default now(),
  primary key (circle_id, week_start, user_id, tier)
);
```

Clés `game_config` (lues par `readCirclesConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `CIRCLES_ENABLED` | boolean | `true` | Interrupteur des cercles |
| `CIRCLE_WEEKLY_TARGET` | number | `50` | Clé legacy informative, ne pilote plus les paliers |
| `CIRCLE_WEEKLY_REWARD_ECUS` | number | `10` | Clé legacy informative, ne pilote plus les récompenses |

Les seuils et récompenses vivent dans `CIRCLE_WEEKLY_TIERS` (`packages/shared/src/circles.ts`) :
palier `ECLAIREUR` (Éclaireurs) 150 cartes différentes, 3 Épiques, 0 Légendaire, 0 Mythique,
10 écus ; `EXPLORATEUR` (Explorateurs) 300 cartes différentes, 8 Épiques, 1 Légendaire, 0
Mythique, 20 écus ; `MAITRE` (Maîtres cartographes) 500 cartes différentes, 15 Épiques, 3
Légendaires, 1 Mythique, 30 écus. `CIRCLE_WEEKLY_TARGET = 500` et
`CIRCLE_WEEKLY_REWARD_ECUS = 10` restent exportés pour compatibilité (dernier palier, premier
palier).

- **Capacité et appartenance.** Un joueur n'appartient qu'à un seul cercle (`circle_members.user_id`
  unique) ; la capacité est bornée à `CIRCLE_MAX_MEMBERS = 10` (constante partagée) et vérifiée
  sous verrou `FOR UPDATE` du cercle (`409 CIRCLE_FULL`). Code d'invitation de 6 caractères sur
  l'alphabet non ambigu `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, unique, généré avec réessai en cas de
  collision. Le onzième membre est refusé ; un joueur déjà membre reçoit `409
  CIRCLE_ALREADY_MEMBER` ; un code inconnu `404 CIRCLE_CODE_NOT_FOUND`.
- **Nom et emblème.** `validateCircleName` normalise les espaces (3 à 30 caractères, `422
  CIRCLE_INVALID_NAME`), `validateCircleEmblem` borne les graphèmes (1 à 8, `422
  CIRCLE_INVALID_EMBLEM`).
- **Progression hebdomadaire.** La semaine commence le **lundi 00:00 Europe/Paris**
  (`weekStartParis`) et se termine le lundi suivant exclu. La borne `timestamptz` est calculée par
  PostgreSQL (`(${week_start}::date::timestamp at time zone 'Europe/Paris')`), donc juste aux
  changements d'heure. `distinctCards` compte les cartes **différentes** `(category, ref_code)`
  des `user_cards` de tous les membres acquises `>=` cette borne (`acquired_at`), **hors
  `MONUMENT`**. `rarityCounts` (`{ epiques, legendaires, mythiques }`) compte chaque exemplaire
  acquis dans la semaine pour la rareté exacte `EPIQUE`, `LEGENDAIRE` ou `MYTHIQUE`, doublons
  inclus, hors `MONUMENT`. Un palier est atteint quand tous ses seuils de cartes différentes et de
  rareté sont satisfaits.
- **Départ et transfert.** Le propriétaire qui quitte un cercle non vide transmet la propriété au
  membre restant le plus ancien `(joined_at, user_id)` (rôle `OWNER` et `circles.owner_id`) ; un
  cercle vide est supprimé en cascade. `404 CIRCLE_NOT_FOUND` sans appartenance.
- **Réclamation.** `POST /weekly/claim` accepte un corps optionnel
  `{ tierId?: 'ECLAIREUR' | 'EXPLORATEUR' | 'MAITRE', weekStart?: string }`. Sans `tierId`, il
  réclame le premier palier atteint non réclamé ; un `tierId` inconnu répond `422
  CIRCLE_TIER_UNKNOWN`, un palier non atteint `409 CIRCLE_GOAL_NOT_REACHED`, un palier déjà
  réclamé `409 CIRCLE_REWARD_ALREADY_CLAIMED`. Chaque palier est unique par membre, semaine et
  palier dans `circle_weekly_claims` (clé primaire `(circle_id, week_start, user_id, tier)`) et
  crédite sa récompense au grand-livre avec
  `currency_ledger.reason = 'CIRCLE_WEEKLY:<circle_id>:<week_start>:<tierId>'`. La réponse porte
  `{ claimed: true, tierId, rewardEcus, balance }`. Une semaine autre que la semaine courante
  (`weekStart` fourni) répond `409 CIRCLE_WEEK_NOT_ACTIVE`. `GET /me` expose dans `weekly`
  `{ weekStart, distinctCards, rarityCounts, tiers: [{ id, label, distinctCards, epiques,
  legendaires, mythiques, rewardEcus, reached, claimed, claimable }], target, claimable, claimed,
  rewardEcus }` (`target` = 500, `claimable` = au moins un palier réclamable, `claimed` = tous les
  paliers réclamés, `rewardEcus` = total des paliers, 60).
- **Classement.** `GET /leaderboard` classe tous les cercles par cartes différentes
  décroissantes, puis nombre de membres décroissant, puis identifiant croissant. Le rang 1..N est
  global (calculé sur tous les cercles, pas seulement la page) ; pagination `limit` 1..50 et
  `offset >= 0`. La réponse rend `{ enabled, circle, leaderboard }` où `circle` est le résumé
  classé du cercle du lecteur (ou `null`) et `leaderboard` les entrées
  `{ rank, id, name, emblem, members, distinctCards, rarityCounts, tiersReached, target }`.
- **Désactivation.** `GET /me` rend `{ enabled: false, circle: null, leaderboardRank: null,
  maxMembers: 10 }` ; `GET /leaderboard` rend `{ enabled: false, circle: null, leaderboard: [] }` ;
  `POST /`, `/join`, `/leave`, `/weekly/claim` répondent `503 CIRCLES_DISABLED` sans écriture.
- **Suppression de compte.** `DELETE /api/v1/account` transfère ou supprime les cercles possédés
  avant la suppression Better Auth (même règle du plus ancien membre, sinon suppression du cercle),
  sans orphelin. Une suppression SQL directe de `"user"` efface le cercle possédé par la cascade
  `circles.owner_id`, puis membres et réclamations. Les invités sont refusés par la garde
  `403 GUEST_REGISTRATION_REQUIRED` existante.

### 4.25 Enchères encadrées (migration `0040`)

> **Statut : Migrée (2026-12-15).** `0040_market_auctions` applique ce DDL et sème les cinq clés
> `AUCTION*`. Son `up` est rejouable (`create table if not exists`, `create index if not exists`,
> `on conflict (key) do nothing`) et son `down` symétrique.

```sql
create table if not exists market_auctions (
  id bigserial primary key,
  seller_id text not null references "user" ("id") on delete cascade,
  user_card_id uuid not null references user_cards (id) on delete cascade,
  start_price integer not null check (start_price >= 1),
  min_increment integer not null check (min_increment >= 1),
  current_price integer null,
  current_bidder_id text null references "user" ("id") on delete set null,
  current_bid_id bigint null,
  status text not null check (status in ('OPEN', 'SOLD', 'CANCELLED', 'EXPIRED')),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  winner_id text null references "user" ("id") on delete set null,
  final_price integer null,
  settled_at timestamptz null
);

create table if not exists market_bids (
  id bigserial primary key,
  auction_id bigint not null references market_auctions (id) on delete cascade,
  bidder_id text not null references "user" ("id") on delete cascade,
  amount integer not null check (amount >= 1),
  created_at timestamptz not null default now()
);

create index if not exists market_bids_auction_idx on market_bids (auction_id, created_at);
create index if not exists market_auctions_open_idx on market_auctions (status, ends_at);
```

Clés `game_config` (lues par `readAuctionsConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `AUCTIONS_ENABLED` | boolean | `true` | Interrupteur des enchères |
| `AUCTION_MAX_ACTIVE_PER_SELLER` | number | `3` | Enchères actives simultanées au plus par vendeur |
| `AUCTION_MIN_DURATION_HOURS` | number | `1` | Durée minimale (heures) |
| `AUCTION_MAX_DURATION_HOURS` | number | `48` | Durée maximale (heures) |
| `AUCTION_ANTISNIPE_SECONDS` | number | `120` | Prolongation anti-snipe (secondes) |

- **Règles pures.** `packages/shared/src/auction.ts` porte `nextMinimumBid(startPrice,
  currentPrice, minIncrement)` (première mise = `startPrice`, suivante = `currentPrice +
  minIncrement`), `validateAuctionDuration(hours, config)` (entier dans les bornes),
  `shouldExtendAuction(endsAt, now, antiSnipeSeconds)` (vrai si `0 < endsAt - now <=
  antiSnipeSeconds`) et `auctionStatusLabel`.
- **Protection du dernier exemplaire.** À la création, le vendeur doit posséder au moins deux
  `user_cards` de la même référence `(category, ref_code)` — toutes raretés confondues ; sinon
  `409 AUCTION_LAST_COPY_PROTECTED`. Une carte verrouillée répond `409 CARD_LOCKED`, une carte
  déjà engagée (annonce ouverte, troc `PENDING`, tableau, autre enchère ouverte) répond `409
  CARD_ALREADY_ENGAGED`. La création pose `user_cards.locked = true`, ce qui la protège du marché
  à prix fixe, du troc et de l'Atelier sans modifier ces services. Le plafond d'enchères `OPEN`
  par vendeur est `AUCTION_MAX_ACTIVE_PER_SELLER` (`409 AUCTION_LIMIT_REACHED`) ; une durée hors
  bornes répond `422 AUCTION_INVALID_DURATION`.
- **Séquestre des mises.** Chaque mise est débitée immédiatement (`currency_ledger.reason =
  'AUCTION_BID:<auction_id>:<bid_id>'`, delta négatif) et la mise précédente est remboursée dans
  la même transaction (`AUCTION_REFUND:<auction_id>:<prev_bid_id>`, delta positif). Un solde
  insuffisant répond `409 INSUFFICIENT_FUNDS` sans aucune écriture. Les enchères et les
  portefeuilles sont verrouillés (`FOR UPDATE`, utilisateurs par `ORDER BY id`) pour interdire
  tout solde négatif et tout double traitement concurrent.
- **Anti-snipe.** Une mise reçue alors qu'il reste au plus `AUCTION_ANTISNIPE_SECONDS` avant
  `ends_at` repousse `ends_at` de exactement `AUCTION_ANTISNIPE_SECONDS` (jamais `now + 120`). Une
  mise placée plus tôt ne modifie pas `ends_at`.
- **Mise et annulation.** Mise sur soi-même : `409 AUCTION_SELF_BID` ; montant inférieur au minimum :
  `409 AUCTION_BID_TOO_LOW` ; enchère fermée ou échue : `409 AUCTION_NOT_OPEN`. L'annulation
  n'appartient qu'au vendeur (`403 NOT_AUCTION_OWNER`), seulement tant qu'aucune mise n'existe
  (`409 AUCTION_HAS_BIDS`) ; elle passe `CANCELLED` et déverrouille la carte.
- **Règlement idempotent.** `settleDueAuctions(exec, now)` traite les enchères `OPEN` dont
  `ends_at <= now` sous `FOR UPDATE SKIP LOCKED`. Avec gagnant : `SOLD`, `winner_id`,
  `final_price`, `settled_at`, carte transférée (`user_id = winner_id`, `locked = false`,
  `source = 'MARKET'`), vendeur crédité (`AUCTION_SALE:<auction_id>`), notifications
  `AUCTION_SOLD` au vendeur et `AUCTION_WON` au gagnant (`ref = 'auction:<id>:<user_id>'`),
  `evaluateCadastre(trx, winnerId)` et `evaluateMecene(trx, sellerId, { rarity, price })`. Sans
  mise : `EXPIRED`, carte déverrouillée, aucun mouvement. Un second passage ne change ni le
  statut, ni les soldes, ni les notifications. Le planificateur périodique
  `auction-scheduler.ts` tourne sous sa propre clé consultative (`2_147_483_045`), démarré et
  arrêté par `index.ts` uniquement.
- **Lecture et formes.** `GET /api/v1/market/auctions` rend `{ enabled, auctions: [...] }` avec
  filtres facultatifs `rarity`, `category`, `limit`, `offset`, triées par `ends_at` croissant.
  Chaque enchère porte `{ id, card: { category, refCode, rarity, score, nom }, seller: { id,
  pseudo }, startPrice, minIncrement, currentPrice, currentBidderPseudo, bidCount, status,
  endsAt, myBid, isSeller, isWinning }`. `myBid` est le montant de la **dernière mise du lecteur**
  sur cette enchère (ou `null`) ; `isWinning` vaut `status === 'OPEN'` et
  `current_bidder_id === lecteur`. `GET /mine` rend `{ enabled, selling, bidding, balance }`
  (`selling` = enchères créées, tous statuts ; `bidding` = enchères où le lecteur a misé, avec
  `myBid`). `GET /:id` rend `{ auction, bids }` avec les 20 dernières mises
  `{ id, bidderPseudo, amount, createdAt, isViewer }`. Le règlement est déclenché paresseusement
  en tête des lectures et écritures.
- **Désactivation.** `GET /` rend `{ enabled: false, auctions: [] }` ; `GET /mine` rend
  `{ enabled: false, selling: [], bidding: [], balance: 0 }` ; `GET /:id` et tous les `POST` /
  `DELETE` répondent `503 AUCTIONS_DISABLED` sans aucune écriture. Les invités sont refusés par
  la garde `403 GUEST_REGISTRATION_REQUIRED` existante.

### 4.26 Fonte des doublons (migration `0041`)

> **Statut : Migrée (2026-12-15).** `0041_duplicate_melt` applique ce DDL et sème les trois clés
> `DUPLICATE_MELT_*`. Son `up` est rejouable (`create table if not exists`,
> `create index if not exists`, `on conflict (key) do nothing`) et son `down` symétrique.

```sql
create table if not exists duplicate_melt_events (
  id bigserial primary key,
  user_id text not null references "user" (id) on delete cascade,
  rarity text not null,
  cards_consumed smallint not null check (cards_consumed between 1 and 50),
  charges_granted smallint not null check (charges_granted >= 1),
  created_at timestamptz not null default now()
);

create index if not exists duplicate_melt_events_user_created_idx
  on duplicate_melt_events (user_id, created_at);
```

Clés `game_config` (lues par `readDuplicateMeltConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `DUPLICATE_MELT_ENABLED` | boolean | `true` | Interrupteur de la fonte des doublons |
| `DUPLICATE_MELT_DAILY_CAP` | number | `2` | Fontes autorisées au plus par joueur et par jour (Europe/Paris) |
| `DUPLICATE_MELT_SIZE` | number | `10` | Exemplaires éligibles consommés par fonte |

- **Règles pures.** `packages/shared/src/melt.ts` porte `MELT_SIZE = 10`,
  `MELT_DAILY_CAP_DEFAULT = 2`, `MELT_RARITIES` (les six `RARITY`, dans l'ordre),
  `isMeltRarity(value)`, `meltGroupKey`, `eligibleCounts(copiesByGroup)` et
  `selectMeltCards(cards, size)`. Un groupe est `(category, ref_code, rarity)` ; éligibles =
  somme des `max(0, copies - 1)` sur les exemplaires **libres** de chaque groupe.
- **Exemplaires libres.** Sont exclus : `user_cards.locked`, une annonce `market_listings`
  `OPEN`, un troc `trade_offers` `PENDING` (offert ou demandé), une enchère `market_auctions`
  `OPEN`, un emplacement de `tableaux` sur les quatre colonnes, et la catégorie `MONUMENT`
  (filtre préventif). Le premier exemplaire libre de chaque groupe, au sens de l'ordre
  `(acquired_at, id)`, est protégé : il n'est jamais compté ni supprimé. Les exemplaires
  éligibles sont triés globalement par `(acquired_at, id)` et les `DUPLICATE_MELT_SIZE` plus
  anciens sont consommés.
- **Fonte transactionnelle.** `meltDuplicates` verrouille `"user"` (`FOR UPDATE`), lit la
  configuration stricte, refuse si désactivée (`503 DUPLICATE_MELT_DISABLED`), valide la rareté
  (`422 MELT_INVALID_RARITY`), compte les événements du joueur dans la journée civile
  `Europe/Paris` courante (`parisDayKey` + bornes `timestamptz` calculées par PostgreSQL) et
  refuse au plafond (`409 MELT_DAILY_CAP`). Il verrouille ensuite les exemplaires libres de la
  rareté (`SELECT … FOR UPDATE`), sélectionne les exemplaires à consommer, refuse s'il en manque
  (`409 MELT_NOT_ENOUGH` avec `{ eligible, required }`), supprime les ids retenus
  (`deleteFrom('user_cards')`), insère `duplicate_melt_events` (`cards_consumed = size`,
  `charges_granted = 1`, `created_at = now`) et crédite une charge bonus via
  `creditBonusCharges` (upsert de `user_scratch_charges` si la ligne manque). Il rend
  `{ melted, rarity, chargesGranted, remainingEligible, remainingToday }`.
- **Lecture et désactivation.** `GET /api/v1/atelier/melt` rend
  `{ enabled, dailyCap, usedToday, remainingToday, rarities }` ; `rarities` liste les six
  `RARITY` dans l'ordre, chacune `{ rarity, eligible, required, canMelt }` avec
  `required = DUPLICATE_MELT_SIZE` et `canMelt = eligible >= required && remainingToday > 0`.
  Si `DUPLICATE_MELT_ENABLED` est faux, `GET` rend
  `{ enabled: false, dailyCap, usedToday: 0, remainingToday: 0, rarities: [] }` et `POST`
  répond `503 DUPLICATE_MELT_DISABLED` sans écriture. Les invités sont refusés par la garde
  `403 GUEST_REGISTRATION_REQUIRED` existante.

### 4.27 Monuments / Patrimoine (migration `0042`)

> **Statut : Migrée (2026-12-15).** `0042_monuments` applique ce DDL, élargit le `CHECK` de
> `user_cards.category` à `MONUMENT`, étend `orphan_user_cards()` et protège `ref_monuments` d'un
> `TRUNCATE` cité. Son `up` est rejouable (`create table if not exists`, `on conflict … do nothing`,
> `drop constraint if exists` / `drop trigger if exists` avant recréation) et son `down` symétrique.
> Numérotation : le plan nommait cette fiche §4.26, déjà pris par la fonte des doublons (`0041`).

```sql
create table if not exists ref_monuments (
  code text primary key,
  nom text not null,
  code_departement text not null,
  code_region text not null,
  description text not null,
  rarete text not null check (
    rarete in ('COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE')
  ),
  score_base integer not null check (score_base > 0),
  edition text,
  image_url text,
  image_credit text,
  available_from timestamptz,
  available_to timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists user_patrimoine (
  user_id text primary key references "user" ("id") on delete cascade,
  fragments integer not null default 0 check (fragments >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists user_patrimoine_grants (
  user_id text not null references "user" ("id") on delete cascade,
  day date not null,
  source text not null check (source in ('QUESTS', 'CHALLENGE')),
  created_at timestamptz not null default now(),
  primary key (user_id, day, source)
);
```

`0042_monuments` remplace aussi le `CHECK` `user_cards_source_check` (posé par `0018`) pour y
ajouter la source `'BASE'` (`'TICKET' | 'MARKET' | 'REWARD' | 'CRAFT' | 'BASE'`) : une carte de
monument issue de l'ouverture d'un carnet porte `kind = 'BASE'` et `source = 'BASE'`. Le `down`
restaure les quatre sources historiques.

Clés `game_config` (lues par `readMonumentsConfig`, sans défaut silencieux) :

| Clé | Type | Valeur | Rôle |
| :--- | :--- | ---: | :--- |
| `MONUMENTS_ENABLED` | boolean | `true` | Interrupteur du Patrimoine et des ouvertures de carnet |
| `MONUMENTS_DRAW_FRAGMENTS` | number | `5` | Fragments de patrimoine consommés par ouverture de carnet |

- **Semis.** `packages/db/src/seed/monuments.ts` porte exactement 24 monuments couvrant les 18
  régions (métropole et cinq DROM), `score_base = EDITION_SCORE[rarete]`, `image_url` et
  `image_credit` nuls. Quatre monuments portent `edition = 'Édition 2026'` avec
  `available_from = '2026-01-01T00:00:00Z'` et `available_to = '2027-01-01T00:00:00Z'` :
  `tour-eiffel`, `basilique-fourviere` (quatrième édition ajoutée pour tenir le critère des quatre
  éditions), `mont-saint-michel`, `pont-du-gard`. La migration les insère avec
  `on conflict (code) do nothing`.
- **Règles pures.** `packages/shared/src/monuments.ts` porte `MONUMENT_RARITIES` (les six `RARITY`),
  `MONUMENT_SCORE = EDITION_SCORE`, `isMonumentAvailable(monument, now)` (bornes incluses, `null` =
  toujours actif), `PATRIMOINE_FRAGMENT_SOURCES = ['QUESTS', 'CHALLENGE']`,
  `MONUMENTS_DRAW_FRAGMENTS_DEFAULT = 5` et `fragmentsAfterDraw(fragments, drawCost)`. Le type
  d'affichage `DisplayCategory = Category | 'MONUMENT'` et le garde `isMonument` vivent dans
  `packages/shared/src/display-category.ts` ; `CATEGORY` reste les quatre catégories de jeu.
- **Intégrité (`0042`).** `orphan_user_cards()` reçoit la branche
  `uc.category = 'MONUMENT'` comparée à `ref_monuments.code` (les quatre branches historiques,
  comparateur numérique de rue compris, sont conservées mot pour mot). Le trigger
  `ref_monuments_truncate_guard` réutilise `ref_truncate_guard('MONUMENT')` : un `TRUNCATE` de
  `ref_monuments` cité par une carte lève `23503`. Aucune contrainte `CHECK` de catégorie d'une
  autre table n'est relâchée : `ref_chroniques` garde ses trois types, le Tableau, le marché, le
  troc, les enchères, l'Atelier et les souhaits restent sur les quatre catégories de jeu et
  refusent `MONUMENT` par leur code métier.
- **Service et routes livrés en 5a-2.** `apps/api/src/services/monuments.ts` porte
  `getMonumentsState` (catalogue complet projeté même désactivé, fragments, coût), `grantPatrimoineFragment`
  (insert idempotent `user_patrimoine_grants` puis incrément de `user_patrimoine`, branché sur les
  quêtes complètes `QUESTS` et sur le défi du jour 3/3 `CHALLENGE`), `loadActiveMonuments` et
  `drawMonument` (transaction, `FOR UPDATE`, fenêtre active, tirage uniforme, carte `MONUMENT`
  `kind = 'BASE'`, `source = 'BASE'`). `apps/api/src/routes/monuments.ts` expose `GET /monuments` et
  `POST /monuments/draw` sous le groupe protégé.
- **Comportement refusé.** `drawCard` refuse `MONUMENT`
  (`422 MONUMENT_NOT_DRAWABLE`), `POST /tableaux` le refuse par slot (`400 INVALID_CARD_SET`),
  `POST /atelier/craft` (`409 MONUMENT_NOT_CRAFTABLE`), `POST /market/listings`,
  `POST /trades`, `POST /market/auctions` (`409 MONUMENT_NOT_TRADEABLE`) ; la fonte exclut déjà
  `MONUMENT` par filtre préventif.

### 4.28 Passeport du cartographe et commune de cœur (migration `0044`)

> **Statut : Migrée (2026-12-16).** `0044_passport` applique ce DDL. Son `up` est rejouable
> (`create table if not exists`, `create index if not exists`, `add column if not exists`) et son
> `down` est symétrique. Numérotation : le plan nommait cette fiche §4.27, déjà pris par les
> Monuments (`0042`), et la migration `0043_p1_schema_catchup` était déjà livrée après `0042` ;
> la migration de cette phase est donc `0044_passport`.

```sql
create table if not exists travel_entries (
  user_id text not null references "user" ("id") on delete cascade,
  code_insee text not null,
  visited_on date not null,
  note text null check (char_length(note) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, code_insee)
);

create index if not exists travel_entries_user_visited_idx
  on travel_entries (user_id, visited_on);

alter table user_profiles
  add column if not exists commune_coeur_code text null;
```

- **`travel_entries`.** Une seule étape par commune et par joueur (`primary key (user_id,
  code_insee)`), l'upsert remplaçant `visited_on`, `note` et `updated_at`. La suppression du
  compte emporte les étapes par `on delete cascade`. Aucune entrée n'est exposée par une route
  publique : la lecture et l'écriture passent par `/api/v1/passport` sous session enregistrée.
- **`user_profiles.commune_coeur_code`.** Commune de cœur facultative, sans clé étrangère : la
  validation contre `ref_communes` est faite par le service (`404 PASSPORT_COMMUNE_NOT_FOUND`
  pour un code inconnu, `null` pour retirer). L'upsert de `PUT /profile/commune-coeur` conserve
  `bio`, `profile_public` et `title` et met à jour `updated_at`.
- **Règles pures.** `packages/shared/src/passport.ts` porte `PASSPORT_MAX_ENTRIES = 200`,
  `PASSPORT_NOTE_MAX = 280`, `parisDateString(now)` (jour civil `Europe/Paris`), la validation
  de date ISO réelle non future `passportDateProblem(value, now)`, la normalisation de note
  `normalizePassportNote(note)` et `computePassportStats(entries)` (communes, départements et
  régions distincts).
- **Service et routes.** `apps/api/src/services/passport.ts` porte `listPassport`,
  `upsertEntry` (transaction, validation commune/date/note, limite 200 → `409
  PASSPORT_LIMIT_REACHED` seulement pour une nouvelle commune), `deleteEntry`, `setCommuneCoeur`
  et `getCommuneCoeur`. `apps/api/src/routes/passport.ts` expose `GET /api/v1/passport`,
  `POST /api/v1/passport/entries` et `DELETE /api/v1/passport/entries/:codeInsee` ; `PUT
  /api/v1/profile/commune-coeur` vit dans `routes/profile.ts`. `GET /api/v1/players/:id` expose
  `communeCoeur` uniquement après la garde de vitrine publique/privée/bloquée existante.

### 4.29 Albums personnalisés, vitrine épinglée et cadres gagnables (migration `0045`)

> **Statut : Migrée (2026-12-16).** `0045_albums_vitrine` applique ce DDL. Son `up` est rejouable
> (`create table if not exists`, `create index if not exists`, `add column if not exists`) et son
> `down` est symétrique. Numérotation : le plan nommait cette fiche §4.28 et la migration `0044`,
> déjà pris par le Passeport (`0044_passport`) ; la migration de cette phase est donc
> `0045_albums_vitrine`.

```sql
create table if not exists user_albums (
  id bigserial primary key,
  user_id text not null references "user" ("id") on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists user_albums_user_idx on user_albums (user_id);

create table if not exists user_album_entries (
  album_id bigint not null references user_albums (id) on delete cascade,
  category text not null,
  ref_code text not null,
  added_at timestamptz not null default now(),
  primary key (album_id, category, ref_code)
);

create table if not exists user_pinned_cards (
  user_id text not null references "user" ("id") on delete cascade,
  position smallint not null check (position between 1 and 5),
  user_card_id uuid not null references user_cards (id) on delete cascade,
  primary key (user_id, position),
  unique (user_id, user_card_id)
);

alter table user_profiles
  add column if not exists frame text null;
```

- **`user_albums`.** Cinq albums privés au plus par joueur, nom unique par joueur (après `trim`)
  de 1 à 60 caractères. La suppression du compte emporte les albums par `on delete cascade`.
- **`user_album_entries`.** Au plus 50 entrées par album (`ALBUM_MAX_ENTRIES`), une seule par
  `(album_id, category, ref_code)`. `category` accueille les quatre catégories de jeu et
  `MONUMENT` ; aucune contrainte stricte n'est posée côté base, la validation de la référence et
  de la catégorie est faite par le service. La suppression de l'album emporte ses entrées.
- **`user_pinned_cards`.** Au plus 5 cartes épinglées par joueur, positions 1 à 5 contiguës. La
  carte épinglée appartient au joueur (`user_cards.id`, de type `uuid` en base et `string` côté
  Kysely) et disparaît par cascade avec la carte ou le compte. Aucune position n'est réutilisée
  hors du remplacement complet opéré par `setPins`.
- **`user_profiles.frame`.** Clé d'un cadre débloqué (`CUIVRE`, `ARGENT`, `OR`) ou `null`. La clé
  n'est jamais validée par une contrainte SQL : `isKnownFrame` et `isFrameUnlocked` côté service
  font foi.
- **Règles pures.** `packages/shared/src/albums.ts` porte `ALBUM_MAX_COUNT = 5`,
  `ALBUM_MAX_ENTRIES = 50`, `ALBUM_NAME_MAX = 60`, `ALBUM_CATEGORIES` (inclut `MONUMENT`),
  `isAlbumCategory` et `normalizeAlbumName`. `packages/shared/src/cosmetics.ts` porte
  `PROFILE_FRAMES` (trois cadres gagnables par seuil de cartes distinctes : 100, 1 000, 5 000),
  `isKnownFrame`, `isFrameUnlocked` et `unlockedFrames`. Aucun cadre n'est achetable.
- **Service et routes.** `apps/api/src/services/albums.ts` porte `listAlbums`, `getAlbum`,
  `createAlbum`, `renameAlbum`, `deleteAlbum`, `addEntry`, `removeEntry`, `setPins`, `setFrame`,
  `listPinnedCards` et `getUserFrame`. `apps/api/src/routes/albums.ts` expose
  `GET/POST /api/v1/albums`, `GET/PATCH/DELETE /api/v1/albums/:id`,
  `POST /api/v1/albums/:id/entries` et `DELETE /api/v1/albums/:id/entries/:category/:refCode`.
  `PUT /api/v1/profile/pins` et `PUT /api/v1/profile/frame` vivent dans `routes/profile.ts`.
  `GET /api/v1/profile` et `GET /api/v1/players/:id` exposent `pins` (ordonnés) et `frame`, la
  vitrine publique seulement après la garde de visibilité existante.

---

## 5. Schéma des référentiels (import Open Data)

```sql
create table ref_regions (
  code text primary key,
  nom text not null,
  geom jsonb,
  blason_url text,
  contour_url text,
  blason_credit text,
  path_d text,
  view_box text not null default '0 0 1000 1000'
);

create table ref_departements (
  code text primary key,
  nom text not null,
  code_region text not null references ref_regions (code),
  population integer not null default 0,
  geom jsonb,
  blason_url text,
  contour_url text,
  blason_credit text,
  path_d text,
  view_box text not null default '0 0 1000 1000'
);

create index ref_departements_region_idx on ref_departements (code_region);

create table ref_communes (
  code_insee text primary key,
  nom text not null,
  code_departement text not null references ref_departements (code),
  code_region text not null references ref_regions (code),
  population integer not null check (population >= 0),
  latitude double precision,
  longitude double precision,
  rarete text not null check (
    rarete in ('COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE')
  ),
  score_base integer not null check (score_base >= 0),
  draw_bucket smallint not null default 0,
  geom jsonb,
  blason_url text,
  contour_url text,
  blason_credit text,
  path_d text,
  view_box text not null default '0 0 1000 1000',
  code_postal text
);

create index ref_communes_rarete_bucket_idx on ref_communes (rarete, draw_bucket);
create index ref_communes_departement_idx on ref_communes (code_departement);
create index ref_communes_code_postal_idx on ref_communes (code_postal);

create table ref_odonymes (
  id bigserial primary key,
  nom_normalise text not null unique,
  nom_affichage text not null,
  nb_communes integer not null check (nb_communes >= 1),
  rarete text not null check (
    rarete in ('COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE', 'LEGENDAIRE', 'MYTHIQUE')
  ),
  score_base integer not null check (score_base >= 0),
  draw_bucket smallint not null default 0
);

create index ref_odonymes_rarete_bucket_idx on ref_odonymes (rarete, draw_bucket);

create table commune_odonymes (
  code_insee text not null references ref_communes (code_insee) on delete cascade,
  odonyme_id bigint not null references ref_odonymes (id) on delete cascade,
  primary key (code_insee, odonyme_id)
);

create index commune_odonymes_odonyme_idx on commune_odonymes (odonyme_id);
```

**`nb_communes` compte des communes, jamais des arrondissements.** Paris, Lyon et Marseille
publient leurs adresses par arrondissement dans la BAN ; l'import replie ces codes sur leur
commune racine (`resolveCommuneCode`, §4.7 de `.docs/01-architecture.md`) avant de remplir
`commune_odonymes` et de calculer `nb_communes` — sans quoi un nom de voie porté par les neuf
arrondissements de Lyon compterait `9` au lieu de `1`.

`blason_url` et `contour_url` sont des chemins relatifs servis par l'API sous `/blasons/...`
(`/blasons/communes/{code}.svg`, `/blasons/contours/communes/{code}.svg`) ; `NULL` quand aucune
image n'a pu être importée. `blason_credit` est l'attribution obligatoire au format
`<licence> · <auteur> · Wikimedia Commons`, `NULL` quand aucun blason n'est associé. Les trois
colonnes sont nullable : Wikidata ne référence pas de blason pour toutes les entités, et
`contour_url` n'est rempli que pour les communes sans armoiries (repli géographique IGN).

`path_d` est le tracé SVG de l'entité, **dérivé de `geom`** et écrit une seule fois au moment de
l'import ; il n'est **jamais** calculé au runtime, ni côté API ni côté navigateur. `NULL` quand
la géométrie est absente, invalide, ou hors du `viewBox` métropolitain. Le contrat de projection
est unique et partagé par les trois tables : **Mercator sphérique (EPSG:3857)**, `R = 6 378 137`,
cadré sur l'emprise métropolitaine lon `[−5,5 ; 9,9]` / lat `[41,2 ; 51,3]`, rendu dans le
`viewBox` **`0 0 1000 1000`** avec `y` inversé, échelle uniforme et centrage. Aucun index : la
colonne se lit par clé primaire, elle ne se filtre pas.

**`view_box` — le cadre d'affichage.** `view_box` est le `viewBox` SVG de l'entité, tel qu'il s'écrit dans l'attribut (`'0 0 1000 1000'`), donc consommable sans transformation par le composant qui le reçoit. Il porte le cadre du **groupe** auquel l'entité appartient — la région, son département et ses communes portent la **même** valeur. Un cadre par DROM (5 au total), calculé sur la bbox de l'ensemble du groupe. La métropole garde `0 0 1000 1000`, **valeur par défaut de la colonne** : les ~35 000 lignes métropolitaines ne sont jamais réécrites. `path_d` est exprimé **dans** le repère nommé par `view_box` de sa propre ligne : c'est ce qui fait qu'une commune de DROM s'assemble avec ses voisines. Il n'est **jamais** calculé au runtime (ni API ni navigateur) : il est écrit une fois, par le script de backfill `scripts/import/src/atlas-overseas.ts`.

**`code_postal` — le code principal, un seul.** `ref_communes.code_postal` porte **un** code à cinq
chiffres, jamais un tableau : `geo.api.gouv.fr` publie `codesPostaux` en tableau et n'en désigne
aucun comme principal, donc le produit retient le **premier code à cinq chiffres non vide** de ce
tableau, dans l'ordre de la source (règle pure `principalPostalCode` de
`packages/shared/src/postal.ts`). La colonne est **nullable et sans défaut** : une commune dont la
source ne publie aucun code postal n'en a pas, et un code postal n'est pas une clé — une commune
peut en avoir porté un autre. L'index `ref_communes_code_postal_idx` sert le tri, pas une
contrainte d'unicité. La valeur est écrite par l'import — y compris par le `do update set` du mode
`--merge`, sinon un réimport ne remplirait jamais les lignes existantes.

### 5.1 Intégrité du référentiel (migration `0014_ref_integrity`)

```sql
create or replace function ref_truncate_guard() returns trigger
language plpgsql as $$
declare cited bigint;
begin
  execute format('select count(*) from user_cards where category = %L', TG_ARGV[0]) into cited;
  if cited > 0 then
    raise exception 'la table % est citée par % carte(s) : un réimport ne peut pas la vider',
      TG_TABLE_NAME, cited
      using errcode = 'foreign_key_violation';
  end if;
  return null;
end $$;

create trigger ref_truncate_guard           before truncate on ref_regions      for each statement execute function ref_truncate_guard('REGION');
create trigger ref_departements_truncate_guard before truncate on ref_departements for each statement execute function ref_truncate_guard('DEPARTEMENT');
create trigger ref_communes_truncate_guard     before truncate on ref_communes     for each statement execute function ref_truncate_guard('COMMUNE');

create or replace function orphan_user_cards()
returns table (id uuid, user_id text, category text, ref_code text)
language sql stable as $$
  select uc.id, uc.user_id, uc.category::text, uc.ref_code
  from user_cards uc
  where (uc.category = 'REGION'      and not exists (select 1 from ref_regions      r where r.code      = uc.ref_code))
     or (uc.category = 'DEPARTEMENT' and not exists (select 1 from ref_departements d where d.code      = uc.ref_code))
     or (uc.category = 'COMMUNE'     and not exists (select 1 from ref_communes     c where c.code_insee = uc.ref_code))
     or (uc.category = 'RUE'         and case
           when uc.ref_code ~ '^[0-9]{1,18}$'
             then not exists (select 1 from ref_odonymes o where o.id = uc.ref_code::bigint)
           else true
         end)
$$;
```

- **Aucune colonne, aucun index, aucune table n'est ajouté** par cette migration : elle ne pose
  que deux fonctions et trois triggers.
- **`TRUNCATE` est refusé dès qu'une carte cite la table** (`23503`), pour `ref_regions`,
  `ref_departements` et `ref_communes`. C'est le chemin destructeur qui a produit BUG-002.
  **`ref_odonymes` n'est pas gardée** : deux cas gelés de `tickets.spec.ts` vident
  volontairement `commune_odonymes` et `ref_odonymes` pour éprouver la robustesse du tirage, et
  une garde les rendrait rouges ; les cartes de rue restent protégées par l'élagage `--merge`.
  `DELETE` reste permis partout, parce que les `afterAll` de `packages/spec` suppriment les
  `ref_*` avant `"user"` et qu'une garde sur `DELETE` ferait échouer chaque nettoyage de la
  suite gelée.
- **`orphan_user_cards()` ne répare rien**, elle nomme le dégât : jusqu'ici
  `routes/cards.ts` résolvait le nom par `noms.get(...) ?? ''` et une carte sans référentiel
  s'affichait simplement sans nom, sans que rien ne puisse la compter.
  **Le comparateur de rue est numérique depuis `0024_orphan_scan`** : `o.id::text = uc.ref_code`
  convertissait le côté référentiel en texte et interdisait la clé primaire de `ref_odonymes`,
  soit 25,5 s sur un référentiel réel de 1 017 779 odonymes ; `o.id = uc.ref_code::bigint`, gardé
  par un `case` sur `^[0-9]{1,18}$`, rend le parcours indexé sans qu'une référence non numérique
  cesse d'être signalée comme orpheline.
- **Une clé étrangère `(category, ref_code)` et un `CHECK` sur `ref_regions.code` ont été
  écartés**, et pas par confort : `achievements.spec.ts` insère une carte `COMMUNE` sans aucun
  référentiel semé, cinq autres fichiers de spec sèment des régions aux codes `<préfixe>-R1`, le
  banc sème `E2E-R1`, et leurs nettoyages suppriment les `ref_*` avant `"user"`. Une FK ou un
  `CHECK` de table rejetterait ces fixtures, que cette phase n'a pas le droit de réécrire. La
  validation du code de région vit donc à la frontière que BUG-003 propose lui-même :
  `scripts/import` refuse un code hors des dix-huit codes officiels **avant** la première
  écriture (`REFERENCE_CODE_INVALID`), via `isFrenchRegionCode` de `packages/shared`.
- **Extension `0042_monuments`.** La même fonction `orphan_user_cards()` est remplacée par
  `0042` pour couvrir `ref_monuments.code` côté catégorie `MONUMENT`, et `ref_monuments` reçoit le
  trigger `ref_monuments_truncate_guard` ; `0014` n'est pas modifiée (migration livrée immuable).
- **Réimport non destructeur.** `bun run --cwd scripts/import start --merge` remplace le
  `TRUNCATE` par un upsert (`on conflict … do update set`) suivi de
  `pruneUnreferencedReferenceRows` (`packages/db/src/reference-integrity.ts`), qui supprime une
  ligne périmée **seulement** si aucune carte ne la cite. Les colonnes d'assets (`blason_url`,
  `contour_url`, `blason_credit`) et `geom` ne sont jamais réécrites par ce chemin : elles
  appartiennent aux étapes blasons et atlas.

---

## 6. Types Kysely

Les types vivent dans **`packages/db/src/schema.ts`**, et nulle part ailleurs. Ce chapitre était leur
**copie intégrale** ; il a été retiré le 2026-12-09 parce qu'une copie ne peut que diverger — `tsc`
refuse déjà une table absente de `Database`, et Kysely n'accepte aucune colonne inventée.

Trois formes d'une même vérité, chacune avec son rôle :

| Forme | Rôle | Fait foi pour |
| :--- | :--- | :--- |
| §4 et §5 de ce document | contrat de conception, écrit **avant** la migration | décider |
| `packages/db/migrations/*` | forme exécutable, appliquée par `db:prepare` | la base |
| `packages/db/src/schema.ts` | forme typée, lue par Kysely | le compilateur |

Une règle que la copie portait et qui n'existe nulle part ailleurs est conservée ici :
`bigserial` est typé `Generated<string>`, parce que le driver `pg` rend les `int8` en chaîne. Ne pas
les convertir en `number` sans configuration explicite.

## 7. Invariants et requêtes de référence

### 7.1 Invariants

Ce que le schéma garantit déjà — index uniques partiels, `CHECK`, clés primaires, triggers de
`0014_ref_integrity` — vit dans le DDL du §4 et du §5 et n'est pas répété ici. Ne restent que les
règles qu'**aucune contrainte SQL ne peut exprimer** : transaction, ordre, idempotence, sémantique
d'un horodatage.

- **Le score d'un tableau est figé à chaque écriture** dans `tableaux.score` : `POST`, `PATCH` et
  la fonte de L'Atelier appellent `evaluateTableau` une seule fois, dans leur transaction. Aucune
  lecture ne recalcule ce total, et la période reste portée par `created_at` — une modification ou
  une fonte ne déplace pas un tableau d'une semaine à l'autre. Une fonte qui touche un tableau d'une
  semaine close réclame d'abord son règlement (`settleWeek`), donc le versement ne bouge pas.
- **Le classement hebdomadaire retient une entrée par joueur**, son meilleur tableau **éligible**
  de la semaine, ordonné `score desc, created_at asc, id asc`, en SQL, en une seule implémentation
  serveur. Le rang est la position 1..N et le navigateur ne trie jamais.
- **Le classement du jour lit l'instantané figé de `ticket_reveals`**, jamais `user_cards` :
  `card_score`, `card_ref_code`, `card_rarity`, `card_category` sont écrits au grattage, dans la
  même transaction que la révélation. Une carte fondue à L'Atelier ne retire donc pas l'entrée du
  jour ; seules les révélations antérieures à `0030` sans carte vivante restent `null` et invisibles.
- **La semaine est la semaine ISO 8601** (lundi 00:00:00.000 UTC → lundi suivant exclu) calculée
  depuis `tableaux.created_at`. Une semaine inexistante (`2027-W53`) est refusée, jamais repliée
  sur la semaine 1 de l'année suivante.
- Un achat est atomique : débit acheteur, crédit vendeur, transfert de `user_cards.user_id`, statut `SOLD`, `buyer_id`, `sold_at`.
- Les cartes verrouillées (`locked = true`) ne peuvent pas être vendues ou supprimées.
- Le plafond de charges est lu dans `game_config`, jamais écrit dans une contrainte :
  c'est un réglage de jeu, pas une migration.
- `last_regen_at` est l'instant de la dernière charge **créditée**. Il ne vaut `now()` que dans
  deux cas : le solde est au plafond (figeage), ou une charge vient d'être dépensée depuis le
  plafond (armement du compte à rebours).
- La génération d'un ticket, la dépense de la charge et le tirage forment **une seule**
  transaction, avec `SELECT … FOR UPDATE` sur la ligne de charges.
- `user_achievements (user_id, achievement_key)` est la clé d'idempotence du robinet : la ligne
  de `currency_ledger` s'écrit dans la même transaction, et une insertion en conflit ne paie pas.
- Seules les relations `ACCEPTED` comptent pour les médailles sociales.
- Un blocage interdit toute relation `PENDING` ou `ACCEPTED` entre les deux comptes.
- `currency_ledger.reason` suit la liste fermée du §4.6 ; aucun autre préfixe n'est écrit.
- Un rejeu `PURCHASE:<id>` n'écrit qu'une ligne : l'index partiel `currency_ledger_purchase_uniq`
  porte l'idempotence, et une insertion en conflit ne paie pas.
- **`path_d` n'est jamais calculé au runtime.** Il est dérivé de `geom` une seule fois, à l'import,
  et se lit ensuite tel quel : ni l'API ni le navigateur ne projettent ni ne simplifient une
  géométrie.
- **Une entité d'outre-mer porte `path_d = NULL`.** La règle est géométrique, pas une liste de
  codes : le `viewBox` partagé est métropolitain, donc une géométrie dont la bbox est disjointe de
  `[0, 1000]²` est classée `out_of_viewbox` et ne rend aucun tracé.
- **Un élagage de référentiel ne supprime jamais une ligne citée.** `--merge` élague une ligne
  périmée seulement si aucune carte ne la cite ; une ligne conservée pour cette raison est
  comptée dans `PruneResult.preserved`.
- **À l'import, un code de région hors des dix-huit codes officiels est refusé avant toute
  écriture** (`REFERENCE_CODE_INVALID`), et `isFrenchRegionCode` de `packages/shared` est la
  seule autorité sur cette liste.
- **L'unicité `(user_id, dedupe_key)` porte l'idempotence des notifications** : l'émission écrit
  `on conflict do nothing`, et deux émissions simultanées du même événement n'écrivent qu'une
  ligne. Aucune vérification « lire puis insérer » ne tient ce rôle.
- **`notifications.read_at` n'est jamais dans le futur** : une notification se marque lue, elle ne
  se marque pas « à lire plus tard ». Un `read_at` postérieur à `now()` est un défaut d'écriture,
  pas un état.
- **Le balayage à 90 jours ne supprime que les lignes plus anciennes que la rétention, et jamais
  celles d'un autre compte** : `delete … where user_id = ? and created_at < now() - interval
  '90 days'` s'exécute à la lecture de la salle, sans ordonnanceur.
- **Le quota de poussée est porté par `push_subscriptions.last_sent_on`**, jamais par un cache
  mémoire : un redémarrage de l'API ne peut pas doubler l'envoi. Il est écrit **au moment d'un
  envoi tenté** — accepté ou refusé —, ce qui borne à un par jour les réessais sur un abonnement
  durablement cassé.
- **Le même instant de régénération n'est jamais annoncé deux fois** :
  `last_notified_charge_at` retient l'instant annoncé, et un échec d'envoi ne le consomme pas.
- **Les heures calmes reportent, elles ne consomment rien.** La décision ne lit que des données,
  et l'écriture du quota n'a lieu qu'après une tentative : une plage calme laisse
  `last_sent_on` intact et l'envoi part à la première heure autorisée.
- **Un désabonnement supprime la ligne de `push_subscriptions` et laisse `push_preferences`
  intacte** : réactiver la sonnette ne remet pas les heures calmes par défaut.
- **Un `404` ou un `410` du service de push supprime la ligne.** Tout autre échec la conserve.
- `view_box` appartient au **groupe** (le DROM) et se recopie à l'identique sur la région, son département et ses communes ; un `view_box` dérivé par entité empêcherait les communes de s'assembler.
- Toute ligne métropolitaine garde `view_box = '0 0 1000 1000'` ; le backfill d'outre-mer ne l'écrit jamais.
- `path_d` est exprimé dans le repère de `view_box` de sa ligne, et n'est jamais recalculé au runtime.
- **La couronne d'une composition est personnelle** : `tableau_compositions` est clé par
  `(user_id, signature)`. Deux joueurs sur la même composition sont deux lignes indépendantes,
  tous deux éligibles ; aucune lecture ne mélange les joueurs, et supprimer le tableau ne libère
  pas sa couronne.
- **Une entrée par joueur au classement**, à la semaine comme au jour : la déduplication précède le
  rang, et un joueur ne peut pas occuper deux places avec deux tableaux ou deux cartes.
- **Le jour affiche tous les joueurs, mais seuls les ex æquo du sommet sont payés.** L'onglet
  « Le Jour » rend tous les joueurs ayant gratté le jour UTC, chacun avec sa meilleure carte, triés
  par score décroissant et sans plafond ; le rang est un rang de compétition, affiché `#N` à côté du
  nom.
  Le règlement, lui, ne retient que les ex æquo du sommet (`DayCollection.winners`) : ils touchent
  chacun `PALMARES_DAILY_ECUS` en entier et reçoivent l'or, et il n'existe ni rang 2 ni rang 3
  quotidiens. Le joueur moins bien classé est visible sans jamais être récompensé.
- **`palmares_settlements.winners` est la source unique des archives publiques.** La route
  d'archive lit la ligne réglée et ne recalcule rien : une ligne absente vaut `404`, et
  `settled_at` porte le `lastmod` du sitemap. Le JSON ne conserve que
  `{ rank, userId, tableauId | cardId, score }` ; le pseudo, les cartes et le badge se joignent
  à la lecture.
- **Le badge est unique par `(user_id, period_kind, period_label)`** : la clé primaire porte
  l'idempotence du trophée, et un règlement rejoué ne frappe pas deux fois.
- **Le règlement d'une période est idempotent** : l'insertion de `palmares_settlements`
  `(period_kind, period_label)` en `on conflict do nothing` ferme la période, et
  `currency_ledger_palmares_uniq` garantit qu'une prime n'est écrite qu'une fois.
- **Le seau bonus n'a aucun plafond et ne se régénère jamais** : `bonus_charges` est consommé avant
  `charges`, il ne participe pas à `nextChargeAt`, et `user_scratch_charges_empty_idx` n'indexe que
  les carnets où `charges = 0 and bonus_charges = 0` — La Sonnette ne sonne pas sur un carnet qui
  peut encore gratter.
- **Un badge survit à la suppression de son objet** : `source_tableau_id` et `source_card_id` sont
  en `on delete set null`, donc le métal et la période restent lisibles sans lien mort.
- **Un code de parrainage désigne un seul parrain, et un joueur n'en a qu'un** : `user_referral_codes`
  est clé par `user_id` et `code` est `unique`. Le code est créé paresseusement, jamais à
  l'inscription.
- **Un filleul n'a qu'un parrain** : `referrals` est clé par `referred_id`, et la réclamation est un
  `insert … on conflict do nothing`. Le premier code réclamé gagne, et `check (referred_id <>
  referrer_id)` interdit l'auto-parrainage.
- **Une invitation se réclame dans la fenêtre d'inscription** : un compte plus vieux que
  `REFERRAL_CLAIM_WINDOW_MS` ne peut plus être attribué à un parrain.
- **Un filleul est qualifié une seule fois**, à `REFERRAL_MIN_TICKETS` tickets distincts portant au
  moins une révélation ; `qualified_at` n'est écrit que sur un `update … where qualified_at is
  null`, dans la transaction de grattage.
- **La prime de parrainage est idempotente** : `rewarded_at` est écrit sous la même garde, et
  `currency_ledger_referral_uniq` sur `(user_id, reason)` pour `reason like 'REFERRAL:%'` empêche
  une seconde ligne.
- **Le plafond de parrainage est mensuel (UTC) et ne se reporte jamais** : au-delà de
  `REFERRAL_MONTHLY_CAP` filleuls rémunérés, les suivants restent qualifiés mais ne sont jamais
  payés, ni le mois suivant ni plus tard.
- **`REFERRAL_PAYOUTS_ENABLED = false` coupe écus et charges** sans retirer un acquis, et une
  période passée sous interrupteur n'est pas rattrapée.
- **La charge bonus du filleul est hors plafond et hors régénération** : elle est créditée par
  `creditBonusCharges`, dans la transaction de qualification, et se consomme avant le seau normal.

### 7.2 Tirage d'une carte d'un palier

```sql
select *
from ref_communes
where rarete = $1
order by random()
limit 1;
```

Optimisation prévue : `draw_bucket` + index `(rarete, draw_bucket)`.

### 7.3 Vérification d'une rue dans une commune

```sql
select 1
from commune_odonymes
where code_insee = $1
  and odonyme_id = $2;
```

### 7.4 Vérification d'alignement

```sql
select
  d.code_region = $region_code as region_departement,
  c.code_departement = d.code as departement_commune
from ref_departements d
join ref_communes c on c.code_departement = d.code
where d.code = $departement_code
  and c.code_insee = $commune_code;

select exists (
  select 1 from commune_odonymes
  where code_insee = $commune_code and odonyme_id = $odonyme_id
) as commune_rue;
```

---

## 8. Checklist de migration

1. Mettre à jour `.docs/02-database.md` (statut, DDL, types).
2. Créer une nouvelle migration dans `packages/db/migrations/`.
3. Enregistrer la migration dans `packages/db/src/migrator.ts`.
4. Mettre à jour `packages/db/src/schema.ts`.
5. Exécuter la migration dans le conteneur.
6. Lancer `bun run typecheck`, `bun run lint`, `bun test packages/spec`.
7. Passer le statut de la table à **Migrée** dans ce document.
8. Vérifier que chaque `up` est **rejouable** : `create table if not exists`, `create index if not exists`, `add column if not exists`, `insert … on conflict do nothing`. Test de preuve : `drop table kysely_migration; drop table kysely_migration_lock;`, puis `bun run db:migrate` deux fois de suite — les données existantes restent intactes.
