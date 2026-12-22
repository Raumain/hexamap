import type { Rarity } from '@hexamap/db';
import { db } from '../db';

export async function listRefRegions(): Promise<Array<{ code: string; nom: string }>> {
  return db.selectFrom('ref_regions').select(['code', 'nom']).orderBy('nom').execute();
}

export async function listRefDepartements(
  region: string | undefined,
): Promise<Array<{ code: string; nom: string; codeRegion: string }>> {
  let builder = db.selectFrom('ref_departements').select(['code', 'nom', 'code_region']);
  if (region) {
    builder = builder.where('code_region', '=', region);
  }
  const rows = await builder.orderBy('nom').execute();
  return rows.map((r) => ({ code: r.code, nom: r.nom, codeRegion: r.code_region }));
}

/** Communes du référentiel, filtrées par nom et département. */
export async function listRefCommunes(input: {
  q: string | undefined;
  departement: string | undefined;
  limit: number;
}): Promise<
  Array<{
    codeInsee: string;
    nom: string;
    codeDepartement: string;
    codeRegion: string;
    population: number;
    rarete: Rarity;
  }>
> {
  let builder = db
    .selectFrom('ref_communes')
    .select(['code_insee', 'nom', 'code_departement', 'code_region', 'population', 'rarete']);
  if (input.q) {
    builder = builder.where('nom', 'ilike', `%${input.q}%`);
  }
  if (input.departement) {
    builder = builder.where('code_departement', '=', input.departement);
  }
  const rows = await builder.orderBy('population', 'desc').limit(input.limit).execute();
  return rows.map((r) => ({
    codeInsee: r.code_insee,
    nom: r.nom,
    codeDepartement: r.code_departement,
    codeRegion: r.code_region,
    population: r.population,
    rarete: r.rarete,
  }));
}

export async function listRefOdonymes(input: { q: string | undefined; limit: number }): Promise<
  Array<{
    id: string;
    nom: string;
    nbCommunes: number;
    rarete: Rarity;
  }>
> {
  let builder = db
    .selectFrom('ref_odonymes')
    .select(['id', 'nom_affichage', 'nb_communes', 'rarete']);
  if (input.q) {
    builder = builder.where('nom_normalise', 'ilike', `%${input.q}%`);
  }
  const rows = await builder.orderBy('nb_communes', 'desc').limit(input.limit).execute();
  return rows.map((r) => ({
    id: r.id,
    nom: r.nom_affichage,
    nbCommunes: r.nb_communes,
    rarete: r.rarete,
  }));
}
