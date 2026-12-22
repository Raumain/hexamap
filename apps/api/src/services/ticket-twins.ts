import type { Rarity } from '@hexamap/db';
import { TWIN_RARITIES } from '@hexamap/shared';
import { HttpError } from '../lib/http-error';
import { type DrawnCard, type Executor, weightedRarity } from './draw';
import { type Rng, shuffle } from './rng';
import type { TicketCardRef } from './ticket-types';

interface OdonymeRef {
  id: string;
  rarete: Rarity;
}

interface CommuneRef {
  code_insee: string;
  rarete: Rarity;
}

async function odonymesOfCommune(exec: Executor, codeInsee: string): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('commune_odonymes')
    .innerJoin('ref_odonymes', 'ref_odonymes.id', 'commune_odonymes.odonyme_id')
    .select(['ref_odonymes.id', 'ref_odonymes.rarete'])
    .where('commune_odonymes.code_insee', '=', codeInsee)
    .where('ref_odonymes.rarete', 'in', TWIN_RARITIES)
    .distinct()
    .execute();
}

async function odonymesOfDepartement(
  exec: Executor,
  codeDepartement: string,
): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('ref_communes')
    .innerJoin('commune_odonymes', 'commune_odonymes.code_insee', 'ref_communes.code_insee')
    .innerJoin('ref_odonymes', 'ref_odonymes.id', 'commune_odonymes.odonyme_id')
    .select(['ref_odonymes.id', 'ref_odonymes.rarete'])
    .where('ref_communes.code_departement', '=', codeDepartement)
    .where('ref_odonymes.rarete', 'in', TWIN_RARITIES)
    .distinct()
    .execute();
}

async function communesWithOdonyme(exec: Executor, odonymeId: string): Promise<CommuneRef[]> {
  return exec
    .selectFrom('commune_odonymes')
    .innerJoin('ref_communes', 'ref_communes.code_insee', 'commune_odonymes.code_insee')
    .select(['ref_communes.code_insee', 'ref_communes.rarete'])
    .where('commune_odonymes.odonyme_id', '=', odonymeId)
    .where('ref_communes.rarete', 'in', TWIN_RARITIES)
    .execute();
}

async function communesOfDepartement(
  exec: Executor,
  codeDepartement: string,
): Promise<CommuneRef[]> {
  return exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'rarete'])
    .where('code_departement', '=', codeDepartement)
    .where('rarete', 'in', TWIN_RARITIES)
    .execute();
}

async function communesOfRegion(exec: Executor, codeRegion: string): Promise<CommuneRef[]> {
  return exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'rarete'])
    .where('code_region', '=', codeRegion)
    .where('rarete', 'in', TWIN_RARITIES)
    .execute();
}

async function odonymesOfRegion(exec: Executor, codeRegion: string): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('ref_communes')
    .innerJoin('commune_odonymes', 'commune_odonymes.code_insee', 'ref_communes.code_insee')
    .innerJoin('ref_odonymes', 'ref_odonymes.id', 'commune_odonymes.odonyme_id')
    .select(['ref_odonymes.id', 'ref_odonymes.rarete'])
    .where('ref_communes.code_region', '=', codeRegion)
    .where('ref_odonymes.rarete', 'in', TWIN_RARITIES)
    .distinct()
    .execute();
}

async function nationalOdonymes(exec: Executor): Promise<OdonymeRef[]> {
  return exec
    .selectFrom('ref_odonymes')
    .select(['id', 'rarete'])
    .where('rarete', 'in', TWIN_RARITIES)
    .orderBy('id')
    .execute();
}

async function nationalCommunes(exec: Executor): Promise<CommuneRef[]> {
  return exec
    .selectFrom('ref_communes')
    .select(['code_insee', 'rarete'])
    .where('rarete', 'in', TWIN_RARITIES)
    .orderBy('code_insee')
    .execute();
}

/** Collecteur des candidats jumelés, dédupliqué par clé `CATEGORIE:ref`. */
interface TwinCollector {
  candidates: TicketCardRef[];
  seen: Set<string>;
}

function addCommuneCandidates(collector: TwinCollector, list: CommuneRef[]): void {
  for (const c of list) {
    const key = `COMMUNE:${c.code_insee}`;
    if (!collector.seen.has(key)) {
      collector.seen.add(key);
      collector.candidates.push({ category: 'COMMUNE', ref_code: c.code_insee, rarity: c.rarete });
    }
  }
}

function addOdonymeCandidates(collector: TwinCollector, list: OdonymeRef[]): void {
  for (const o of list) {
    const key = `RUE:${o.id}`;
    if (!collector.seen.has(key)) {
      collector.seen.add(key);
      collector.candidates.push({ category: 'RUE', ref_code: o.id, rarity: o.rarete });
    }
  }
}

/** Jumelés autour d'une commune : ses rues, puis celles de son département et de sa région. */
async function twinsAroundCommune(
  exec: Executor,
  ref: string,
  collector: TwinCollector,
): Promise<void> {
  addOdonymeCandidates(collector, await odonymesOfCommune(exec, ref));
  const commune = await exec
    .selectFrom('ref_communes')
    .select(['code_departement', 'code_region'])
    .where('code_insee', '=', ref)
    .executeTakeFirst();
  if (commune) {
    addOdonymeCandidates(collector, await odonymesOfDepartement(exec, commune.code_departement));
    addOdonymeCandidates(collector, await odonymesOfRegion(exec, commune.code_region));
  }
}

