import type { Database } from '@hexamap/db';
import {
  fragmentsAfterDraw,
  isMonumentAvailable,
  type PatrimoineFragmentSource,
  parisDayKey,
} from '@hexamap/shared';
import { Kysely, sql, type Transaction } from 'kysely';
import { db } from '../db';
import { challengeNow } from '../lib/challenge-clock';
import { HttpError } from '../lib/http-error';
import { readMonumentsConfig } from './config';
import type { Executor } from './draw';
import type { Rng } from './rng';

/**
 * Monuments et Patrimoine.
 *
 * Le serveur est seul autoritaire : les fragments viennent des quêtes complètes
 * (`QUESTS`) et de la 1re place du Palmarès Thème (`THEME`), le tirage est un
 * choix uniforme parmi les monuments actifs non possédés, et l'ouverture de
 * carnet consomme exactement `MONUMENTS_DRAW_FRAGMENTS` fragments sous verrou.
 */

export interface MonumentView {
  code: string;
  nom: string;
  codeDepartement: string;
  codeRegion: string;
  departementNom: string | null;
  regionNom: string | null;
  description: string;
  edition: string | null;
  imageUrl: string | null;
  imageCredit: string | null;
  availableFrom: string | null;
  availableTo: string | null;
  owned: boolean;
}

export interface MonumentsState {
  enabled: boolean;
  fragments: number;
  drawCost: number;
  monuments: MonumentView[];
}

export interface MonumentDrawResult {
  monument: MonumentView;
  cardId: string;
  fragments: number;
}

