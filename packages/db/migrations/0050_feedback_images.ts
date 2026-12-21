import { type Kysely, sql } from 'kysely';

/**
 * Signalement joueur — captures d'écran stockées en base.
 *
 * L'API GitHub ne permet pas d'attacher un fichier à la création d'une issue :
 * la capture est conservée ici sous un identifiant aléatoire de 32 caractères
 * hexadécimaux, puis servie publiquement par `/api/v1/feedback/images/:id` et
 * référencée en markdown dans le corps de l'issue. `id` est la clé primaire
 * (pas de colonne joueur : le lien joueur↔signalement reste dans `notifications`).
 *
 * Rejouable : `if not exists`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists feedback_images (
      id text primary key,
      mime_type text not null,
      data bytea not null,
      created_at timestamptz not null default now()
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists feedback_images`.execute(db);
}