/** Jumelés autour d'une rue : ses communes, puis celles de son premier département. */
async function twinsAroundRue(
  exec: Executor,
  ref: string,
  collector: TwinCollector,
): Promise<void> {
  addCommuneCandidates(collector, await communesWithOdonyme(exec, ref));
  const first = await exec
    .selectFrom('commune_odonymes')
    .innerJoin('ref_communes', 'ref_communes.code_insee', 'commune_odonymes.code_insee')
    .select('ref_communes.code_departement')
    .where('commune_odonymes.odonyme_id', '=', ref)
    .orderBy('ref_communes.code_insee')
    .limit(1)
    .executeTakeFirst();
  if (first) {
    addCommuneCandidates(collector, await communesOfDepartement(exec, first.code_departement));
  }
}

/** Jumelés autour d'un département : communes puis rues, département et région. */
async function twinsAroundDepartement(
  exec: Executor,
  ref: string,
  collector: TwinCollector,
): Promise<void> {
  const dept = await exec
    .selectFrom('ref_departements')
    .select('code_region')
    .where('code', '=', ref)
    .executeTakeFirst();
  addCommuneCandidates(collector, await communesOfDepartement(exec, ref));
  if (dept) {
    addCommuneCandidates(collector, await communesOfRegion(exec, dept.code_region));
  }
  addOdonymeCandidates(collector, await odonymesOfDepartement(exec, ref));
  if (dept) {
    addOdonymeCandidates(collector, await odonymesOfRegion(exec, dept.code_region));
  }
}

/** Département de la région, sinon n'importe quel département. */
async function pickDepartmentOfRegion(
  exec: Executor,
  ref: string,
  rng: Rng,
): Promise<string | undefined> {
  const deptRows = await exec
    .selectFrom('ref_departements')
    .select('code')
    .where('code_region', '=', ref)
    .orderBy('code')
    .execute();
  const deptCode = shuffle(
    deptRows.map((d) => d.code),
    rng,
  )[0];
  if (deptCode) {
    return deptCode;
  }
  const anyDept = await exec
    .selectFrom('ref_departements')
    .select('code')
    .orderBy('code')
    .execute();
  return shuffle(
    anyDept.map((d) => d.code),
    rng,
  )[0];
}

/** Jumelés autour d'une région : un département tiré, puis ses communes. */
async function twinsAroundRegion(
  exec: Executor,
  ref: string,
  rng: Rng,
  collector: TwinCollector,
): Promise<void> {
  const deptCode = await pickDepartmentOfRegion(exec, ref, rng);
  if (deptCode) {
    collector.candidates.push({
      category: 'DEPARTEMENT',
      ref_code: deptCode,
      rarity: weightedRarity(rng, TWIN_RARITIES),
    });
  }
  addCommuneCandidates(collector, await communesOfRegion(exec, ref));
}

/** Répartit la Pépite vers le collecteur géographique de sa catégorie. */
async function collectGeographicTwins(
  exec: Executor,
  treasure: DrawnCard,
  rng: Rng,
  collector: TwinCollector,
): Promise<void> {
  const ref = treasure.card.ref_code;
  switch (treasure.card.category) {
    case 'COMMUNE':
      await twinsAroundCommune(exec, ref, collector);
      return;
    case 'RUE':
      await twinsAroundRue(exec, ref, collector);
      return;
    case 'DEPARTEMENT':
      await twinsAroundDepartement(exec, ref, collector);
      return;
    case 'REGION':
      await twinsAroundRegion(exec, ref, rng, collector);
      return;
  }
}

/**
 * Filet de sécurité national : complète depuis un pool global quand les
 * candidats géographiques sont insuffisants.
 */
async function completeTwinsNationally(
  exec: Executor,
  rng: Rng,
  twins: TicketCardRef[],
): Promise<void> {
  const chosen = new Set(twins.map((t) => `${t.category}:${t.ref_code}`));
  const pool: TicketCardRef[] = [];
  for (const c of await nationalCommunes(exec)) {
    const key = `COMMUNE:${c.code_insee}`;
    if (!chosen.has(key)) {
      pool.push({ category: 'COMMUNE', ref_code: c.code_insee, rarity: c.rarete });
    }
  }
  for (const o of await nationalOdonymes(exec)) {
    const key = `RUE:${o.id}`;
    if (!chosen.has(key)) {
      pool.push({ category: 'RUE', ref_code: o.id, rarity: o.rarete });
    }
  }
  for (const p of shuffle(pool, rng)) {
    if (twins.length >= 2) break;
    twins.push(p);
  }
}

/** Deux cartes INHABITUELLE/RARE géographiquement liées à la Pépite. */
export async function drawTwins(
  exec: Executor,
  treasure: DrawnCard,
  rng: Rng,
): Promise<TicketCardRef[]> {
  const collector: TwinCollector = { candidates: [], seen: new Set() };
  await collectGeographicTwins(exec, treasure, rng, collector);

  const twins = shuffle(collector.candidates, rng).slice(0, 2);

  if (twins.length < 2) {
    await completeTwinsNationally(exec, rng, twins);
  }

  if (twins.length < 2) {
    throw new HttpError(503, 'REFERENCE_DATA_MISSING', 'Données de référence indisponibles.');
  }
  return twins.slice(0, 2);
}