export interface ActiveMonumentRow {
  code: string;
  nom: string;
  code_departement: string;
  code_region: string;
  description: string;
  edition: string | null;
  image_url: string | null;
  image_credit: string | null;
  available_from: Date | null;
  available_to: Date | null;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNullableIso(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function monumentsDisabled(): HttpError {
  return new HttpError(503, 'MONUMENTS_DISABLED', 'Le Patrimoine est désactivé.');
}

function notEnoughFragments(drawCost: number, fragments: number): HttpError {
  return new HttpError(
    409,
    'MONUMENTS_NOT_ENOUGH_FRAGMENTS',
    `Il faut ${drawCost} fragments pour ouvrir un carnet : ${fragments} disponible${
      fragments === 1 ? '' : 's'
    }.`,
  );
}

function monumentsComplete(): HttpError {
  return new HttpError(
    409,
    'MONUMENTS_COMPLETE',
    'Vous possédez déjà tous les monuments actuellement disponibles.',
  );
}

/** Champs d'un monument enrichis du département et de la région. */
async function loadMonumentViews(exec: Executor, userId: string): Promise<MonumentView[]> {
  const [rows, ownedRows] = await Promise.all([
    exec
      .selectFrom('ref_monuments as m')
      .leftJoin('ref_departements as d', 'd.code', 'm.code_departement')
      .leftJoin('ref_regions as r', 'r.code', 'm.code_region')
      .select([
        'm.code as code',
        'm.nom as nom',
        'm.code_departement as codeDepartement',
        'm.code_region as codeRegion',
        'd.nom as departementNom',
        'r.nom as regionNom',
        'm.description as description',
        'm.edition as edition',
        'm.image_url as imageUrl',
        'm.image_credit as imageCredit',
        'm.available_from as availableFrom',
        'm.available_to as availableTo',
      ])
      .orderBy('m.nom', 'asc')
      .orderBy('m.code', 'asc')
      .execute(),
    exec
      .selectFrom('user_cards')
      .select('ref_code')
      .where('user_id', '=', userId)
      .where('category', '=', 'MONUMENT')
      .execute(),
  ]);

  const owned = new Set(ownedRows.map((row) => row.ref_code));
  return rows.map((row) => ({
    code: row.code,
    nom: row.nom,
    codeDepartement: row.codeDepartement,
    codeRegion: row.codeRegion,
    departementNom: row.departementNom ?? null,
    regionNom: row.regionNom ?? null,
    description: row.description,
    edition: row.edition,
    imageUrl: row.imageUrl,
    imageCredit: row.imageCredit,
    availableFrom: toNullableIso(row.availableFrom),
    availableTo: toNullableIso(row.availableTo),
    owned: owned.has(row.code),
  }));
}

async function loadMonumentView(exec: Executor, code: string): Promise<MonumentView> {
  const row = await exec
    .selectFrom('ref_monuments as m')
    .leftJoin('ref_departements as d', 'd.code', 'm.code_departement')
    .leftJoin('ref_regions as r', 'r.code', 'm.code_region')
    .select([
      'm.code as code',
      'm.nom as nom',
      'm.code_departement as codeDepartement',
      'm.code_region as codeRegion',
      'd.nom as departementNom',
      'r.nom as regionNom',
      'm.description as description',
      'm.edition as edition',
      'm.image_url as imageUrl',
      'm.image_credit as imageCredit',
      'm.available_from as availableFrom',
      'm.available_to as availableTo',
    ])
    .where('m.code', '=', code)
    .executeTakeFirstOrThrow();

  return {
    code: row.code,
    nom: row.nom,
    codeDepartement: row.codeDepartement,
    codeRegion: row.codeRegion,
    departementNom: row.departementNom ?? null,
    regionNom: row.regionNom ?? null,
    description: row.description,
    edition: row.edition,
    imageUrl: row.imageUrl,
    imageCredit: row.imageCredit,
    availableFrom: toNullableIso(row.availableFrom),
    availableTo: toNullableIso(row.availableTo),
    owned: true,
  };
}

/** État du Patrimoine : catalogue complet (même désactivé), fragments et coût. */
export async function getMonumentsState(
  exec: Executor,
  userId: string,
  _now: Date = challengeNow(),
): Promise<MonumentsState> {
  const config = await readMonumentsConfig(exec);
  const [fragmentsRow, monuments] = await Promise.all([
    exec
      .selectFrom('user_patrimoine')
      .select('fragments')
      .where('user_id', '=', userId)
      .executeTakeFirst(),
    loadMonumentViews(exec, userId),
  ]);

  return {
    enabled: config.enabled,
    fragments: fragmentsRow?.fragments ?? 0,
    drawCost: config.drawFragments,
    monuments,
  };
}

/**
 * Crédite un fragment de patrimoine pour la journée civile Europe/Paris (ou la
 * clé `day` fournie) et la source donnée. Idempotent par
 * `(user_id, day, source)` : un rejeu ne produit aucun second fragment. Sans
 * effet quand le Patrimoine est désactivé.
 */
export async function grantPatrimoineFragment(
  exec: Executor,
  userId: string,
  source: PatrimoineFragmentSource,
  now: Date = challengeNow(),
  day: string = parisDayKey(now),
): Promise<boolean> {
  const config = await readMonumentsConfig(exec);
  if (!config.enabled) return false;

  const inserted = await exec
    .insertInto('user_patrimoine_grants')
    .values({ user_id: userId, day, source })
    .onConflict((oc) => oc.columns(['user_id', 'day', 'source']).doNothing())
    .returning('source')
    .executeTakeFirst();
  if (!inserted) return false;

  await sql`
    insert into user_patrimoine (user_id, fragments, updated_at)
    values (${userId}, 1, ${now})
    on conflict (user_id) do update
    set fragments = user_patrimoine.fragments + 1,
        updated_at = ${now}
  `.execute(exec);
  return true;
}

/** Monuments actifs à l'instant `now`, tri stable par nom puis code. */
export async function loadActiveMonuments(
  exec: Executor,
  now: Date = challengeNow(),
): Promise<ActiveMonumentRow[]> {
  const rows = await exec
    .selectFrom('ref_monuments')
    .select([
      'code',
      'nom',
      'code_departement',
      'code_region',
      'description',
      'edition',
      'image_url',
      'image_credit',
      'available_from',
      'available_to',
    ])
    .orderBy('nom', 'asc')
    .orderBy('code', 'asc')
    .execute();
  return rows.filter((row) => isMonumentAvailable(row, now));
}

async function drawMonumentInside(
  exec: Executor,
  userId: string,
  rng: Rng,
  now: Date,
): Promise<MonumentDrawResult> {
  const config = await readMonumentsConfig(exec);
  if (!config.enabled) throw monumentsDisabled();

  await exec
    .insertInto('user_patrimoine')
    .values({ user_id: userId, fragments: 0, updated_at: now })
    .onConflict((oc) => oc.column('user_id').doNothing())
    .execute();

  const patrimoine = await exec
    .selectFrom('user_patrimoine')
    .select(['fragments'])
    .where('user_id', '=', userId)
    .forUpdate()
    .executeTakeFirstOrThrow();

  if (patrimoine.fragments < config.drawFragments) {
    throw notEnoughFragments(config.drawFragments, patrimoine.fragments);
  }

  const ownedRows = await exec
    .selectFrom('user_cards')
    .select('ref_code')
    .where('user_id', '=', userId)
    .where('category', '=', 'MONUMENT')
    .execute();
  const owned = new Set(ownedRows.map((row) => row.ref_code));

  const active = await loadActiveMonuments(exec, now);
  const candidates = active.filter((monument) => !owned.has(monument.code));
  if (candidates.length === 0) throw monumentsComplete();

  const index = Math.max(0, Math.min(candidates.length - 1, Math.floor(rng() * candidates.length)));
  const chosen = candidates[index];
  if (!chosen) throw monumentsComplete();

  const inserted = await exec
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'MONUMENT',
      ref_code: chosen.code,
      kind: 'BASE',
      source: 'BASE',
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  const remaining = fragmentsAfterDraw(patrimoine.fragments, config.drawFragments);
  await exec
    .updateTable('user_patrimoine')
    .set({ fragments: remaining, updated_at: now })
    .where('user_id', '=', userId)
    .execute();

  return {
    monument: await loadMonumentView(exec, chosen.code),
    cardId: inserted.id,
    fragments: remaining,
  };
}

/**
 * Ouvre un carnet : choisit uniformément un monument actif non possédé avec le
 * RNG injecté, insère la carte `MONUMENT` (`kind = 'BASE'`, `source = 'BASE'`)
 * et consomme les fragments sous verrou `FOR UPDATE`. Ouvre sa propre
 * transaction sur l'instance Kysely racine ; rejoint une transaction déjà
 * ouverte (`Transaction` hérite de `Kysely`, seul `isTransaction` les distingue).
 */
export async function drawMonument(
  exec: Executor,
  userId: string,
  rng: Rng,
  now: Date = challengeNow(),
): Promise<MonumentDrawResult> {
  if (exec instanceof Kysely && !exec.isTransaction) {
    return exec
      .transaction()
      .execute((trx) => drawMonumentInside(trx as Transaction<Database>, userId, rng, now));
  }
  return drawMonumentInside(exec, userId, rng, now);
}

/** État du Patrimoine pour les routes, lu sur la base racine. */
export async function getMonumentsStateForUser(userId: string): Promise<MonumentsState> {
  return getMonumentsState(db, userId);
}

/** Tirage d'un monument pour les routes, transaction portée par le service. */
export async function drawMonumentForUser(userId: string, rng: Rng): Promise<MonumentDrawResult> {
  return drawMonument(db, userId, rng);
}
