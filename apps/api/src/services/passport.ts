import type { Database } from '@hexamap/db';
import {
  computePassportStats,
  normalizePassportNote,
  PASSPORT_MAX_ENTRIES,
  PASSPORT_NOTE_MAX,
  type PassportEntry,
  type PassportEntryInput,
  type PassportResponse,
  type PassportStats,
  passportDateProblem,
} from '@hexamap/shared';
import type { Kysely } from 'kysely';
import { HttpError } from '../lib/http-error';
import type { Executor } from './draw';

/**
 * Passeport du cartographe et commune de cœur (`.docs/02-database.md` §4.28).
 *
 * Les étapes sont privées et bornées à `PASSPORT_MAX_ENTRIES` ; toute commune
 * et toute commune de cœur sont validées contre `ref_communes`, et la date de
 * visite est comparée au jour civil de Paris.
 */

export interface CommuneCoeur {
  codeInsee: string;
  nom: string;
}

export interface PassportEntryResult {
  entry: PassportEntry;
  stats: PassportStats;
}

export interface PassportDeleteResult {
  deleted: boolean;
  stats: PassportStats;
}

function toDateString(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return value.slice(0, 10);
}

async function loadEntries(exec: Executor, userId: string): Promise<PassportEntry[]> {
  const rows = await exec
    .selectFrom('travel_entries as t')
    .innerJoin('ref_communes as c', 'c.code_insee', 't.code_insee')
    .innerJoin('ref_departements as d', 'd.code', 'c.code_departement')
    .innerJoin('ref_regions as r', 'r.code', 'c.code_region')
    .select([
      't.code_insee as codeInsee',
      'c.nom as nom',
      'c.code_departement as codeDepartement',
      'd.nom as departementNom',
      'c.code_region as codeRegion',
      'r.nom as regionNom',
      't.visited_on as visitedOn',
      't.note as note',
    ])
    .where('t.user_id', '=', userId)
    .orderBy('t.visited_on', 'desc')
    .orderBy('t.code_insee', 'asc')
    .execute();

  return rows.map((row) => ({
    codeInsee: row.codeInsee,
    nom: row.nom,
    codeDepartement: row.codeDepartement,
    departementNom: row.departementNom,
    codeRegion: row.codeRegion,
    regionNom: row.regionNom,
    visitedOn: toDateString(row.visitedOn),
    note: row.note,
  }));
}

async function findCommune(
  exec: Executor,
  codeInsee: string,
): Promise<{ codeInsee: string; nom: string } | null> {
  const row = await exec
    .selectFrom('ref_communes')
    .select(['code_insee as codeInsee', 'nom as nom'])
    .where('code_insee', '=', codeInsee)
    .executeTakeFirst();
  return row ?? null;
}

async function statsOf(exec: Executor, userId: string): Promise<PassportStats> {
  const entries = await loadEntries(exec, userId);
  return computePassportStats(entries);
}

/** Passeport complet d'un joueur, étapes triées de la plus récente à la plus ancienne. */
export async function listPassport(exec: Executor, userId: string): Promise<PassportResponse> {
  const entries = await loadEntries(exec, userId);
  return {
    entries,
    stats: computePassportStats(entries),
    maxEntries: PASSPORT_MAX_ENTRIES,
  };
}

/** Valide commune, date et note avant toute écriture ; rend la note normalisée. */
async function validateEntryInput(
  exec: Executor,
  input: PassportEntryInput,
  now: Date,
): Promise<string | null> {
  const commune = await findCommune(exec, input.codeInsee);
  if (!commune) {
    throw new HttpError(404, 'PASSPORT_COMMUNE_NOT_FOUND', "Cette commune n'existe pas.");
  }

  const dateProblem = passportDateProblem(input.visitedOn, now);
  if (dateProblem === 'INVALID') {
    throw new HttpError(
      422,
      'PASSPORT_INVALID_DATE',
      'La date de visite doit être une date valide au format AAAA-MM-JJ.',
    );
  }
  if (dateProblem === 'FUTURE') {
    throw new HttpError(
      422,
      'PASSPORT_INVALID_DATE',
      'La date de visite ne peut pas être dans le futur.',
    );
  }

  const normalized = normalizePassportNote(input.note);
  if (!normalized.ok) {
    throw new HttpError(
      422,
      'PASSPORT_INVALID_NOTE',
      `La note ne peut pas dépasser ${PASSPORT_NOTE_MAX} caractères.`,
    );
  }
  return normalized.note;
}

/** Refuse une nouvelle commune au-delà du plafond ; une mise à jour reste permise. */
async function assertWithinLimit(exec: Executor, userId: string, codeInsee: string): Promise<void> {
  const existing = await exec
    .selectFrom('travel_entries')
    .select('code_insee')
    .where('user_id', '=', userId)
    .where('code_insee', '=', codeInsee)
    .executeTakeFirst();
  if (existing) return;

  const countRow = await exec
    .selectFrom('travel_entries')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('user_id', '=', userId)
    .executeTakeFirst();
  if (Number(countRow?.count ?? 0) >= PASSPORT_MAX_ENTRIES) {
    throw new HttpError(
      409,
      'PASSPORT_LIMIT_REACHED',
      `Le Passeport ne peut pas dépasser ${PASSPORT_MAX_ENTRIES} communes.`,
    );
  }
}

/**
 * Ajoute ou remplace l'étape d'une commune. Le verrou sur `"user"` sérialise
 * les écritures concurrentes d'un même joueur pour que la borne de 200 ne
 * puisse pas être franchie par deux requêtes simultanées.
 */
export async function upsertEntry(
  exec: Executor,
  userId: string,
  input: PassportEntryInput,
  now: Date = new Date(),
): Promise<PassportEntryResult> {
  return (exec as Kysely<Database>).transaction().execute(async (trx) => {
    await trx
      .selectFrom('user')
      .select('id')
      .where('id', '=', userId)
      .forUpdate()
      .executeTakeFirst();

    const note = await validateEntryInput(trx, input, now);
    await assertWithinLimit(trx, userId, input.codeInsee);

    await trx
      .insertInto('travel_entries')
      .values({
        user_id: userId,
        code_insee: input.codeInsee,
        visited_on: input.visitedOn,
        note,
        updated_at: now,
      })
      .onConflict((oc) =>
        oc.columns(['user_id', 'code_insee']).doUpdateSet({
          visited_on: input.visitedOn,
          note,
          updated_at: now,
        }),
      )
      .execute();

    const entries = await loadEntries(trx, userId);
    const entry = entries.find((row) => row.codeInsee === input.codeInsee);
    if (!entry) {
      throw new HttpError(500, 'PASSPORT_ENTRY_MISSING', "L'étape n'a pas pu être relue.");
    }

    return { entry, stats: computePassportStats(entries) };
  });
}

/** Supprime l'étape d'une commune ; absente, la route répond `deleted: false` sans erreur. */
export async function deleteEntry(
  exec: Executor,
  userId: string,
  codeInsee: string,
): Promise<PassportDeleteResult> {
  const result = await exec
    .deleteFrom('travel_entries')
    .where('user_id', '=', userId)
    .where('code_insee', '=', codeInsee)
    .executeTakeFirst();
  const deleted = Number(result.numDeletedRows) > 0;
  const stats = await statsOf(exec, userId);
  return { deleted, stats };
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
