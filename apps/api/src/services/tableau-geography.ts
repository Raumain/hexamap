import {
  type CommuneOdonymeRef,
  type DisplayCategory,
  rueExistsInCommune,
  type TableauGeography,
} from '@hexamap/shared';
import { db } from '../db';
import type { CardRow, SelectedCards } from '../lib/tableau-validation';
import type { Executor } from './draw';

/** Lignes de référence déjà résolues, nécessaires à la construction d'une
 *  géographie. `null` quand la ligne manque en base. */
export interface GeographyReferenceRows {
  region: { code: string } | null;
  departement: { code: string; code_region: string | null } | null;
  commune: { code_insee: string; code_departement: string | null } | null;
  odonymes: ReadonlyArray<CommuneOdonymeRef>;
}

/** Construit la géographie d'une sélection (partielle ou complète) à partir des
 *  lignes de référence déjà résolues. Pur : aucune requête, ne lève jamais.
 *  Repli sur `ref_code` quand la ligne de référence manque ; lien invalide. */
export function buildTableauGeography(
  cards: SelectedCards,
  refs: GeographyReferenceRows,
): TableauGeography {
  const regionCode = cards.region ? (refs.region?.code ?? cards.region.ref_code) : null;

  const departementCode = cards.departement
    ? (refs.departement?.code ?? cards.departement.ref_code)
    : null;
  const departementRegionCode = cards.departement ? (refs.departement?.code_region ?? null) : null;

  const communeInsee = cards.commune ? (refs.commune?.code_insee ?? cards.commune.ref_code) : null;
  const communeDepartementCode = cards.commune ? (refs.commune?.code_departement ?? null) : null;

  const rueOdonymeId = cards.rue ? cards.rue.ref_code : null;
  const rueInCommune = rueExistsInCommune(refs.odonymes, communeInsee, rueOdonymeId);

  return {
    regionCode,
    departementCode,
    departementRegionCode,
    communeInsee,
    communeDepartementCode,
    rueOdonymeId,
    rueInCommune,
  };
}

/** Résout la géographie d'une sélection (partielle ou complète) sans jamais
 *  lever si une donnée de référence est absente : champ null, lien invalide. */
export async function resolveGeography(
  exec: Executor,
  cards: SelectedCards,
): Promise<TableauGeography> {
  const region = cards.region
    ? await exec
        .selectFrom('ref_regions')
        .select('code')
        .where('code', '=', cards.region.ref_code)
        .executeTakeFirst()
    : null;

  const departement = cards.departement
    ? await exec
        .selectFrom('ref_departements')
        .select(['code', 'code_region'])
        .where('code', '=', cards.departement.ref_code)
        .executeTakeFirst()
    : null;

  const commune = cards.commune
    ? await exec
        .selectFrom('ref_communes')
        .select(['code_insee', 'code_departement'])
        .where('code_insee', '=', cards.commune.ref_code)
        .executeTakeFirst()
    : null;

  const communeInsee = commune?.code_insee ?? cards.commune?.ref_code ?? null;
  const odonymes: CommuneOdonymeRef[] =
    cards.rue && communeInsee !== null
      ? (
          await exec
            .selectFrom('commune_odonymes')
            .select(['code_insee', 'odonyme_id'])
            .where('code_insee', '=', communeInsee)
            .where('odonyme_id', '=', cards.rue.ref_code)
            .execute()
        ).map((row) => ({ codeInsee: row.code_insee, odonymeId: row.odonyme_id }))
      : [];

  return buildTableauGeography(cards, {
    region: region ?? null,
    departement: departement ?? null,
    commune: commune ?? null,
    odonymes,
  });
}

/** Résout la géographie d'une sélection avec la connexion courante. */
export function resolveTableauGeography(cards: SelectedCards): Promise<TableauGeography> {
  return resolveGeography(db, cards);
}

