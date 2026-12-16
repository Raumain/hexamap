/**
 * Fixture du banc E2E : deux communes **numériques** éligibles aux pages SEO
 * publiques `/communes/:code`, dont une avec chronique et une sans.
 *
 * Le référentiel principal du banc (`scripts/import/src/e2e-seed.ts`) porte des
 * codes préfixés `E2E-`, que la route publique rejette par sa validation de
 * forme (`\d{5}` ou `2[AB]\d{3}`). Les pages communes ont donc besoin de leur
 * propre fixture, semée avant le démarrage de Playwright (service `seed` de
 * `docker-compose.e2e.yml`) pour que l'index mémoire de `geo-seo.ts`, construit
 * au premier rendu SSR, les connaisse déjà.
 *
 * Idempotent : les lignes sont supprimées puis réinsérées.
 */

import { createDb, sql } from '../../db/src/index';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('[e2e] DATABASE_URL manquant pour la fixture des communes SEO');
  process.exit(1);
}

const db = createDb(databaseUrl);

export const COMMUNE_SEO = {
  region: '95',
  departement: '951',
  avecChronique: '95101',
  sansChronique: '95102',
} as const;

try {
  await db
    .deleteFrom('ref_chroniques')
    .where('ref_type', '=', 'COMMUNE')
    .where('ref_code', 'in', [COMMUNE_SEO.avecChronique, COMMUNE_SEO.sansChronique])
    .execute();
  await db
    .deleteFrom('ref_communes')
    .where('code_insee', 'in', [COMMUNE_SEO.avecChronique, COMMUNE_SEO.sansChronique])
    .execute();
  await db.deleteFrom('ref_departements').where('code', '=', COMMUNE_SEO.departement).execute();
  await db.deleteFrom('ref_regions').where('code', '=', COMMUNE_SEO.region).execute();

  await db
    .insertInto('ref_regions')
    .values({
      code: COMMUNE_SEO.region,
      nom: 'Région SEO E2E',
      path_d: 'M10 10L20 10L20 20L10 20Z',
      blason_url: `/blasons/regions/${COMMUNE_SEO.region}.svg`,
    })
    .execute();

  await db
    .insertInto('ref_departements')
    .values({
      code: COMMUNE_SEO.departement,
      nom: 'Département SEO E2E',
      code_region: COMMUNE_SEO.region,
      population: 120_000,
      path_d: 'M12 12L18 12L18 18L12 18Z',
      blason_url: `/blasons/departements/${COMMUNE_SEO.departement}.svg`,
    })
    .execute();

  await db
    .insertInto('ref_communes')
    .values([
      {
        code_insee: COMMUNE_SEO.avecChronique,
        nom: 'Commune SEO Chronique E2E',
        code_departement: COMMUNE_SEO.departement,
        code_region: COMMUNE_SEO.region,
        population: 12_345,
        rarete: 'RARE',
        score_base: 1_600,
        path_d: 'M13 13L17 13L17 17L13 17Z',
        blason_url: `/blasons/communes/${COMMUNE_SEO.avecChronique}.svg`,
      },
      {
        code_insee: COMMUNE_SEO.sansChronique,
        nom: 'Commune SEO Sans Chronique E2E',
        code_departement: COMMUNE_SEO.departement,
        code_region: COMMUNE_SEO.region,
        population: 0,
        rarete: 'COMMUNE',
        score_base: 100,
        path_d: 'M14 14L16 14L16 16L14 16Z',
        blason_url: `/blasons/communes/${COMMUNE_SEO.sansChronique}.svg`,
      },
    ])
    .execute();

  await db
    .insertInto('ref_chroniques')
    .values({
      ref_type: 'COMMUNE',
      ref_code: COMMUNE_SEO.avecChronique,
      resume:
        'La commune SEO Chronique E2E est une fixture déterministe du banc : sa chronique ne dépend d’aucun réseau.',
      faits: sql`${JSON.stringify([{ label: 'Altitude', valeur: '120 m' }])}::jsonb`,
      source_titre: 'Commune SEO Chronique E2E',
      source_url: 'https://fr.wikipedia.org/wiki/Commune_SEO_Chronique_E2E',
      wikidata_id: 'Q-95101',
    })
    .execute();

  console.log(
    `[e2e] Communes SEO prêtes : ${COMMUNE_SEO.avecChronique} (chronique), ${COMMUNE_SEO.sansChronique} (sans chronique).`,
  );
} finally {
  await db.destroy();
}
