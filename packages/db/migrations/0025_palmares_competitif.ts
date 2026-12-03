import { type Kysely, sql } from 'kysely';

/**
 * Le Palmarès compétitif — le schéma du contrat §4.13 de `.docs/02-database.md`.
 *
 * **Trois tables, deux index, un second seau.** `tableau_compositions` référence `"user"` et
 * **jamais** `tableaux` : supprimer un tableau ne libère donc pas sa couronne. Sa clé primaire
 * `(user_id, signature)` rend la couronne strictement personnelle — deux joueurs sur la même
 * composition sont deux lignes indépendantes. `palmares_settlements` est la clé d'idempotence du
 * règlement : `(period_kind, period_label)`, avec le format de chaque type de période. `user_badges`
 * porte le trophée, clé `(user_id, period_kind, period_label)`, et ses deux sources sont en
 * `on delete set null` pour qu'un badge survive à la suppression de son objet.
 *
 * **`bonus_charges` est un second seau.** Il est hors plafond et hors régénération, consommé avant
 * `charges` : un gagnant déjà plein reçoit tout de même ses charges. La colonne s'ajoute en SQL brut
 * (`add column if not exists`) parce que Kysely 0.29 ne l'expose pas.
 *
 * **La Sonnette se re-prédicat.** `user_scratch_charges_empty_idx` n'indexait que `charges = 0` ; un
 * carnet vide mais porteur d'une charge bonus peut encore gratter, il ne doit donc plus sonner.
 * L'index est recréé sous `charges = 0 and bonus_charges = 0`.
 *
 * **Le grand-livre gagne son unicité de Palmarès.** `currency_ledger_palmares_uniq` est partiel sur
 * les raisons `PALMARES_*` seulement : `PURCHASE_REFUND:%` doit pouvoir s'écrire sans être bloqué
 * par un remboursement déjà enregistré.
 *
 * **Corrigendum du §4.13.** Le contrat écrit `where reason like 'PALMARES:%'`, alors que le même
 * document §4.6 fixe les deux raisons à `PALMARES_WEEK:<YYYY-Www>` et `PALMARES_DAY:<YYYY-MM-DD>` :
 * `'PALMARES_WEEK:2099-W12' like 'PALMARES:%'` vaut **false** en PostgreSQL (le neuvième caractère
 * est `_`, pas `:`). L'index contractuel n'aurait donc jamais rien contraint, et l'idempotence du
 * règlement qu'il est censé porter serait restée décorative. Le prédicat est donc construit sur le
 * préfixe réel, `PALMARES\_%` (échappement du `_`), qui couvre les deux raisons et exclut les
 * remboursements. L'@signature et la clé restent celles du contrat ; seul le prédicat est corrigé,
 * et l'écart est consigné dans `review.md` et `journal.md` de la session.
 *
 * **Le barème vit en base**, jamais dans `packages/shared` : un concours se règle sans migration.
 * Les neuf clés sont insérées en `on conflict (key) do nothing`, donc un rejeu ne réécrit aucune
 * valeur déjà réglée par l'exploitant.
 *
 * **Rejouable** (§1 règle 8) : `create table if not exists`, `create index if not exists`,
 * `add column if not exists`, `drop index if exists`, `insert … on conflict do nothing`. Le seul
 * couple non déclaratif est `drop index` + recréation, idempotent dans son effet, et la spec appelle
 * `up` deux fois pour le prouver.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Le registre des compositions, PAR JOUEUR. Référence "user", jamais tableaux.
  await sql`
    create table if not exists tableau_compositions (
      user_id text not null references "user" ("id") on delete cascade,
      signature text not null,
      composition jsonb not null,
      first_submitted_at timestamptz not null default now(),
      last_submitted_at timestamptz not null default now(),
      last_crowned_period text,
      primary key (user_id, signature),
      check (
        last_crowned_period is null
        or last_crowned_period ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'
      )
    )
  `.execute(db);

  await sql`
    create index if not exists tableau_compositions_prune_idx
      on tableau_compositions (last_submitted_at)
  `.execute(db);

  // 2. L'idempotence du règlement, et le palmarès des périodes closes.
  await sql`
    create table if not exists palmares_settlements (
      period_kind text not null check (period_kind in ('WEEK', 'DAY')),
      period_label text not null,
      settled_at timestamptz not null default now(),
      winners jsonb not null,
      primary key (period_kind, period_label),
      check (
        (period_kind = 'WEEK'
          and period_label ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$')
        or (period_kind = 'DAY'
          and period_label ~ '^[0-9]{4}-(0[1-9]|1[0-2])-([0-2][0-9]|3[01])$')
      )
    )
  `.execute(db);

  // 3. Un badge par joueur et par période : la clé EST l'idempotence du trophée.
  await sql`
    create table if not exists user_badges (
      user_id text not null references "user" ("id") on delete cascade,
      period_kind text not null check (period_kind in ('WEEK', 'DAY')),
      period_label text not null,
      badge_key text not null check (badge_key in ('OR', 'ARGENT', 'BRONZE')),
      source_tableau_id uuid references tableaux (id) on delete set null,
      source_card_id uuid references user_cards (id) on delete set null,
      earned_at timestamptz not null default now(),
      primary key (user_id, period_kind, period_label)
    )
  `.execute(db);

  await sql`
    create index if not exists user_badges_user_idx
      on user_badges (user_id, earned_at desc)
  `.execute(db);

  // 4. Le classement quotidien lit les révélations, jamais `user_cards.acquired_at` : un achat au
  //    marché transfère la carte sans réécrire la révélation, qui seule nomme l'auteur du grattage.
  await sql`
    create index if not exists ticket_reveals_revealed_at_idx
      on ticket_reveals (revealed_at) include (card_user_id, ticket_id)
  `.execute(db);

  // 5. Le second seau : hors plafond, hors régénération, consommé en premier.
  await sql`
    alter table user_scratch_charges
      add column if not exists bonus_charges smallint not null default 0
      check (bonus_charges >= 0)
  `.execute(db);

  // 6. La Sonnette ne sonne plus sur un carnet qui peut encore gratter.
  await sql`drop index if exists user_scratch_charges_empty_idx`.execute(db);
  await sql`
    create index if not exists user_scratch_charges_empty_idx
      on user_scratch_charges (last_regen_at)
      where charges = 0 and bonus_charges = 0
  `.execute(db);

  // 7. L'unicité du paiement, sur le modèle de `currency_ledger_purchase_uniq`, sans couvrir les
  //    remboursements. Prédicat corrigé sur le préfixe réel des raisons (§4.6) : `PALMARES:%` ne
  //    matcherait jamais `PALMARES_WEEK:…`. `drop … if exists` rend le rejeu auto-réparateur.
  await sql`drop index if exists currency_ledger_palmares_uniq`.execute(db);
  await sql`
    create unique index if not exists currency_ledger_palmares_uniq
      on currency_ledger (user_id, reason)
      where reason like 'PALMARES\\_%'
  `.execute(db);

  // 8. Le barème, exactement les valeurs du §4.1. Un rejeu ne réécrit rien.
  await sql`
    insert into game_config (key, value) values
      ('PALMARES_PAYOUTS_ENABLED', 'true'::jsonb),
      ('PALMARES_WEEKLY_ECUS_1', '60'::jsonb),
      ('PALMARES_WEEKLY_ECUS_2', '30'::jsonb),
      ('PALMARES_WEEKLY_ECUS_3', '10'::jsonb),
      ('PALMARES_WEEKLY_CHARGES_1', '3'::jsonb),
      ('PALMARES_WEEKLY_CHARGES_2', '1'::jsonb),
      ('PALMARES_DAILY_ECUS', '10'::jsonb),
      ('PALMARES_MIN_ENTRIES', '3'::jsonb),
      ('PALMARES_COMPOSITION_LOCK_WEEKS', '2'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

/**
 * `down` défait exactement ce que `up` a posé, dans l'ordre inverse, et ne réécrit aucune ligne
 * préexistante : il retire les clés qu'il connaît, rend l'index de La Sonnette à son prédicat
 * d'origine (`charges = 0`) et supprime les trois tables.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config
    where key in (
      'PALMARES_PAYOUTS_ENABLED',
      'PALMARES_WEEKLY_ECUS_1',
      'PALMARES_WEEKLY_ECUS_2',
      'PALMARES_WEEKLY_ECUS_3',
      'PALMARES_WEEKLY_CHARGES_1',
      'PALMARES_WEEKLY_CHARGES_2',
      'PALMARES_DAILY_ECUS',
      'PALMARES_MIN_ENTRIES',
      'PALMARES_COMPOSITION_LOCK_WEEKS'
    )
  `.execute(db);

  await sql`drop index if exists currency_ledger_palmares_uniq`.execute(db);
  await sql`alter table user_scratch_charges drop column if exists bonus_charges`.execute(db);
  await sql`drop index if exists ticket_reveals_revealed_at_idx`.execute(db);
  await sql`drop table if exists user_badges`.execute(db);
  await sql`drop table if exists palmares_settlements`.execute(db);
  await sql`drop table if exists tableau_compositions`.execute(db);

  await sql`drop index if exists user_scratch_charges_empty_idx`.execute(db);
  await sql`
    create index if not exists user_scratch_charges_empty_idx
      on user_scratch_charges (last_regen_at)
      where charges = 0
  `.execute(db);
}
