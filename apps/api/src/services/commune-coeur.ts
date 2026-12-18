import { HttpError } from '../lib/http-error';
import type { Executor } from './draw';

/**
 * Commune de cœur (`.docs/02-database.md` §4.28).
 *
 * La commune est validée contre `ref_communes` ; un code inconnu conserve le
 * code d'erreur stable `PASSPORT_COMMUNE_NOT_FOUND` (404). Le carnet de voyage
 * a été retiré par la migration `0046`.
 */

export interface CommuneCoeur {
  codeInsee: string;
  nom: string;
}

async function findCommune(exec: Executor, codeInsee: string): Promise<CommuneCoeur | null> {
  const row = await exec
    .selectFrom('ref_communes')
    .select(['code_insee as codeInsee', 'nom as nom'])
    .where('code_insee', '=', codeInsee)
    .executeTakeFirst();
  return row ?? null;
}

/** Lit la commune de cœur d'un joueur avec son nom, ou `null` si aucune. */
export async function getCommuneCoeur(
  exec: Executor,
  userId: string,
): Promise<CommuneCoeur | null> {
  const row = await exec
    .selectFrom('user_profiles as p')
    .innerJoin('ref_communes as c', 'c.code_insee', 'p.commune_coeur_code')
    .select(['c.code_insee as codeInsee', 'c.nom as nom'])
    .where('p.user_id', '=', userId)
    .where('p.commune_coeur_code', 'is not', null)
    .executeTakeFirst();
  return row ?? null;
}

/**
 * Choisit la commune de cœur (`null` la retire). L'upsert ne touche ni à la
 * biographie, ni à la visibilité, ni au titre ; seul `updated_at` suit.
 */
export async function setCommuneCoeur(
  exec: Executor,
  userId: string,
  codeInsee: string | null,
  now: Date = new Date(),
): Promise<CommuneCoeur | null> {
  let commune: CommuneCoeur | null = null;
  if (codeInsee !== null) {
    commune = await findCommune(exec, codeInsee);
    if (!commune) {
      throw new HttpError(404, 'PASSPORT_COMMUNE_NOT_FOUND', "Cette commune n'existe pas.");
    }
  }

  await exec
    .insertInto('user_profiles')
    .values({ user_id: userId, commune_coeur_code: codeInsee })
    .onConflict((oc) =>
      oc.column('user_id').doUpdateSet({
        commune_coeur_code: codeInsee,
        updated_at: now,
      }),
    )
    .execute();

  return commune;
}
