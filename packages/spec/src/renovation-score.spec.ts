import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { resolveCardMeta } from '@hexamap/api/services/draw';
import { createDb, runMigrations, sql } from '@hexamap/db';

/**
 * Archi §2.4 — la Rénovation donne des points.
 *
 * Une COMMUNE ou une RUE révélée après un panneau RENOVATION voit sa rareté
 * élevée d'un palier ; son score vaut alors `score_base + différentiel du
 * barème d'édition` (`renovationBonus`), sans plafond. REGION et DEPARTEMENT
 * sont inchangées : leur score est déjà `EDITION_SCORE[palier]`.
 *
 * Base réelle, schéma isolé par worker, semis et nettoyage ciblés par préfixe
 * (aucun TRUNCATE), sur le modèle de `atlas.spec.ts`.
 */

describe('Archi §2.4 — resolveCardMeta applique le gain de rénovation', () => {
  const prefix = crypto.randomUUID().slice(0, 8);
  const regionCode = `${prefix}-R1`;
  const departementCode = `${prefix}-D1`;
  const communeCode = `${prefix}-C1`;
  const rueNormalise = `${prefix}-rue`;

  /** Population du département choisie pour que `round(20 × log10(P))` vaille 100. */
  const departementPopulation = 100_000;

  let db: ReturnType<typeof createDb>;

  beforeAll(async () => {
    db = createDb(process.env.DATABASE_URL ?? '');
    await runMigrations(db);

    await sql`
      insert into ref_regions (code, nom)
      values (${regionCode}, ${`Région ${regionCode}`})
    `.execute(db);
    await sql`
      insert into ref_departements (code, nom, code_region, population)
      values (${departementCode}, ${`Département ${departementCode}`}, ${regionCode}, ${departementPopulation})
    `.execute(db);
    await sql`
      insert into ref_communes
        (code_insee, nom, code_departement, code_region, population, rarete, score_base)
      values
        (${communeCode}, ${`Commune ${communeCode}`}, ${departementCode}, ${regionCode}, 150000, 'LEGENDAIRE', 900)
    `.execute(db);
    await sql`
      insert into ref_odonymes (nom_normalise, nom_affichage, nb_communes, rarete, score_base)
      values (${rueNormalise}, ${'Rue de la Rénovation'}, 10, 'EPIQUE', 1500)
    `.execute(db);
  });

  afterAll(async () => {
    await db.deleteFrom('ref_communes').where('code_insee', 'like', `${prefix}-%`).execute();
    await db.deleteFrom('ref_odonymes').where('nom_normalise', 'like', `${prefix}-%`).execute();
    await db.deleteFrom('ref_departements').where('code', 'like', `${prefix}-%`).execute();
    await db.deleteFrom('ref_regions').where('code', 'like', `${prefix}-%`).execute();
    await db.destroy();
  });

  async function rueId(): Promise<string> {
    const result = await sql<{ id: string }>`
      select id from ref_odonymes where nom_normalise = ${rueNormalise}
    `.execute(db);
    const id = result.rows[0]?.id;
    if (!id) {
      throw new Error('odonyme de test absent');
    }
    return id;
  }

  it('une commune légendaire élevée en mythique gagne 1 500 points', async () => {
    const meta = await resolveCardMeta(db, 'COMMUNE', communeCode, 'MYTHIQUE');

    expect(meta.score).toBe(900 + 1_500);
  });

  it('la même commune non rénovée garde son score_base', async () => {
    const meta = await resolveCardMeta(db, 'COMMUNE', communeCode, 'LEGENDAIRE');

    expect(meta.score).toBe(900);
  });

  it('une rue épique élevée en légendaire gagne 750 points', async () => {
    const meta = await resolveCardMeta(db, 'RUE', await rueId(), 'LEGENDAIRE');

    expect(meta.score).toBe(1_500 + 750);
  });

  it('une région reste le barème de son édition', async () => {
    const meta = await resolveCardMeta(db, 'REGION', regionCode, 'MYTHIQUE');

    expect(meta.score).toBe(3_500);
  });

  it('un département reste le barème de son édition plus le bonus de population', async () => {
    const meta = await resolveCardMeta(db, 'DEPARTEMENT', departementCode, 'MYTHIQUE');

    expect(meta.score).toBe(3_500 + Math.round(20 * Math.log10(departementPopulation)));
  });
});
