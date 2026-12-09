import { type Kysely, sql } from 'kysely';

/**
 * Les succès secrets — le schéma du contrat §4.15 de `.docs/02-database.md`.
 *
 * **L'idempotence vient de la clé, pas du grand-livre.** `user_secrets` est clé par
 * `(user_id, secret_key)` : la révélation d'un secret est un
 * `insert … on conflict do nothing returning`, et seule la ligne réellement insérée autorise le
 * crédit de la prime. Un rejeu ne paie donc jamais deux fois, sans index partiel sur
 * `currency_ledger`.
 *
 * **Le titre est une clé, jamais du texte libre.** `user_profiles.title` stocke une clé de secret
 * débloqué ; la validation se fait côté serveur contre `user_secrets`, jamais contre une liste
 * envoyée par le client.
 *
 * **Le retour se mesure.** `"user".last_seen_at` est écrit à la création de session et sert au seul
 * secret `REVENANT`, qui compare trente jours d'absence au retour du joueur.
 *
 * **Aucun libellé n'est semé en base.** Le catalogue vit dans `apps/api` uniquement, jamais dans
 * `packages/shared` : un bundle web ne doit pas pouvoir le lire.
 *
 * **Rejouable** (§1 règle 8) : `create table if not exists`, `create index if not exists`,
 * `alter table … add column if not exists`. La spec appelle `up` deux fois pour le prouver.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  // 1. Le secret débloqué, un par joueur et par clé.
  await sql`
    create table if not exists user_secrets (
      user_id text not null references "user" ("id") on delete cascade,
      secret_key text not null,
      unlocked_at timestamptz not null default now(),
      primary key (user_id, secret_key)
    )
  `.execute(db);

  await sql`
    create index if not exists user_secrets_user_idx
      on user_secrets (user_id)
  `.execute(db);

  // 2. Le titre choisi par le joueur, une clé de secret débloqué.
  await sql`
    alter table user_profiles
      add column if not exists title text
  `.execute(db);

  // 3. La dernière session, lue pour `REVENANT`.
  await sql`
    alter table "user"
      add column if not exists last_seen_at timestamptz
  `.execute(db);
}

/**
 * `down` défait exactement ce que `up` a posé, dans l'ordre inverse : les deux colonnes d'abord,
 * puis l'index et la table.
 */
export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table "user" drop column if exists last_seen_at`.execute(db);
  await sql`alter table user_profiles drop column if exists title`.execute(db);
  await sql`drop index if exists user_secrets_user_idx`.execute(db);
  await sql`drop table if exists user_secrets`.execute(db);
}
