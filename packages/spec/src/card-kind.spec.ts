import { describe, expect, it } from 'bun:test';
import { resolveCardMeta } from '@hexamap/api/services/draw';
import { createDb, runMigrations } from '@hexamap/db';

const db = createDb(process.env.DATABASE_URL ?? '');

const prefix = crypto.randomUUID().slice(0, 8);
const regionCode = `${prefix}-R1`;
const departementCode = `${prefix}-D1`;
const communeCode = `${prefix}-C1`;

/**
 * §4.2 — `kind` est posé au moment de l'octroi, pas du tirage : la rareté retenue
 * (rénovation appliquée) est celle qui décide. Une région ou un département, que
 * la rénovation ne touche jamais, rendent `BASE`.
 */
describe('kind à l’octroi — resolveCardMeta', () => {
  it('une commune de base rend BASE, la rareté supérieure rend RENOVATED', async () => {
    await runMigrations(db);
    await db
      .insertInto('ref_regions')
      .values({ code: regionCode, nom: `Région ${prefix}` })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
    await db
      .insertInto('ref_departements')
      .values({
        code: departementCode,
        nom: `Département ${prefix}`,
        code_region: regionCode,
        population: 1_000,
      })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
    await db
      .insertInto('ref_communes')
      .values({
        code_insee: communeCode,
        nom: `Commune ${prefix}`,
        code_departement: departementCode,
        code_region: regionCode,
        population: 1_000,
        rarete: 'RARE',
        score_base: 100,
      })
      .onConflict((oc) => oc.column('code_insee').doNothing())
      .execute();

    const region = await resolveCardMeta(db, 'REGION', regionCode, 'RARE');
    expect(region.kind).toBe('BASE');

    const departement = await resolveCardMeta(db, 'DEPARTEMENT', departementCode, 'RARE');
    expect(departement.kind).toBe('BASE');

    const base = await resolveCardMeta(db, 'COMMUNE', communeCode, 'RARE');
    expect(base.kind).toBe('BASE');
    expect(base.score).toBe(100);

    // La rénovation appliquée par le ticket élève la rareté d'un palier : le score
    // porte le différentiel et `kind` le dit.
    const renovated = await resolveCardMeta(db, 'COMMUNE', communeCode, 'EPIQUE');
    expect(renovated.kind).toBe('RENOVATED');
    expect(renovated.score).toBeGreaterThan(base.score);
  });
});