/** Référentiels résolus une fois pour un lot de cartes, indexés par code. */
export interface GeographyReferences {
  regionByCode: Map<string, { code: string }>;
  departementByCode: Map<string, { code: string; code_region: string | null }>;
  communeByInsee: Map<string, { code_insee: string; code_departement: string | null }>;
  odonymeByCommune: Map<string, CommuneOdonymeRef[]>;
}

/** Codes de référence des cartes d'une catégorie donnée. */
function codesOfCategory(cardRows: CardRow[], category: DisplayCategory): string[] {
  return cardRows.filter((row) => row.category === category).map((row) => row.ref_code);
}

async function loadRegionRefs(exec: Executor, codes: string[]): Promise<{ code: string }[]> {
  return codes.length === 0
    ? Promise.resolve([] as { code: string }[])
    : exec.selectFrom('ref_regions').select('code').where('code', 'in', codes).execute();
}

async function loadDepartementRefs(
  exec: Executor,
  codes: string[],
): Promise<{ code: string; code_region: string | null }[]> {
  return codes.length === 0
    ? Promise.resolve([] as { code: string; code_region: string | null }[])
    : exec
        .selectFrom('ref_departements')
        .select(['code', 'code_region'])
        .where('code', 'in', codes)
        .execute();
}

async function loadCommuneRefs(
  exec: Executor,
  codes: string[],
): Promise<{ code_insee: string; code_departement: string | null }[]> {
  return codes.length === 0
    ? Promise.resolve([] as { code_insee: string; code_departement: string | null }[])
    : exec
        .selectFrom('ref_communes')
        .select(['code_insee', 'code_departement'])
        .where('code_insee', 'in', codes)
        .execute();
}

async function loadCommuneOdonymes(
  exec: Executor,
  communeCodes: string[],
  rueCodes: string[],
): Promise<{ code_insee: string; odonyme_id: string }[]> {
  return communeCodes.length === 0 || rueCodes.length === 0
    ? Promise.resolve([] as { code_insee: string; odonyme_id: string }[])
    : exec
        .selectFrom('commune_odonymes')
        .select(['code_insee', 'odonyme_id'])
        .where('code_insee', 'in', communeCodes)
        .where('odonyme_id', 'in', rueCodes)
        .execute();
}

/** Indexe les odonymes par commune d'appartenance. */
function indexOdonymesByCommune(
  rows: Array<{ code_insee: string; odonyme_id: string }>,
): Map<string, CommuneOdonymeRef[]> {
  const odonymeByCommune = new Map<string, CommuneOdonymeRef[]>();
  for (const row of rows) {
    const list = odonymeByCommune.get(row.code_insee) ?? [];
    list.push({ codeInsee: row.code_insee, odonymeId: row.odonyme_id });
    odonymeByCommune.set(row.code_insee, list);
  }
  return odonymeByCommune;
}

/** Charge les quatre référentiels en un seul `Promise.all`, puis les indexe. */
export async function loadGeographyReferences(
  exec: Executor,
  cardRows: CardRow[],
): Promise<GeographyReferences> {
  const regionCodes = codesOfCategory(cardRows, 'REGION');
  const departementCodes = codesOfCategory(cardRows, 'DEPARTEMENT');
  const communeCodes = codesOfCategory(cardRows, 'COMMUNE');
  const rueCodes = codesOfCategory(cardRows, 'RUE');

  const [regionRefs, departementRefs, communeRefs, odonymeRefs] = await Promise.all([
    loadRegionRefs(exec, regionCodes),
    loadDepartementRefs(exec, departementCodes),
    loadCommuneRefs(exec, communeCodes),
    loadCommuneOdonymes(exec, communeCodes, rueCodes),
  ]);

  return {
    regionByCode: new Map<string, { code: string }>(regionRefs.map((row) => [row.code, row])),
    departementByCode: new Map<string, { code: string; code_region: string | null }>(
      departementRefs.map((row) => [row.code, row]),
    ),
    communeByInsee: new Map<string, { code_insee: string; code_departement: string | null }>(
      communeRefs.map((row) => [row.code_insee, row]),
    ),
    odonymeByCommune: indexOdonymesByCommune(odonymeRefs),
  };
}
