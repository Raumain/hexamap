import { type Kysely, sql } from 'kysely';

/**
 * Le parrainage — le schéma du contrat §4.14 de `.docs/02-database.md`.
 *
 * **Un code par joueur, jamais deux.** `user_referral_codes` est clé par `user_id` et `code` est
 * `unique` : un code désigne exactement un parrain. Le `CHECK` fige l'alphabet du §4.14, trente-deux
 * caractères sans `l`, `o`, `0` ni `1`, sur dix caractères.
 *
 * **Un filleul n'a qu'un parrain.** `referrals` est clé par `referred_id` : la réclamation est un
 * `insert … on conflict do nothing`, donc un second code saisi plus tard ne réécrit pas l'attribution.
 * `rewarded_at` porte l'idempotence de la prime et `qualified_at` le fait de la qualification.
 *
 * **Le grand-livre gagne son unicité de parrainage.** `currency_ledger_referral_uniq` est partiel sur
 * les raisons `REFERRAL:%` seulement : les autres motifs restent libres.
 *
 * **Le barème vit en base**, jamais dans `packages/shared` : les six clés `REFERRAL_*` sont insérées
 * en `on conflict (key) do nothing`, donc un rejeu ne réécrit aucune valeur déjà réglée.
 *
 * **Rejouable** (§1 règle 8) : `create table if not exists`, `create index if not exists`,
 * `insert … on conflict do nothing`. La spec appelle `up` deux fois pour le prouver.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Le code de partage, un par joueur, créé paresseusement.
  await sql`
    create table if not exists user_referral_codes (
      user_id text primary key references "user" ("id") on delete cascade,
      code text not null unique,
      created_at timestamptz not null default now(),
      check (code ~ '^[a-km-np-z2-9]{10}$')
    )
  `.execute(db);

  // 2. L'attribution d'un filleul à son parrain, une seule fois.
  await sql`
    create table if not exists referrals (
      referred_id text primary key references "user" ("id") on delete cascade,
      referrer_id text not null references "user" ("id") on delete cascade,
      code text not null,
      created_at timestamptz not null default now(),
      qualified_at timestamptz,
      rewarded_at timestamptz,
      check (referred_id <> referrer_id)
    )
  `.execute(db);

  await sql`
    create index if not exists referrals_referrer_idx
      on referrals (referrer_id, created_at desc)
  `.execute(db);

  await sql`
    create index if not exists referrals_referrer_rewarded_idx
      on referrals (referrer_id, rewarded_at)
      where rewarded_at is not null
  `.execute(db);

  // 3. L'unicité de la prime, sur le préfixe réel `REFERRAL:<referred_id>` du §4.6.
  await sql`
    create unique index if not exists currency_ledger_referral_uniq
      on currency_ledger (user_id, reason)
      where reason like 'REFERRAL:%'
  `.execute(db);

  // 4. Le barème, exactement les valeurs du §4.1. Un rejeu ne réécrit rien.
  await sql`
    insert into game_config (key, value) values
      ('REFERRAL_PAYOUTS_ENABLED', 'true'::jsonb),
      ('REFERRAL_REWARD_ECUS', '50'::jsonb),
      ('REFERRAL_BONUS_CHARGES', '1'::jsonb),
      ('REFERRAL_MIN_TICKETS', '6'::jsonb),
      ('REFERRAL_MONTHLY_CAP', '10'::jsonb),
      ('REFERRAL_CLAIM_WINDOW_MS', '604800000'::jsonb)
    on conflict (key) do nothing
  `.execute(db);
}

/**
 * `down` défait exactement ce que `up` a posé, dans l'ordre inverse, et ne réécrit aucune ligne
 * préexistante : il retire les six clés qu'il connaît, puis les index et les deux tables.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    delete from game_config
    where key in (
      'REFERRAL_PAYOUTS_ENABLED',
      'REFERRAL_REWARD_ECUS',
      'REFERRAL_BONUS_CHARGES',
      'REFERRAL_MIN_TICKETS',
      'REFERRAL_MONTHLY_CAP',
      'REFERRAL_CLAIM_WINDOW_MS'
    )
  `.execute(db);

  await sql`drop index if exists currency_ledger_referral_uniq`.execute(db);
  await sql`drop index if exists referrals_referrer_rewarded_idx`.execute(db);
  await sql`drop index if exists referrals_referrer_idx`.execute(db);
  // `cascade` : les migrations postérieures (0036 `referral_milestones`) portent
  // une clé étrangère vers `referrals` ; un rejeu transactionnel de `down` doit
  // pouvoir défaire 0026 sous ce schéma plus récent.
  await sql`drop table if exists referrals cascade`.execute(db);
  await sql`drop table if exists user_referral_codes`.execute(db);
}
